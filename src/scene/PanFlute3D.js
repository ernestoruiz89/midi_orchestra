import * as THREE from 'three';
import { buildPanFlute, pipeDepth } from './PanFluteGeometry.js';

const { clamp, smootherstep } = THREE.MathUtils;
const LIP_HEIGHT = 0.397;

// A single player follows the newest voice. At a simultaneous attack, take
// the strongest note, then the upper voice. Audio still receives every note.
function phrasing(events, id) {
  const notes = [];
  let low = 127, high = 0;
  for (const e of events) {
    if (e.type !== 'on' || (e.instanceId || e.instrument) !== id) continue;
    const n = { time: e.time, end: e.time + e.duration, midi: e.midi, velocity: e.velocity };
    low = Math.min(low, n.midi);
    high = Math.max(high, n.midi);
    const last = notes.at(-1);
    if (last?.time === n.time) {
      if (last.velocity > n.velocity || (last.velocity === n.velocity && last.midi >= n.midi)) continue;
      notes.pop();
    }
    notes.push(n);
  }
  // Choose a two-octave rack for this part. Fold only outliers, by octaves.
  const base = high - low <= 24 ? clamp(60, high - 24, low) : Math.round((high + low) / 2) - 12;
  const phrase = [], held = [];
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    let index = note.midi - base;
    while (index < 0) index += 12;
    while (index > 24) index -= 12;
    note.index = index;
    phrase.push(note);
    held.push(note);
    const next = notes[i + 1]?.time ?? Infinity;
    // Return to a held note after an ornament, ignoring short release overlaps.
    while (held.length && held.at(-1).end <= next) {
      const time = held.pop().end;
      while (held.length && held.at(-1).end <= time) held.pop();
      if (held.length && Math.min(held.at(-1).end, next) - time > 0.045) {
        phrase.push({ ...held.at(-1), time });
      }
    }
  }
  return phrase;
}

export class PanFlute3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'panFlute';
    this.group.position.y = 1.33;
    scene.add(this.group);
    this.body = new THREE.Group();
    this.group.add(this.body);
    const { pipes, fringe } = buildPanFlute(this.body);
    this.pipes = pipes;
    this.fringe = fringe;
    this.lip = new THREE.Vector3(0, LIP_HEIGHT, 0);
    this.contact = new THREE.Vector3();
    this.rest = new THREE.Vector3();
    this.setScore([]);
  }

  setScore(events, id = 'panFlute') {
    this.phrase = phrasing(events, id);
    this.reset();
  }

  reset() {
    this.note = null;
    this.previousTime = -Infinity;
    this._pose(this.rest, this.rest, 0, 0, 0, 0);
  }

  update(delta, transport) {
    if (!transport || !this.phrase.length) return;
    const t = transport.currentTime;
    if (!transport.isPlaying && t === 0) {
      if (this.previousTime !== -Infinity) this.reset();
      return;
    }
    if (this.previousTime === t) return;
    this.renderAt(t, this.previousTime);
    this.previousTime = t;
  }

  renderAt(time, previousTime = time) {
    // Song time, not wall time, drives both the movement and the breathing.
    // Binary search keeps seeks and changes of playback speed deterministic.
    let lo = 0, hi = this.phrase.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.phrase[mid].time <= time) lo = mid + 1;
      else hi = mid;
    }
    const current = this.phrase[lo - 1], next = this.phrase[lo];
    // Show the exact contact for one frame even on a very short attack.
    if (current && previousTime < current.time && time - previousTime < 0.15) time = current.time;
    let from = current ? this.pipes[current.index].mouth : this.rest;
    let to = from, slide = 0;
    const age = current ? time - current.time : 0;
    const release = current ? Math.max(0, time - current.end) : 0;
    let air = current ? current.velocity * Math.exp(-release * 14) : 0;
    const pulse = air * Math.exp(-age * 17);
    this.note = current && time < current.end ? current : null;

    const longRest = current && (!next || next.time - current.end > 0.93);
    if (longRest && release > 0.18) {
      to = this.rest;
      slide = smootherstep(release, 0.18, 0.60);
    }
    if (next) {
      const dest = this.pipes[next.index].mouth;
      const start = longRest ? this.rest : from;
      const travel = 0.062 + Math.abs(dest.x - start.x) * 0.17;
      const lead = Math.min(travel, current ? (next.time - current.time) * 0.55 : travel);
      if (time > next.time - lead) {
        from = start;
        to = dest;
        slide = smootherstep(time, next.time - lead, next.time);
        air = THREE.MathUtils.lerp(air, next.velocity * 0.7, slide);
      }
    }
    this._pose(from, to, slide, air, pulse, time);
  }

  _pose(from, to, slide, air, pulse, time) {
    const pivot = this.contact.lerpVectors(from, to, slide);
    // Follow the curved row even on wide leaps across the middle pipes.
    pivot.z = pipeDepth(pivot.x);
    const sweep = (to.x - from.x) * 4 * slide * (1 - slide);
    // Pivot about the blowing edge. Rolling the rack or leaning into the
    // attack never displaces the selected mouth from the player's lips.
    const pitch = 0.17 + 0.046 * air + 0.047 * pulse + 0.009 * Math.sin(5.5 * time);
    const yaw = -0.58 * pivot.x + 0.022 * Math.sin(2.1 * time) * air;
    const roll = 0.043 + 0.077 * sweep + 0.028 * pulse + 0.009 * Math.sin(3.7 * time);
    this.body.rotation.set(pitch, yaw, roll, 'YXZ');
    this.body.position.copy(pivot).applyQuaternion(this.body.quaternion).negate().add(this.lip);
    this.fringe.rotation.set(-pitch, 0, -roll + 0.32 * sweep + 0.019 * Math.sin(6 * time));
  }
}
