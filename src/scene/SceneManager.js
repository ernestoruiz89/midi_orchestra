import { SAXES } from '../audio/SaxParts.js';
import { SOLO_VIEWS } from './SoloViews.js';
import { SOLO_CATALOG } from '../audio/SoloCatalog.js';
import { woodwindFamily } from '../audio/WoodwindParts.js';
import { soloFamily } from '../audio/SoloParts.js';
import { StageShadows } from './StageShadows.js';
import { configureStageLighting } from './StageLighting.js';
import * as THREE from 'three';
import gsap from 'gsap';
import { Stage } from './Stage.js';
import { instrumentFactory, prepareInstrumentModels } from './InstrumentFactory.js';
import { InstrumentDetail, releaseInstruments } from './InstrumentDetail.js';
import { CameraController } from './CameraController.js';
import { GM_PROGRAM_MAP } from '../audio/SoundEngine.js';
import { useLightweightProfile } from '../deviceProfile.js';

/**
 * SceneManager orchestrates the Three.js 3D world, lighting, rendering loop,
 * and passes MIDI events to all 3D musical instruments.
 */
export class SceneManager {
  constructor(canvasContainer, soundEngine) {
    this.container = canvasContainer;
    this.soundEngine = soundEngine;
    this.isMobilePerformanceMode = useLightweightProfile();
    let savedQuality;
    try { savedQuality = localStorage.getItem('midi_orchestra_mobile_quality'); } catch {}
    this.quality = ['low', 'medium', 'high'].includes(savedQuality)
      ? savedQuality : (this.isMobilePerformanceMode ? 'low' : 'high');
    this.minimumRenderInterval = 0;
    this.lastRenderTimestamp = 0;

    // Core Three.js components
    this.scene = new THREE.Scene();
    // Three has already updated the world matrices when this hook runs.
    this.scene.onBeforeRender = () => this._updateInstrumentDetail();
    this.scene.background = new THREE.Color(0x060608);
    this.scene.fog = new THREE.FogExp2(0x060608, 0.035);

    this.camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 5.0, 11.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.dataset.performanceProfile = this.isMobilePerformanceMode ? 'mobile' : 'desktop';

    // Build scene elements
    this.scene.userData.sceneManager = this;
    this._setupGlobalLighting();

    this.stage = new Stage(this.scene, { mobilePerformanceMode: this.isMobilePerformanceMode });
    // Hardware PCF samples only depth. Opaque casters can skip the color
    // output in every spotlight and directional shadow pass.
    this.shadowDepth = new THREE.MeshDepthMaterial({ colorWrite: false });
    configureStageLighting(this.stage.group, this.shadowDepth);
    if (!this.isMobilePerformanceMode && this.renderer.extensions.has('WEBGL_multi_draw')) {
      this.stageShadows = new StageShadows(this.renderer, this.scene, this.shadowDepth);
    }
    this.setQuality(this.quality, false);

    this.allInstruments = {};
    this.instrumentHomeTransforms = new Map();
    this.instrumentDetails = new Map();
    this._instrumentLayoutSignature = null;

    this.cameraController = new CameraController(
      this.camera,
      this.renderer.domElement,
      this.scene
    );
    this.visibleInstrumentNames = new Set();
    this.cameraController.onPresetChange = () => this._applyInstrumentVisibility();

    // Avoid running a full concert render loop while the user is choosing
    // music. Orbit, keyboard fly and the first Play frame wake it immediately.
    this._wakeStage = () => { this._activeUntil = performance.now() + 2000; };
    this._wakeStage();
    this.cameraController.controls.addEventListener('change', this._wakeStage);
    this.renderer.domElement.addEventListener('pointerdown', this._wakeStage);
    window.addEventListener('keydown', this._wakeStage);

    this.clock = new THREE.Timer();
    this.clock.connect(document);

    // Event listeners
    window.addEventListener('resize', () => this._onResize());
    // Mobile browser chrome and rotation can settle after the window event.
    this.viewportObserver = new ResizeObserver(() => this._onResize());
    this.viewportObserver.observe(this.container);

    // Give a local MIDI a chance to arrive before compiling an empty stage.
    // Slow remote loads should still see the stage while they wait.
    this._showEmptyStageAt = performance.now() + 250;
    this._renderFrame = timestamp => this._animate(timestamp);
    requestAnimationFrame(this._renderFrame);
  }

  _getInstrumentFamily(key) {
    return key.replace(/_\d+$/, '');
  }

  prepareInstruments(instrumentNames) {
    return prepareInstrumentModels(instrumentNames);
  }

  syncAssignedInstruments(instrumentNames, variants = new Map()) {
    const assigned = new Set(instrumentNames.filter(instrumentFactory));
    const removed = [];
    for (const [key, instrument] of Object.entries(this.allInstruments)) {
      if (assigned.has(key) && instrument.variant === variants.get(key)) continue;
      removed.push(instrument);
      delete this.allInstruments[key];
      this.instrumentDetails.get(key).detachLights();
      this.instrumentDetails.delete(key);
      this.instrumentHomeTransforms.delete(key);
    }
    releaseInstruments(removed, this.scene);
    for (const key of assigned) {
      if (this.allInstruments[key]) continue;
      const factory = instrumentFactory(key);
      const instrument = factory(this.scene, variants.get(key));
      configureStageLighting(instrument.group, this.shadowDepth);
      instrument.group.userData.instrumentKey = key;
      if (this.isMobilePerformanceMode) {
        instrument.group.traverse(object => {
          if (object.isLight) object.layers.disableAll();
        });
      }
      this.allInstruments[key] = instrument;
      this.instrumentHomeTransforms.set(key, { y: instrument.group.position.y });
      const detail = new InstrumentDetail(instrument.group);
      detail.setVisible(false);
      this.instrumentDetails.set(key, detail);
    }
  }

  updatePianoMidiPrograms(trackInfos = []) {
    const displays = new Map();
    for (const track of trackInfos) {
      if (track.instrument !== 'piano') continue;
      const piano = this.allInstruments[track.instanceId];
      if (!piano?.setMidiProgramName) continue;
      const display = displays.get(piano);
      if (!display) {
        displays.set(piano, { programNumber: track.programNumber, channel: track.channel });
      } else {
        if (track.channel !== display.channel) display.channel = null;
        if (track.programNumber !== display.programNumber) display.programNumber = null;
      }
    }
    for (const [piano, { programNumber, channel }] of displays) {
      const soundfontName = programNumber === null ? 'Layered Piano' : GM_PROGRAM_MAP[programNumber]?.sf || 'Acoustic Grand Piano';
      const name = soundfontName.split(/_+/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
      piano.setMidiProgramName(name, programNumber, channel);
    }
  }

  setQuality(quality, persist = true) {
    const profiles = {
      low: { pixelRatio: 1, fps: 30, shadows: false },
      medium: { pixelRatio: 1.5, fps: 0, shadows: true },
      high: { pixelRatio: 2, fps: 0, shadows: true }
    };
    const profile = profiles[quality];
    if (!profile) return;
    this.quality = quality;
    this.pixelRatioLimit = profile.pixelRatio;
    this.minimumRenderInterval = profile.fps ? 1000 / profile.fps : 0;
    this.lastRenderTimestamp = 0;
    this._resizeBuffer(this.container.clientWidth, this.container.clientHeight);
    this._wakeStage?.();
    this.renderer.shadowMap.enabled = profile.shadows;
    this.frontWash.castShadow = profile.shadows;
    const shadowSize = quality === 'high' ? 2048 : 1024;
    if (this.frontWash.shadow.mapSize.width !== shadowSize) {
      this.frontWash.shadow.map?.dispose();
      this.frontWash.shadow.map = null;
      this.frontWash.shadow.mapSize.set(shadowSize, shadowSize);
    }
    this.stage.setQuality(quality);
    this._needsEffectWarmup = true;
    this.renderer.domElement.dataset.quality = quality;
    if (persist) {
      try { localStorage.setItem('midi_orchestra_mobile_quality', quality); } catch {}
    }
  }

  getStageFloorElevation(x, z) {
    // Dynamic boundaries provided by stage drum riser platform:
    const b = (this.stage && this.stage.riserBounds) || { minX: -2.40, maxX: 2.40, minZ: -2.35, maxZ: 1.45 };
    const onRiser = x >= b.minX - 0.05 && x <= b.maxX + 0.05 && z >= b.minZ - 0.05 && z <= b.maxZ + 0.05;
    return onRiser ? 0.20 : 0.0;
  }

  _getLayoutFootprint(family) {
    if (SOLO_VIEWS[family]) {
      const [width, depth] = SOLO_VIEWS[family].floor;
      return { width, depth, priority: width > 1.8 ? 83 : 59 };
    }
    const footprints = {
      piano: { width: 3.5, depth: 2.1, priority: 95 },
      strings: { width: 4.4, depth: 2.68, priority: 96 },
      brass: { width: 4.4, depth: 2.68, priority: 96 },
      oboe: { width: 0.65, depth: 0.70, priority: 57 },
      englishHorn: { width: 0.68, depth: 0.72, priority: 57 },
      panFlute: { width: 2.14, depth: 1.06, priority: 56 },
      piccolo: { width: 1.25, depth: 0.60, priority: 56 },
      bassoon: { width: 1.02, depth: 0.75, priority: 56 },
      choir: { width: 4.21, depth: 1.82, priority: 96 },
      hammond: { width: 1.43, depth: 1.31, priority: 95 },
      pipeOrgan: { width: 3.75, depth: 2.0, priority: 96 },
      drums: { width: 4.4, depth: 3.1, priority: 100 },
      synth: { width: 1.8, depth: 1.8, priority: 88 },
      xylophone: { width: 1.8, depth: 1.7, priority: 84 },
      vibraphone: { width: 1.96, depth: 1.32, priority: 85 },
      acousticGuitar: { width: 1.93, depth: 1.1, priority: 74 },
      guitar: { width: 1.78, depth: 1.1, priority: 72 },
      bass: { width: 1.18, depth: 1.1, priority: 70 },
      doubleBass: { width: 1.85, depth: 1.45, priority: 82 },
      cello: { width: 1.8, depth: 1.4, priority: 80 },
      flute: { width: 1.85, depth: 1.05, priority: 56 },
      violin: { width: 1.84, depth: 0.82, priority: 62 },
      viola: { width: 1.84, depth: 0.86, priority: 63 },
      trumpet: { width: 1.65, depth: 1.05, priority: 54 },
      trombone: { width: 2.2, depth: 1.5, priority: 56 },
      tuba: { width: 1.8, depth: 1.5, priority: 53 },
      frenchHorn: { width: 1.6, depth: 1.2, priority: 55 },
      clarinet: { width: 1.4, depth: 1.1, priority: 57 },
      cabasa: { width: 1.2, depth: 1.0, priority: 50 },
      tambourine: { width: 1.1, depth: 1.0, priority: 50 },
      jingleBells: { width: 1.1, depth: 1.0, priority: 50 },
      maracas: { width: 1.1, depth: 1.0, priority: 50 },
      guiro: { width: 1.1, depth: 1.0, priority: 50 },
      whistle: { width: 1.0, depth: 0.9, priority: 48 },
      triangle: { width: 1.0, depth: 0.9, priority: 48 },
      congas: { width: 1.5, depth: 1.3, priority: 65 },
      timbales: { width: 1.4, depth: 1.1, priority: 64 },
      harp: { width: 2.1, depth: 1.8, priority: 85 },
      accordion: { width: 1.6, depth: 1.4, priority: 70 },
      harmonica: { width: 1.3, depth: 1.1, priority: 52 },
      banjo: { width: 1.65, depth: 1.3, priority: 73 },
      timpani: { width: 3.5, depth: 1.9, priority: 66 },
      tubularBells: { width: 1.4, depth: 1.0, priority: 63 },
      recorder: { width: 1.4, depth: 1.0, priority: 55 },
      clap: { width: 1.1, depth: 1.0, priority: 50 }
    };
    return footprints[family] || { width: 1.8, depth: 1.2, priority: 50 };
  }

  _buildLayoutUnits(activeKeys, prominenceByInstrument = {}) {
    const units = new Map();

    activeKeys.forEach((key) => {
      if (!this.allInstruments[key]) return;
      const family = this._getInstrumentFamily(key);

      // Piano and synth duplicates are physical keyboard tiers sharing a
      // stand, so they intentionally remain at the same stage anchor.
      const unitId = family === 'piano' || family === 'synth' ? family : key;
      if (!units.has(unitId)) {
        units.set(unitId, {
          id: unitId,
          family,
          keys: [],
          prominence: 0,
          ...this._getLayoutFootprint(family)
        });
      }
      const unit = units.get(unitId);
      unit.keys.push(key);
      unit.prominence += prominenceByInstrument[key] || 0;
    });

    return [...units.values()];
  }

  _packLayoutRows(items, maxWidth, gap = 0.65) {
    const ordered = [...items].sort((a, b) => {
      // A piano always takes the left-most available place in its row.
      if (a.family === 'piano' && b.family !== 'piano') return -1;
      if (b.family === 'piano' && a.family !== 'piano') return 1;
      return b.prominence - a.prominence || b.priority - a.priority || b.width - a.width;
    });
    const rows = [];

    ordered.forEach((item) => {
      let row = rows[rows.length - 1];
      const nextWidth = row ? row.width + gap + item.width : item.width;
      if (!row || (row.items.length > 0 && nextWidth > maxWidth)) {
        row = { items: [], width: 0, depth: 0 };
        rows.push(row);
      }
      row.width += (row.items.length ? gap : 0) + item.width;
      row.depth = Math.max(row.depth, item.depth);
      row.items.push(item);
    });

    return rows;
  }

  _measureSectionWidth(items, maxWidth = 5.45, itemGap = 0.65) {
    if (!items.length) return 0;
    return Math.max(...this._packLayoutRows(items, maxWidth, itemGap).map(row => row.width));
  }

  _placeInstrumentSection(items, placements, options = {}) {
    if (!items.length) return { backEdge: options.frontEdge ?? 1.65, width: 0 };

    const itemGap = options.itemGap ?? 0.65;
    const rowGap = options.rowGap ?? 0.5;
    const maxWidth = options.maxWidth || 5.45;
    const rows = this._packLayoutRows(items, maxWidth, itemGap);
    const sectionWidth = Math.max(...rows.map(row => row.width));
    let frontEdge = options.frontEdge ?? 1.65;

    rows.forEach((row, rowIndex) => {
      const rowStagger = rowIndex % 2 === 1 ? (options.rowStagger || 0) : 0;
      let cursorX;
      if (options.align === 'right') {
        cursorX = options.edgeX - row.width - rowStagger;
      } else if (options.align === 'left') {
        cursorX = options.edgeX + rowStagger;
      } else {
        cursorX = options.centerX - row.width / 2 + rowStagger;
      }
      const rowZ = frontEdge - row.depth / 2;

      row.items.forEach((item) => {
        placements.set(item.id, {
          x: cursorX + item.width / 2,
          z: rowZ
        });
        cursorX += item.width + itemGap;
      });

      frontEdge -= row.depth + rowGap;
    });

    return { backEdge: frontEdge, width: sectionWidth };
  }

  _placeInstrumentCascade(items, placements, options = {}) {
    if (!items.length) return { backEdge: options.frontEdge ?? 1.65, width: 0 };

    const frontEdge = options.frontEdge ?? 1.65;
    const lateralStep = options.lateralStep ?? 0.42;
    const depthStep = options.depthStep ?? 0.58;
    const verticalStep = options.verticalStep ?? 0;
    const trailingGap = options.trailingGap ?? 0.35;
    const direction = options.align === 'right' ? -1 : 1;
    const widestItem = Math.max(...items.map(item => item.width));
    const firstCenterX = options.edgeX + direction * widestItem / 2;
    let rearEdge = frontEdge;

    items.forEach((item, index) => {
      const z = frontEdge - item.depth / 2 - depthStep * index;
      placements.set(item.id, {
        x: firstCenterX + direction * lateralStep * index,
        z,
        ...(options.baseY !== undefined
          ? { y: options.baseY + verticalStep * index }
          : {})
      });
      rearEdge = Math.min(rearEdge, z - item.depth / 2);
    });

    return {
      backEdge: rearEdge - trailingGap,
      width: widestItem + lateralStep * Math.max(0, items.length - 1)
    };
  }

  _resolveInstrumentCollisions(units, placements) {
    const placedUnits = units.filter(unit => placements.has(unit.id));
    const iterations = 8;

    for (let iter = 0; iter < iterations; iter++) {
      let hadCollision = false;

      for (let i = 0; i < placedUnits.length; i++) {
        for (let j = i + 1; j < placedUnits.length; j++) {
          const uA = placedUnits[i];
          const uB = placedUnits[j];
          const pA = placements.get(uA.id);
          const pB = placements.get(uB.id);

          // Skip floating auxiliary percussion (they float in open air at y >= 0.80)
          if ((pA.y || 0) >= 0.80 || (pB.y || 0) >= 0.80) continue;

          // Don't move the drum kit - it is the fixed anchor on the tarima
          const isAnchorA = uA.family === 'drums';
          const isAnchorB = uB.family === 'drums';

          const margin = 0.25;
          const halfWA = uA.width * 0.5 + margin;
          const halfDA = uA.depth * 0.5 + margin;
          const halfWB = uB.width * 0.5 + margin;
          const halfDB = uB.depth * 0.5 + margin;

          const dx = pB.x - pA.x;
          const dz = pB.z - pA.z;
          const overlapX = (halfWA + halfWB) - Math.abs(dx);
          const overlapZ = (halfDA + halfDB) - Math.abs(dz);

          if (overlapX > 0 && overlapZ > 0) {
            hadCollision = true;

            // Separate along the axis of minimum penetration
            if (overlapZ <= overlapX) {
              const pushZ = overlapZ + 0.05;
              if (isAnchorA) {
                pB.z += dz >= 0 ? pushZ : -pushZ;
              } else if (isAnchorB) {
                pA.z += dz >= 0 ? -pushZ : pushZ;
              } else {
                const halfPush = pushZ * 0.5;
                if (dz >= 0) {
                  pB.z += halfPush;
                  pA.z -= halfPush;
                } else {
                  pB.z -= halfPush;
                  pA.z += halfPush;
                }
              }
            } else {
              const pushX = overlapX + 0.05;
              if (isAnchorA) {
                pB.x += dx >= 0 ? pushX : -pushX;
              } else if (isAnchorB) {
                pA.x += dx >= 0 ? -pushX : pushX;
              } else {
                const halfPush = pushX * 0.5;
                if (dx >= 0) {
                  pB.x += halfPush;
                  pA.x -= halfPush;
                } else {
                  pB.x -= halfPush;
                  pA.x += halfPush;
                }
              }
            }
          }
        }
      }

      if (!hadCollision) break;
    }
  }

  _constrainPlacementsToStage(units, placements) {
    // Keep a margin inside the 20 x 12 stage deck. The front limit also keeps
    // every performer behind the floor monitors at z = 2.4.
    const limits = { left: -9.35, right: 9.35, back: -5.55, front: 2.20 };

    units.forEach((unit) => {
      const placement = placements.get(unit.id);
      if (!placement) return;

      let minOffsetX = -unit.width / 2;
      let maxOffsetX = unit.width / 2;
      let minOffsetZ = -unit.depth / 2;
      let maxOffsetZ = unit.depth / 2;

      unit.keys.forEach((key) => {
        const group = this.allInstruments[key].group;
        group.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(group);
        minOffsetX = Math.min(minOffsetX, box.min.x - group.position.x);
        maxOffsetX = Math.max(maxOffsetX, box.max.x - group.position.x);
        minOffsetZ = Math.min(minOffsetZ, box.min.z - group.position.z);
        maxOffsetZ = Math.max(maxOffsetZ, box.max.z - group.position.z);
      });

      const minAllowedX = limits.left - minOffsetX;
      const maxAllowedX = limits.right - maxOffsetX;
      const minAllowedZ = limits.back - minOffsetZ;
      const maxAllowedZ = limits.front - maxOffsetZ;

      placement.x = minAllowedX <= maxAllowedX
        ? THREE.MathUtils.clamp(placement.x, minAllowedX, maxAllowedX)
        : (minAllowedX + maxAllowedX) / 2;
      placement.z = minAllowedZ <= maxAllowedZ
        ? THREE.MathUtils.clamp(placement.z, minAllowedZ, maxAllowedZ)
        : (minAllowedZ + maxAllowedZ) / 2;
    });
  }

  /**
   * Calculate a compact, collision-aware stage arrangement for the instruments
   * assigned to the song. It is called on load/reassignment, not while an
   * instrument temporarily disappears during a rest.
   */
  layoutInstruments(activeInstrumentNames, prominenceByInstrument = {}, animate = true, tracks = []) {
    const variants = new Map(tracks.filter(t => t.variant).map(t => [t.instanceId, t.variant]));
    this.syncAssignedInstruments(activeInstrumentNames || [], variants);
    const isCowbellPresent = activeInstrumentNames?.includes('cowbell') || false;
    this.updateCowbellVisibility(isCowbellPresent);
    const activeKeys = [...new Set(activeInstrumentNames || [])]
      .filter(key => this.allInstruments[key]);
    const signature = [...activeKeys]
      .sort()
      .map(key => `${key}:${variants.get(key) || ''}:${prominenceByInstrument[key] || 0}`)
      .join('|');
    if (signature === this._instrumentLayoutSignature) return;
    this._instrumentLayoutSignature = signature;
    this._needsEffectWarmup = true;
    const soloKeyboard = activeKeys.length === 1 && ['piano', 'hammond', 'pipeOrgan', 'vibraphone'].includes(activeKeys[0]);
    const sections = ['strings', 'brass', 'choir'].filter(key => activeKeys.includes(key));
    const pianoInst = this.allInstruments['piano'];
    if (pianoInst && typeof pianoInst.setGrandPianoMode === 'function') {
      pianoInst.setGrandPianoMode(soloKeyboard);
    }

    this.stageShadows?.rebuild();
    if (!activeKeys.length) return;

    const units = this._buildLayoutUnits(activeKeys, prominenceByInstrument);
    const placements = new Map();
    const drumUnit = units.find(unit => unit.family === 'drums');
    const organ = units.find(unit => unit.family === 'pipeOrgan');
    const alcoves = sections.map(key => units.find(unit => unit.family === key));
    const featured = [...alcoves, organ].filter(Boolean);
    const remaining = units.filter(unit => unit !== drumUnit && !featured.includes(unit));
    const soloRow = !drumUnit && !organ && remaining.length > 0 && remaining.every(unit => soloFamily(unit.family));
    const centerStage = soloKeyboard || soloRow || sections.length === activeKeys.length;

    // Dedicated percussion section: timbales, congas/bongos, cabasa, tambourine, maracas, guiro, whistle, triangle, timpani, clap, tubularBells
    const percussionFamilies = ['timbales', 'congas', 'cabasa', 'tambourine', 'jingleBells', 'maracas', 'guiro', 'whistle', 'triangle', 'timpani', 'clap', 'tubularBells'];
    const timbalesUnits = remaining.filter(unit => unit.family === 'timbales');
    const congasUnits = remaining.filter(unit => unit.family === 'congas');
    const timpaniUnits = remaining.filter(unit => unit.family === 'timpani');
    const tubularBellsUnits = remaining.filter(unit => unit.family === 'tubularBells');
    const cabasaUnits = remaining.filter(unit => unit.family === 'cabasa');
    const tambourineUnits = remaining.filter(unit => unit.family === 'tambourine' || unit.family === 'jingleBells');
    const triangleUnits = remaining.filter(unit => unit.family === 'triangle');
    const maracasUnits = remaining.filter(unit => unit.family === 'maracas');
    const guiroUnits = remaining.filter(unit => unit.family === 'guiro');
    const whistleUnits = remaining.filter(unit => unit.family === 'whistle');
    const clapUnits = remaining.filter(unit => unit.family === 'clap');

    const placePercussion = (hasDrums = true) => {
      // Present the hoops above the small percussion, clear of the cymbals.
      // If both play, place one on each side of the riser.
      tambourineUnits.forEach((unit, idx) => {
        const side = idx === 0 ? -1 : 1;
        placements.set(unit.id, { x: units.length === 1 ? 0 : side * 1.75, z: 0.74, y: 1.78 });
      });

      if (hasDrums) {
        // 1. Timbales: Left wing behind drums on the riser platform
        timbalesUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: -1.55 - idx * 0.30,
            z: -1.15 - idx * 0.25,
            y: 0.20
          });
        });

        // 2. Bongó y Congas: Right wing behind drums on the riser platform
        congasUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.55 + idx * 0.30,
            z: -1.15 - idx * 0.25,
            y: 0.20
          });
        });

        // 3. Left wing (hi-hat / crash side) floating auxiliary percussion
        cabasaUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: -1.35 - idx * 0.28,
            z: 0.65 + idx * 0.15,
            y: 1.05
          });
        });

        // Triangle placed forward-left in open air, completely clear of cymbals
        triangleUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: -1.28 - idx * 0.25,
            z: 1.05 + idx * 0.15,
            y: 1.28
          });
        });

        // 4. Right wing (ride / floor tom side) floating auxiliary percussion
        maracasUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.35 + idx * 0.28,
            z: 0.65 + idx * 0.15,
            y: 1.05
          });
        });

        guiroUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.65 + idx * 0.28,
            z: 0.15 + idx * 0.15,
            y: 1.12
          });
        });

        // Whistle placed forward-right in open air, completely clear of cymbals
        whistleUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.28 + idx * 0.25,
            z: 1.05 + idx * 0.15,
            y: 1.28
          });
        });

        // Clap hands placed front-center of the tarima, perfectly framed
        clapUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 0.0 + idx * 0.28,
            z: 1.28 + idx * 0.15,
            y: 1.20
          });
        });

        // Tubular Bells: Centered behind the drum kit stage/riser
        tubularBellsUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 0.0 + idx * 0.40,
            z: -2.85 - idx * 0.30,
            y: 0.0
          });
        });

        // 5. Timpani when drums are present is deferred and placed upstage
        // after melodic/keyboard sections are positioned to guarantee complete spatial separation.
      } else {
        // No drum kit: Percussion takes center stage on the tarima ("no reservar ese espacio")!
        const hasBothPerc = timbalesUnits.length > 0 && congasUnits.length > 0;
        const hasOtherFloorPerc = timbalesUnits.length > 0 || congasUnits.length > 0;
        timpaniUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 0.0,
            z: hasOtherFloorPerc ? (-1.35 - idx * 0.35) : (-0.45 - idx * 0.35),
            y: 0.20
          });
        });
        timbalesUnits.forEach((unit, idx) => {
          const baseX = hasBothPerc ? -0.85 : 0.0;
          placements.set(unit.id, {
            x: baseX - idx * 0.35,
            z: -0.20 - idx * 0.25,
            y: 0.20
          });
        });

        congasUnits.forEach((unit, idx) => {
          const baseX = hasBothPerc ? 0.85 : 0.0;
          placements.set(unit.id, {
            x: baseX + idx * 0.35,
            z: -0.20 - idx * 0.25,
            y: 0.20
          });
        });

        // Floating percussion frames the central percussion section
        cabasaUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: -1.45 - idx * 0.25,
            z: 0.15 + idx * 0.15,
            y: 1.05
          });
        });
        triangleUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: -1.35 - idx * 0.25,
            z: 0.65 + idx * 0.15,
            y: 1.28
          });
        });
        maracasUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.45 + idx * 0.25,
            z: 0.15 + idx * 0.15,
            y: 1.05
          });
        });
        guiroUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.75 + idx * 0.25,
            z: -0.35 + idx * 0.15,
            y: 1.12
          });
        });
        whistleUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 1.35 + idx * 0.25,
            z: 0.65 + idx * 0.15,
            y: 1.28
          });
        });
        clapUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 0.0 + idx * 0.28,
            z: 0.85 + idx * 0.15,
            y: 1.20
          });
        });

        // Tubular Bells: Centered behind the drum stage/riser
        tubularBellsUnits.forEach((unit, idx) => {
          placements.set(unit.id, {
            x: 0.0 + idx * 0.40,
            z: -2.85 - idx * 0.30,
            y: 0.0
          });
        });
      }
    };

    const melodicUnits = remaining.filter(unit => !percussionFamilies.includes(unit.family));
    const keyboards = melodicUnits.filter(unit => ['drum', 'piano'].includes(SOLO_CATALOG[unit.family]?.spot) || ['piano', 'hammond', 'synth', 'xylophone', 'vibraphone', 'accordion'].includes(unit.family));
    const strings = melodicUnits.filter(unit => SOLO_CATALOG[unit.family]?.spot === 'guitar' || ['violin', 'viola', 'cello', 'doubleBass', 'harp'].includes(unit.family));
    const electricGuitars = melodicUnits.filter(unit => unit.family === 'guitar');
    const acousticGuitars = melodicUnits.filter(unit => unit.family === 'acousticGuitar');
    const banjos = melodicUnits.filter(unit => unit.family === 'banjo');
    const basses = melodicUnits.filter(unit => unit.family === 'bass');
    const guitars = [...electricGuitars, ...acousticGuitars, ...banjos];
    const winds = melodicUnits.filter(unit => woodwindFamily(unit.family) || SOLO_CATALOG[unit.family]?.spot === 'flute' || ['trumpet', 'trombone', 'tuba', ...SAXES, 'frenchHorn', 'harmonica', 'recorder'].includes(unit.family));
    const auxiliaries = melodicUnits.filter(unit =>
      !keyboards.includes(unit) && !strings.includes(unit) &&
      !guitars.includes(unit) && !basses.includes(unit) && !winds.includes(unit)
    );

    const leftCount = basses.length + keyboards.length + strings.length;
    const rightCount = guitars.length + winds.length;
    const leftAuxiliaries = leftCount <= rightCount ? auxiliaries : [];
    const rightAuxiliaries = leftCount > rightCount ? auxiliaries : [];
    // Match the keyboard-tier idea: all guitars in one family share the same
    // horizontal anchor. Each additional instrument rises and moves slightly
    // toward the back, instead of spreading sideways.
    const electricCascadeOptions = {
      lateralStep: 0,
      depthStep: 0.42,
      verticalStep: 0.51,
      baseY: 0.78
    };
    const acousticCascadeOptions = {
      lateralStep: 0,
      depthStep: 0.42,
      verticalStep: 0.51,
      baseY: 0.9
    };
    // Compare the strongest individual part in each guitar family. Summing a
    // handful of sparse electric tracks could otherwise push a genuinely lead
    // acoustic guitar behind them.
    const electricProminence = Math.max(0, ...electricGuitars.map(unit => unit.prominence));
    const acousticProminence = Math.max(0, ...acousticGuitars.map(unit => unit.prominence));
    const acousticGuitarsFirst = acousticGuitars.length > 0 &&
      (electricGuitars.length === 0 || acousticProminence > electricProminence);
    const byProminence = (a, b) =>
      b.prominence - a.prominence || b.priority - a.priority || b.width - a.width;
    const primaryGuitars = acousticGuitarsFirst ? acousticGuitars : electricGuitars;
    const secondaryGuitars = acousticGuitarsFirst ? electricGuitars : acousticGuitars;
    const orderedPrimaryGuitars = primaryGuitars.sort(byProminence);
    const orderedSecondaryGuitars = secondaryGuitars.sort(byProminence);
    const orderedWinds = [...winds].sort(byProminence);

    const placeGuitarSections = (align, edgeX, frontEdge = 1.65) => {
      const primaryIsAcoustic = orderedPrimaryGuitars[0]?.family === 'acousticGuitar';
      const primaryLayout = this._placeInstrumentCascade(orderedPrimaryGuitars, placements, {
        ...(primaryIsAcoustic ? acousticCascadeOptions : electricCascadeOptions),
        align,
        edgeX,
        frontEdge
      });
      const secondaryOptions = primaryIsAcoustic ? electricCascadeOptions : acousticCascadeOptions;
      const secondaryLayout = this._placeInstrumentCascade(orderedSecondaryGuitars, placements, {
        ...secondaryOptions,
        baseY: secondaryOptions.baseY + 0.23,
        align,
        edgeX,
        frontEdge: orderedPrimaryGuitars.length ? primaryLayout.backEdge - 0.2 : frontEdge
      });

      const banjoLayout = this._placeInstrumentCascade(banjos, placements, {
        lateralStep: 0,
        depthStep: 0.42,
        verticalStep: 0.28,
        baseY: 0.90,
        align,
        edgeX,
        frontEdge: (orderedPrimaryGuitars.length || orderedSecondaryGuitars.length) ? Math.min(primaryLayout.backEdge, secondaryLayout.backEdge) - 0.2 : frontEdge
      });

      const effectiveBackEdge = banjos.length ? banjoLayout.backEdge : (orderedSecondaryGuitars.length ? secondaryLayout.backEdge : primaryLayout.backEdge);

      return {
        backEdge: effectiveBackEdge,
        hasInstruments: orderedPrimaryGuitars.length > 0 || orderedSecondaryGuitars.length > 0 || banjos.length > 0
      };
    };

    const placeBasses = (align, edgeX, frontEdge = 1.65) => this._placeInstrumentSection(basses, placements, {
      align,
      edgeX,
      frontEdge,
      maxWidth: 3.75,
      itemGap: 0.3,
      rowGap: 0.35
    });

    const spreadWinds = winds.filter(unit => SAXES.includes(unit.family) || woodwindFamily(unit.family) || SOLO_CATALOG[unit.family]?.spot === 'flute').length > 1;
    const placeWinds = (align, edgeX, frontEdge) => spreadWinds
      ? this._placeInstrumentSection(orderedWinds, placements, { align, edgeX, frontEdge, itemGap: 0.3 })
      : this._placeInstrumentCascade(orderedWinds, placements, {
          align, edgeX, frontEdge, lateralStep: 0.22, depthStep: 0.58, trailingGap: 0.35
        });

    if (centerStage) {
      if (this.stage && typeof this.stage.setRiserVisible === 'function') {
        this.stage.setRiserVisible(false);
      }
      if (soloRow) {
        // Large scores need more than one row. Keep the lower instruments in
        // front and preserve the positions during rests and camera changes.
        const players = remaining.map(unit => ({
          ...unit, width: unit.family === 'clarinet' ? 0.64 : unit.width,
          y: this.instrumentHomeTransforms.get(unit.id).y
        }));
        const width = players.reduce((sum, unit) => sum + unit.width, 0);
        const wrap = width > 12.8 && players.some(unit => SOLO_VIEWS[unit.family]);
        if (wrap) {
          const bounds = new THREE.Box3();
          for (const unit of players) {
            const group = this.allInstruments[unit.id].group;
            unit.height = bounds.setFromObject(group).max.y - group.position.y + unit.y;
          }
          players.sort((a,b) => a.height - b.height);
        }
        const rows = [{ units: [], width: 0, depth: 0 }];
        for (const unit of players) {
          if (wrap && rows.at(-1).width + unit.width > 12.8) rows.push({ units: [], width: 0, depth: 0 });
          const row = rows.at(-1);
          row.units.push(unit);
          row.width += unit.width;
          row.depth = Math.max(row.depth, unit.depth);
        }
        let front = 2.04;
        for (const row of rows) {
          let edge = -row.width / 2;
          const z = wrap ? front - row.depth/2 : 0.15;
          for (const unit of row.units) {
            placements.set(unit.id, { x: edge + unit.width/2, z, y: unit.y });
            edge += unit.width;
          }
          front -= row.depth + 0.85;
        }
      } else if (sections.length) {
        sections.forEach((key, i) => {
          const x = (i - (sections.length - 1) / 2) * 4.78;
          placements.set(key, { x, z: 0.15, y: 0 });
        });
      } else {
        placements.set(activeKeys[0], { x: 0.0, z: 0.15, y: 0.0 });
      }
    } else if (drumUnit) {
      if (this.stage && typeof this.stage.setRiserVisible === 'function') {
        this.stage.setRiserVisible(true);
      }
      // The drum kit is the anchor: centered on the tarima safely inside its boundaries
      placements.set(drumUnit.id, { x: 0, z: -0.15, y: 0.20 });
      placePercussion(true);
      const leftEdge = -(drumUnit.width / 2 + 0.55);
      const rightEdge = drumUnit.width / 2 + 0.55;
      // Keep the bass clear of the drum riser.
      const bassCornerEdge = -(drumUnit.width / 2 + 0.35);
      const bassLayout = placeBasses('right', bassCornerEdge, 2.0);
      // Keep the bass headstock clear of the keys in the overhead view.
      const keyboardEdge = leftEdge - bassLayout.width;
      const keyboardFront = basses.length ? bassLayout.backEdge - 0.2 : 1.65;

      const keyboardLayout = this._placeInstrumentSection(keyboards, placements, {
        align: 'right', edgeX: keyboardEdge, frontEdge: keyboardFront,
        maxWidth: 3.85, itemGap: 0.25
      });
      // Orchestral strings occupy the same stage-left section, one row behind
      // the piano/keyboard players.
      const stringsFront = keyboards.length ? keyboardLayout.backEdge - 0.2 : 1.65;
      const stringLayout = this._placeInstrumentSection(strings, placements, {
        align: 'right', edgeX: keyboardEdge, frontEdge: stringsFront
      });
      const leftAuxLayout = this._placeInstrumentSection(leftAuxiliaries, placements, {
        align: 'right', edgeX: keyboardEdge,
        frontEdge: Math.min(keyboardLayout.backEdge, stringLayout.backEdge) - 0.2
      });

      // Position guitar stack on stage-right beside the riser with clean clearance.
      const guitarCornerEdge = drumUnit.width / 2 + 0.35;
      const guitarLayout = placeGuitarSections('left', guitarCornerEdge, 1.75);
      const windsFront = guitarLayout.hasInstruments ? guitarLayout.backEdge - 0.2 : 1.65;
      const windLayout = placeWinds('left', rightEdge, windsFront);
      const rightAuxLayout = this._placeInstrumentSection(rightAuxiliaries, placements, {
        align: 'left', edgeX: rightEdge,
        frontEdge: Math.min(guitarLayout.backEdge, windLayout.backEdge) - 0.2
      });

      // 5. Timpani: Positioned in percussion wing upstage with guaranteed spatial clearance from all melodic/keyboard sections
      if (timpaniUnits.length > 0) {
        const leftBackEdge = Math.min(
          basses.length ? bassLayout.backEdge : 1.65,
          keyboards.length ? keyboardLayout.backEdge : 1.65,
          strings.length ? stringLayout.backEdge : 1.65,
          leftAuxiliaries.length ? leftAuxLayout.backEdge : 1.65
        );
        const rightBackEdge = Math.min(
          guitarLayout.hasInstruments ? guitarLayout.backEdge : 1.65,
          orderedWinds.length ? windLayout.backEdge : 1.65,
          rightAuxiliaries.length ? rightAuxLayout.backEdge : 1.65
        );

        timpaniUnits.forEach((unit, idx) => {
          // If stage-left has room (leftBackEdge > -3.20), place in left percussion wing behind keyboards/strings.
          // Otherwise, if stage-right has significantly more room, place upstage right.
          const placeOnRight = leftBackEdge <= -3.20 && rightBackEdge > (leftBackEdge + 1.20);
          const chosenBackEdge = placeOnRight ? rightBackEdge : leftBackEdge;
          const targetZ = Math.min(-1.80, chosenBackEdge - 0.50) - (unit.depth * 0.5) - (idx * 0.35);
          const targetX = placeOnRight ? (4.50 + idx * 0.40) : (-4.50 - idx * 0.40);

          placements.set(unit.id, {
            x: targetX,
            z: Math.max(-5.0, targetZ),
            y: 0.0
          });
        });
      }
    } else {
      if (this.stage && typeof this.stage.setRiserVisible === 'function') {
        this.stage.setRiserVisible(true);
      }
      // No drum kit: DO NOT reserve central space ("no reservar ese espacio")!
      // Other instruments should occupy and cover the central stage area.
      placePercussion(false);
      const leftItems = [...basses, ...keyboards, ...strings, ...leftAuxiliaries];
      const rightItems = [...guitars, ...winds, ...rightAuxiliaries];
      const hasCenterTimpani = timpaniUnits.length > 0;
      const centerClearance = hasCenterTimpani ? 2.15 : 0.35;
      const bassWidth = this._measureSectionWidth(basses, 3.75, 0.3);
      const keyboardAreaWidth = Math.max(
        this._measureSectionWidth(keyboards, 3.85, 0.25),
        this._measureSectionWidth(strings),
        this._measureSectionWidth(leftAuxiliaries)
      );
      const leftWidth = Math.max(bassWidth, keyboardAreaWidth);
      const rightWidth = Math.max(
        guitars.length
          ? Math.max(...guitars.map(unit => unit.width))
          : 0,
        orderedWinds.length
          ? Math.max(...orderedWinds.map(unit => unit.width)) +
            0.22 * (orderedWinds.length - 1)
          : 0,
        this._measureSectionWidth(rightAuxiliaries)
      );
      const hasBothSides = leftItems.length > 0 && rightItems.length > 0;
      const leftEdge = hasBothSides
        ? -centerClearance
        : (hasCenterTimpani ? -centerClearance : leftWidth / 2 - (keyboards.length ? 0.8 : 0));
      const rightEdge = hasBothSides
        ? centerClearance
        : (hasCenterTimpani ? centerClearance : -rightWidth / 2);
      const bassLayout = placeBasses('right', leftEdge, 1.85);
      // Keep the bass headstock clear of the keys in the overhead view.
      const keyboardEdge = leftEdge - bassLayout.width;
      const keyboardFront = basses.length ? bassLayout.backEdge - 0.2 : 1.85;

      const keyboardLayout = this._placeInstrumentSection(keyboards, placements, {
        align: 'right', edgeX: keyboardEdge, frontEdge: keyboardFront,
        maxWidth: 3.85, itemGap: 0.25
      });
      const stringLayout = this._placeInstrumentSection(strings, placements, {
        align: 'right', edgeX: keyboardEdge,
        frontEdge: keyboards.length ? keyboardLayout.backEdge - 0.2 : 1.85
      });
      this._placeInstrumentSection(leftAuxiliaries, placements, {
        align: 'right', edgeX: keyboardEdge,
        frontEdge: Math.min(keyboardLayout.backEdge, stringLayout.backEdge) - 0.2
      });

      const guitarLayout = placeGuitarSections('left', rightEdge, 1.85);
      const windLayout = placeWinds(
        'left',
        rightEdge,
        guitarLayout.hasInstruments ? guitarLayout.backEdge - 0.2 : 1.85
      );
      this._placeInstrumentSection(rightAuxiliaries, placements, {
        align: 'left', edgeX: rightEdge,
        frontEdge: Math.min(guitarLayout.backEdge, windLayout.backEdge) - 0.2
      });
    }

    if (!centerStage) this._resolveInstrumentCollisions(units, placements);
    // Reserve opposite wings for the first two shells. Place any additional
    // backdrops upstage, with enough space for a pipe case beside the choir.
    if (!centerStage || (soloRow && featured.length)) {
      const rear = featured.slice(2);
      // Test the gaps in the rear row, including instruments already placed
      // behind the riser, before committing to a position for each backdrop.
      for (const unit of rear) {
        const z = -4.32;
        const intervals = [];
        for (const other of units) {
          const p = placements.get(other.id);
          if (!p || Math.abs(p.z - z) > (unit.depth + other.depth) / 2 + 0.2) continue;
          const gap = (unit.width + other.width) / 2 + 0.22;
          intervals.push([p.x - gap, p.x + gap]);
        }
        const limit = 9.35 - unit.width / 2;
        const candidates = [0, -limit, limit, ...intervals.flat()].filter(x => Math.abs(x) <= limit);
        const cost = x => intervals.reduce((sum, [a, b]) =>
          sum + Math.max(0, Math.min(x - a, b - x)), Math.abs(x) * 0.01);
        const x = candidates.reduce((best, v) => cost(v) < cost(best) ? v : best);
        placements.set(unit.id, { x, y: 0, z });
      }
      let left = -2.4, right = 2.4;
      for (const unit of units) {
        const p = placements.get(unit.id);
        if (!p || rear.includes(unit)) continue;
        left = Math.min(left, p.x - unit.width / 2);
        right = Math.max(right, p.x + unit.width / 2);
      }
      featured.slice(0, 2).forEach((unit, index) => {
        const offset = unit.width / 2 + 0.38;
        const wingLeft = featured.length > 1 ? index === 0 : -left <= right;
        const x = wingLeft ? left - offset : right + offset;
        const z = unit === organ ? -1.15 : unit.family === 'choir' ? -0.32 : 0.23;
        placements.set(unit.id, { x, y: 0, z });
      });
    }
    for (const unit of alcoves) {
      if (unit.family === 'choir') continue;
      const side = Math.sign(placements.get(unit.id).x);
      this.allInstruments[unit.family].group.rotation.y = -side * 0.235;
    }
    this._constrainPlacementsToStage(units, placements);

    const cameraTargets = new Map();
    const layoutBounds = new THREE.Box3();

    // 1. Pass 1: Compute candidate target positions and identify which instruments sit on the drum riser platform.
    // Constrain instruments on the tarima strictly within its original fixed bounds ("que no salgan").
    const riserPercussion = ['drums', 'timbales', 'congas', 'cabasa', 'tambourine', 'jingleBells', 'maracas', 'guiro', 'whistle', 'triangle', 'clap'];
    const riserMargin = 0.12; // Safety margin from the deck edges so feet/stands sit solidly inside
    const riserMinX = -2.40;
    const riserMaxX = 2.40;
    const riserMinZ = -2.35;
    const riserMaxZ = 1.45;
    const riserInstruments = new Set();
    const computedTargets = new Map();

    units.forEach((unit) => {
      const placement = placements.get(unit.id);
      if (!placement) return;

      const isKeyboardStack = (unit.family === 'piano' || unit.family === 'synth') && unit.keys.length > 1;
      const primaryKey = unit.keys[0];

      unit.keys.forEach((key) => {
        const instrument = this.allInstruments[key];
        const home = this.instrumentHomeTransforms.get(key);
        const family = this._getInstrumentFamily(key);
        const isRiserPercussion = riserPercussion.includes(family);
        const onRiserByCoords = !centerStage && placement.z >= riserMinZ && placement.z <= 1.35 && placement.x >= -2.30 && placement.x <= 2.30;
        const isRiserInstrument = isRiserPercussion || onRiserByCoords;
        const riserElevation = onRiserByCoords ? 0.20 : this.getStageFloorElevation(placement.x, placement.z);
        const baseY = placement.y !== undefined
          ? placement.y
          : (home.y + riserElevation);
        const targetPos = new THREE.Vector3(placement.x, baseY, placement.z);

        if (isRiserInstrument) {
          riserInstruments.add(key);

          // For keyboard stacks, use the primary instrument (with stand) to compute the safe bounds
          const measureInst = isKeyboardStack ? this.allInstruments[primaryKey] : instrument;
          measureInst.group.updateWorldMatrix(true, true);
          const box = new THREE.Box3().setFromObject(measureInst.group);
          const size = box.getSize(new THREE.Vector3());
          const halfWidth = Math.max(0.20, size.x * 0.5);
          const halfDepth = Math.max(0.20, size.z * 0.5);

          const minSafeX = riserMinX + riserMargin + halfWidth;
          const maxSafeX = riserMaxX - riserMargin - halfWidth;
          const minSafeZ = riserMinZ + riserMargin + halfDepth;
          const maxSafeZ = riserMaxZ - riserMargin - halfDepth;

          if (minSafeX <= maxSafeX) {
            targetPos.x = THREE.MathUtils.clamp(targetPos.x, minSafeX, maxSafeX);
          }
          if (minSafeZ <= maxSafeZ) {
            targetPos.z = THREE.MathUtils.clamp(targetPos.z, minSafeZ, maxSafeZ);
          }
        }

        computedTargets.set(key, targetPos);
      });
    });

    // Tarima maintains its original fixed dimensions (never grows)
    if (this.stage && typeof this.stage.updateRiserBounds === 'function') {
      this.stage.updateRiserBounds(riserMinX, riserMaxX, riserMinZ, riserMaxZ);
    }

    // 2. Pass 2: Finalize positions, prevent floor instruments from intersecting the riser,
    // and update cameras and animations.
    units.forEach((unit) => {
      const placement = placements.get(unit.id);
      if (!placement) return;

      const isKeyboardStack = (unit.family === 'piano' || unit.family === 'synth') && unit.keys.length > 1;
      const primaryKey = unit.keys[0];
      const primaryInstrument = this.allInstruments[primaryKey];

      // For keyboard stacks sharing a stand, compute the floor clearance ONCE based on the primary stand
      let stackTargetPosition = null;
      if (isKeyboardStack && primaryInstrument) {
        stackTargetPosition = computedTargets.get(primaryKey)?.clone() || new THREE.Vector3(placement.x, 0, placement.z);
        if (!riserInstruments.has(primaryKey) && !centerStage) {
          primaryInstrument.group.updateWorldMatrix(true, true);
          const box = new THREE.Box3().setFromObject(primaryInstrument.group);
          const size = box.getSize(new THREE.Vector3());
          const halfWidth = Math.max(0.20, size.x * 0.5);
          const halfDepth = Math.max(0.20, size.z * 0.5);

          if (stackTargetPosition.z > riserMaxZ) {
            stackTargetPosition.z = Math.max(stackTargetPosition.z, riserMaxZ + halfDepth + 0.12);
          } else if (stackTargetPosition.z < riserMinZ) {
            stackTargetPosition.z = Math.min(stackTargetPosition.z, riserMinZ - halfDepth - 0.12);
          } else {
            if (stackTargetPosition.x < 0) {
              stackTargetPosition.x = Math.min(stackTargetPosition.x, riserMinX - halfWidth - 0.20);
            } else {
              stackTargetPosition.x = Math.max(stackTargetPosition.x, riserMaxX + halfWidth + 0.20);
            }
          }
        }
      }

      unit.keys.forEach((key) => {
        const instrument = this.allInstruments[key];
        const targetPosition = isKeyboardStack
          ? stackTargetPosition.clone()
          : (computedTargets.get(key) || new THREE.Vector3(placement.x, 0, placement.z));

        // For instruments on the floor, ensure they maintain clean clearance without being thrown sideways
        if (!isKeyboardStack && !riserInstruments.has(key)) {
          if (!centerStage) {
            instrument.group.updateWorldMatrix(true, true);
            const box = new THREE.Box3().setFromObject(instrument.group);
            const size = box.getSize(new THREE.Vector3());
            const halfWidth = Math.max(0.20, size.x * 0.5);
            const halfDepth = Math.max(0.20, size.z * 0.5);

            // If the instrument is in front of the tarima (front area of the stage):
            // Maintain clean forward clearance in Z so rear feet don't clip the front edge of the tarima (Z = 1.45).
            // Do NOT push it sideways to X = +/- 3.5! Keep it covering the central stage area!
            if (targetPosition.z > riserMaxZ) {
              targetPosition.z = Math.max(targetPosition.z, riserMaxZ + halfDepth + 0.12);
            } else if (targetPosition.z < riserMinZ) {
              // If the instrument is behind the tarima:
              // Maintain clean rear clearance behind the rear edge of the tarima without displacing laterally.
              targetPosition.z = Math.min(targetPosition.z, riserMinZ - halfDepth - 0.12);
            } else {
              // If the instrument is beside the tarima:
              // Maintain clean lateral clearance outside the side edges of the tarima.
              if (targetPosition.x < 0) {
                targetPosition.x = Math.min(targetPosition.x, riserMinX - halfWidth - 0.20);
              } else {
                targetPosition.x = Math.max(targetPosition.x, riserMaxX + halfWidth + 0.20);
              }
            }
          }
        }

        // For keyboard stacks, synchronize rotation with primary instrument
        if (isKeyboardStack && primaryInstrument) {
          instrument.group.rotation.y = primaryInstrument.group.rotation.y;
        }

        const currentFloorElevation = riserInstruments.has(key)
          ? 0.20
          : this.getStageFloorElevation(targetPosition.x, targetPosition.z);
        if (typeof instrument.setFloorElevation === 'function') {
          instrument.setFloorElevation(currentFloorElevation);
        }

        instrument.group.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(instrument.group);
        instrument.expandLayoutBounds?.(box);
        const size = box.getSize(new THREE.Vector3());
        const centerOffset = box.getCenter(new THREE.Vector3()).sub(instrument.group.position);
        const finalCenter = targetPosition.clone().add(centerOffset);
        cameraTargets.set(key, finalCenter);
        layoutBounds.expandByPoint(finalCenter.clone().sub(size.clone().multiplyScalar(0.5)));
        layoutBounds.expandByPoint(finalCenter.clone().add(size.clone().multiplyScalar(0.5)));

        if (this.cameraController) {
          this.cameraController.updateInstrumentPreset(key, finalCenter, size, instrument.group, targetPosition);
        }

        gsap.killTweensOf(instrument.group.position);
        // Never slide a full ensemble or a pipe case through the band.
        if (animate && !soloRow && !featured.includes(unit)) {
          gsap.to(instrument.group.position, {
            x: targetPosition.x,
            y: targetPosition.y,
            z: targetPosition.z,
            duration: 0.72,
            ease: 'power2.inOut'
          });
        } else {
          instrument.group.position.copy(targetPosition);
        }
      });
    });

    if (this.cameraController && !layoutBounds.isEmpty()) {
      this.cameraController.updateOverviewPreset(layoutBounds, activeKeys);
    }
    if (this.stage && typeof this.stage.updateInstrumentLayout === 'function') {
      this.stage.updateInstrumentLayout(cameraTargets);
    }
  }

  _setupGlobalLighting() {
    // Neutral fill keeps dark instruments readable without extra light passes.
    const ambientLight = new THREE.AmbientLight(0xb9c4d4, 0.65);
    this.scene.add(ambientLight);

    // Soft sky light and warm floor bounce also illuminate unlit surfaces.
    const hemiLight = new THREE.HemisphereLight(0xdbe9ff, 0x716254, 1.1);
    this.scene.add(hemiLight);

    // Front stage wash light
    const frontWash = new THREE.DirectionalLight(0xc6d7ff, 1.45);
    this.frontWash = frontWash;
    frontWash.position.set(0, 8, 12);
    frontWash.castShadow = true;
    frontWash.shadow.mapSize.width = this.isMobilePerformanceMode ? 1024 : 2048;
    frontWash.shadow.mapSize.height = this.isMobilePerformanceMode ? 1024 : 2048;
    frontWash.shadow.camera.left = -9;
    frontWash.shadow.camera.right = 9;
    frontWash.shadow.camera.top = 8;
    frontWash.shadow.camera.bottom = -8;
    frontWash.shadow.camera.near = 1;
    frontWash.shadow.camera.far = 40;
    frontWash.shadow.camera.updateProjectionMatrix();
    frontWash.shadow.bias = -0.0003;
    frontWash.shadow.normalBias = 0.02;
    this.scene.add(frontWash);

    // A subtle centered fill maintains readability on the front deck and monitor faces
    // without washing out the floor contact and cast shadows.
    const frontFill = new THREE.DirectionalLight(0xe4eaff, 0.22);
    frontFill.name = 'stage_front_fill';
    frontFill.position.set(0, 4.5, 8);
    frontFill.target.position.set(0, 0, 3.35);
    frontFill.castShadow = false;
    this.scene.add(frontFill, frontFill.target);

    if (this.isMobilePerformanceMode) {
      frontWash.color.setHex(0xffe8d5);
      frontWash.intensity = 2.2;
      const rimLight = new THREE.DirectionalLight(0x94baff, 1.0);
      this.rimLight = rimLight;
      this.rimLightBaseColor = rimLight.color.clone();
      this.rimLightBaseIntensity = rimLight.intensity;
      rimLight.position.set(0, 5, -4);
      this.scene.add(rimLight);
    }
    this.frontWashBaseColor = frontWash.color.clone();
    this.frontWashBaseIntensity = frontWash.intensity;
  }

  // Dynamically show or hide 3D instruments based on MIDI song assignment
  setVisibleInstruments(activeInstrumentNames) {
    this._wakeStage();
    const activeSet = new Set(activeInstrumentNames);
    this.visibleInstrumentNames = activeSet;

    this._applyInstrumentVisibility();

    // Cowbell visibility on drum kit: only shown if activeSet contains 'cowbell'
    this.updateCowbellVisibility(activeSet.has('cowbell'));

    // Update Camera Controller with current visible instruments
    if (this.cameraController) {
      this.cameraController.setActiveInstruments(activeSet);
    }

    // Update Stage spotlights
    if (this.stage && typeof this.stage.updateSpotlightsForActiveInstruments === 'function') {
      this.stage.updateSpotlightsForActiveInstruments(activeSet, Object.keys(this.allInstruments));
    }
  }

  updateCowbellVisibility(visible) {
    const drums = this.allInstruments['drums'];
    if (drums && typeof drums.setCowbellVisible === 'function') {
      drums.setCowbellVisible(visible);
    }
  }

  _applyInstrumentVisibility() {
    const activeSet = this.visibleInstrumentNames || new Set();
    const presetName = this.cameraController?.currentPreset || 'overview';
    const widePresets = new Set(['overview', 'conductor', 'stage_wing_left', 'stage_wing_right']);
    let focusedInstrument = null;

    if (!widePresets.has(presetName)) {
      // Match longer instance IDs first, e.g. guitar_2 before guitar, then
      // accept its derived views such as guitar_2_closeup.
      focusedInstrument = Object.keys(this.allInstruments)
        .sort((a, b) => b.length - a.length)
        .find(key => presetName === key || presetName.startsWith(`${key}_`)) || null;
    }

    for (const [key, detail] of this.instrumentDetails) {
      detail.setVisible(activeSet.has(key) || key === focusedInstrument);
    }
  }

  // Handle Note-On for 3D Instruments (supporting duplicate instances)
  handleNotePrepare(instrument, midiPitch, noteName, velocity = 0.8, duration = 0.5, instanceId = null, eventTime = null, trackIndex = null) {
    const targetKey = (instanceId && this.allInstruments[instanceId]) ? instanceId : instrument;
    const instObj = this.allInstruments[targetKey];

    if (instObj && typeof instObj.onNotePrepare === 'function') {
      instObj.onNotePrepare(midiPitch, velocity, duration, eventTime, trackIndex);
    }
  }

  // Handle Note-On for 3D Instruments (supporting duplicate instances)
  handleNoteOn(instrument, midiPitch, noteName, velocity = 0.8, duration = 0.5, instanceId = null, eventTime = null, trackIndex = null) {
    this._wakeStage();
    const targetKey = (instanceId && this.allInstruments[instanceId]) ? instanceId : instrument;
    const instObj = this.allInstruments[targetKey];

    if (instObj && typeof instObj.onNoteOn === 'function') {
      instObj.onNoteOn(midiPitch, velocity, eventTime, trackIndex, duration);
    }

    const baseInst = instrument.split('_')[0];
    const spotMap = {
      piano: 'piano',
      choir: 'accordion',
      strings: 'violin',
      brass: 'trumpet',
      oboe: 'flute',
      englishHorn: 'flute',
      bassoon: 'flute',
      piccolo: 'flute',
      panFlute: 'flute',
      hammond: 'piano',
      pipeOrgan: 'piano',
      drums: 'drum',
      guitar: 'guitar',
      acousticGuitar: 'guitar',
      bass: 'bass',
      doubleBass: 'bass',
      trumpet: 'trumpet',
      trombone: 'trumpet',
      tuba: 'trumpet',
      frenchHorn: 'trumpet',
      clarinet: 'flute',
      violin: 'violin',
      viola: 'violin',
      cello: 'cello',
      flute: 'flute',
      xylophone: 'drum',
      vibraphone: 'drum',
      tubularBells: 'drum',
      synth: 'piano',
      cabasa: 'drum',
      tambourine: 'drum',
      jingleBells: 'drum',
      maracas: 'drum',
      guiro: 'drum',
      whistle: 'drum',
      triangle: 'drum',
      congas: 'drum',
      bongoCongas: 'drum',
      timbales: 'drum',
      harp: 'harp',
      harmonica: 'harmonica',
      accordion: 'accordion',
      banjo: 'guitar',
      timpani: 'drum',
      recorder: 'flute',
      clap: 'drum'
    };
    const spotName = SAXES.includes(baseInst) ? 'trumpet' : SOLO_CATALOG[baseInst]?.spot || spotMap[baseInst] || 'piano';
    this.stage.pulseInstrumentSpotlight(spotName, velocity, duration);
  }

  resetInstrumentAnimations() {
    // Winds and percussion reset the entire model in one forced release.
    // Only polyphonic models keep separate state for individual pitches.
    for (const instrument of Object.values(this.allInstruments)) {
      if (instrument.reset) {
        instrument.reset();
      } else if (instrument.activeNotes instanceof Map) {
        for (const pitch of instrument.activeNotes.keys()) instrument.onNoteOff(pitch, true);
      } else {
        instrument.onNoteOff?.(0, true);
      }
    }
  }

  // Handle Note-Off for 3D Instruments (supporting duplicate instances)
  handleNoteOff(instrument, midiPitch, noteName, force = false, instanceId = null, trackIndex = null) {
    this._wakeStage();
    const targetKey = (instanceId && this.allInstruments[instanceId]) ? instanceId : instrument;
    const instObj = this.allInstruments[targetKey];

    if (instObj && typeof instObj.onNoteOff === 'function') {
      instObj.onNoteOff(midiPitch, force, trackIndex);
    }
  }

  // Handle MIDI Control Change (e.g. CC64 sustain pedal, CC67 soft pedal)
  handleControlChange(channel, controller, value, instrument = 'piano') {
    const targetKey = this.allInstruments[instrument] ? instrument : 'piano';
    const instObj = this.allInstruments[targetKey];
    if (instObj && typeof instObj.onControlChange === 'function') {
      instObj.onControlChange(controller, value);
    }
  }

  _resizeBuffer(width, height) {
    if (!width || !height) return;
    // A DPR cap alone still renders millions of pixels on a large display.
    const budget = this.quality === 'low' ? 1280 * 720 : Infinity;
    const ratio = Math.min(window.devicePixelRatio || 1, this.pixelRatioLimit, Math.sqrt(budget / (width * height)));
    if (width === this._bufferWidth && height === this._bufferHeight && ratio === this.renderer.getPixelRatio()) return;
    this._bufferWidth = width;
    this._bufferHeight = height;
    this.renderer.setDrawingBufferSize(width, height, ratio);
  }

  _onResize() {
    // innerWidth can include the previous landscape canvas overflow on mobile.
    // CSS owns the canvas layout; only resize its drawing buffer here.
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.cameraController) {
      this.cameraController.setViewportAspect(this.camera.aspect);
    }

    this._resizeBuffer(width, height);
    this._wakeStage();
  }

  _animate(timestamp = performance.now()) {
    requestAnimationFrame(this._renderFrame);
    if (this._instrumentLayoutSignature === null && timestamp < this._showEmptyStageAt) return;

    const transport = window.app?.midiPlayer;
    if (transport?.isPlaying || this.cameraController.isTransitioning || (this._needsEffectWarmup && this.instrumentDetails.size)) {
      this._activeUntil = timestamp + 2000;
    }
    const idle = timestamp > this._activeUntil && !this.cameraController.autoRotate &&
      !this.cameraController.directorMode && !(this.stage.lightShowEnabled && this.stage.effectsEnabled);
    const interval = idle ? (this.quality === 'low' ? 250 : 50) : this.minimumRenderInterval;

    const elapsed = timestamp - this.lastRenderTimestamp;
    if (elapsed < interval - 0.5) return;
    // Preserve fractional frame time on high-refresh displays, but never
    // accumulate a backlog when the GPU is slow or the tab has been hidden.
    this.lastRenderTimestamp = interval && elapsed < 2 * interval - 0.5
      ? this.lastRenderTimestamp + interval : timestamp;

    this.clock.update(timestamp);
    const delta = Math.min(this.clock.getDelta(), 0.05);

    // Get real-time audio visualizer spectrum
    const visData = this.soundEngine ? this.soundEngine.getVisualizerData() : null;

    // Update 3D components
    this.cameraController.update(delta);
    this.stage.update(delta, visData, transport);
    if (this.isMobilePerformanceMode) {
      // Animate the two existing washes, including low quality without cones.
      // Keep the neutral fill unchanged so the instruments remain readable.
      const energy = this.stage.lightShowEnabled ? Math.sqrt(this.stage.musicEnergy) : 0;
      const pulse = this.stage.showPulse;
      this.frontWash.color.copy(this.frontWashBaseColor).lerp(this.stage.showColor, energy * 0.8);
      this.frontWash.intensity = this.frontWashBaseIntensity * (1 + energy * (0.35 + pulse * 0.75));
      this.rimLight.color.copy(this.rimLightBaseColor).lerp(this.stage.showAccent, energy * 0.95);
      this.rimLight.intensity = this.rimLightBaseIntensity * (1 + energy * (0.9 + pulse * 1.1));
    }

    // Update only visible instruments for peak performance
    for (const key in this.allInstruments) {
      const instObj = this.allInstruments[key];
      if (instObj && instObj.group?.visible && typeof instObj.update === 'function') {
        if (key === 'choir') instObj.update(delta, transport?.karaokeFrame);
        else if (key === 'vibraphone' || woodwindFamily(key) === 'panFlute') instObj.update(delta, transport);
        else instObj.update(delta);
      }
    }

    if (this._needsEffectWarmup && this.instrumentDetails.size) {
      this._needsEffectWarmup = false;
      this._renderFirstFrame();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _renderFirstFrame() {
    // Three defers shader reflection and shadow programs to the first draw.
    // Include one example of each dormant effect outside the camera and all
    // shadow frusta for this frame only. No second scene pass is needed.
    const effects = new THREE.Group();
    effects.position.y = -1000;
    const seen = new Set();
    const keyRows = [];
    const meshes = [];
    const collect = (object, hidden = false) => {
      hidden ||= !object.visible;
      if ((hidden || object.isInstancedMesh) && object.isMesh) {
        const mat = Array.isArray(object.material) ? object.material[0] : object.material;
        const key = [mat.type, mat.side, mat.transparent, mat.toneMapped, mat.vertexColors,
          !!mat.map, !!mat.clearcoat, object.isInstancedMesh, Array.isArray(object.material),
          mat.customProgramCacheKey(), object.castShadow].join('/');
        if (!mat.transmission && !seen.has(key)) {
          seen.add(key);
          const sample = object.clone(false);
          sample.visible = true;
          sample.frustumCulled = false;
          (sample.isInstancedMesh ? keyRows : meshes).push(sample);
        }
      }
      for (const child of object.children) collect(child, hidden);
    };
    for (const instrument of Object.values(this.allInstruments)) {
      if (!instrument.group.visible && instrument.updateDetail) {
        instrument.group.updateWorldMatrix(true, true);
        instrument.updateDetail(this.camera, this.container.clientHeight, false);
      }
      collect(instrument.group);
    }
    const fixture = this.stage.spotlights[0];
    if (this.stage.effectsEnabled) collect(fixture.beam, true);
    collect(fixture.lens, true);
    // Three shares one depth material. Exercise both transitions between
    // resting key instances and the regular casters on stage (including the
    // double-sided monitor cabinets at the start of each shadow pass).
    if (keyRows.length) effects.add(keyRows.pop());
    effects.add(...meshes, ...keyRows);
    // Submit the variants together so the GPU can compile them in parallel.
    this.renderer.compile(effects, this.camera, this.scene);
    this.scene.add(effects);
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.scene.remove(effects);
      for (const sample of effects.children) {
        // Only instance buffers belong to the samples. Geometry and materials
        // are shared with the live instruments.
        if (sample.isInstancedMesh) sample.dispose();
      }
    }
  }

  _updateInstrumentDetail() {
    const now = performance.now();
    if (now < this._nextDetailUpdate) return;
    this._nextDetailUpdate = now + 200;
    const preset = this.cameraController.currentPreset;
    const height = Math.min(this.container.clientHeight, this.renderer.domElement.height);
    for (const [key, detail] of this.instrumentDetails) {
      if (!detail.group.visible) continue;
      const focused = preset === key || preset?.startsWith(`${key}_`);
      detail.update(this.camera, height, focused);
      this.allInstruments[key].updateDetail?.(this.camera, height, focused);
    }
  }
}
