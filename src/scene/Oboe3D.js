import { Woodwind3D, reedWave } from './Woodwind3D.js';
import { buildOboe, oboeFingering } from './OboeModel.js';

const profile = {
  r: 1.48, top: 55, joint: 31, socket: 10.6, color: 0x141215,
  left: [48, 43.88, 39.44], right: [27.9, 23.6, 19.2],
  bell: t => 1.94 * (1 - t) ** 2.8 + 0.25 * Math.exp(-400 * (t - 0.048) ** 2),
  reed({ cylinder, band, m, doubleReed }) {
    cylinder(0, 57.48, 0, 0.455, 2.53, m.ivory);
    band(0, 58.55, 0.49, 0.49, m.gold);
    doubleReed(0, 58.62, 0, 0, 1);
  }
};

export class Oboe3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'oboe', {
      build: parts => buildOboe(parts, profile), chart: oboeFingering,
      intake: { distance: 0.094 }, wave: reedWave(0.034)
    });
  }
}
