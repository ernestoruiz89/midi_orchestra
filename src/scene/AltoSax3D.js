import { CurvedSaxophone } from './CurvedSaxophone.js';

export class AltoSax3D extends CurvedSaxophone {
  constructor(scene, finish = 'gold') {
    super(scene, finish, {
      id: 'altoSax', transpose: 9, scale: 1.22, elevation: 1.36,
      tilt: -0.19, yaw: -1.04, roll: -0.055,
      bellLength: 0.362, rim: 0.119, bend: 0.54, travel: 0.46,
      neck: [
        [0, 0.354, 0], [0, 0.419, -0.016], [0, 0.464, -0.048],
        [0, 0.480, -0.098], [0, 0.480, -0.164]
      ]
    });
  }
}
