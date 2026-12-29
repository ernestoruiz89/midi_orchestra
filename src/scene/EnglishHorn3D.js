import * as THREE from 'three';
import { Woodwind3D, reedWave } from './Woodwind3D.js';
import { buildOboe, oboeFingering } from './OboeModel.js';

const profile = {
  r: 1.74, top: 71, joint: 39, socket: 13.8, color: 0x241516,
  left: [62, 56.3, 50.6], right: [34.8, 29.1, 23.1],
  bell: t => (0.43 + 10.35 * t) * Math.exp(-9 * (t - 0.19) ** 2) * (1 - t ** 2),
  reed({ pipe, rod, m, doubleReed }) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    pipe([[0, 72.2, 0], [0.14, 75.9, 0], [1.56, 79.39, 0.61], [4.15, 81.67, 1.38]], 0.395);
    rod(V(3.5, 81.14, 1.18), V(4.23, 81.74, 1.38), 0.46, m.gold);
    doubleReed(4.13, 81.66, 1.38, 0.92, 1.13);
  }
};

export class EnglishHorn3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'englishHorn', {
      build: parts => buildOboe(parts, profile), chart: oboeFingering,
      intake: { distance: 0.116 }, wave: reedWave(0.022)
    });
  }
}
