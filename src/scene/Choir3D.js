import * as THREE from 'three';
import { buildChoir } from './ChoirWardrobe.js';
import { configureStageLighting } from './StageLighting.js';

// A soft frontal fill keeps the eyes readable under the overhead spots.
// Retain the stage lighting, with a little warm wrap around the cheeks.
function skinLighting(shader) {
  shader.uniforms.browColor = { value: this.userData.browColor };
  // The brow cards occupy the same rectangle in every 1024px face atlas.
  // Tint the fine outer strands before the alpha coverage pass.
  shader.fragmentShader = 'uniform vec3 browColor;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
    #include <map_fragment>
    vec2 px = vMapUv * 1024.0;
    if (px.x >= 512.0 && px.x <= 812.0 && px.y >= 879.0) {
      diffuseColor.rgb += browColor * (1.5 - diffuseColor.a);
    }
  `).replace('#include <opaque_fragment>', `
    vec3 fillDirection = normalize(vec3(-0.36, 0.55, 0.8));
    float diffuse = clamp(0.44 + 0.58 * dot(normal, fillDirection), 0.22, 1.0);
    vec3 fill = diffuseColor.rgb * vec3(1.12, 1.0, 0.96) * diffuse;
    outgoingLight = mix(outgoingLight / (1. + 0.54 * outgoingLight), fill, 0.48);
    #include <opaque_fragment>
  `);
}

function section(name) {
  const label = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(sopranos?|sop|s)\b/.test(label)) return 0;
  if (/\b(contraltos?|altos?|mezzo|a)\b/.test(label)) return 1;
  if (/\b(tenors?|tenores|ten|t)\b/.test(label)) return 2;
  if (/\b(bass(?:es)?|bajos?|bass[oi]|bariton(?:es?|os?)?|b)\b/.test(label)) return 3;
}

function register(pitch) {
  return pitch >= 67 ? 0 : pitch >= 60 ? 1 : pitch >= 48 ? 2 : 3;
}

// Timed karaoke fragments are hints about vowels, not phonetic transcripts.
// Each pair controls the jaw aperture and lip rounding, respectively.
const VOWELS = { a: [1, 0.05], e: [0.65, 0.02], i: [0.42, 0], o: [0.8, 0.6], u: [0.48, 0.81] };

function articulation(frame) {
  const syl = frame?.activeLine?.syllables[frame.syllableIndex];
  if (!syl || frame.syllableProgress >= 1) return null;
  const text = syl.text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^[bmp]/.test(text) && frame.syllableProgress * syl.duration < 0.06) return [0, 0];
  const vowels = text.match(/[aeiou]/g);
  if (!vowels) return null;
  return VOWELS[vowels[Math.floor(frame.syllableProgress * vowels.length)]];
}

export class Choir3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'choir';
    scene.add(this.group);
    this.singers = buildChoir(this.group);
    this.tracks = new Map();
    this.notes = [];
    this.time = 0;
    this.reset();
    this.ready = this._loadFaces().catch(error => {
      if (this.group.parent) console.warn('Using built-in choir faces. Detailed models unavailable.', error);
    });
  }

  async _loadFaces() {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    if (!this.group.parent) return;
    const { scene } = await new GLTFLoader().loadAsync('/models/choir/singers.glb');
    if (!this.group.parent) return; // Another file was opened while loading.
    configureStageLighting(scene);
    const brows = [0x653925, 0x482516, 0x995532, 0x824328, 0x905630, 0x613423, 0x4a2618, 0x8b5032];
    // Validate all eight replacements before removing any built-in faces.
    const models = this.singers.map((_, i) => {
      const face = scene.getObjectByName('face' + i);
      const hair = scene.getObjectByName('hair' + i);
      if (!face?.material?.map?.image || !hair?.material || (face.morphTargetInfluences?.length ?? 0) < 4) {
        throw new Error('Incomplete choir model for singer ' + i);
      }
      face.material.userData.browColor = new THREE.Color(brows[i]);
      face.material.onBeforeCompile = skinLighting;
      face.material.alphaTest = 0.26;
      face.material.alphaToCoverage = true;
      face.material.color.setScalar([0.94, 1, 0.68, 0.86, 0.92, 0.72, 1, 0.88][i]);
      hair.material.alphaTest = 0.18;
      hair.material.alphaToCoverage = true;
      hair.material.roughness = 0.89;
      return { face, hair };
    });
    this.singers.forEach((s, i) => {
      const preview = s.face;
      const { face, hair } = models[i];
      s.head.remove(preview);
      preview.geometry.dispose();
      preview.material.dispose();
      s.face = face;
      s.head.add(face, hair);
    });
    this.update(0);
  }

  setTracks(tracks) {
    this.tracks.clear();
    const parts = tracks.filter(t => t.instrument === 'choir').sort((a, b) => b.meanPitch - a.meanPitch);
    const labels = parts.map(t => section(t.name || ''));
    const free = [0, 1, 2, 3].filter(i => !labels.includes(i));
    for (const [i, t] of parts.entries()) {
      // A lone part may contain an entire chord. Reserve explicit SATB
      // sections before assigning unnamed, separate tracks by tessitura.
      const part = labels[i] ?? (parts.length > 1 ? free.shift() ?? register(t.meanPitch) : undefined);
      this.tracks.set(t.index, { part, program: t.programNumber });
    }
  }

  onNoteOn(pitch, velocity = 0.8, time = 0, track, duration = 0) {
    const { part, program } = this.tracks.get(track) || {};
    const note = {
      pitch, track, part, end: time + duration,
      strength: 0.34 + 0.34 * velocity,
      open: program === 53 ? 0.59 : program === 54 ? 0.85 : 1,
      round: program === 53 ? 0.77 : program === 54 ? 0.36 : 0.04
    };
    this.notes.push(note);
    // Once a chord has split into parts, its last held note stays with
    // that section. Other singers must not re-enter on a note-off.
    if (this.notes.length > 1) for (const held of this.notes) held.divided = true;
    this._distribute();
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    // Match the earliest ending copy, including overlapping unisons.
    let index = -1;
    for (const [i, note] of this.notes.entries()) {
      if (note.track === track && note.pitch === pitch &&
          (index < 0 || note.end < this.notes[index].end)) index = i;
    }
    if (index >= 0) this.notes.splice(index, 1);
    this._distribute();
  }

  _distribute() {
    const parts = [[], [], [], []];
    for (const note of this.notes) {
      if (note.part == null && !note.divided) {
        for (const row of parts) row.push(note);
      } else {
        parts[note.part ?? register(note.pitch)].push(note);
      }
    }
    for (const [i, s] of this.singers.entries()) {
      const row = parts[Math.floor(i / 2)];
      const next = row[i % 2] || row[0];
      if (s.note === next) continue;
      s.note = next;
      if (next) {
        s.attack = 0.056 + (i % 2) * 0.016;
        s.lastNote = next;
      } else if (this.notes.includes(s.lastNote)) {
        // A chord was delivered one note at a time in the same frame.
        s.attack = 0;
      }
    }
  }

  reset() {
    this.notes.length = 0;
    for (const s of this.singers) {
      s.open = s.round = s.attack = s.lift = 0;
      s.note = s.lastNote = null;
    }
    this.update(0);
  }

  update(dt, frame) {
    this.time += dt;
    const shape = frame && this.notes.length ? articulation(frame) : null;
    for (const [i, s] of this.singers.entries()) {
      const t = this.time, phase = s.phase;
      const breath = Math.sin(t * (1.51 + i * 0.038) + phase);
      const vowel = s.note || (s.attack > 0 ? s.lastNote : null);
      s.attack = Math.max(0, s.attack - dt);
      const inflection = 0.95 + 0.052 * Math.sin(phase * 5) + 0.026 * Math.sin(t * 8.7 + phase);
      const open = vowel ? (shape?.[0] ?? vowel.open) * vowel.strength * inflection : 0;
      const round = vowel ? shape?.[1] ?? vowel.round : 0;
      s.open = THREE.MathUtils.damp(s.open, open, vowel ? 19 + i % 3 : 15, dt);
      s.round = THREE.MathUtils.damp(s.round, round, 18, dt);
      // Lift the chin to project a note, then glance back down at the score.
      const glance = 0.5 + 0.5 * Math.sin(t * 0.84 + phase);
      const high = vowel ? THREE.MathUtils.clamp((vowel.pitch - 40) / 40, 0, 1) : 0;
      const lift = vowel ? 0.17 + 0.37 * high + 0.09 * breath + 0.13 * Math.cos(phase) : 0;
      s.lift = THREE.MathUtils.damp(s.lift, lift, 7, dt);
      s.body.rotation.z = 0.012 * Math.sin(t * 1.17 + phase);
      s.body.scale.y = 1 + breath * 0.0023;
      s.head.rotation.set(0.045 + (0.14 - 0.15 * s.open) * glance - s.open * 0.09 - s.lift * 0.055,
        Math.sin(t * 0.69 + phase) * 0.065, 0.028 * Math.sin(t * 1.04 + phase));
      const blinkTime = (t + phase + 0.8) % (3.23 + 0.243 * i);
      const blink = Math.max(0, 1 - Math.abs(blinkTime - 0.084) / 0.084);
      const weights = s.face.morphTargetInfluences;
      weights[0] = s.open;
      weights[1] = s.round;
      weights[2] = blink + (1 - blink) * (0.12 + 0.12 * glance);
      weights[3] = s.lift;
    }
  }
}
