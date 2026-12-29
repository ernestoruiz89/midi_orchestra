import { TromboneModel } from './TromboneModel.js';
import * as THREE from 'three';
import { BrassSolo } from './BrassSolo.js';

export class Trombone3D extends BrassSolo {
  constructor(scene) {
    super(scene, 'trombone', TromboneModel, {
      height: 1.4, scale: 1.04, yaw: 0.42, pitch: 0.03, roll: 0.045, airDistance: 0.16,
      wave: { radius: 0.10, thickness: 0.009, color: 0xffe270, duration: 0.60, travel: -0.78, growth: 2.6 }
    });
  }

  expandLayoutBounds(box) {
    // Include the outer slide at full travel without moving the live model.
    const { slide, extensions } = this.players[0];
    const offset = new THREE.Vector3().setFromMatrixColumn(slide.parent.matrixWorld, 0)
      .multiplyScalar(-extensions.at(-1) - slide.position.x);
    box.union(new THREE.Box3().setFromObject(slide).translate(offset));
  }
}
