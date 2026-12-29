import * as THREE from 'three';
import { Woodwind3D, reedWave } from './Woodwind3D.js';
import { fluteFingering, addFluteCup, lipPlate } from './FluteKeys.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function buildPiccolo({ m, turned, cylinder, anchor, bead, band, ball, mesh, bank, levers, rod }) {
  const metal = m.nickel;
  // Short grenadilla body, closed cups and a D foot. Dimensions here
  // use twice the native size for the shared transverse keywork.
  const r = 1.34;
  m.ebony.color.setHex(0x171011);
  turned(0, [[0, r], [0.6, 1.36], [42, r], [45, 1.46], [47.4, 1.46],
    [49.7, 1.29], [57.8, 1.23], [65.5, 1.18], [66.3, 1.21]], m.ebony);
  turned(0, [[4, 1], [0, 1.1]], m.bore);
  turned(0, [[0.34, 1.08], [0, 1.09], [-0.07, 1.33], [0.08, 1.41], [0.52, 1.42]], metal);
  cylinder(0, 3.3, 0, 1.09, 0.09, m.bore);
  for (const [y, radius, width] of [[0.73, 1.42, 0.66], [44.81, 1.53, 0.73],
    [47.65, 1.53, 0.67], [49.33, 1.41, 0.51], [65.89, 1.28, 0.66]]) {
    band(0, y, radius, width);
    bead(0, y, radius + 0.018, 0.064, m.gold);
  }
  turned(0, [[66.2, 1.17], [66.63, 1.4], [67.03, 1.38], [67.4, 1.06], [67.45, 0.82], [67.27, 0.57]], metal);
  ball(0, 67.34, 0, 0.69, 0.31, 0.69, m.gold);
  bead(0, 66.8, 1.4, 0.08, m.gold);
  mesh(new THREE.CylinderGeometry(0.86, 0.95, 0.65, 28).rotateX(Math.PI / 2).scale(1, 1.3, 1), metal, 0, 59.8, 1.1);
  mesh(lipPlate().scale(1.14, 1.14, 1), m.gold, 0, 59.8, 0.21);
  ball(0, 59.8, 1.486, 0.64, 0.81, 0.058, m.bore);
  anchor('mouthpiece-opening', 59.8, 1.71);
  anchor('bell-opening', 0, 0);

  bank(0, r, [36.8, 30.4, 27.0, 19.0, 15.7, 12.4], { size: 1.16 });
  bank(0, r, [23.97], { first: 2, size: 1.12 });
  bank(0, r, [22.25], { first: 6, size: 0.97, angle: -1.08, side: -1 });
  bank(0, r, [5.12], { first: 7, size: 1.24, side: -1 });
  bank(0, r, [42.35, 39.54], { first: 8, size: 0.86, angle: -0.65, side: -1 });
  bank(0, r, [34.88, 32.12, 21.58], { first: 14, angle: -0.78, side: -1, size: 0.99 });
  levers(0, 31.1, r, -1, [14, 15]);
  levers(0, 20.9, r, -1, [6]);
  levers(0, 14.4, r, -1, [9, 8]);
  levers(0, 7.12, r, 1, [7]);
  for (const x of [-1.51, 1.51]) {
    rod(V(x, 4.22, 0.99), V(x, 43.1, 0.99), 0.116);
    for (const y of [4.65, 9.83, 14.15, 17.33, 23.03, 28.7, 35.6, 41.1]) {
      rod(V(0.66 * x, y, 0.62), V(x, y, 0.99), 0.12);
      ball(x, y, 1, 0.201, 0.215, 0.201);
      ball(x, y, 1.173, 0.087, 0.087, 0.073, m.gold);
    }
  }
}

export class Piccolo3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'piccolo', {
      build: buildPiccolo, addCup: addFluteCup, chart: fluteFingering,
      intake: { outwardDirection: new THREE.Vector3(0.62, 0, 0.78), distance: 0.12 },
      wave: { ...reedWave(0.014), travel: -0.114, thickness: 0.0016, growth: 3.72 }
    });
  }
}
