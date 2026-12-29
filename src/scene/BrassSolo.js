import * as THREE from 'three';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BellWaves } from './BellWaves.js';
import { BrassGroup } from './BrassGroup.js';

// A single player uses the section's mechanisms, without creating the other
// desks or their stage. The air stream and waves belong to this instance only.
export class BrassSolo extends BrassGroup {
  constructor(scene, family, Type, { finish = 'gold', scale, yaw, pitch, roll, height, airDistance, wave }) {
    const kind = family === 'frenchHorn' ? 'horn' : family;
    super(scene, family, [[kind, finish, 0, 0, 0, scale, yaw, pitch, roll]], { [kind]: Type });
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
    this.waves = new BellWaves(bell, wave, horizontal);
    this.shockwaveRings = this.waves.rings;
  }

  onNoteOn(pitch, velocity = 0.8, time, track, duration) {
    super.onNoteOn(pitch, velocity, time, track, duration);
    this.airIntake.start(velocity);
    this.waves.emit(this.airIntake.velocity);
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
    this.waves?.reset();
  }

  update(dt) {
    super.update(dt);
    const player = this.players[0];
    // Even a note released in the attack frame gets the same short burst
    // as its valve movement. Overlapping notes keep the stream alive.
    if (!player.note && !player.hold && this.airIntake.active) this.airIntake.stop();
    this.airIntake.update(dt);
    this.waves.update(dt);
  }
}
