import { TrumpetModel } from './TrumpetModel.js';
import { BrassSolo } from './BrassSolo.js';

export class Trumpet3D extends BrassSolo {
  constructor(scene, finish = 'gold') {
    super(scene, 'trumpet', TrumpetModel, {
      finish, height: 1.4, scale: 1.52, yaw: 0.56, pitch: 0.04, roll: -0.065, airDistance: 0.14,
      wave: { radius: 0.075, thickness: 0.004, color: 0xffd700, duration: 0.55, travel: -0.30, growth: 1.6 }
    });
  }
}
