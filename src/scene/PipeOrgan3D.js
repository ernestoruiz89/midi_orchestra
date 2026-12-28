import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildOrganCase, organMaterials } from './OrganCase.js';

const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const WHITE = new THREE.Color(0xffffff);
const HELD = new THREE.Color(1.45, 0.245, 0.019);
const SHARP = new THREE.Color(0x231811);
const MANUAL = ['choir', 'great', 'swell'];

// One key can include multiple moving pieces (ivory head and notched tail,
// or a raised black toe on a wooden pedal). All pivot around the same pin.
function keyBed(group, count, material, radius) {
  const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, radius), material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.count = 0;
  group.add(mesh);
  return mesh;
}

function piece(key, mesh, color, x, y, z, w, h, d) {
  const local = new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z);
  key.parts.push({ mesh, color, local, id: mesh.count++ });
}

function lever(x, y, z, yaw, travel) {
  const rest = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  return { rest, travel, parts: [], holds: 0, depth: 0, strike: false };
}

function manual(group, level, bed) {
  const keys = [];
  const width = 0.024;
  const y = 0.8 + level * 0.09;
  const z = 0.36 - level * 0.125 - 0.18;
  let natural = 0;
  for (let i = 0; i < 61; i++) {
    const white = NATURALS.includes(i % 12);
    const x = (natural - (white ? 17.5 : 18)) * width;
    const key = lever(x, y, z, 0, white ? 0.063 : 0.085);
    if (white) {
      // Leave clearance for the full stroke of the neighbouring sharps.
      const left = i && !NATURALS.includes((i - 1) % 12) ? 0.0075 : 0;
      const right = i < 60 && !NATURALS.includes((i + 1) % 12) ? 0.0075 : 0;
      piece(key, bed, WHITE, 0, -0.009, 0.154, width - 0.0009, 0.018, 0.052);
      piece(key, bed, WHITE, (left - right) / 2, -0.009, 0.075, width - 0.0009 - left - right, 0.018, 0.106);
      natural++;
    } else {
      piece(key, bed, SHARP, 0, 0.001, 0.074, 0.013, 0.024, 0.103);
    }
    keys.push(key);
  }
  return keys;
}

function pedalboard(group, m) {
  const keys = [];
  const wood = keyBed(group, 32, m.oak, 0.026);
  const toes = keyBed(group, 13, m.ivory, 0.067);
  let natural = 0;
  for (let i = 0; i < 32; i++) {
    const white = NATURALS.includes(i % 12);
    const f = (natural - (white ? 9 : 9.5)) / 9;
    // Heel pivots sit closer together than the toes. Outer pedals rise in
    // a shallow concave arc, and sharps stop well short of the heel rail.
    const key = lever(f * 0.519, 0.1 + f * f * 0.035, 0.813, -f * 0.145, -0.031);
    const length = 0.647 + f * f * 0.035;
    if (white) {
      piece(key, wood, WHITE, 0, 0, -length / 2, 0.035, 0.042, length);
      natural++;
    } else {
      piece(key, wood, WHITE, 0, 0, -length + 0.107, 0.024, 0.04, 0.214);
      piece(key, toes, SHARP, 0, 0.044, -length + 0.101, 0.028, 0.049, 0.202);
    }
    keys.push(key);
  }
  return keys;
}

function expressionShoe(group, m) {
  const shoe = new THREE.Group();
  shoe.position.set(0, 0.374, 0.198);
  group.add(shoe);
  // The treadle tilts about its centre on the horizontal spindle.
  const add = (mat, w, h, d, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(0, y, z);
    shoe.add(mesh);
  };
  add(m.brass, 0.118, 0.22, 0.027, 0, 0);
  add(m.ebony, 0.109, 0.209, 0.012, 0, 0.019);
  for (let j = -5; j <= 5; j++) add(m.shadow, 0.096, 0.007, 0.009, j * 0.017, 0.028);
  add(m.gold, 0.116, 0.013, 0.063, -0.106, 0.014);
  return shoe;
}

function division(name) {
  const words = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(pedals?|pedalier|pedalera|pedalwerk|ped|bass|basso|bajo|basses?)\b/.test(words)) return 'pedal';
  if (/\b(swell|recit|schwellwerk|manual\s*(iii|3))\b/.test(words)) return 'swell';
  if (/\b(great|hauptwerk|grand[ -]?orgue|organo mayor|manual\s*(ii|2))\b/.test(words)) return 'great';
  if (/\b(choir|positivo?|positiv|positif|manual\s*(i|1))\b/.test(words)) return 'choir';
}

export class PipeOrgan3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Pipe organ';
    const materials = organMaterials();
    buildOrganCase(this.group, materials);
    const bed = keyBed(this.group, 3 * (36 * 2 + 25), materials.ivory, 0.02);
    this.manuals = MANUAL.map((_, level) => manual(this.group, level, bed));
    this.pedals = pedalboard(this.group, materials);
    this.shoe = expressionShoe(this.group, materials);
    this.keys = [...this.manuals.flat(), ...this.pedals];
    this.moving = new Set();
    this.hinge = new THREE.Matrix4();
    this.matrix = new THREE.Matrix4();
    this.tint = new THREE.Color();
    this.routes = new Map();
    this.reset();
    scene.add(this.group);
  }

  setTracks(tracks) {
    const parts = tracks.filter(t => t.instrument === 'pipeOrgan');
    this.routes.clear();
    this.separatePedals = parts.some(t => division(t.name) === 'pedal');
    const manualCount = parts.filter(t => division(t.name) !== 'pedal').length;
    const available = ['great', 'swell', 'choir'].filter(id => !parts.some(t => division(t.name) === id));
    for (const track of parts) {
      const explicit = division(track.name);
      const manual = explicit || (manualCount > 1 ? available.shift() || 'great' : null);
      this.routes.set(track.index, { manual, explicit: Boolean(explicit) });
    }
  }

  _key(pitch, track) {
    const route = this.routes.get(track);
    const foot = route?.manual === 'pedal' || (!this.separatePedals && !route?.explicit && pitch < 48);
    // For a single undivided part infer bass, accompaniment and treble by
    // register. Labelled divisions keep their full, overlapping compass.
    const manual = route?.manual || (pitch < 60 ? 'choir' : pitch < 72 ? 'great' : 'swell');
    const keys = foot ? this.pedals : this.manuals[MANUAL.indexOf(manual)];
    // A 16-foot registration can be written an octave lower. Fold only
    // the physical key into its compass, never transpose the sounding MIDI.
    let index = pitch - 36;
    while (index < 0) index += 12;
    while (index >= keys.length) index -= 12;
    return keys[index];
  }

  onNoteOn(pitch, velocity, time, track) {
    const key = this._key(pitch, track);
    key.holds++;
    key.strike = true;
    this.moving.add(key);
  }

  onNoteOff(pitch, force, track) {
    const key = this._key(pitch, track);
    key.holds = force ? 0 : Math.max(0, key.holds - 1);
    this.moving.add(key);
  }

  onControlChange(controller, value) {
    if (controller === 11) this.expression = THREE.MathUtils.clamp(value, 0, 1);
  }

  _position(key) {
    const depth = key.depth * key.depth * (3 - 2 * key.depth);
    this.hinge.makeRotationX(key.travel * depth).premultiply(key.rest);
    for (const { mesh, color, local, id } of key.parts) {
      mesh.setMatrixAt(id, this.matrix.multiplyMatrices(this.hinge, local));
      mesh.setColorAt(id, this.tint.copy(color).lerp(HELD, depth * 0.99));
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }

  reset() {
    this.moving.clear();
    for (const key of this.keys) {
      key.holds = key.depth = 0;
      key.strike = false;
      this._position(key);
    }
    this.expression = 1;
    this.shoe.rotation.x = -0.78;
  }

  update(dt) {
    for (const key of this.moving) {
      // Even a staccato note shorter than a frame completes one stroke.
      if (key.holds || key.strike) {
        key.depth = Math.min(1, key.depth + dt / 0.032);
        if (key.depth === 1) {
          key.strike = false;
          if (key.holds) this.moving.delete(key);
        }
      } else {
        key.depth = Math.max(0, key.depth - dt / 0.082);
        if (key.depth === 0) this.moving.delete(key);
      }
      this._position(key);
    }
    this.shoe.rotation.x = THREE.MathUtils.damp(this.shoe.rotation.x, -0.23 - 0.55 * this.expression, 13, dt);
  }
}
