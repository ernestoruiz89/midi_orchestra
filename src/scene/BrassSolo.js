import * as THREE from 'three';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BrassGroup } from './BrassGroup.js';

// A single player uses the section's mechanisms, without creating the other
// desks or their stage. The air stream and waves belong to this instance only.
export class BrassSolo extends BrassGroup {
  constructor(scene, family, { finish = 'gold', scale, yaw, pitch, roll, height, airDistance, wave }) {
    const kind = family === 'frenchHorn' ? 'horn' : family;
    super(scene, family, [[kind, finish, 0, 0, 0, scale, yaw, pitch, roll]]);
    this.group.position.y = height;
    const { root } = this.players[0];

    // The long brass instruments have an X-axis bore. The tuba and horn use
    // local Y in their angled mouthpiece and flared bell coordinate frames.
    const horizontal = kind === 'trumpet' || kind === 'trombone';
    this.airIntake = new AirIntakeEffect(root.getObjectByName('mouthpiece-opening'), {
      outwardDirection: horizontal ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
      distance: airDistance
    });
    const bell = root.getObjectByName('bell-opening');
    this.wave = wave;
    this.waveAxis = horizontal ? 'x' : 'y';
    const geometry = horizontal
      ? new THREE.TorusGeometry(wave.radius, wave.thickness, 8, 48).rotateY(Math.PI / 2)
      : new THREE.RingGeometry(wave.radius - wave.thickness, wave.radius, 48).rotateX(-Math.PI / 2);
    this.shockwaveRings = Array.from({ length: 4 }, () => {
      const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: wave.color, transparent: true, opacity: 0, depthWrite: false,
        side: horizontal ? THREE.FrontSide : THREE.DoubleSide
      }));
      ring.visible = false;
      bell.add(ring);
      return ring;
    });
  }

  onNoteOn(pitch, velocity = 0.8, time, track, duration) {
    super.onNoteOn(pitch, velocity, time, track, duration);
    this.airIntake.start(velocity);
    const ring = this.shockwaveRings.find(r => !r.visible);
    if (!ring) return;
    ring.visible = true;
    ring.userData.age = 0;
    ring.userData.strength = 0.85 * this.airIntake.velocity;
    ring.material.opacity = ring.userData.strength;
  }

  onNoteOff(pitch, force, track) {
    super.onNoteOff(pitch, force, track);
    const player = this.players[0];
    if (player.note) this.airIntake.start(player.note.velocity);
    else if (!player.attack && !player.hold) this.airIntake.stop();
  }

  reset() {
    super.reset();
    this.airIntake?.stop(true);
    for (const ring of this.shockwaveRings ?? []) this._hideWave(ring);
  }

  _hideWave(ring) {
    ring.visible = false;
    ring.material.opacity = 0;
    ring.position.set(0, 0, 0);
    ring.scale.setScalar(1);
  }

  update(dt) {
    super.update(dt);
    const player = this.players[0];
    // Even a note released in the attack frame gets the same short burst
    // as its valve movement. Overlapping notes keep the stream alive.
    if (!player.note && !player.hold && this.airIntake.active) this.airIntake.stop();
    this.airIntake.update(dt);
    for (const ring of this.shockwaveRings) {
      if (!ring.visible) continue;
      ring.userData.age += dt;
      const t = ring.userData.age / this.wave.duration;
      if (t >= 1) {
        this._hideWave(ring);
        continue;
      }
      ring.position[this.waveAxis] = this.wave.travel * t;
      ring.scale.setScalar(1 + this.wave.growth * t);
      ring.material.opacity = ring.userData.strength * (1 - t) ** 2;
    }
  }
}
