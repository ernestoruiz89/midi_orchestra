import * as THREE from 'three';
import { BowedStringGroup } from './BowedStringGroup.js';

// The two ends stay fixed. Only the length between bridge and finger can ring.
function bassString(parent, { bridge, nut }, index) {
  const axis = nut.clone().sub(bridge);
  const length = axis.length();
  const radius = [0.62, 0.53, 0.44, 0.38][index];
  const geometry = new THREE.CylinderGeometry(radius, radius, 1, 6, 36, true).translate(0, 0.5, 0).scale(1, length, 1);
  const material = new THREE.MeshStandardMaterial({
    color: index === 0 ? 0xd9af79 : 0xe8e6df, metalness: 0.52, roughness: 0.29,
    emissive: 0xffb54a, emissiveIntensity: 0
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(bridge);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  parent.add(mesh);
  const position = geometry.attributes.position;
  const rest = position.array.slice();
  let amplitude = 0, span = length, phase = 0;

  function move(offset) {
    for (let i = 0; i < position.count; i++) {
      const t = position.getY(i) / span;
      position.setX(i, rest[i * 3] + (t > 0 && t < 1 ? offset * Math.sin(Math.PI * t) : 0));
    }
    position.needsUpdate = true;
  }

  return {
    mesh,
    pluck(note) {
      span = position.getY(0) * note.length;
      amplitude = 2.4 * note.velocity;
      phase = 0;
    },
    update(dt) {
      if (!amplitude) return;
      phase += dt * (39 + index * 4);
      amplitude *= Math.exp(-4.6 * dt);
      if (amplitude < 0.008) amplitude = 0;
      move(amplitude * Math.cos(phase));
      material.emissiveIntensity = amplitude * 0.86;
    },
    reset() {
      if (amplitude) move(0);
      amplitude = material.emissiveIntensity = 0;
    }
  };
}

export class DoubleBass3D extends BowedStringGroup {
  constructor(scene, second = false) {
    const place = second
      ? ['doubleBass', 0, 0, 0, -0.21, 0.04, 0xd68559]
      : ['doubleBass', 0, 0, 0, 0.21, -0.04, 0xf3b87d];
    super(scene, 'doubleBass', [place]);
    this.isArcoMode = false;
    const [p] = this.players;
    this.strings = p.paths.map((path, i) => bassString(p.body, path, i));
  }

  reset() {
    super.reset();
    this.players[0].bow.visible = false;
    for (const string of this.strings ?? []) string.reset();
  }

  update(dt) {
    const [p] = this.players;
    const note = p.note || p.pulse;
    if (note) {
      p.pizzicato = !this.isArcoMode && note.duration <= 1.8;
      p.bow.visible = !p.pizzicato;
      if (p.attack) {
        if (p.pizzicato) this.strings[note.index].pluck(note);
        else this.strings[note.index].reset();
      }
    }
    super.update(dt);
    if (p.pizzicato) p.line.visible = false;
    for (const string of this.strings) string.update(dt);
  }
}
