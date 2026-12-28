import * as THREE from 'three';
import { OrchestralSection } from './OrchestralSection.js';
import { woodwindSeats } from '../audio/WoodwindParts.js';
import { buildSectionStage } from './SectionStage.js';
import { woodwindBuilder } from './WoodwindModels.js';

// In descending voice order, with the long bassoon joints on either side.
const PLACES = [
  // instrument, centre, height in cm, displayed size in m, yaw, tilt, roll
  ['piccolo',       0.739, 2.087, -0.206, 67.6, 0.978, -0.15, 0.01, 1.42],
  ['flute',        -0.518, 2.087, -0.206, 67.6, 1.374,  0.15, 0.02, 1.69],
  ['oboe',         -0.835, 1.130, 0.001, 63.0, 1.30,  0.22, -0.19, -0.14],
  ['clarinet',     -0.285, 1.132, 0.295, 69.5, 1.26,  0.13, -0.20, -0.065],
  ['clarinet',      0.285, 1.132, 0.295, 69.5, 1.26, -0.13, -0.20,  0.065],
  ['englishHorn',   0.835, 1.132, 0.001, 84.5, 1.43, -0.22, -0.16,  0.14],
  ['bassoon',      -1.474, 1.339, -0.489, 122,  1.91,  0.38,  0.09, -0.036],
  ['bassoon',       1.474, 1.339, -0.489, 122,  1.91, -0.38,  0.09,  0.036]
];

// Six main finger holes, ordered from the top of the bore to the foot.
// Model the main fingerings and register changes, not alternate fingerings.
// Accidentals also move the side, trill and foot pads on each instrument.
const FLUTE =    [63, 55, 31, 23, 15,  7,  7,  3,  3,  1,  1,  0];
const REED =     [63, 63, 31, 23, 15,  7,  7,  3,  3,  1,  2,  0];
const CLARINET = [63, 55, 31, 31, 15,  7, 11,  3,  3,  1,  1,  0];
const BASSOON =  [63, 47, 31, 23, 15,  7,  7,  3,  5,  1,  2,  0];
// Lowest concert pitch, six-hole reference pitch, register interval and chart.
const REGISTER = {
  piccolo: [74, 74, 12, FLUTE], flute: [60, 62, 12, FLUTE],
  oboe: [58, 62, 12, REED], englishHorn: [52, 55, 12, REED],
  clarinet: [50, 53, 19, CLARINET], bassoon: [34, 41, 12, BASSOON]
};
const AUXILIARY = [0, 9, 0, 10, 0, 0, 8, 0, 7, 0, 11, 0];

function fingering(pitch, { kind }) {
  const [bottom, reference, interval, chart] = REGISTER[kind];
  while (pitch < bottom) pitch += 12;
  while (pitch > bottom + 37) pitch -= 12;
  // The clarinet overblows at the twelfth. The other families use octaves.
  const upper = pitch >= bottom + interval;
  const local = pitch - (upper ? interval : 0);
  const step = Math.max(0, local - reference) % 12;
  let mask = chart[step];
  if (AUXILIARY[step]) mask |= 1 << AUXILIARY[step];
  if (local < reference) {
    for (let i = 0; i < Math.min(3, reference - local); i++) mask |= 1 << (12 + i);
    if (reference - local > 3) mask |= 1 << 11;
  }
  if (kind === 'flute' || kind === 'piccolo') {
    // The little finger operates the D-sharp lever and the two foot rollers.
    if (step !== 0) mask |= 1 << 12;
    if (step === 1 || step === 6) mask |= 1 << 13;
    if (step === 1 && local > reference) mask |= 1 << 14;
  }
  if (upper) mask |= 1 << 6;
  if (local >= reference + 12) mask |= 1 << 10;
  if (pitch >= bottom + interval + 12) mask = (mask ^ 1) | (1 << 7);
  return { mask };
}

function pose(player, dt, time) {
  if (player.attack) {
    player.accent = player.pulse.velocity;
    player.hold = 0.057;
    player.attack = false;
  }
  const note = player.note || (player.hold > 0 ? player.pulse : null);
  player.hold = Math.max(0, player.hold - dt);
  player.accent *= Math.exp(-9 * dt);
  player.breath = THREE.MathUtils.damp(player.breath, note?.velocity ?? 0, 13, dt);
  for (const key of player.keys) {
    const pressed = Boolean(note && (note.mask & (1 << key.index)));
    key.travel = THREE.MathUtils.damp(key.travel, pressed ? 1 : 0, pressed ? 55 : 43, dt);
    // Trill and octave vents spring closed, main rings spring open.
    const opening = key.index >= 6 && key.index < 12 ? key.travel : 1 - key.travel;
    key.pivot.rotation.y = key.angle + key.side * opening * key.lift;
    if (key.touch) key.touch.rotation.x = -0.205 * key.travel;
  }
  const { x, y, z, pitch, yaw, roll, phase, root } = player;
  const sway = Math.sin(time * 1.29 + phase);
  const lift = player.breath * 0.028 + player.accent * 0.017;
  root.position.set(x, y + 0.016 * sway + lift, z + 0.9 * lift);
  root.rotation.set(pitch - lift * 1.6, yaw + Math.sin(time * 0.97 + phase) * 0.043,
    roll + 0.013 * sway + lift * (x < 0 ? 0.65 : -0.65), 'YXZ');
}

export class WoodwindSection3D extends OrchestralSection {
  constructor(scene) {
    super('woodwinds', woodwindSeats, fingering);
    this.group = new THREE.Group();
    this.group.name = 'woodwinds';
    scene.add(this.group);
    buildSectionStage(this.group, 'woodwinds');
    const build = woodwindBuilder();
    this.players = PLACES.map(([kind, x, y, z, length, size, yaw, pitch, roll], seat) => {
      const { body, keys } = build(kind);
      const root = new THREE.Group();
      root.name = kind + '-' + seat;
      root.scale.setScalar(size / length);
      if (seat === 6) root.scale.x *= -1;
      const width = kind === 'bassoon' ? 1.03 : 1.16;
      body.scale.set(width, 1, width);
      body.position.y = -length / 2;
      root.add(body);
      this.group.add(root);
      return { kind, seat, root, body, keys, x, y, z, yaw, pitch, roll, phase: seat * 2.39 };
    });
    this.reset();
  }

  reset() {
    this.notes.length = 0;
    for (const player of this.players) {
      player.note = player.pulse = null;
      player.attack = false;
      player.hold = player.breath = player.accent = 0;
      for (const key of player.keys) key.travel = 0;
      pose(player, 0, this.time);
    }
  }

  update(dt) {
    this.time += dt;
    for (const player of this.players) pose(player, dt, this.time);
  }
}
