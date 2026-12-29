import * as THREE from 'three';
import { buildWoodwind } from './WoodwindModels.js';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BellWaves } from './BellWaves.js';

const silver = new THREE.Color(0xe4e9f2);
const warm = new THREE.Color(0xffbf60);

const MODELS = {
  // Model length in cm, on-stage length in metres, pitch, yaw and roll.
  flute:       [67.0, 1.47, -0.33, -0.23,  1.75],
  clarinet:    [67.0, 1.34, -0.48,  0.26,  0.34],
  piccolo:     [67.6, 0.98,  0.01, -0.15, 1.42],
  oboe:        [63.0, 1.18, -0.19,  0.22, -0.14],
  englishHorn: [84.5, 1.35, -0.16, -0.22, 0.14],
  bassoon:     [122,  1.74,  0.09, -0.30, 0.036]
};

// Six main finger holes, ordered from the top of the bore to the foot.
// Model the main fingerings and register changes, not alternate fingerings.
// Accidentals also move the side, trill and foot pads on each instrument.
const PICCOLO =  [63, 55, 31, 23, 15,  7,  7,  3,  3,  1,  1,  0];
const REED =     [63, 63, 31, 23, 15,  7,  7,  3,  3,  1,  2,  0];
const BASSOON =  [63, 47, 31, 23, 15,  7,  7,  3,  5,  1,  2,  0];
// Lowest concert pitch, six-hole reference pitch, register interval and chart.
const REGISTER = {
  piccolo: [74, 74, 12, PICCOLO],
  oboe: [58, 62, 12, REED], englishHorn: [52, 55, 12, REED],
  bassoon: [34, 41, 12, BASSOON]
};
const AUXILIARY = [0, 9, 0, 10, 0, 0, 8, 0, 7, 0, 11, 0];

function fingering(pitch, kind) {
  const [bottom, reference, interval, chart] = REGISTER[kind];
  while (pitch < bottom) pitch += 12;
  while (pitch > bottom + 37) pitch -= 12;
  const upper = pitch >= bottom + interval;
  const local = pitch - (upper ? interval : 0);
  const step = Math.max(0, local - reference) % 12;
  let mask = chart[step];
  if (AUXILIARY[step]) mask |= 1 << AUXILIARY[step];
  if (local < reference) {
    for (let i = 0; i < Math.min(3, reference - local); i++) mask |= 1 << (12 + i);
    if (reference - local > 3) mask |= 1 << 11;
  }
  if (kind === 'piccolo') {
    // The little finger operates the D-sharp lever and the two foot rollers.
    if (step !== 0) mask |= 1 << 12;
    if (step === 1 || step === 6) mask |= 1 << 13;
    if (step === 1 && local > reference) mask |= 1 << 14;
  }
  if (upper) mask |= 1 << 6;
  if (local >= reference + 12) mask |= 1 << 10;
  if (pitch >= bottom + interval + 12) mask = (mask ^ 1) | (1 << 7);
  return mask;
}

export class Woodwind3D {
  constructor(scene, kind, chart = fingering, finish) {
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
    this.time = 0;
    this._resetMotion();
  }

  reset() {
    this._resetMotion();
  }

  _resetMotion() {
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
  }

  update(dt) {
    this.time += dt;
    this._pose(dt);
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
      key.travel = THREE.MathUtils.damp(key.travel, pressed ? 1 : 0, pressed ? 55 : 43, dt);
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

// Flute and clarinet share the same pressure, key highlights and note lifecycle.
// Effect anchors live on the instrument and rotate with its bore.
export class WoodwindWithAir3D extends Woodwind3D {
  constructor(scene, kind, chart, { intake, wave, finish }) {
    super(scene, kind, chart, finish);
    this.airIntake = new AirIntakeEffect(this.root.getObjectByName('mouthpiece-opening'), intake);
    this.waves = new BellWaves(this.root.getObjectByName('bell-opening'), wave);
  }

  onNoteOn(pitch, velocity = 0.8, time, track, duration) {
    super.onNoteOn(pitch, velocity, time, track, duration);
    this.airIntake.start(velocity);
    this.waves.emit(this.airIntake.velocity);
  }

  onNoteOff(pitch, force, track) {
    super.onNoteOff(pitch, force, track);
    if (this.note) this.airIntake.start(this.note.velocity);
    else if (!this.hold && !this.attack) this.airIntake.stop();
  }

  reset() {
    super.reset();
    this.airIntake.stop(true);
    this.waves.reset();
    this._lightKeys();
  }

  _lightKeys() {
    // A warm reflection follows the key's actual travel, including the release.
    for (const key of this.keys) key.finish.color.lerpColors(silver, warm, key.travel);
  }

  update(dt) {
    super.update(dt);
    this._lightKeys();
    if (!this.note && !this.hold && this.airIntake.active) this.airIntake.stop();
    this.airIntake.update(dt);
    this.waves.update(dt);
  }
}
