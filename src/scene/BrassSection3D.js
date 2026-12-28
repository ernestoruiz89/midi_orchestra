import * as THREE from 'three';
import { buildSectionStage } from './SectionStage.js';
import { OrchestralSection } from './OrchestralSection.js';
import { brassBuilder, moveRotor } from './BrassModels.js';

// High to low. Slide travel clears the tuba and the two horn bells.
const PLACES = [
  // kind, finish, x, y, z, scale, yaw, pitch, roll
  ['trumpet', 'gold',   -1.04, 2.00, -0.32, 1.52, 0.76, 0.07, -0.15],
  ['trumpet', 'nickel',  0.00, 2.04, -0.46, 1.55, 0.57, 0.03, -0.14],
  ['trumpet', 'gold',    1.04, 2.00, -0.32, 1.52, Math.PI - 0.76, 0.07, -0.15],
  ['horn',    'copper', -0.91, 0.77,  0.08, 1.42, -0.43, -0.20, -0.08],
  ['horn',    'gold',    0.91, 0.77,  0.08, 1.42, 0.43, -0.20, -0.08],
  ['trombone','gold',   -0.90, 1.39, -0.27, 1.04, 0.82, 0.03, 0.045],
  ['trombone','copper',  0.90, 1.39, -0.27, 1.04, Math.PI - 0.82, 0.03, 0.045],
  ['tuba',    'gold',   -0.11, 0.77,  0.19, 1.22, 0.09, 0.43, 0.08]
];

function section(name) {
  const label = name.replaceAll('_', ' ');
  let seats;
  if (/\b(?:trumpets?|trompetas?|cornets?)\b/i.test(label)) seats = [0, 1, 2];
  else if (/\b(?:horns?|trompas?|cornos?)\b/i.test(label)) seats = [3, 4];
  else if (/\b(?:tromb[oó]n(?:es?)?|tbones?|posaunen?)\b/i.test(label)) seats = [5, 6];
  else if (/\btubas?\b/i.test(label)) return [7];
  else return null;
  const number = label.match(/\b(III|II|I|[123])\b/i)?.[1].toUpperCase();
  const index = ({ I: 1, II: 2, III: 3 }[number] ?? Number(number)) - 1;
  return seats[index] !== undefined ? [seats[index]] : seats;
}

// Concert pitches of usable open partials. Lower the next partial by 0–6
// semitones. Only fold octaves for the mechanism, never for the audio.
const PARTIALS = {
  trumpet: [58, 65, 70, 74, 77, 82],
  horn: [41, 48, 53, 57, 60, 65, 69, 72, 77],
  trombone: [46, 53, 58, 62, 65, 70, 74],
  tuba: [34, 41, 46, 50, 53, 58]
};
const VALVES = [0, 2, 1, 3, 6, 5, 7]; // bits 1, 2, 4 represent valves I, II, III
const FOUR_VALVES = [0, 2, 1, 3, 6, 8, 10]; // IV replaces I + III on the tuba

function fingering(pitch, { kind, extensions }) {
  const series = PARTIALS[kind];
  while (pitch < series[0] - 6) pitch += 12;
  while (pitch > series.at(-1)) pitch -= 12;
  const steps = series.find(note => note >= pitch) - pitch;
  if (extensions) return { extension: extensions[steps] };
  return { mask: (kind === 'tuba' ? FOUR_VALVES : VALVES)[steps] };
}

function pose(p, dt, time) {
  if (p.attack) {
    p.breath = p.pulse.velocity;
    p.hold = 0.055;
    p.attack = false;
  }
  const note = p.note || (p.hold > 0 ? p.pulse : null);
  p.hold = Math.max(0, p.hold - dt);
  p.breath *= Math.exp(-dt * 8);
  p.pressure = THREE.MathUtils.damp(p.pressure, note?.velocity ?? 0, 14, dt);
  for (const [i, valve] of p.valves.entries()) {
    const down = (note?.mask & (1 << i)) !== 0;
    valve.travel = THREE.MathUtils.damp(valve.travel, down ? 1 : 0, down ? 52 : 39, dt);
    if (valve.rotor) {
      moveRotor(valve);
    } else {
      valve.group.position.y = valve.baseY - valve.travel * (p.kind === 'tuba' ? 0.023 : 0.019);
    }
  }
  if (p.slide) {
    const x = p.slide.position.x;
    const dx = THREE.MathUtils.damp(x, -(note?.extension ?? 0), 29, dt) - x;
    p.slide.position.x += THREE.MathUtils.clamp(dx, -5 * dt, 5 * dt);
  }
  const float = Math.sin(time * 1.42 + p.phase);
  const lift = p.pressure * 0.023 + p.breath * 0.014;
  p.root.position.set(p.x, p.y + 0.015 * float + lift, p.z + 0.4 * lift);
  p.root.rotation.set(p.pitch - lift, p.yaw + 0.023 * Math.sin(time * 0.91 + p.phase),
    p.roll + 0.012 * float - 1.6 * lift, 'YXZ');
}

export class BrassSection3D extends OrchestralSection {
  constructor(scene) {
    super('brass', section, fingering);
    this.group = new THREE.Group();
    this.group.name = 'brass';
    scene.add(this.group);
    buildSectionStage(this.group, 'brass');
    const build = brassBuilder();
    this.players = PLACES.map(([kind, finish, x, y, z, scale, yaw, pitch, roll], seat) => {
      const model = build(kind, finish);
      model.root.name = kind + '-' + seat;
      model.root.scale.setScalar(scale);
      if (seat === 3) model.root.scale.x *= -1;
      this.group.add(model.root);
      return { ...model, kind, seat, x, y, z, yaw, pitch, roll, phase: seat * 2.39 };
    });
    this.reset();
  }

  reset() {
    this.notes.length = 0;
    for (const p of this.players) {
      p.note = p.pulse = null;
      p.attack = false;
      p.hold = p.pressure = p.breath = 0;
      for (const v of p.valves) v.travel = 0;
      if (p.slide) p.slide.position.x = 0;
      pose(p, 0, this.time);
    }
  }

  update(dt) {
    this.time += dt;
    for (const p of this.players) pose(p, dt, this.time);
  }
}
