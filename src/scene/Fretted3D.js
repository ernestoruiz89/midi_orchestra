import * as THREE from 'three';
import { buildFretted, fretLayout } from './FrettedModel.js';
import { polished } from './PolishedMetal.js';

const silver = new THREE.Color(0xc1d1db);
const copper = new THREE.Color(0xe4a467);
const amber = new THREE.Color(0xffbd39);
const divisions = 52;
const sides = 6;

// A chord is fretted as a unit. For each possible hand position, score a
// non-crossing assignment from low to high while keeping held strings free.
function voiceChord(notes, occupied, { tuning, frets, starts }) {
  const ordered = [...notes].sort((a,b) => a.value - b.value);
  let best = Infinity;
  for (let hand = 1; hand < frets.length; hand++) {
    const chosen = [];
    function walk(j, first, cost) {
      if (cost >= best) return;
      if (j === ordered.length) {
        best = cost;
        ordered.forEach((n,i) => { n.string = chosen[i]; });
        return;
      }
      for (let i = first; i <= tuning.length - (ordered.length - j); i++) {
        const fret = ordered[j].value - tuning[i];
        if (fret < 0 || fret + starts[i] >= frets.length) continue;
        const distance = fret === 0 ? 0 : Math.abs(fret + starts[i] - hand);
        chosen[j] = i;
        walk(j + 1, i + 1, cost + (occupied.has(i) ? 5000 : 0) + distance ** 2 + 0.23 * fret);
      }
    }
    walk(0, 0, 0.1 * hand);
  }
  // A cluster may contain more high notes than there are playable strings.
  // Preserve the newest note on a playable string in that case.
  if (!Number.isFinite(best)) {
    const busy = new Set(occupied);
    for (const n of notes) {
      let score = Infinity;
      tuning.forEach((open, i) => {
        const fret = n.value - open;
        const cost = fret + (busy.has(i) ? 100 : 0);
        if (fret >= 0 && fret + starts[i] < frets.length && cost < score) {
          score = cost;
          n.string = i;
        }
      });
      busy.add(n.string);
    }
  }
}

function wire(root, layout, i) {
  const { bass, acoustic, nylon, banjo, frets, starts, stringX } = layout;
  const scale = frets[starts[i]];
  const radius = banjo ? (i === 4 ? 0.61 : 0.98 - 0.115 * i)
    : bass ? (layout.five ? 1.92 : 1.72) - 0.2 * i : nylon && i >= 3 ? 0.95 : 1.21 - 0.106 * i;
  const geo = new THREE.CylinderGeometry(radius, radius, scale, sides, divisions, true).translate(0, scale/2, 16);
  const pos = geo.attributes.position;
  pos.setUsage(THREE.DynamicDrawUsage);
  for (let j = 0; j < pos.count; j++) pos.setX(j, pos.getX(j) + stringX(i, pos.getY(j)));
  const rest = pos.array.slice();
  const plainNylon = nylon && i >= 3;
  const base = plainNylon ? new THREE.Color(0xfff2ca) : acoustic && !nylon && i < 3 ? copper : silver;
  const material = plainNylon ? new THREE.MeshStandardMaterial({ roughness: 0.34 }) : polished(0xffffff);
  material.color.copy(base);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  root.add(mesh);

  const stop = new THREE.Group();
  root.add(stop);
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc35b, transparent: true, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(bass ? 6.3 : 4.38, 0.98, 8, 26), glow);
  const spot = new THREE.Mesh(new THREE.SphereGeometry(bass ? 3.61 : 2.47, 14, 8), glow);
  stop.add(ring, spot);
  return { mesh, pos, rest, base, stop, glow, note: null, fret: 0, energy: 0, age: 0 };
}

function resetString(s) {
  s.note = null;
  s.stop.visible = false;
  s.fret = s.energy = s.age = 0;
  s.pos.array.set(s.rest);
  s.pos.needsUpdate = true;
  s.mesh.material.color.copy(s.base);
  s.mesh.material.emissive.setHex(0);
}

export class Fretted3D {
  constructor(scene, kind, buildBody, { index = 1, variant } = {}) {
    this.kind = kind;
    this.index = index;
    this.variant = variant;
    this.layout = fretLayout(kind, variant);
    const { bass, acoustic, tuning, scale } = this.layout;
    this.stringTuningMidi = tuning;
    this.group = new THREE.Group();
    this.group.name = kind;
    this.group.position.y = bass ? 1.23 : 1.32;
    this.root = new THREE.Group();
    const model = this.model = new THREE.Group();
    const unit = this.layout.banjo ? 0.00158 : bass ? 0.00149 : acoustic ? 0.00161 : 0.00156;
    model.scale.setScalar(unit);
    model.position.y = -(bass ? 490 : this.layout.banjo ? 374 : 332) * unit;
    this.root.add(model);
    this.group.add(this.root);
    scene.add(this.group);
    this.bodyMaterial = buildFretted(model, this.layout, index, buildBody, scene.userData.sceneManager?.isMobilePerformanceMode);
    this.strings = tuning.map((_, i) => wire(model, this.layout, i));

    const pick = new THREE.Shape();
    pick.moveTo(-13, 3);
    pick.bezierCurveTo(-14, 26, 14, 26, 13, 3);
    pick.quadraticCurveTo(0, -29, -13, 3);
    this.pick = new THREE.Mesh(new THREE.ExtrudeGeometry(pick, { depth: 2, bevelSize: 1, bevelThickness: 1 }),
      polished(acoustic ? 0xebb357 : 0xff672d));
    this.pick.position.set(0, 0.15 * scale, 19);
    model.add(this.pick);
    this.time = 0;
    this.reset();
  }

  reset() {
    this.notes = [];
    this.stroke = null;
    this.pick.visible = false;
    this.strings.forEach(resetString);
    this.update(0);
  }

  onNoteOn(pitch, velocity = 0.8, time = this.time, track, duration = 0.5) {
    const { tuning, frets, stringX } = this.layout;
    let value = pitch;
    while (value < tuning[0]) value += 12;
    while (value > tuning.at(-1) + frets.length - 1 - this.layout.starts.at(-1)) value -= 12;
    const newNote = { pitch, value, velocity, track, time, end: time + duration };
    this.notes.push(newNote);
    const chord = this.notes.filter(n => n.time === time).slice(-tuning.length);
    const occupied = new Set(this.notes.filter(n => n.time !== time).map(n => n.string));
    voiceChord(chord, occupied, this.layout);
    for (const [i, s] of this.strings.entries()) {
      const note = this.notes.findLast(n => n.string === i) ?? null;
      if (note === s.note) continue;
      // Redistributing the same attack must not leave ghost vibrations behind.
      if (!note && s.note && chord.includes(s.note)) resetString(s);
      s.note = note;
      if (note) {
        s.fret = note.value - tuning[i] + this.layout.starts[i];
        s.age = 0;
        s.energy = note.velocity;
      }
    }
    const xs = chord.map(n => stringX(n.string, this.pick.position.y));
    const direction = this.stroke?.time === time ? this.stroke.direction : -(this.stroke?.direction || -1);
    const lo = Math.min(...xs) - 9, hi = Math.max(...xs) + 9;
    this.stroke = { time, direction, age: 0, velocity, from: direction > 0 ? lo : hi, to: direction > 0 ? hi : lo };
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    let index = -1;
    for (const [i, n] of this.notes.entries()) {
      if (n.track === track && n.pitch === pitch && (index < 0 || n.end < this.notes[index].end)) index = i;
    }
    if (index < 0) return;
    const [note] = this.notes.splice(index, 1);
    const s = this.strings[note.string];
    if (s.note !== note) return;
    s.note = this.notes.findLast(n => n.string === note.string) ?? null;
    if (s.note) {
      s.fret = s.note.value - this.layout.tuning[note.string] + this.layout.starts[note.string];
      s.energy = s.note.velocity;
    }
  }

  update(dt) {
    const { bass, frets, stringX } = this.layout;
    this.time += dt;
    let energy = 0;
    for (const [i, s] of this.strings.entries()) {
      if (!s.note && !s.energy) continue;
      s.age += dt;
      s.energy = s.note ? s.note.velocity * (0.37 + 0.63 * Math.exp(-3.5*s.age)) :
        s.age < 0.065 ? s.energy : s.energy * Math.exp(-16*dt);
      if (s.energy < 0.002 && !s.note) s.energy = 0;
      energy = Math.max(energy, s.energy);
      const length = frets[s.fret];
      const y = this.layout.fretless ? length : s.fret > this.layout.starts[i]
        ? length + 0.42*(frets[s.fret-1]-length) : length - 2;
      s.stop.visible = s.energy > 0;
      s.stop.position.set(stringX(i,y), y, 18);
      s.glow.opacity = Math.min(1, s.energy * 2.25);
      s.mesh.material.color.lerpColors(s.base, amber, Math.min(1, s.energy * 2.4));
      s.mesh.material.emissive.copy(amber).multiplyScalar(s.energy * 3.6);
      // Slow the transverse wave to a visible rate. Both the saddle and
      // the fret are nodes. The part behind the fret remains still.
      const phase = s.age * (bass ? 39 : 57) * 2 ** (s.fret / 36);
      const amp = (bass ? 6 : 4.2) * s.energy;
      for (let j = 0; j <= divisions; j++) {
        const offset = j * (sides + 1);
        const u = Math.min(1, s.rest[3*offset+1] / length);
        const dx = amp * (Math.sin(Math.PI*u)*Math.sin(phase) + 0.19*Math.sin(2*Math.PI*u)*Math.sin(2*phase));
        const dz = amp * 0.36 * Math.cos(phase) * Math.sin(Math.PI*u);
        for (let k = 0; k <= sides; k++) {
          const a = 3 * (offset + k);
          s.pos.array[a] = s.rest[a] + dx;
          s.pos.array[a+2] = s.rest[a+2] + dz;
        }
      }
      s.pos.needsUpdate = true;
    }
    if (this.stroke) {
      const hit = this.stroke;
      hit.age += dt;
      const t = Math.min(1, hit.age / 0.148);
      this.pick.visible = t < 1;
      this.pick.position.x = THREE.MathUtils.lerp(hit.from, hit.to, THREE.MathUtils.smoothstep(t,0,1));
      this.pick.position.z = 19 + 18 * (2*t-1) ** 2;
      this.pick.rotation.set(-0.48, hit.direction * (t-0.5), hit.direction * 0.7);
    }
    this.root.position.y = 0.017 * Math.sin(this.time*1.3) + 0.014 * energy;
    this.root.rotation.set(-0.16 + 0.056*energy, 0.24 + Math.sin(this.time)*0.043,
      (bass ? -0.42 : -1.24) + 0.016 * energy + 0.013 * Math.sin(this.time*1.23), 'YXZ');
  }
}
