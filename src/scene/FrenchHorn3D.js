import { FrenchHornModel } from './FrenchHornModel.js';
import { BrassSolo } from './BrassSolo.js';

export class FrenchHorn3D extends BrassSolo {
  constructor(scene) {
    super(scene, 'frenchHorn', FrenchHornModel, {
      height: 1.35, scale: 1.42, yaw: 0.41, pitch: -0.15, roll: -0.065, airDistance: 0.14,
      wave: { radius: 0.065, thickness: 0.03, color: 0xffe680, duration: 0.58, travel: 0.48, growth: 2.5 }
    });
  }
}
