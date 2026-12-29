import { TubaModel } from './TubaModel.js';
import { BrassSolo } from './BrassSolo.js';

export class Tuba3D extends BrassSolo {
  constructor(scene) {
    super(scene, 'tuba', TubaModel, {
      height: 1.18, scale: 1.22, yaw: 0.21, pitch: 0.29, roll: 0.035, airDistance: 0.18,
      wave: { radius: 0.12, thickness: 0.05, color: 0xffe27a, duration: 0.75, travel: 0.64, growth: 1.8 }
    });
  }
}
