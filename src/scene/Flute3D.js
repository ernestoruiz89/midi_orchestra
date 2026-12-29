import { fluteFingering, addFluteCup } from './FluteKeys.js';
import { buildFlute } from './FluteModel.js';
import * as THREE from 'three';
import { Woodwind3D } from './Woodwind3D.js';

export class Flute3D extends Woodwind3D {
  constructor(scene, finish) {
    super(scene, 'flute', {
      chart: fluteFingering, build: buildFlute, addCup: addFluteCup,
      finish,
      // Blow across the lip plate, perpendicular to the length of the tube.
      intake: { outwardDirection: new THREE.Vector3(0.65, 0, 0.76), distance: 0.11 },
      wave: { radius: 0.012, thickness: 0.0014, tubular: true, color: 0xffdf79, duration: 0.48, travel: -0.105, growth: 4.1 }
    });
  }
}
