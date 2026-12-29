import { woodwindFamily } from '../audio/WoodwindParts.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';

/**
 * CameraController provides buttery smooth OrbitControls, cinematic camera presets,
 * click-to-focus raycasting, auto-rotation, and WASD free fly navigation.
 */
export class CameraController {
  constructor(camera, domElement, scene) {
    this.camera = camera;
    this.domElement = domElement;
    this.scene = scene;
    this.baseVerticalFov = 48;
    this.viewportAspect = this.camera.aspect;
    this.onPresetChange = null;

    this.controls = new OrbitControls(this.camera, this.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxDistance = 25;
    this.controls.minDistance = 0.25;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02; // Don't clip below stage floor
    this.controls.target.set(0, 1.5, 0);

    // Camera Presets (Including dynamic MIDIJam cinematography angles for all 10 instruments)
    this.presets = {
      overview: { pos: new THREE.Vector3(0, 4.8, 11.0), target: new THREE.Vector3(0, 1.5, 0) },
      piano: { pos: new THREE.Vector3(-3.00, 1.76, 1.51), target: new THREE.Vector3(-3.54, 0.96, 0.38) },
      piano_topdown: { pos: new THREE.Vector3(-3.37, 2.33, 0.74), target: new THREE.Vector3(-3.54, 0.96, 0.38) },
      piano_closeup: { pos: new THREE.Vector3(-3.23, 1.33, 1.04), target: new THREE.Vector3(-3.54, 0.96, 0.38) },
      piano_sweep: { pos: new THREE.Vector3(-2.11, 1.43, 0.81), target: new THREE.Vector3(-3.71, 0.96, 0.46) },
      drums: { pos: new THREE.Vector3(0.00, 2.30, 4.05), target: new THREE.Vector3(0.00, 0.95, 0.20) },
      drums_overhead: { pos: new THREE.Vector3(0.00, 3.40, 1.35), target: new THREE.Vector3(0.00, 0.85, 0.20) },
      drums_side: { pos: new THREE.Vector3(-2.45, 1.65, 2.15), target: new THREE.Vector3(0.00, 0.95, 0.20) },
      guitar: { pos: new THREE.Vector3(2.85, 1.45, 3.85), target: new THREE.Vector3(2.80, 1.25, 0.95) },
      guitar_neck: { pos: new THREE.Vector3(3.10, 1.45, 2.45), target: new THREE.Vector3(2.95, 1.30, 0.95) },
      guitar_closeup: { pos: new THREE.Vector3(2.45, 1.35, 2.45), target: new THREE.Vector3(2.55, 1.20, 0.95) },
      acousticGuitar: { pos: new THREE.Vector3(1.25, 1.45, 3.90), target: new THREE.Vector3(1.20, 1.25, 1.42) },
      acousticGuitar_neck: { pos: new THREE.Vector3(1.50, 1.45, 2.85), target: new THREE.Vector3(1.35, 1.30, 1.42) },
      acousticGuitar_closeup: { pos: new THREE.Vector3(0.95, 1.35, 2.85), target: new THREE.Vector3(1.05, 1.20, 1.42) },
      acousticGuitar_2: { pos: new THREE.Vector3(1.48, 1.40, 3.65), target: new THREE.Vector3(1.42, 1.18, 1.20) },
      acousticGuitar_3: { pos: new THREE.Vector3(1.70, 1.35, 3.40), target: new THREE.Vector3(1.65, 1.10, 0.95) },
      acousticGuitar_4: { pos: new THREE.Vector3(1.92, 1.30, 3.15), target: new THREE.Vector3(1.88, 1.05, 0.70) },
      banjo: { pos: new THREE.Vector3(2.10, 1.45, 3.85), target: new THREE.Vector3(2.05, 1.15, 1.25) },
      banjo_neck: { pos: new THREE.Vector3(2.35, 1.45, 2.75), target: new THREE.Vector3(2.15, 1.25, 1.25) },
      banjo_closeup: { pos: new THREE.Vector3(1.75, 1.30, 2.65), target: new THREE.Vector3(1.95, 1.15, 1.25) },
      bass: { pos: new THREE.Vector3(-2.00, 1.35, 2.75), target: new THREE.Vector3(-2.00, 1.25, -0.10) },
      bass_closeup: { pos: new THREE.Vector3(-2.15, 1.25, 1.45), target: new THREE.Vector3(-2.05, 1.15, -0.10) },
      doubleBass: { pos: new THREE.Vector3(-2.85, 1.45, 3.15), target: new THREE.Vector3(-2.85, 1.20, -0.70) },
      doubleBass_closeup: { pos: new THREE.Vector3(-2.70, 1.30, 1.15), target: new THREE.Vector3(-2.85, 1.15, -0.70) },
      doubleBass_2: { pos: new THREE.Vector3(-3.10, 1.45, 2.85), target: new THREE.Vector3(-3.10, 1.20, -0.35) },
      trumpet: { pos: new THREE.Vector3(4.10, 1.52, 1.55), target: new THREE.Vector3(4.45, 1.45, 0.40) },
      trumpet_closeup: { pos: new THREE.Vector3(3.95, 1.48, 1.25), target: new THREE.Vector3(4.40, 1.45, 0.40) },
      trombone: { pos: new THREE.Vector3(4.20, 1.55, 2.25), target: new THREE.Vector3(4.55, 1.40, 1.05) },
      trombone_closeup: { pos: new THREE.Vector3(4.10, 1.50, 1.85), target: new THREE.Vector3(4.50, 1.40, 0.95) },
      tuba: { pos: new THREE.Vector3(4.30, 1.45, 2.80), target: new THREE.Vector3(4.55, 1.15, 0.45) },
      tuba_closeup: { pos: new THREE.Vector3(4.25, 1.45, 1.35), target: new THREE.Vector3(4.55, 1.30, 0.45) },
      frenchHorn: { pos: new THREE.Vector3(4.35, 1.51, 2.45), target: new THREE.Vector3(4.16, 1.29, 1.22) },
      frenchHorn_closeup: { pos: new THREE.Vector3(4.30, 1.45, 2.05), target: new THREE.Vector3(4.16, 1.29, 1.22) },
      sax: { pos: new THREE.Vector3(3.00, 1.40, 2.94), target: new THREE.Vector3(3.34, 1.20, 1.85) },
      sax_closeup: { pos: new THREE.Vector3(3.10, 1.33, 2.64), target: new THREE.Vector3(3.35, 1.19, 1.84) },
      clarinet: { pos: new THREE.Vector3(3.55, 1.47, 3.19), target: new THREE.Vector3(2.35, 1.30, 2.20) },
      clarinet_closeup: { pos: new THREE.Vector3(3.18, 1.41, 2.85), target: new THREE.Vector3(2.38, 1.31, 2.22) },
      violin: { pos: new THREE.Vector3(-4.12, 1.45, 0.05), target: new THREE.Vector3(-4.15, 1.38, -1.80) },
      violin_closeup: { pos: new THREE.Vector3(-4.15, 1.40, -0.55), target: new THREE.Vector3(-4.15, 1.38, -1.80) },
      cello: { pos: new THREE.Vector3(-3.10, 1.45, 1.15), target: new THREE.Vector3(-3.30, 1.25, -1.20) },
      cello_closeup: { pos: new THREE.Vector3(-3.15, 1.35, 0.30), target: new THREE.Vector3(-3.30, 1.25, -1.20) },
      flute: { pos: new THREE.Vector3(1.60, 1.52, 3.05), target: new THREE.Vector3(1.60, 1.46, 1.80) },
      flute_closeup: { pos: new THREE.Vector3(1.60, 1.50, 2.65), target: new THREE.Vector3(1.60, 1.46, 1.80) },
      recorder: { pos: new THREE.Vector3(1.95, 0.83, 4.18), target: new THREE.Vector3(1.60, 0.76, 1.80) },
      recorder_closeup: { pos: new THREE.Vector3(1.68, 1.33, 2.26), target: new THREE.Vector3(1.60, 1.34, 1.80) },
      xylophone: { pos: new THREE.Vector3(-3.00, 1.58, 2.10), target: new THREE.Vector3(-3.54, 0.76, 0.38) },
      xylophone_topdown: { pos: new THREE.Vector3(-3.37, 2.25, 0.70), target: new THREE.Vector3(-3.54, 0.76, 0.38) },
      xylophone_closeup: { pos: new THREE.Vector3(-3.23, 1.10, 1.15), target: new THREE.Vector3(-3.54, 0.76, 0.38) },
      cabasa: { pos: new THREE.Vector3(-1.35, 1.25, 1.55), target: new THREE.Vector3(-1.35, 1.05, 0.65) },
      cabasa_closeup: { pos: new THREE.Vector3(-1.35, 1.15, 1.15), target: new THREE.Vector3(-1.35, 1.05, 0.65) },
      tambourine: { pos: new THREE.Vector3(-2.15, 1.35, 0.75), target: new THREE.Vector3(-1.65, 1.15, 0.15) },
      tambourine_closeup: { pos: new THREE.Vector3(-2.00, 1.25, 0.50), target: new THREE.Vector3(-1.65, 1.15, 0.15) },
      jingleBells: { pos: new THREE.Vector3(-1.91, 1.72, 1.67), target: new THREE.Vector3(-1.75, 1.56, 0.82) },
      jingleBells_closeup: { pos: new THREE.Vector3(-1.86, 1.64, 1.34), target: new THREE.Vector3(-1.75, 1.58, 0.82) },
      triangle: { pos: new THREE.Vector3(-1.28, 1.45, 1.85), target: new THREE.Vector3(-1.28, 1.28, 1.05) },
      triangle_closeup: { pos: new THREE.Vector3(-1.28, 1.36, 1.50), target: new THREE.Vector3(-1.28, 1.28, 1.05) },
      maracas: { pos: new THREE.Vector3(1.35, 1.25, 1.55), target: new THREE.Vector3(1.35, 1.05, 0.65) },
      maracas_closeup: { pos: new THREE.Vector3(1.35, 1.15, 1.15), target: new THREE.Vector3(1.35, 1.05, 0.65) },
      guiro: { pos: new THREE.Vector3(2.15, 1.35, 0.75), target: new THREE.Vector3(1.65, 1.12, 0.15) },
      guiro_closeup: { pos: new THREE.Vector3(2.00, 1.25, 0.50), target: new THREE.Vector3(1.65, 1.12, 0.15) },
      whistle: { pos: new THREE.Vector3(1.28, 1.45, 1.85), target: new THREE.Vector3(1.28, 1.28, 1.05) },
      whistle_closeup: { pos: new THREE.Vector3(1.28, 1.36, 1.50), target: new THREE.Vector3(1.28, 1.28, 1.05) },
      clap: { pos: new THREE.Vector3(0.00, 1.38, 2.15), target: new THREE.Vector3(0.00, 1.20, 1.28) },
      clap_closeup: { pos: new THREE.Vector3(0.00, 1.30, 1.70), target: new THREE.Vector3(0.00, 1.20, 1.28) },
      congas: { pos: new THREE.Vector3(1.65, 1.65, 0.25), target: new THREE.Vector3(1.65, 1.25, -1.15) },
      congas_closeup: { pos: new THREE.Vector3(1.65, 1.55, -0.15), target: new THREE.Vector3(1.65, 1.30, -1.15) },
      timbales: { pos: new THREE.Vector3(-1.65, 1.65, 0.25), target: new THREE.Vector3(-1.65, 1.25, -1.15) },
      timbales_closeup: { pos: new THREE.Vector3(-1.65, 1.55, -0.15), target: new THREE.Vector3(-1.65, 1.30, -1.15) },
      timpani: { pos: new THREE.Vector3(0.00, 2.25, 3.20), target: new THREE.Vector3(0.00, 1.00, -0.05) },
      timpani_topdown: { pos: new THREE.Vector3(0.00, 3.50, 1.10), target: new THREE.Vector3(0.00, 0.95, -0.10) },
      tubularBells: { pos: new THREE.Vector3(0.00, 1.55, -0.15), target: new THREE.Vector3(0.00, 1.15, -2.85) },
      tubularBells_closeup: { pos: new THREE.Vector3(0.00, 2.05, -1.50), target: new THREE.Vector3(0.00, 1.76, -2.85) },
      synth: { pos: new THREE.Vector3(-3.00, 1.75, 3.15), target: new THREE.Vector3(-3.54, 1.00, 2.00) },
      synth_topdown: { pos: new THREE.Vector3(-3.37, 2.40, 2.38), target: new THREE.Vector3(-3.54, 1.00, 2.00) },
      synth_closeup: { pos: new THREE.Vector3(-3.23, 1.35, 2.75), target: new THREE.Vector3(-3.54, 1.00, 2.00) },
      harp: { pos: new THREE.Vector3(-0.90, 1.25, 0.10), target: new THREE.Vector3(-4.20, 0.95, -0.82) },
      harp_closeup: { pos: new THREE.Vector3(-2.00, 1.20, -0.05), target: new THREE.Vector3(-4.20, 0.95, -0.82) },
      accordion: { pos: new THREE.Vector3(-1.70, 1.25, 3.10), target: new THREE.Vector3(-1.75, 1.15, 1.95) },
      accordion_closeup: { pos: new THREE.Vector3(-1.70, 1.18, 2.70), target: new THREE.Vector3(-1.75, 1.15, 1.95) },
      harmonica: { pos: new THREE.Vector3(1.35, 1.38, 2.95), target: new THREE.Vector3(1.15, 1.25, 2.30) },
      harmonica_closeup: { pos: new THREE.Vector3(1.23, 1.33, 2.46), target: new THREE.Vector3(1.15, 1.25, 2.30) },
      stage_wing_left: { pos: new THREE.Vector3(-6.2, 3.4, 6.2), target: new THREE.Vector3(0.6, 1.25, -0.4) },
      stage_wing_right: { pos: new THREE.Vector3(6.2, 3.4, 6.2), target: new THREE.Vector3(-0.6, 1.25, -0.4) },
      conductor: { pos: new THREE.Vector3(0, 1.8, 5.8), target: new THREE.Vector3(0, 1.8, 0) }
    };

    // Resolve shared organ camera links even before the first layout.
    const local = (x, y, z) => new THREE.Vector3(x, y, z);
    this._organPresets(local);
    this._hammondPresets(local);
    this._choirPresets(local);
    this._stringsPresets(local);
    this._brassPresets(local);
    for (const kind of ['oboe', 'englishHorn', 'bassoon', 'piccolo', 'panFlute']) this._windPresets(kind, local);
    this._vibraphonePresets(local);
    this.currentPreset = 'overview';
    this.isTransitioning = false;
    this.autoRotate = false;

    // Intelligent Autonomous Director Mode (Auto Jam Cam)
    this.directorMode = false;
    this.shotTimer = 0;
    this.targetShotDuration = 4.0;
    this.currentDirectorInstrument = null;
    this.activeInstruments = null; // Set of instruments currently in song
    this.recentShots = []; // Queue of recent presets to prevent repetition
    this.consecutiveInstrumentCount = 0;
    this.driftDirection = 1; // Orbit drift direction
    this.shotsSinceEnsemble = 0;

    // Keyboard WASD Fly movement state
    this.keysPressed = {};
    this.enableKeyboardFly = true;

    this._setupRaycasting();
    this._setupKeyboard();
    this.setViewportAspect(this.camera.aspect, { reapplyPreset: false });
  }

  setPreset(name, duration = 1.2) {
    const sourcePreset = this.presets[name];
    if (!sourcePreset) return;
    const preset = this._framePresetForViewport(name, sourcePreset);

    this.currentPreset = name;
    if (this.onPresetChange) this.onPresetChange(name);

    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);

    if (duration <= 0) {
      this.camera.position.copy(preset.pos);
      this.controls.target.copy(preset.target);
      this.camera.lookAt(preset.target);
      this.controls.update();
      this.controls.enabled = true;
      this.isTransitioning = false;
      return;
    }

    this.isTransitioning = true;
    this.controls.enabled = false;

    gsap.to(this.camera.position, {
      x: preset.pos.x,
      y: preset.pos.y,
      z: preset.pos.z,
      duration: duration,
      ease: 'power2.inOut'
    });

    gsap.to(this.controls.target, {
      x: preset.target.x,
      y: preset.target.y,
      z: preset.target.z,
      duration: duration,
      ease: 'power2.inOut',
      onComplete: () => {
        this.controls.enabled = true;
        this.isTransitioning = false;
      }
    });
  }

  setViewportAspect(aspect, { reapplyPreset = true } = {}) {
    this.viewportAspect = Math.max(0.3, Number(aspect) || 1);

    // Portrait screens have a very narrow horizontal field of view. Widening
    // the vertical FOV keeps the stage useful without pushing the camera so
    // far back that every instrument becomes a dot.
    const portraitAmount = THREE.MathUtils.clamp((0.9 - this.viewportAspect) / 0.48, 0, 1);
    this.camera.fov = THREE.MathUtils.lerp(this.baseVerticalFov, 72, portraitAmount);
    this.camera.updateProjectionMatrix();

    if (reapplyPreset && this.currentPreset && this.presets[this.currentPreset]) {
      this.setPreset(this.currentPreset, 0);
    }
  }

  _framePresetForViewport(name, preset) {
    const pos = preset.pos.clone();
    const target = preset.target.clone();
    // The lens sits between the rails. Pulling back would put it inside the case.
    if (name === 'vibraphone_low') return { pos, target };
    const sections = name === 'overview' && this.sectionCount > 1;
    const vibes = name.startsWith('vibraphone') || (name === 'overview' && this.soloVibraphone);
    const wind = woodwindFamily(name === 'overview' ? this.soloWind : name);
    const windRow = name === 'overview' && this.windRow;
    if (windRow || (wind && !name.endsWith('_closeup'))) {
      const [width, height] = windRow || {
        oboe: [0.62, 1.35], englishHorn: [0.66, 1.52], bassoon: [0.78, 2.05],
        piccolo: [1.18, 0.44], flute: [1.38, 0.52], clarinet: [0.78, 1.12], panFlute: [2.24, 1.12]
      }[wind];
      const fov = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const clearHeight = Math.max(0.5, 1 - 265 / this.domElement.clientHeight);
      const distance = Math.max(width / (fov * this.viewportAspect), height / (fov * clearHeight));
      const ray = pos.clone().sub(target);
      if (ray.length() < distance) pos.copy(target).add(ray.setLength(distance));
      return { pos, target };
    }
    if (vibes || name.startsWith('strings') || name.startsWith('brass') ||
        (name === 'overview' && this.soloOrchestra) || sections) {
      const [width, height] = ({
        vibraphone_overhead: [1.87, 1.03], vibraphone_closeup: [0.81, 0.46],
        brass_closeup: [1.13, 0.55], brass_side: [1.86, 0.68], brass_sweep: [1.11, 0.78],
        brass_low: [1.10, 1.47], brass_neck: [0.36, 0.275],
        strings_closeup: [1.72, 0.74], strings_side: [1.91, 0.87],
        strings_low: [1.32, 1.39], strings_neck: [0.42, 0.29]
      })[name] || (vibes ? [2.02, 1.32] : sections ? [4.78 * this.sectionCount + 0.8, 3.5] : [5.32, 3.25]);
      const fov = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const clearHeight = Math.max(0.5, 1 - 258 / this.domElement.clientHeight);
      const distance = Math.max(width / (fov * this.viewportAspect), height / (fov * clearHeight));
      const ray = pos.clone().sub(target);
      if (ray.length() < distance) pos.copy(target).add(ray.setLength(distance));
      return { pos, target };
    }
    const choir = name.startsWith('choir') || (name === 'overview' && this.soloChoir);
    if (choir) {
      const full = name === 'choir' || name === 'overview';
      const frustum = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const clearHeight = Math.max(0.46, 1 - 280 / this.domElement.clientHeight);
      const distance = Math.max((full ? 4.54 : 1.33) / (frustum * this.viewportAspect),
        (full ? 2.9 : 0.57) / (frustum * clearHeight));
      const ray = pos.clone().sub(target);
      if (ray.length() < distance) pos.copy(target).add(ray.setLength(distance));
      return { pos, target };
    }
    const hammond = name.startsWith('hammond') || (name === 'overview' && this.soloHammond);
    if (hammond || name.startsWith('pipeOrgan')) {
      const widths = { hammond_closeup: 1.44, hammond_pedals: 1.32, pipeOrgan: 4.35, pipeOrgan_pedals: 1.8 };
      const width = widths[name] ?? (hammond ? 1.88 : 1.77);
      const frustum = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      let minDistance = width / (frustum * this.viewportAspect);
      if (hammond && this.viewportAspect >= 0.9) {
        const clearHeight = Math.max(0.45, 1 - 290 / this.domElement.clientHeight);
        const height = name === 'hammond_closeup' ? 0.47 : name === 'hammond_pedals' ? 0.68 : 1.43;
        minDistance = Math.max(minDistance, height / (frustum * clearHeight));
      }
      if (name === 'pipeOrgan') {
        // Leave room for the camera toolbar above the finials and the
        // transport below the pedals, including short landscape displays.
        const clearHeight = Math.max(0.48, 1 - 300 / this.domElement.clientHeight);
        minDistance = Math.max(minDistance, 4.32 / (frustum * clearHeight));
        if (this.viewportAspect > 0.9) target.y += 0.4;
      }
      const ray = pos.clone().sub(target);
      if (ray.length() < minDistance) pos.copy(target).add(ray.setLength(minDistance));
      return { pos, target };
    }
    if (this.viewportAspect >= 0.9) return { pos, target };

    const wideShots = new Set(['overview', 'conductor', 'stage_wing_left', 'stage_wing_right']);
    if (wideShots.has(name)) return { pos, target };

    // Instrument presets were authored on a 16:9 canvas. Pull portrait
    // close-ups back along the same sight line so wide keyboards, guitars and
    // drum kits remain fully visible instead of being cropped off-screen.
    const portraitAmount = THREE.MathUtils.clamp((0.9 - this.viewportAspect) / 0.48, 0, 1);
    const distanceScale = THREE.MathUtils.lerp(1, 1.62, portraitAmount);
    const sightLine = pos.clone().sub(target).multiplyScalar(distanceScale);
    pos.copy(target).add(sightLine);
    return { pos, target };
  }

  _vibraphonePresets(local) {
    this.presets.vibraphone = { pos: local(-0.77, 1.54, 1.68), target: local(0, 0.60, 0.025) };
    this.presets.vibraphone_overhead = { pos: local(0, 2.29, 0.48), target: local(0, 0.94, 0.115) };
    this.presets.vibraphone_closeup = { pos: local(0.42, 1.36, 0.59), target: local(0, 0.975, 0.05) };
    this.presets.vibraphone_low = { pos: local(-0.642, 0.903, -0.205), target: local(-0.305, 0.824, -0.114) };
  }

  _windPresets(name, local) {
    const kind = woodwindFamily(name);
    if (kind === 'panFlute') {
      // Leave room for both ends of the rack to slide through the playing position.
      this.presets[name] = { pos: local(0.22, 0.58, 1.44), target: local(0, 0.07, -0.085) };
      this.presets[name + '_closeup'] = { pos: local(-0.12, 0.68, 0.65), target: local(0, 0.30, 0) };
      return;
    }
    const x = kind === 'bassoon' ? 0.065 : 0;
    const y = { oboe: 0.07, englishHorn: 0.07, bassoon: 0.15, piccolo: 0.02 }[kind];
    const distance = { oboe: 1.68, englishHorn: 1.94, bassoon: 2.43, piccolo: 0.94 }[kind];
    this.presets[name] = { pos: local(0.22, y + 0.12, distance), target: local(x, y, 0) };
    this.presets[name + '_closeup'] = {
      pos: local(0.12, 0.16, kind === 'bassoon' ? 0.68 : 0.49),
      target: local(0.012, 0.017, 0.025)
    };
  }

  _brassPresets(local) {
    this.presets.brass = { pos: local(0.07, 1.66, 4.31), target: local(0, 1.30, -0.07) };
    this.presets.brass_closeup = { pos: local(-0.04, 2.26, 0.46), target: local(-0.075, 2.12, -0.46) };
    this.presets.brass_side = { pos: local(-1.26, 1.68, 1.87), target: local(-1.27, 1.47, 0.03) };
    this.presets.brass_sweep = { pos: local(1.22, 1.01, 1.28), target: local(1.15, 0.88, 0.22) };
    this.presets.brass_low = { pos: local(0.12, 1.38, 2.02), target: local(-0.05, 1.09, 0.24) };
    this.presets.brass_neck = { pos: local(-0.85, 2.29, -0.09), target: local(-1.04, 2.1, -0.32) };
  }

  _stringsPresets(local) {
    this.presets.strings = { pos: local(0.05, 1.72, 4.38), target: local(0, 1.326, -0.14) };
    this.presets.strings_closeup = { pos: local(-0.49, 2, 0.87), target: local(0, 1.9, -0.245) };
    this.presets.strings_side = { pos: local(-0.5, 1.41, 1.73), target: local(0, 1.185, 0.43) };
    this.presets.strings_neck = { pos: local(0.13, 1.995, 0.36), target: local(0.39, 1.78, -0.02) };
    this.presets.strings_low = { pos: local(0.79, 1.44, 1.94), target: local(1.36, 1.15, 0.25) };
  }

  _choirPresets(local) {
    this.presets.choir = { pos: local(0.24, 1.68, 4.02), target: local(0, 1.435, 0) };
    this.presets.choir_closeup = { pos: local(0.125, 1.665, 1.54), target: local(-0.159, 1.6, 0.455) };
    this.presets.choir_low = { pos: local(-0.048, 2.12, 0.86), target: local(0.159, 2.04, -0.29) };
  }

  _hammondPresets(local) {
    this.presets.hammond = { pos: local(0.95, 1.37, 2.25), target: local(0, 0.476, 0.14) };
    this.presets.hammond_closeup = { pos: local(0.064, 1.66, 0.85), target: local(0, 0.887, 0.159) };
    this.presets.hammond_pedals = { pos: local(-0.14, 0.604, 1.45), target: local(0, 0.205, 0.395) };
  }

  _organPresets(local) {
    // Look from inside the proscenium when the organ sits on a wing,
    // keeping the front truss uprights out of the line of sight.
    const x = local(0, 0, 0).x;
    const side = Math.abs(x) > 4 ? -Math.sign(x) * 1.68 : 0.98;
    this.presets.pipeOrgan = { pos: local(side, 2.07, 5.56), target: local(0, 1.73, -0.28) };
    this.presets.pipeOrgan_closeup = { pos: local(0.115, 1.49, 1.27), target: local(0, 0.96, 0.18) };
    this.presets.pipeOrgan_pedals = { pos: local(-0.11, 0.73, 1.65), target: local(0, 0.15, 0.405) };
  }

  updateInstrumentPreset(name, target, size = new THREE.Vector3(1, 1, 1), instrumentGroup = null, origin = null) {
    const rotY = instrumentGroup ? instrumentGroup.rotation.y : 0;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);

    const basePos = origin || target;
    const localToWorld = (lx, ly, lz) => new THREE.Vector3(
      basePos.x + (lx * cos + lz * sin),
      basePos.y + ly,
      basePos.z + (-lx * sin + lz * cos)
    );

    if (name === 'vibraphone') {
      this._vibraphonePresets(localToWorld);
      return;
    }
    if (['oboe', 'englishHorn', 'bassoon', 'piccolo', 'panFlute'].includes(woodwindFamily(name))) {
      this._windPresets(name, localToWorld);
      return;
    }
    if (name === 'brass') {
      this._brassPresets(localToWorld);
      return;
    }
    if (name === 'strings') {
      this._stringsPresets(localToWorld);
      return;
    }
    if (name === 'choir') {
      this._choirPresets(localToWorld);
      return;
    }
    if (name === 'hammond') {
      this._hammondPresets(localToWorld);
      return;
    }
    if (name === 'pipeOrgan') {
      this._organPresets(localToWorld);
      return;
    }

    if (name.startsWith('piano')) {
      const isGrand = Boolean(instrumentGroup?.userData?.isGrandPiano);
      if (isGrand) {
        // Concert Grand Piano Presets:
        // Main view: elevated front-centered view framing keyboard, music score, soundboard & propped lid
        this.presets[name] = {
          pos: localToWorld(0.0, 2.20, 1.62),
          target: localToWorld(0.0, 0.92, -0.38)
        };
        // Top-down bird's-eye view looking directly into the open harp, soundboard, and keys
        this.presets[`${name}_topdown`] = {
          pos: localToWorld(0.0, 2.65, 0.65),
          target: localToWorld(0.0, 0.78, -0.45)
        };
        // Close-up: pianist perspective framing both the 88 keys and the full classical sheet music score
        this.presets[`${name}_closeup`] = {
          pos: localToWorld(0.0, 1.35, 1.05),
          target: localToWorld(0.0, 0.88, 0.05)
        };
        // Sweep view: 3/4 concert overview framing the rim, propped-open lid, golden harp, keys & bench
        this.presets[`${name}_sweep`] = {
          pos: localToWorld(1.75, 1.45, 1.75),
          target: localToWorld(-0.15, 0.78, -0.25)
        };
        return;
      }

      const tierMatch = name.match(/piano_(\d+)/);
      const tier = tierMatch ? parseInt(tierMatch[1], 10) : 1;
      const tierConfigs = {
        1: { y: 0.88, z: 0.05 },
        2: { y: 1.15, z: -0.16 },
        3: { y: 1.42, z: -0.37 },
        4: { y: 1.70, z: -0.58 }
      };
      const tCfg = tierConfigs[tier] || tierConfigs[1];

      // Main overhead concert view: straight overhead angled at ~31 deg, perfectly horizontal keyboard
      this.presets[name] = {
        pos: localToWorld(0.045, tCfg.y + 0.80, tCfg.z + 1.25),
        target: localToWorld(0.045, tCfg.y, tCfg.z)
      };

      // Top-down bird's-eye view looking directly down at keys
      this.presets[`${name}_topdown`] = {
        pos: localToWorld(0.045, tCfg.y + 1.42, tCfg.z + 0.40),
        target: localToWorld(0.045, tCfg.y, tCfg.z)
      };

      // Close-up centered on keybed and OLED console
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.045, tCfg.y + 0.38, tCfg.z + 0.75),
        target: localToWorld(0.045, tCfg.y, tCfg.z)
      };

      // 3/4 sweep profile
      this.presets[`${name}_sweep`] = {
        pos: localToWorld(1.15, tCfg.y + 0.45, tCfg.z + 1.00),
        target: localToWorld(-0.15, tCfg.y, tCfg.z)
      };
      return;
    }

    if (name.startsWith('synth')) {
      const tierMatch = name.match(/synth_(\d+)/);
      const tier = tierMatch ? parseInt(tierMatch[1], 10) : 1;
      // In Synth3D, group.position.y is already at ~0.95m; keyboard tiers are y: 0.05, 0.33, etc.
      const tierConfigs = {
        1: { y: 0.05, z: 0.00 },
        2: { y: 0.33, z: -0.16 },
        3: { y: 0.61, z: -0.32 },
        4: { y: 0.89, z: -0.48 }
      };
      const tCfg = tierConfigs[tier] || tierConfigs[1];

      // Main overhead concert view: angled at ~32 deg down, keyboard perfectly centered
      this.presets[name] = {
        pos: localToWorld(0.0, tCfg.y + 0.80, tCfg.z + 1.20),
        target: localToWorld(0.0, tCfg.y, tCfg.z)
      };
      this.presets[`${name}_topdown`] = {
        pos: localToWorld(0.0, tCfg.y + 1.45, tCfg.z + 0.38),
        target: localToWorld(0.0, tCfg.y, tCfg.z)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, tCfg.y + 0.38, tCfg.z + 0.75),
        target: localToWorld(0.0, tCfg.y, tCfg.z)
      };
      return;
    }

    if (name.startsWith('xylophone')) {
      // In Xylophone3D, group.position.y is at ~0.75m; bars are at local y: 0.02
      // Full overhead concert view: frames the entire wooden keyboard from bass to treble with clean margins
      this.presets[name] = {
        pos: localToWorld(0.0, 1.10, 1.75),
        target: localToWorld(0.0, 0.02, 0.05)
      };
      this.presets[`${name}_topdown`] = {
        pos: localToWorld(0.0, 1.60, 0.40),
        target: localToWorld(0.0, 0.02, 0.05)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, 0.65, 1.10),
        target: localToWorld(0.0, 0.02, 0.05)
      };
      return;
    }

    if (name.startsWith('tubularBells')) {
      this.presets[name] = {
        pos: localToWorld(0.0, 1.55, 2.70),
        target: localToWorld(0.0, 1.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, 2.05, 1.35),
        target: localToWorld(0.0, 1.76, 0.0)
      };
      return;
    }

    if (name === 'drums') {
      // Entire drum kit: all 7 cymbals, 4 rack toms, 2 floor toms, snare, 22" bass drum, pedals and stands
      this.presets.drums = {
        pos: new THREE.Vector3(basePos.x, 2.30, basePos.z + 3.85),
        target: new THREE.Vector3(basePos.x, 0.95, basePos.z)
      };
      this.presets.drums_overhead = {
        pos: new THREE.Vector3(basePos.x, 3.40, basePos.z + 1.15),
        target: new THREE.Vector3(basePos.x, 0.85, basePos.z)
      };
      this.presets.drums_side = {
        pos: new THREE.Vector3(basePos.x - 2.45, 1.65, basePos.z + 1.95),
        target: new THREE.Vector3(basePos.x, 0.95, basePos.z)
      };
      return;
    }

    if (name.startsWith('guitar')) {
      // Entire guitar section: headstock, neck, body, pickups, and stand fully framed
      this.presets[name] = {
        pos: localToWorld(0.18, 0.25, 2.65),
        target: localToWorld(0.18, 0.10, 0.0)
      };
      this.presets[`${name}_neck`] = {
        pos: localToWorld(0.48, 0.25, 1.65),
        target: localToWorld(0.35, 0.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.10, 0.18, 1.65),
        target: localToWorld(-0.05, 0.08, 0.0)
      };
      return;
    }

    if (name.startsWith('acousticGuitar')) {
      this.presets[name] = {
        pos: localToWorld(0.15, 0.25, 2.60),
        target: localToWorld(0.15, 0.10, 0.0)
      };
      this.presets[`${name}_neck`] = {
        pos: localToWorld(0.45, 0.25, 1.65),
        target: localToWorld(0.30, 0.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.10, 0.18, 1.65),
        target: localToWorld(-0.05, 0.08, 0.0)
      };
      return;
    }

    if (name.startsWith('banjo')) {
      this.presets[name] = {
        pos: localToWorld(0.16, 0.25, 2.60),
        target: localToWorld(0.16, 0.10, 0.0)
      };
      this.presets[`${name}_neck`] = {
        pos: localToWorld(0.44, 0.25, 1.65),
        target: localToWorld(0.30, 0.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.10, 0.18, 1.60),
        target: localToWorld(-0.05, 0.08, 0.0)
      };
      return;
    }

    if (name.startsWith('bass')) {
      // Entire bass guitar: top peg, headstock, neck, pickups, body, stand fully framed
      this.presets[name] = {
        pos: localToWorld(0.0, 0.35, 2.75),
        target: localToWorld(0.0, 0.25, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.15, 0.20, 1.55),
        target: localToWorld(-0.05, 0.12, 0.0)
      };
      return;
    }

    if (name.startsWith('doubleBass')) {
      // Entire double bass: scroll, neck, body, bridge, and endpin centered with clean margins
      this.presets[name] = {
        pos: localToWorld(0.0, 0.35, 3.75),
        target: localToWorld(0.0, 0.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.15, 0.18, 1.85),
        target: localToWorld(0.0, 0.10, 0.0)
      };
      return;
    }

    if (name.startsWith('trumpet')) {
      // Hero concert framing: gleaming brass bell, pistons, and mouthpipe fill the frame
      this.presets[name] = {
        pos: localToWorld(-0.15, 0.08, 1.15),
        target: localToWorld(0.05, 0.0, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.25, 0.06, 0.85),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      return;
    }

    if (name.startsWith('trombone')) {
      // Complete concert framing: entire bell, slide, tuning crook & counterweight
      this.presets[name] = {
        pos: localToWorld(-0.08, 0.18, 1.50),
        target: localToWorld(-0.08, 0.06, 0.0)
      };
      // Intimate close-up: mouthpiece inserted in leadpipe, inner brace and slide mechanics
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.04, 0.06, 0.55),
        target: localToWorld(0.06, -0.02, 0.0)
      };
      return;
    }

    if (name.startsWith('tuba')) {
      // Complete concert framing: entire body, monumental upright bell, valves & floor stand
      this.presets[name] = {
        pos: localToWorld(0.0, 0.05, 2.75),
        target: localToWorld(0.0, -0.15, 0.0)
      };
      // Intimate close-up: 4 front-action valves, leadpipe, deep cup mouthpiece
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.10, 0.12, 0.95),
        target: localToWorld(-0.02, 0.04, 0.08)
      };
      return;
    }

    if (name.startsWith('violin')) {
      // Entire violin: scroll, complete bow span, f-holes, bridge, and chinrest framed
      this.presets[name] = {
        pos: localToWorld(0.02, 0.14, 1.80),
        target: localToWorld(0.02, 0.08, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.02, 0.12, 1.25),
        target: localToWorld(0.02, 0.08, 0.0)
      };
      return;
    }

    if (name.startsWith('sax')) {
      // 3/4 concert framing: bell flared on left, all primary keys (upper & lower stacks) and pinky spatulas visible on right
      this.presets[name] = {
        pos: localToWorld(0.75, 0.15, 0.95),
        target: localToWorld(0.01, -0.05, 0.08)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.55, 0.08, 0.70),
        target: localToWorld(0.02, -0.06, 0.06)
      };
      return;
    }

    if (name.startsWith('cello')) {
      this.presets[name] = {
        pos: localToWorld(0.08, 0.25, 2.30),
        target: localToWorld(0.0, 0.15, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.05, 0.20, 1.50),
        target: localToWorld(0.0, 0.15, 0.0)
      };
      return;
    }

    if (name.startsWith('flute')) {
      this.presets[name] = {
        pos: localToWorld(0.0, 0.08, 1.05),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, 0.06, 0.75),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      return;
    }

    if (name.startsWith('recorder')) {
      // Full stand & instrument hero perspective: gleaming silver chrome base plate and ivory body
      this.presets[name] = {
        pos: localToWorld(0.35, -0.45, 2.38),
        target: localToWorld(0.0, -0.52, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.08, 0.05, 0.46),
        target: localToWorld(0.0, 0.06, 0.0)
      };
      this.presets[`${name}_rear`] = {
        pos: localToWorld(0.05, 0.20, -0.24),
        target: localToWorld(0.0, 0.14, -0.01)
      };
      this.presets[`${name}_bell`] = {
        pos: localToWorld(0.07, -0.14, 0.22),
        target: localToWorld(0.0, -0.16, 0.02)
      };
      return;
    }

    if (name.startsWith('frenchHorn')) {
      // 3/4 golden perspective: wide flared bell, circular hoop, 4-rotor valve cluster & double-S loop
      this.presets[name] = {
        pos: localToWorld(0.25, 0.16, 1.25),
        target: localToWorld(0.06, -0.06, 0.02)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.20, 0.10, 0.85),
        target: localToWorld(0.06, -0.06, 0.02)
      };
      return;
    }

    if (name.startsWith('clarinet')) {
      // 3/4 concert framing showcasing both the Boehm keywork and the ~37° forward playing angle
      this.presets[name] = {
        pos: localToWorld(0.70, 0.22, 1.35),
        target: localToWorld(-0.05, 0.05, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.48, 0.16, 0.95),
        target: localToWorld(-0.02, 0.06, 0.02)
      };
      return;
    }

    if (name === 'tambourine') {
      // Look across the rim so the pairs of moving metal discs remain visible.
      this.presets[name] = { pos: localToWorld(-0.34, -0.095, 0.64), target: basePos.clone() };
      this.presets.tambourine_closeup = { pos: localToWorld(0.28, -0.045, 0.48), target: basePos.clone() };
      return;
    }

    if (name.startsWith('cabasa') || name === 'jingleBells' || name.startsWith('maracas') || name.startsWith('guiro') || name.startsWith('clap')) {
      const isLeft = basePos.x < 0;
      const xOff = isLeft ? -0.16 : 0.16;
      this.presets[name] = {
        pos: localToWorld(xOff, 0.16, 0.85),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(xOff * 0.7, 0.08, 0.52),
        target: localToWorld(0.0, 0.02, 0.0)
      };
      return;
    }

    if (name.startsWith('triangle') || name.startsWith('whistle')) {
      const isLeft = instrumentGroup ? instrumentGroup.position.x < 0 : name === 'triangle';
      const xOff = isLeft ? -0.15 : 0.15;
      this.presets[name] = {
        pos: localToWorld(xOff, 0.12, 0.75),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(xOff * 0.6, 0.06, 0.45),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      return;
    }

    if (name.startsWith('harp')) {
      // Authentic midis2jam2 perspective: pillar on left, sweeping soundboard to right, 47 strings
      this.presets[name] = {
        pos: localToWorld(3.30, 1.25, 0.50),
        target: localToWorld(0.0, 0.95, -0.42)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(2.20, 1.20, 0.35),
        target: localToWorld(0.0, 0.95, -0.42)
      };
      return;
    }

    if (name.startsWith('accordion')) {
      // 3/4 front framing showing keyboard keys, registers, and the arching bellows
      this.presets[name] = {
        pos: localToWorld(0.15, 0.22, 1.10),
        target: localToWorld(-0.02, 0.0, 0.02)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.18, 0.12, 0.72),
        target: localToWorld(0.02, 0.0, 0.05)
      };
      return;
    }

    if (name.startsWith('harmonica')) {
      // Macro concert framing showcasing the 12 air holes and breath wave emission
      this.presets[name] = {
        pos: localToWorld(0.14, 0.14, 0.52),
        target: localToWorld(0.0, 0.0, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.06, 0.07, 0.30),
        target: localToWorld(0.0, 0.0, 0.01)
      };
      return;
    }

    if (name.startsWith('congas')) {
      // Bongo & Conga combo set on stand
      this.presets[name] = {
        pos: localToWorld(0.0, 1.45, 1.50),
        target: localToWorld(0.0, 1.05, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, 1.35, 1.10),
        target: localToWorld(0.0, 1.10, 0.0)
      };
      return;
    }

    if (name.startsWith('timbales')) {
      // Concert Timbales & Agogô percussion set on stand
      this.presets[name] = {
        pos: localToWorld(0.0, 1.45, 1.40),
        target: localToWorld(0.0, 1.05, 0.0)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(0.0, 1.35, 1.00),
        target: localToWorld(0.0, 1.10, 0.0)
      };
      return;
    }

    if (name.startsWith('timpani')) {
      // Concert Symphonic Timpani 4-kettle set
      this.presets[name] = {
        pos: localToWorld(0.0, 2.05, 3.15),
        target: localToWorld(0.0, 0.90, 0.05)
      };
      this.presets[`${name}_topdown`] = {
        pos: localToWorld(0.0, 3.35, 1.15),
        target: localToWorld(0.0, 0.85, -0.05)
      };
      this.presets[`${name}_closeup`] = {
        pos: localToWorld(-0.40, 1.55, 1.35),
        target: localToWorld(-0.35, 0.95, 0.05)
      };
      return;
    }

    // Default for any other instrument:
    const span = Math.max(size.x, size.y, size.z, 1);
    const distance = THREE.MathUtils.clamp(span * 0.82 + 1.3, 2.35, 5.6);
    const height = Math.max(0.45, Math.min(1.35, size.y * 0.18));

    this.presets[name] = {
      pos: localToWorld(0.0, height, distance),
      target: localToWorld(0.0, height * 0.3, 0.0)
    };
    this.presets[`${name}_closeup`] = {
      pos: localToWorld(0.0, height * 0.8, distance * 0.6),
      target: localToWorld(0.0, height * 0.3, 0.0)
    };
  }

  updateOverviewPreset(bounds, activeKeys = []) {
    const solo = activeKeys.length === 1 ? activeKeys[0] : null;
    this.soloOrchestra = solo === 'strings' || solo === 'brass';
    this.soloWind = woodwindFamily(solo) ? solo : null;
    this.soloChoir = solo === 'choir';
    this.soloHammond = solo === 'hammond';
    this.soloVibraphone = solo === 'vibraphone';
    this.sectionCount = activeKeys.every(key => ['strings', 'brass', 'choir'].includes(key)) ? activeKeys.length : 0;
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const sideClearance = activeKeys.includes('panFlute') ? 1.32 : 0.65;
    this.windRow = activeKeys.length > 1 && activeKeys.every(woodwindFamily)
      ? [size.x + sideClearance, 2.18] : null;
    const verticalFov = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * this.camera.aspect);
    const widthDistance = size.x / (2 * Math.tan(horizontalFov / 2));
    const depthAllowance = Math.max(0, size.z * 0.42);
    const distance = THREE.MathUtils.clamp(widthDistance + depthAllowance + 2.2, 8.5, 15.5);
    const focusY = THREE.MathUtils.clamp(center.y, 1.05, 1.55);

    this.presets.overview = {
      pos: new THREE.Vector3(center.x, 4.7 + Math.min(1.4, size.z * 0.16), center.z + distance),
      target: new THREE.Vector3(center.x, focusY, center.z)
    };
    if (this.sectionCount > 1) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x, 2.35, center.z + 7.7),
        target: new THREE.Vector3(center.x, 1.31, center.z)
      };
    }
    if (this.soloOrchestra) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x - 0.63, 1.97, center.z + 4.44),
        target: new THREE.Vector3(center.x, 1.32, center.z)
      };
    }
    if (this.soloChoir) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x - 0.6, 1.98, center.z + 4.6),
        target: new THREE.Vector3(center.x, 1.435, center.z)
      };
    }
    if (this.soloWind) this.presets.overview = this.presets[solo];
    if (this.windRow) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x, 1.52, center.z + 3.0),
        target: new THREE.Vector3(center.x, 1.39, center.z)
      };
    }
    if (this.soloVibraphone) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x + 0.68, 1.72, center.z + 1.89),
        target: new THREE.Vector3(center.x, 0.61, center.z - 0.08)
      };
    }
    if (this.soloHammond) {
      this.presets.overview = {
        pos: new THREE.Vector3(center.x - 0.35, 1.63, center.z + 2.57),
        target: new THREE.Vector3(center.x, 0.48, center.z)
      };
    }
    this.presets.conductor = {
      pos: new THREE.Vector3(center.x, 1.9, center.z + Math.min(7.2, distance * 0.58)),
      target: new THREE.Vector3(center.x, 1.55, center.z)
    };
    this.presets.stage_wing_left = {
      pos: new THREE.Vector3(center.x - Math.max(5.5, size.x * 0.72), 3.4, center.z + distance * 0.52),
      target: new THREE.Vector3(center.x + 0.6, 1.25, center.z - 0.4)
    };
    this.presets.stage_wing_right = {
      pos: new THREE.Vector3(center.x + Math.max(5.5, size.x * 0.72), 3.4, center.z + distance * 0.52),
      target: new THREE.Vector3(center.x - 0.6, 1.25, center.z - 0.4)
    };
  }

  toggleDirectorMode(enable = undefined) {
    this.directorMode = enable !== undefined ? enable : !this.directorMode;
    this.shotTimer = 0;
    this.targetShotDuration = 3.5;
    this.currentDirectorInstrument = null;
    this.recentShots = [];
    this.consecutiveInstrumentCount = 0;
    this.shotsSinceEnsemble = 0;
    if (this.directorMode) {
      this.directorCut();
    }
    return this.directorMode;
  }

  toggleAutoRotate(enable = undefined) {
    this.autoRotate = enable !== undefined ? enable : !this.autoRotate;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 0.8;
    return this.autoRotate;
  }

  _setupRaycasting() {
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    let clickStartX = 0;
    let clickStartY = 0;

    this.domElement.addEventListener('pointerdown', (e) => {
      clickStartX = e.clientX;
      clickStartY = e.clientY;
    });

    this.domElement.addEventListener('pointerup', (e) => {
      // Check if it was a genuine click rather than a drag orbit
      const dist = Math.hypot(e.clientX - clickStartX, e.clientY - clickStartY);
      if (dist > 8) return;

      const rect = this.domElement.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      const intersects = this.raycaster.intersectObjects(this.scene.children, true);

      for (const hit of intersects) {
        let hitObj = hit.object;
        let instrumentKey = null;
        let visible = true;
        while (hitObj && hitObj !== this.scene) {
          visible &&= hitObj.visible;
          instrumentKey ||= hitObj.userData.instrumentKey;
          hitObj = hitObj.parent;
        }
        if (visible && instrumentKey && this.presets[instrumentKey]) {
          this.setPreset(instrumentKey);
          return;
        }
      }
    });
  }

  _setupKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Don't capture keys if typing in an input
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
      }
      this.keysPressed[e.key.toLowerCase()] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed[e.key.toLowerCase()] = false;
    });
  }

  setActiveInstruments(activeSet) {
    this.activeInstruments = activeSet;
    // Do not eject a manually selected close-up during a musical rest. The
    // focused model is kept visible by SceneManager; new songs explicitly
    // reset the camera to the overview preset after loading.
  }

  directorCut() {
    this.shotTimer = 0;
    const isPlaying = window.app?.midiPlayer?.isPlaying;
    const bpm = window.app?.midiPlayer?.bpm || 120;
    const beatSec = 60 / Math.max(40, Math.min(220, bpm));
    const barSec = beatSec * 4;

    // Musical shot duration: typically 2 bars (approx 3.5s - 5.5s), occasionally 1.5 or 3 bars
    const barCadence = Math.random() < 0.6 ? 2 : (Math.random() < 0.65 ? 3 : 1.5);
    this.targetShotDuration = THREE.MathUtils.clamp(barSec * barCadence, 3.2, 7.2);
    this.driftDirection = Math.random() < 0.5 ? 1 : -1;

    // Wide ensemble shots pool
    const ensembleShots = ['overview', 'conductor', 'stage_wing_left', 'stage_wing_right'].filter(
      p => this.presets[p] !== undefined
    );

    // If music is paused, cycle through pleasant overview and instrument shots every 6s
    if (!isPlaying) {
      this.targetShotDuration = 6.0;
      const idlePresets = [...ensembleShots];
      if (this.activeInstruments) {
        for (const inst of this.activeInstruments) {
          if (this.presets[inst]) idlePresets.push(inst);
        }
      }
      const available = idlePresets.filter(p => !this.recentShots.includes(p));
      const pool = available.length > 0 ? available : idlePresets;
      const next = pool[Math.floor(Math.random() * pool.length)];
      this._pushRecentShot(next);
      this.setPreset(next, 1.8);
      return;
    }

    const activity = window.app?.midiPlayer?.instrumentActivity || {};
    const candidates = [];
    let highActivityCount = 0;

    for (const inst in activity) {
      if (this.activeInstruments && !this.activeInstruments.has(inst)) continue;
      const val = activity[inst];
      if (val > 0.08) {
        candidates.push({ inst, val });
        if (val > 0.28) highActivityCount++;
      }
    }

    candidates.sort((a, b) => b.val - a.val);

    let chosenPreset = null;

    // Decision 1: Tutti / Climax / Chorus
    // If 3+ instruments are playing strongly together, or if we haven't done a wide shot in a while
    const shouldCutToEnsemble = (highActivityCount >= 3 && Math.random() < 0.45) ||
                                (this.shotsSinceEnsemble >= 4);

    if (shouldCutToEnsemble && ensembleShots.length > 0) {
      const available = ensembleShots.filter(p => !this.recentShots.includes(p));
      const pool = available.length > 0 ? available : ensembleShots;
      chosenPreset = pool[Math.floor(Math.random() * pool.length)];
      this.shotsSinceEnsemble = 0;
      this.currentDirectorInstrument = null;
      this.consecutiveInstrumentCount = 0;
    } else if (candidates.length > 0) {
      this.shotsSinceEnsemble = (this.shotsSinceEnsemble || 0) + 1;

      // Decision 2: Select soloist / lead instrument
      let chosenInst = candidates[0].inst;

      // If this instrument has already been featured 2 times in a row, prefer the 2nd active instrument
      if (chosenInst === this.currentDirectorInstrument && this.consecutiveInstrumentCount >= 2) {
        if (candidates.length > 1) {
          chosenInst = candidates[1].inst;
        } else {
          // No other active instrument: cut to an ensemble shot to give visual variety
          const available = ensembleShots.filter(p => !this.recentShots.includes(p));
          const pool = available.length > 0 ? available : ensembleShots;
          chosenPreset = pool[Math.floor(Math.random() * pool.length)];
          this.shotsSinceEnsemble = 0;
          this.currentDirectorInstrument = null;
          this.consecutiveInstrumentCount = 0;
        }
      }

      if (!chosenPreset) {
        if (chosenInst === this.currentDirectorInstrument) {
          this.consecutiveInstrumentCount++;
        } else {
          this.currentDirectorInstrument = chosenInst;
          this.consecutiveInstrumentCount = 1;
        }

        // Decision 3: Pick dynamic angle from this instrument's angle pool
        const anglePool = this._getAnglePoolForInstrument(chosenInst);
        const availableAngles = anglePool.filter(p => !this.recentShots.includes(p));
        const pool = availableAngles.length > 0 ? availableAngles : anglePool;
        chosenPreset = pool[Math.floor(Math.random() * pool.length)];
      }
    } else {
      // Fallback: overview
      chosenPreset = 'overview';
      this.shotsSinceEnsemble = 0;
      this.currentDirectorInstrument = null;
      this.consecutiveInstrumentCount = 0;
    }

    if (chosenPreset) {
      this._pushRecentShot(chosenPreset);
      // Solo closeups use snappy cuts (1.15s), wide panoramas use sweeping cuts (1.5s)
      const isWide = ensembleShots.includes(chosenPreset);
      const transitionDuration = isWide ? 1.5 : 1.15;
      this.setPreset(chosenPreset, transitionDuration);
    }
  }

  _getAnglePoolForInstrument(inst) {
    const base = inst;
    const candidates = [
      base,
      `${base}_topdown`,
      `${base}_closeup`,
      `${base}_sweep`,
      `${base}_neck`,
      `${base}_overhead`,
      `${base}_pedals`,
      `${base}_low`,
      `${base}_side`
    ];
    const available = candidates.filter(k => this.presets[k] !== undefined);
    return available.length > 0 ? available : [base];
  }

  _pushRecentShot(name) {
    this.recentShots.push(name);
    if (this.recentShots.length > 4) {
      this.recentShots.shift();
    }
  }

  update(delta) {
    this.controls.update();

    // 1. Intelligent Autonomous Director Mode (Auto Jam Cam)
    if (this.directorMode && !this.isTransitioning) {
      this.shotTimer += delta;

      if (this.shotTimer >= this.targetShotDuration) {
        this.directorCut();
      } else {
        // Subtle cinematic steadicam / crane drift while holding shot
        const orbitSpeed = 0.018 * this.driftDirection;
        const offset = this.camera.position.clone().sub(this.controls.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitSpeed * delta);
        const t = performance.now() * 0.0006;
        offset.y += Math.sin(t) * 0.0004;
        this.camera.position.copy(this.controls.target).add(offset);
      }
    }

    // 2. WASD keyboard fly movement
    if (this.enableKeyboardFly && !this.isTransitioning) {
      const speed = 6.0 * delta;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();

      const side = new THREE.Vector3(-forward.z, 0, forward.x);

      let moved = false;
      const moveVec = new THREE.Vector3();

      if (this.keysPressed['w'] || this.keysPressed['arrowup']) {
        moveVec.addScaledVector(forward, speed);
        moved = true;
      }
      if (this.keysPressed['s'] || this.keysPressed['arrowdown']) {
        moveVec.addScaledVector(forward, -speed);
        moved = true;
      }
      if (this.keysPressed['a'] || this.keysPressed['arrowleft']) {
        moveVec.addScaledVector(side, -speed);
        moved = true;
      }
      if (this.keysPressed['d'] || this.keysPressed['arrowright']) {
        moveVec.addScaledVector(side, speed);
        moved = true;
      }
      if (this.keysPressed['q'] || this.keysPressed['e']) {
        const yDir = this.keysPressed['e'] ? speed : -speed;
        moveVec.y += yDir;
        moved = true;
      }

      if (moved) {
        // Pause director mode if user manually flies camera
        this.directorMode = false;
        this.camera.position.add(moveVec);
        this.controls.target.add(moveVec);
      }
    }
  }
}
