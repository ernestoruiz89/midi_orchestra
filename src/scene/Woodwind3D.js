import * as THREE from 'three';
import { buildWoodwind } from './WoodwindModels.js';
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
export const reedWave = radius => ({ radius, thickness: 0.0023, tubular: true, color: 0xffdf79, duration: 0.51, travel: -0.123, growth: 2.55 });
export const HALF_HOLE = 1 << 20;

export class Woodwind3D {
  constructor(scene, kind, { chart, intake, wave, finish, build, addCup }) {
    this.fingering = chart;
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = kind;
    this.group.position.y = kind === 'piccolo' || kind === 'flute' ? 1.42 : 1.28;
    scene.add(this.group);
    const [length, size] = MODELS[kind];
    const { body, keys } = buildWoodwind(kind, finish, build, addCup);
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
