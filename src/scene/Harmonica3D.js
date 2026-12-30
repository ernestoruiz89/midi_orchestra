import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BellWaves } from './BellWaves.js';
import { polished } from './PolishedMetal.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

export const RICHTER_C_MAP = {
  // Octave 4 (Holes 1 to 3: Bass/Rhythm Register)
  60: { hole: 0, type: 'blow', label: 'Hole 1 Blow (C4)' },
  61: { hole: 0, type: 'bend', label: 'Hole 1 Draw Bend (C#4)' },
  62: { hole: 0, type: 'draw', label: 'Hole 1 Draw (D4)' },
  63: { hole: 0, type: 'overblow', label: 'Hole 1 Overblow (Eb4)' },
  64: { hole: 1, type: 'blow', label: 'Hole 2 Blow (E4)' },
  65: { hole: 1, type: 'bend', label: 'Hole 2 Draw Bend (F4)' },
  66: { hole: 1, type: 'bend', label: 'Hole 2 Draw Bend (F#4)' },
  67: { hole: 1, type: 'draw', label: 'Hole 2 Draw (G4)' },
  68: { hole: 2, type: 'bend', label: 'Hole 3 Draw Bend (G#4)' },
  69: { hole: 2, type: 'bend', label: 'Hole 3 Draw Bend (A4)' },
  70: { hole: 2, type: 'bend', label: 'Hole 3 Draw Bend (Bb4)' },
  71: { hole: 2, type: 'draw', label: 'Hole 3 Draw (B4)' },

  // Octave 5 (Holes 4 to 6: Core Middle Solo Register)
  72: { hole: 3, type: 'blow', label: 'Hole 4 Blow (C5)' },
  73: { hole: 3, type: 'bend', label: 'Hole 4 Draw Bend (C#5)' },
  74: { hole: 3, type: 'draw', label: 'Hole 4 Draw (D5)' },
  75: { hole: 3, type: 'overblow', label: 'Hole 4 Overblow (Eb5)' },
  76: { hole: 4, type: 'blow', label: 'Hole 5 Blow (E5)' },
  77: { hole: 4, type: 'draw', label: 'Hole 5 Draw (F5)' },
  78: { hole: 4, type: 'overblow', label: 'Hole 5 Overblow (F#5)' },
  79: { hole: 5, type: 'blow', label: 'Hole 6 Blow (G5)' },
  80: { hole: 5, type: 'bend', label: 'Hole 6 Draw Bend (G#5)' },
  81: { hole: 5, type: 'draw', label: 'Hole 6 Draw (A5)' },
  82: { hole: 5, type: 'overblow', label: 'Hole 6 Overblow (Bb5)' },

  // Octave 6 (Holes 7 to 9: High Register - Blow/Draw inverts at Hole 7)
  83: { hole: 6, type: 'draw', label: 'Hole 7 Draw (B5)' },
  84: { hole: 6, type: 'blow', label: 'Hole 7 Blow (C6)' },
  85: { hole: 6, type: 'overdraw', label: 'Hole 7 Overdraw (C#6)' },
  86: { hole: 7, type: 'draw', label: 'Hole 8 Draw (D6)' },
  87: { hole: 7, type: 'bend', label: 'Hole 8 Blow Bend (Eb6)' },
  88: { hole: 7, type: 'blow', label: 'Hole 8 Blow (E6)' },
  89: { hole: 8, type: 'draw', label: 'Hole 9 Draw (F6)' },
  90: { hole: 8, type: 'bend', label: 'Hole 9 Blow Bend (F#6)' },
  91: { hole: 8, type: 'blow', label: 'Hole 9 Blow (G6)' },
  92: { hole: 8, type: 'overdraw', label: 'Hole 9 Overdraw (Ab6)' },

  // Octave 7 (Hole 10: Top Octave)
  93: { hole: 9, type: 'draw', label: 'Hole 10 Draw (A6)' },
  94: { hole: 9, type: 'bend', label: 'Hole 10 Blow Bend (Bb6)' },
  95: { hole: 9, type: 'bend', label: 'Hole 10 Blow Bend (B6)' },
  96: { hole: 9, type: 'blow', label: 'Hole 10 Blow (C7)' }
};

export function getHarmonicaNoteInfo(midiPitch) {
  if (RICHTER_C_MAP[midiPitch]) {
    return RICHTER_C_MAP[midiPitch];
  }
  // Transpose into 60-96 Richter octave range
  let p = midiPitch;
  while (p < 60) p += 12;
  while (p > 96) p -= 12;
  if (RICHTER_C_MAP[p]) {
    return RICHTER_C_MAP[p];
  }
  const norm = Math.max(0, Math.min(1, (midiPitch - 55) / 45));
  const hole = Math.min(9, Math.floor(norm * 10));
  return { hole, type: midiPitch % 2 === 0 ? 'blow' : 'draw', label: `Hole ${hole + 1}` };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Press the covers into a shallow arch with folded end wings. Leave the
// rear edge raised above the reed plates to form a continuous sound slot.
function coverShape() {
  const p = [], uv = [], indices = [];
  const rows = [[0.133, 0.049], [0.126, 0.054], [0.117, 0.068], [0.086, 0.095],
    [0.043, 0.108], [-0.018, 0.115], [-0.11, 0.107], [-0.133, 0.098], [-0.138, 0.086]];
  const sides = [-0.52, -0.509, -0.46, -0.44, -0.42, -0.399, -0.38, -0.35, 0,
    0.35, 0.38, 0.399, 0.42, 0.44, 0.46, 0.509, 0.52];
  for (const [j, [z, crest]] of rows.entries()) {
    for (const [i, x] of sides.entries()) {
      const fold = THREE.MathUtils.smoothstep(Math.abs(x), 0.35, 0.46);
      p.push(x, THREE.MathUtils.lerp(crest, 0.054, fold), z);
      uv.push(x + 0.5, j / (rows.length - 1));
      if (i && j) {
        const a = j * sides.length + i, b = a - sides.length;
        indices.push(b - 1, b, a, b - 1, a, a - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class Harmonica3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.position.y = 1.31;
    // Scale the covers, reeds, airflow and playing motion around the same anchor.
    this.group.scale.setScalar(0.6);
    this.root = new THREE.Group();
    this.group.add(this.root);
    scene.add(this.group);
    this.time = 0;
    const silver = polished(0xcddde9), brass = polished(0xffb53e);
    const dark = new THREE.MeshBasicMaterial({ color: 0x09080c });
    const pear = new THREE.MeshStandardMaterial({ color: 0x481906, roughness: 0.37 });
    const shell = new THREE.Group();
    this.root.add(shell);
    const add = (geometry, mat, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, y, z);
      shell.add(mesh);
      return mesh;
    };
    const bevels = scene.userData.sceneManager?.isMobilePerformanceMode ? 1 : 2;
    const box = (x, y, z, w, h, d, radius, mat) =>
      add(new RoundedBoxGeometry(w, h, d, bevels, radius), mat, x, y, z);
    box(0, 0, -0.054, 1.04, 0.082, 0.165, 0.01, pear);
    box(0, 0, 0.045, 0.87, 0.078, 0.06, 0.003, dark);
    for (let i = 0; i <= 10; i++) {
      const x = (i - 5) * 0.083;
      box(x, 0, 0.095, 0.021, 0.079, 0.103, 0.006, pear);
      box(x, 0, 0.145, 0.018, 0.081, 0.009, 0.004, brass);
    }
    for (const side of [-1, 1]) {
      box(side * 0.47, 0, 0, 0.109, 0.082, 0.289, 0.012, pear);
      box(0, side * 0.043, 0, 1.056, 0.012, 0.30, 0.006, brass);
      box(0, side * 0.053, 0.136, 1.04, 0.011, 0.016, 0.005, silver);
      const plate = add(coverShape(), silver, 0, 0, 0);
      // Keep the outward winding when baking both covers into one mesh.
      if (side < 0) plate.rotation.z = Math.PI;
      plate.castShadow = true;
      box(0, side * 0.096, -0.129, 0.73, 0.01, 0.015, 0.003, brass);
      for (const x of [-0.48, 0.48]) {
        add(new THREE.CylinderGeometry(0.018, 0.023, 0.011, 20), brass, x, side * 0.059, 0);
        for (const angle of [0, Math.PI / 2]) {
          box(x, side * 0.065, 0, 0.023, 0.002, 0.004, 0.001, dark).rotation.y = angle;
        }
      }
      // Thin stamped border and a diamond-shaped maker's cartouche.
      for (const z of [-0.076, 0.026]) {
        box(0, side * 0.112, z, 0.692, 0.005, 0.004, 0.002, brass);
      }
      for (const end of [-1, 1]) for (const half of [-1, 1]) {
        box(0.052 * end, side * 0.116, -0.024 + half * 0.017, 0.11, 0.005, 0.005, 0.002, brass)
          .rotation.y = end * half * 0.32;
      }
      for (const x of [-0.24, -0.19, -0.14, 0, 0.14, 0.19, 0.24]) {
        add(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 6), brass, x, side * 0.115, -0.024);
      }
    }
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * 0.083;
      for (const side of [-1, 1]) box(x, side * 0.035, 0.105, 0.062, 0.005, 0.074, 0.001, dark);
    }
    mergeStaticMeshes(shell, [...shell.children]);
    const jet = V(0.08, -0.34, 0.94);
    this.holes = Array.from({ length: 10 }, (_, index) => {
      const port = new THREE.Group();
      port.position.set((index - 4.5) * 0.083, 0, 0.15);
      this.root.add(port);
      const reed = new THREE.Group();
      reed.position.z = -0.072;
      port.add(reed);
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.006, 0.06), brass);
      tongue.position.z = 0.03;
      reed.add(tongue);
      const light = new THREE.Mesh(new RoundedBoxGeometry(0.061, 0.07, 0.003, 2, 0.006),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
      port.add(light);
      const nozzle = new THREE.Group();
      nozzle.scale.setScalar(1.85);
      port.add(nozzle);
      const air = new AirIntakeEffect(nozzle, { outwardDirection: jet, distance: 0.099, count: 7 });
      const vent = new THREE.Group();
      vent.position.set(port.position.x, 0.077, -0.13);
      vent.rotation.x = -0.96;
      this.root.add(vent);
      const waves = new BellWaves(vent, { radius: 0.024, thickness: 0.0026, tubular: true,
        travel: 0.18, growth: 2.4, duration: 0.44, color: 0xffcf68 });
      return { port, reed, light, air, waves };
    });
    this.reset();
  }

  reset() {
    this.notes = [];
    for (const h of this.holes) {
      h.note = null;
      h.strength = h.hold = 0;
      h.light.visible = false;
      h.air.stop(true);
      h.waves.reset();
      h.reed.rotation.x = 0;
    }
    this.update(0);
  }

  _sound(h, note) {
    h.note = note;
    const draw = note.type === 'draw' || note.type === 'overdraw' || (note.type === 'bend' && note.hole < 6);
    h.air.reverse = draw;
    h.air.start(note.velocity);
    const color = note.type === 'bend' ? 0xff9b36 : draw ? 0x5aefff : 0xffd479;
    h.light.material.color.setHex(color);
    for (const ring of h.air.rings) ring.material.color.setHex(draw ? 0x62deff : 0xffdc90);
    h.reedDirection = draw ? -1 : 1;
  }

  onNoteOn(pitch, velocity = 0.8, time = 0, track, duration = 0.5) {
    const { hole, type } = getHarmonicaNoteInfo(pitch);
    const note = { pitch, track, end: time + duration, hole, type, velocity };
    this.notes.push(note);
    const h = this.holes[hole];
    this._sound(h, note);
    h.hold = 0.07;
    h.waves.emit(velocity);
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    let index = -1;
    for (const [i, n] of this.notes.entries()) {
      if (n.pitch === pitch && n.track === track && (index < 0 || n.end < this.notes[index].end)) index = i;
    }
    if (index < 0) return;
    const [released] = this.notes.splice(index, 1);
    const h = this.holes[released.hole];
    const note = this.notes.findLast(n => n.hole === released.hole);
    if (note) this._sound(h, note);
    else h.note = null;
  }

  update(dt) {
    this.time += dt;
    let power = 0;
    for (const h of this.holes) {
      const active = h.note || h.hold > 0;
      h.hold = Math.max(0, h.hold - dt);
      if (!active && h.air.active) h.air.stop();
      h.strength = THREE.MathUtils.damp(h.strength, active ? h.air.velocity : 0, active ? 38 : 14, dt);
      power = Math.max(power, h.strength);
      h.reed.rotation.x = (h.reedDirection || 1) * h.strength * (0.24 + 0.16 * Math.sin(this.time * 80));
      h.light.visible = h.strength > 0.008;
      h.light.material.opacity = 0.8 * h.strength;
      h.air.update(dt);
      h.waves.update(dt);
    }
    this.root.position.y = 0.013 * Math.sin(this.time * 1.42) + power * 0.02;
    this.root.rotation.set(0.058 + power * 0.047, 0.17 + 0.06 * Math.sin(this.time), -0.08 + 0.028 * power);
  }
}
