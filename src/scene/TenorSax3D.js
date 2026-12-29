import { CurvedSaxophone } from './CurvedSaxophone.js';

export class TenorSax3D extends CurvedSaxophone {
  constructor(scene, finish = 'gold') {
    super(scene, finish, {
      id: 'tenorSax', transpose: 14, scale: 1.46, elevation: 1.34,
      tilt: -0.17, yaw: -1.10, roll: -0.045,
      bellLength: 0.414, rim: 0.125, bend: 0.49, travel: 0.46,
      neck: [
        [0, 0.354, 0], [0, 0.438, -0.010], [0, 0.510, -0.055],
        [0, 0.525, -0.116], [0, 0.490, -0.184], [0, 0.465, -0.230], [0, 0.465, -0.260]
      ]
    });
  }
}
