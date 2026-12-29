import * as THREE from 'three';
import { BowedStringGroup } from './BowedStringGroup.js';
import { BRIDGE } from './BowedStrings.js';

const { sin, cos, PI } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ebony = 0x191313, dark = 0x090404, silver = 0xcfc9c3, brass = 0xd99543;

const bassDetails = {
  outline(p) {
    // Gamba shoulders slope away from the heel into a narrow waist.
    p.bezierCurveTo(27, 171, 71, 111, 72, 83);
    p.bezierCurveTo(74, 59, 61, 45, 69, 33);
    p.lineTo(68, 31);
    p.bezierCurveTo(43, 18, 44, -32, 77, -51);
    p.lineTo(80, -53);
    p.bezierCurveTo(80, -62, 103, -87, 103, -127);
    p.bezierCurveTo(103, -165, 60, -185, 0, -185);
  },

  endpin(p) {
    // Telescoping steel endpin, locking collar and rubber tip.
    p.rod(V(0, -190, 0), V(0, -202, 0), 6.1, ebony);
    p.rod(V(0, -197, 0), V(0, -200, 0), 6.6, brass, 'metal');
    p.rod(V(4, -198, 0), V(10, -198, 0), 1.3, silver, 'metal');
    p.oval(11, -198, 0, 1.6, 3, 2, brass, 0, 'metal');
    p.rod(V(0, -200, 0), V(0, -235, 0), 2.2, silver, 'metal');
    p.rod(V(0, -231, 0), V(0, -239, 0), 3.2, dark, 'satin', 4.7);
    for (const x of [-16, 16]) {
      p.rod(V(x, BRIDGE, 35), V(x, BRIDGE, 37), 4, brass, 'metal', 4, 20);
    }
  },

  tuner(p, side, y, z) {
    // Geared tuners with a worm drive, brass wheel and butterfly key.
    const at = (x, dy = 0, dz = 0) => V(side * x, y + dy, z + dz);
    p.rod(at(-13), at(20), 2.8, silver, 'metal');
    p.rod(at(13), at(15), 9.6, 0x87501e, 'metal', 9.6, 24);
    p.rod(at(15), at(18), 7.6, brass, 'metal', 7.6, 24);
    for (let tooth = 0; tooth < 16; tooth++) {
      const a = tooth * PI / 8;
      p.rod(at(16.5, 7 * cos(a), 7 * sin(a)), at(16.5, 8.5 * cos(a), 8.5 * sin(a)), 0.8, brass, 'metal', 0.8, 5);
    }
    p.rod(at(18), at(20), 3.1, 0xe4b25d, 'metal', 3.1, 6);
    p.rod(at(11, -9), at(29, -9), 1.6, brass, 'metal');
    for (let x = 13; x < 22; x += 1.6) p.rod(at(x, -9), at(x + 0.85, -9), 2.3, silver, 'metal');
    for (const d of [-1, 1]) p.oval(side * 30, y - 9 + d * 3, z, 4.3, 4.9, 1.6, brass, side * d * 0.24, 'metal');
  }
};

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
    super(scene, 'doubleBass', [place], undefined, bassDetails);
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
