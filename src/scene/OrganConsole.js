import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const WHITE = new THREE.Color(0xffffff);
const HELD = new THREE.Color(1.45, 0.245, 0.019);
const SHARP = new THREE.Color(0x231811);

// One key can include multiple moving pieces (ivory head and notched tail,
// or a raised black toe on a wooden pedal). All pivot around the same pin.
function keyBed(group, count, material, geometry) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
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

// A single moulded key has a continuous top right through the notch for
// the sharps. Reuse one instance buffer per outline across both colours.
export function manualBed(group, material, count, waterfall = false) {
  const profiles = new Map();
  const plastic = material.clone();
  plastic.vertexColors = true;
  return (left, right) => {
    const id = left === undefined ? 'sharp' : left + '/' + right;
    if (profiles.has(id)) return profiles.get(id);
    let geometry;
    if (id === 'sharp') {
      geometry = new RoundedBoxGeometry(0.013, 0.024, 0.103, 2, 0.0017);
      const p = geometry.attributes.position;
      // The player's end slopes away slightly above the key surface.
      for (let i = 0; i < p.count; i++) {
        if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) - 0.19 * (p.getY(i) + 0.012));
      }
      geometry.computeVertexNormals();
    } else {
      const half = 0.0108;
      const outline = new THREE.Shape();
      outline.moveTo(-half, -0.078);
      outline.lineTo(half, -0.078);
      if (right) {
        outline.lineTo(half, -0.026);
        outline.lineTo(half - right, -0.026);
      }
      outline.lineTo(half - right, 0.078);
      outline.lineTo(-half + left, 0.078);
      if (left) {
        outline.lineTo(-half + left, -0.026);
        outline.lineTo(-half, -0.026);
      }
      outline.closePath();
      const thickness = waterfall ? 0.023 : 0.016;
      geometry = new THREE.ExtrudeGeometry(outline, {
        depth: thickness, bevelSize: 0.00075, bevelThickness: waterfall ? 0.0016 : 0.00075, bevelSegments: 2
      });
      geometry.rotateX(-Math.PI / 2).translate(0, -thickness / 2, 0);
    }
    // Shade the return under the fallboard without adding a shadow map.
    const p = geometry.attributes.position;
    const colors = new Float32Array(3 * p.count);
    for (let i = 0; i < p.count; i++) {
      const shade = THREE.MathUtils.clamp(0.8 + p.getZ(i) * 3.25 + p.getY(i) * 5, 0.34, 1);
      colors.fill(shade, 3 * i, 3 * i + 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const bed = keyBed(group, count, plastic, geometry);
    profiles.set(id, bed);
    return bed;
  };
}

export function manual(bed, xStart, y, front, presets = false) {
  const keys = [];
  const width = 0.024;
  const z = front - 0.18;
  const count = presets ? 12 : 61;
  const naturalColor = presets ? SHARP : WHITE;
  let natural = 0;
  for (let i = 0; i < count; i++) {
    const white = NATURALS.includes(i % 12);
    const x = xStart + (natural + (white ? 0.5 : 0)) * width;
    const key = lever(x, y, z, 0, white ? 0.063 : 0.085);
    if (white) {
      // Leave clearance for the full stroke of the neighbouring sharps.
      const left = i && !NATURALS.includes((i - 1) % 12) ? 0.0075 : 0;
      const right = i < count - 1 && !NATURALS.includes((i + 1) % 12) ? 0.0075 : 0;
      piece(key, bed(left, right), naturalColor, 0, -0.012, 0.101, 1, 1, 1);
      natural++;
    } else {
      piece(key, bed(), presets ? WHITE : SHARP, 0, 0.001, 0.074, 1, 1, 1);
    }
    keys.push(key);
  }
  return keys;
}

export function pedalboard(group, m, { count, span, arc, spread, length, heel }) {
  const keys = [];
  const naturals = Array.from({ length: count }, (_, i) => NATURALS.includes(i % 12));
  const whiteCount = naturals.filter(Boolean).length;
  const middle = (whiteCount - 1) / 2;
  const wood = keyBed(group, count, m.oak, new RoundedBoxGeometry(1, 1, 1, 1, 0.026));
  const toes = keyBed(group, count - whiteCount, m.ivory, new RoundedBoxGeometry(1, 1, 1, 1, 0.067));
  let natural = 0;
  for (let i = 0; i < count; i++) {
    const white = naturals[i];
    const f = (natural - middle - (white ? 0 : 0.5)) / middle;
    // Heel pivots sit closer together than the toes. Outer pedals rise in
    // a shallow concave arc, and sharps stop well short of the heel rail.
    const key = lever(f * span / 2, 0.1 + f * f * arc, heel, -f * spread, -0.031);
    key.isPedal = true;
    const size = length + f * f * arc;
    if (white) {
      piece(key, wood, WHITE, 0, 0, -size / 2, 0.035, 0.042, size);
      natural++;
    } else {
      piece(key, wood, WHITE, 0, 0, -size + 0.107, 0.024, 0.04, 0.214);
      piece(key, toes, SHARP, 0, 0.044, -size + 0.101, 0.028, 0.049, 0.202);
    }
    keys.push(key);
  }
  return keys;
}

export function expressionShoe(group, m, x, y, z) {
  const shoe = new THREE.Group();
  shoe.position.set(x, y, z);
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
  mergeStaticMeshes(shoe, shoe.children);
  return shoe;
}

// All tracks of the same organ share the cabinet, but the same pitch can
// be played and released independently on different manuals.
export class OrganConsole {
  constructor(scene, name, divisions, identify, priority = divisions) {
    this.group = new THREE.Group();
    this.group.name = name;
    this.instrument = name;
    this.divisions = divisions;
    this.identify = identify;
    this.priority = priority;
    scene.add(this.group);
  }

  initMechanism() {
    this.keys = [...this.manuals.flat(), ...this.pedals];
    this.moving = new Set();
    this.hinge = new THREE.Matrix4();
    this.matrix = new THREE.Matrix4();
    this.tint = new THREE.Color();
    this.routes = new Map();
    this.reset();
  }

  setTracks(tracks) {
    const parts = tracks.filter(t => t.instrument === this.instrument);
    this.routes.clear();
    const labels = parts.map(t => this.identify(t.name || ''));
    this.separatePedals = labels.includes('pedal');
    const manualCount = labels.filter(label => label !== 'pedal').length;
    const available = this.priority.filter(id => !labels.includes(id));
    for (const [i, track] of parts.entries()) {
      const explicit = labels[i];
      const manual = explicit || (manualCount > 1 ? available.shift() || this.priority[0] : null);
      this.routes.set(track.index, { manual, explicit: Boolean(explicit) });
    }
  }

  _key(pitch, track) {
    const route = this.routes.get(track);
    const foot = route?.manual === 'pedal' || (!this.separatePedals && !route?.explicit && pitch < 48);
    // For a single undivided part infer bass, accompaniment and treble by
    // register. Labelled divisions keep their full, overlapping compass.
    const level = route?.manual ? this.divisions.indexOf(route.manual) : this.manualForPitch(pitch);
    const keys = foot ? this.pedals : this.manuals[level];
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

  _position(key, highlight = true) {
    const depth = key.depth * key.depth * (3 - 2 * key.depth);
    this.hinge.makeRotationX(key.travel * depth).premultiply(key.rest);
    for (const { mesh, color, local, id } of key.parts) {
      mesh.setMatrixAt(id, this.matrix.multiplyMatrices(this.hinge, local));
      mesh.setColorAt(id, this.tint.copy(color).lerp(HELD, highlight ? depth * 0.99 : 0));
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
      // A long wooden pedal has a slower action than a manual key.
      const elapsed = key.isPedal ? dt * 0.84 : dt;
      // Even a staccato note shorter than a frame completes one stroke.
      if (key.holds || key.strike) {
        key.depth = Math.min(1, key.depth + elapsed / 0.032);
        if (key.depth === 1) {
          key.strike = false;
          if (key.holds) this.moving.delete(key);
        }
      } else {
        key.depth = Math.max(0, key.depth - elapsed / 0.082);
        if (key.depth === 0) this.moving.delete(key);
      }
      this._position(key);
    }
    this.shoe.rotation.x = THREE.MathUtils.damp(this.shoe.rotation.x, -0.23 - 0.55 * this.expression, 13, dt);
  }
}
