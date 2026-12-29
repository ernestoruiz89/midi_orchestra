// The two hands share a single keyboard. Keep the complete performance in song
// time so pauses, speed changes and jumps don't leave wall-clock tweens running.
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => x * x * (3 - 2 * x);
const rest = [-0.308, -0.091, 0.091, 0.308].map((x, i) => ({
  x, z: i === 0 || i === 3 ? 0.095 : 0.038, velocity: 0
}));
const slots = [
  [], [[0], [1], [2], [3]],
  [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]],
  [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]], [[0, 1, 2, 3]]
];

// Last change at or before time. Every lookup also works when seeking backwards.
function at(list, time) {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].time <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

function assign(chord, previous, interval) {
  // Keep the two outer voices and the strongest inner attacks if the score
  // exceeds four simultaneous strikes. All notes still sound and excite bars.
  const ordered = [...chord.values()].sort((a, b) => a.x - b.x);
  if (ordered.length > 4) {
    const inner = ordered.slice(1, -1).sort((a, b) => b.velocity - a.velocity).slice(0, 2);
    ordered.splice(1, ordered.length - 2, ...inner.sort((a, b) => a.x - b.x));
  }
  let best, cost = Infinity;
  for (const indices of slots[ordered.length]) {
    const pose = Array(4);
    indices.forEach((slot, i) => { pose[slot] = ordered[i]; });
    let score = 0;
    for (let i = 0; i < 4; i++) {
      const prev = previous[i];
      if (!pose[i]) {
        // Keep idle mallets clear of both the moving pair and their neighbours.
        const next = indices.find(s => s > i);
        const left = i ? pose[i - 1].x + 0.055 : -0.765;
        const right = next === undefined ? 0.765 : pose[next].x - 0.055 * (next - i);
        if (right < left) { score = Infinity; break; }
        const x = Math.max(left, Math.min(right, prev.x * 0.8 + rest[i].x * 0.2));
        pose[i] = { x, z: prev.z * 0.68 + rest[i].z * 0.32, velocity: 0 };
      } else if (prev.velocity) {
        // Alternating sticks make single-note rolls possible.
        score += (pose[i].x === prev.x ? 1.45 : 0.35) * clamp(1 - interval / 0.23);
      }
      score += Math.abs(pose[i].x - prev.x) + 0.38 * Math.abs(pose[i].z - prev.z);
      score += 0.08 * Math.abs(pose[i].x - rest[i].x);
      if (i % 2) score += 0.7 * Math.max(0, pose[i].x - pose[i - 1].x - 0.38);
    }
    if (score < cost) { best = pose; cost = score; }
  }
  return best;
}

export class VibraphonePerformance {
  constructor(events, bars) {
    this.poses = [];
    this.pedal = [];
    this.hits = new Map();
    const channels = new Set();
    let chord = new Map(), start = -Infinity;
    const finish = () => {
      if (!chord.size) return;
      const prev = this.poses.at(-1);
      const gap = prev ? start - prev.time : Infinity;
      const points = assign(chord, gap > 1.15 ? rest : prev.points, gap);
      this.poses.push({ time: start, points });
      chord.clear();
    };
    const holds = [];
    for (const e of events) {
      if (e.type !== 'on' || e.instanceId !== 'vibraphone') continue;
      channels.add(e.channel);
      // Octave displacement is visual only. F3..F6 is the physical range.
      let pitch = e.midi;
      while (pitch < 53) pitch += 12;
      while (pitch > 89) pitch -= 12;
      const bar = bars.get(pitch);
      if (e.time - start > 0.001) {
        finish();
        start = e.time;
      }
      if ((chord.get(pitch)?.velocity ?? -1) < e.velocity) {
        chord.set(pitch, { x: bar.x, z: bar.z, velocity: e.velocity });
      }
      if (!this.hits.has(pitch)) this.hits.set(pitch, []);
      this.hits.get(pitch).push(e);
      const end = e.time + e.duration;
      const last = holds.at(-1);
      if (last && last.end >= e.time) last.end = Math.max(last.end, end);
      else holds.push({ time: e.time, end });
    }
    finish();
    // A separate controller track can carry the pedal for either hand.
    const down = new Set();
    for (const e of events) {
      if (e.type !== 'cc' || e.controller !== 64 || !channels.has(e.channel)) continue;
      if (e.value >= 0.5) down.add(e.channel);
      else down.delete(e.channel);
      this.pedal.push({ time: e.time, down: down.size > 0 });
    }
    if (!this.pedal.length) {
      for (const h of holds) this.pedal.push({ time: h.time, down: true }, { time: h.end, down: false });
    }
  }

  pedalAt(time) {
    return this.pedal[at(this.pedal, time)]?.down ?? false;
  }

  // A strike between frames should make visible contact once. Never replay
  // stale attacks after a seek or a suspended browser tab.
  contactTime(time, previous) {
    const strike = this.poses[at(this.poses, time)]?.time;
    return strike > previous && time - strike < 0.042 ? strike : time;
  }

  energy(pitch, time) {
    const notes = this.hits.get(pitch);
    if (!notes) return 0;
    const hit = notes[at(notes, time)];
    if (!hit || time - hit.time > 3) return 0;
    const end = hit.time + hit.duration;
    const i = at(this.pedal, end);
    const release = this.pedal[i]?.down ? this.pedal[i + 1]?.time ?? Infinity : end;
    return hit.velocity * Math.exp(-2.1 * (time - hit.time) - 32 * Math.max(0, time - release));
  }

  poseAt(time, heads) {
    const i = at(this.poses, time);
    const left = this.poses[i], right = this.poses[i + 1];
    const elapsed = left ? time - left.time : Infinity;
    const until = right ? right.time - time : Infinity;
    const gap = elapsed + until;
    const from = left?.points ?? rest, to = right?.points ?? rest;
    const move = ease(clamp(1 - until / Math.min(0.29, gap)));
    const settle = gap > 1.15 ? ease(clamp((elapsed - 0.42) / 0.39)) : 0;
    for (let j = 0; j < 4; j++) {
      const a = from[j], b = to[j], r = rest[j];
      const x = a.x + (r.x - a.x) * settle, z = a.z + (r.z - a.z) * settle;
      const idle = j === 1 || j === 2 ? 0.088 : 0.104;
      // Rebound and backswing meet at the top of the arc in a fast roll.
      // At contact the sphere is exactly one radius above its bar.
      const up = clamp(elapsed / Math.min(0.115, gap * 0.48));
      const fall = clamp(until / Math.min(0.087, gap * 0.48));
      const lift = idle + a.velocity * 0.07 * Math.sin(Math.PI * clamp(elapsed / 0.26)) +
        b.velocity * 0.085 * Math.sin(Math.PI * clamp(until / 0.205));
      const rise = a.velocity ? up * (2 - up) : 1;
      const drop = b.velocity ? fall * (2 - fall) : 1;
      heads[j].set(x + (b.x - x) * move, lift * rise * drop, z + (b.z - z) * move);
      // When adjacent mallets swap rows, pass one over the other at mid-flight.
      if (j > 0) {
        const neighbor = heads[j - 1];
        const distance = Math.hypot(neighbor.x - heads[j].x, neighbor.z - heads[j].z);
        if (distance < 0.052) {
          heads[j].y += ease(clamp((0.052 - distance) / 0.01)) * Math.max(0, neighbor.y + 0.045 - heads[j].y);
        }
      }
    }
  }
}
