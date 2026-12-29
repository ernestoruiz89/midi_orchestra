import * as THREE from 'three';
import { buildWoodwind } from './WoodwindModels.js';
import { recorderFingering } from './RecorderModel.js';
import { oboeFingering, HALF_HOLE } from './OboeModel.js';
import { fluteFingering } from './FluteModel.js';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BellWaves } from './BellWaves.js';

const silver = new THREE.Color(0xe4e9f2);
const warm = new THREE.Color(0xffbf60);

const MODELS = {
  // Model length in cm, on-stage length in metres, pitch, yaw and roll.
  recorder:    [32.1, 1.05, -0.38, -0.12, 0.26],
  flute:       [67.0, 1.47, -0.33, -0.23,  1.75],
  clarinet:    [67.0, 1.34, -0.48,  0.26,  0.34],
  piccolo:     [67.6, 0.98,  -0.31, -0.18, 1.39],
  oboe:        [63.0, 1.26, -0.43,  0.25, -0.245],
  englishHorn: [84.5, 1.4, -0.37, -0.18, 0.24],
  bassoon:     [122,  1.74,  0.34, -0.38, 0.087]
};

// Effect distances are local metres before the stage scale is applied.
const reedWave = radius => ({ radius, thickness: 0.0023, tubular: true, color: 0xffdf79, duration: 0.51, travel: -0.123, growth: 2.55 });
const WIND_MECHANICS = {
  recorder: { chart: recorderFingering, intake: { distance: 0.049, count: 8 }, wave: { ...reedWave(0.017), thickness: 0.00117, travel: -0.057 } },
  oboe: { chart: oboeFingering, intake: { distance: 0.094 }, wave: reedWave(0.034) },
  englishHorn: { chart: oboeFingering, intake: { distance: 0.116 }, wave: reedWave(0.022) },
  piccolo: { chart: fluteFingering, intake: { outwardDirection: new THREE.Vector3(0.62, 0, 0.78), distance: 0.12 },
    wave: { ...reedWave(0.014), travel: -0.114, thickness: 0.0016, growth: 3.72 } },
  bassoon: { chart: bassoonFingering, intake: { distance: 0.13, count: 8 }, wave: { ...reedWave(0.042), travel: 0.18 } }
};

function bassoonFingering(n) {
  while (n < 34) n += 12;
  while (n > 82) n -= 12;
  const whisper = 1 << 12, lowF = 1 << 13, lowE = 1 << 14;
  const lowD = 1 << 15, lowC = 1 << 16, lowB = 1 << 17, lowBb = 1 << 18;
  const cs = 1 << 6, eb = 1 << 7, fs = 1 << 8, gs = 1 << 9, bb = 1 << 10, highA = 1 << 11;
  if (n <= 41) {
    let mask = 63 | lowF;
    if (n <= 40) mask |= lowE;
    if (n <= 39) mask |= lowD;
    if (n <= 37) mask |= lowC;
    if (n <= 35) mask |= lowB;
    if (n === 34) mask |= lowBb;
    if (n === 37) mask |= cs;
    if (n === 39) mask |= eb;
    return n >= 40 ? mask | whisper : mask;
  }
  const low = [63 | fs | lowF, 63, 63 | gs, 31, 31 | bb, 15, 7, 7 | lowD | cs, 3, 5, 1, 0];
  if (n < 54) return whisper | low[n - 42];
  if (n < 57) return whisper | HALF_HOLE | low[n - 54] | (n === 55 ? eb : 0);
  if (n < 63) return low[n - 54];
  return [59, 61 | eb, 29 | eb, 30 | eb | bb, 15 | HALF_HOLE | eb | whisper | lowF,
    39 | HALF_HOLE | eb | whisper, 39 | highA | cs | eb, 31 | highA | cs | eb | lowF,
    15 | highA | cs, 7 | highA, 7 | highA | cs, 3 | highA, 5 | highA | eb,
    1 | highA, highA | eb, 30 | highA | bb, 14 | highA | eb, 38 | highA | eb,
    39 | highA | eb, 31 | highA | eb][n - 63];
}

export class Woodwind3D {
  constructor(scene, kind, { chart, intake, wave, finish } = WIND_MECHANICS[kind]) {
    this.fingering = chart;
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = kind;
    this.group.position.y = kind === 'piccolo' || kind === 'flute' ? 1.42 : 1.28;
    scene.add(this.group);
    const [length, size] = MODELS[kind];
    const { body, keys } = buildWoodwind(kind, finish);
    this.keys = keys;
    this.root = new THREE.Group();
    this.root.scale.setScalar(size / length);
    const width = kind === 'bassoon' ? 1.03 : 1.16;
    body.scale.set(width, 1, width);
    body.position.y = -length / 2;
    this.root.add(body);
    this.group.add(this.root);
    this.airIntake = new AirIntakeEffect(body.getObjectByName('mouthpiece-opening'), intake);
    this.waves = new BellWaves(body.getObjectByName('bell-opening'), wave);
    this.time = 0;
    this.reset();
  }

  reset() {
    this.airIntake.stop(true);
    this.waves.reset();
    this.notes = [];
    this.note = this.pulse = null;
    this.attack = false;
    this.hold = this.breath = this.accent = 0;
    for (const key of this.keys) key.travel = 0;
    this._pose(0);
  }

  onNoteOn(pitch, velocity = 0.8, time = 0, track, duration = 0.5) {
    this.note = { pitch, velocity, end: time + duration, track, mask: this.fingering(pitch, this.kind) };
    this.notes.push(this.note);
    this.pulse = this.note;
    this.attack = true;
    this.airIntake.start(velocity);
    this.waves.emit(this.airIntake.velocity);
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    // Overlapping notes use the latest fingering. Releasing an older note
    // must not open the keys of a newer attack on this channel.
    let index = -1;
    for (const [i, n] of this.notes.entries()) {
      if (n.track === track && n.pitch === pitch && (index < 0 || n.end < this.notes[index].end)) index = i;
    }
    if (index < 0) return;
    this.notes.splice(index, 1);
    this.note = this.notes.at(-1) ?? null;
    if (this.note) this.airIntake.start(this.note.velocity);
    else if (!this.hold && !this.attack) this.airIntake.stop();
  }

  update(dt) {
    this.time += dt;
    this._pose(dt);
    if (!this.note && !this.hold && this.airIntake.active) this.airIntake.stop();
    this.airIntake.update(dt);
    this.waves.update(dt);
  }

  _pose(dt) {
    if (this.attack) {
      this.accent = this.pulse.velocity;
      this.hold = 0.057;
      this.attack = false;
    }
    const note = this.note || (this.hold > 0 ? this.pulse : null);
    this.hold = Math.max(0, this.hold - dt);
    this.accent *= Math.exp(-9 * dt);
    this.breath = THREE.MathUtils.damp(this.breath, note?.velocity ?? 0, 13, dt);
    for (const key of this.keys) {
      const pressed = Boolean(note && (note.mask & (1 << key.index)));
      const partial = note && ((key.index === 0 && (note.mask & HALF_HOLE)) ||
        (key.cover && key.index === 9 && (note.mask & (1 << 10))));
      const target = partial ? 0.56 : pressed ? 1 : 0;
      key.travel = THREE.MathUtils.damp(key.travel, target, target ? 55 : 43, dt);
      if (key.cover) {
        key.cover.visible = key.travel > 0.01;
        key.cover.scale.setScalar(key.travel);
        continue;
      }
      key.finish.color.lerpColors(silver, warm, key.travel);
      // Trill and octave vents spring closed, main rings spring open.
      const opening = key.index >= 6 && key.index < 12 ? key.travel : 1 - key.travel;
      key.pivot.rotation.y = key.angle + key.side * opening * key.lift;
      if (key.touch) key.touch.rotation.x = -0.205 * key.travel;
    }
    const [, , pitch, yaw, roll] = MODELS[this.kind];
    const sway = Math.sin(this.time * 1.29);
    const lift = this.breath * 0.028 + this.accent * 0.017;
    this.root.position.set(0, 0.016 * sway + lift, 0.9 * lift);
    this.root.rotation.set(pitch - lift * 1.6, yaw + Math.sin(this.time * 0.97) * 0.043,
      roll + 0.013 * sway - lift * 0.65, 'YXZ');
  }
}
