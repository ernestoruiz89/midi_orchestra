import * as THREE from 'three';
import { Woodwind3D, reedWave, HALF_HOLE } from './Woodwind3D.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function bassoonFingering(n) {
  while (n < 34) n += 12;
  while (n > 82) n -= 12;
  const whisper = 1 << 12, lowF = 1 << 13, lowE = 1 << 14;
  const lowD = 1 << 15, lowC = 1 << 16, lowB = 1 << 17, lowBb = 1 << 18;
  const cs = 1 << 6, eb = 1 << 7, fs = 1 << 8, gs = 1 << 9, bb = 1 << 10, highA = 1 << 11;
  if (n <= 41) {
    let mask = 63 | lowF;
    if (n <= 40) mask |= lowE;
    if (n <= 39) mask |= lowD;
    if (n <= 37) mask |= lowC;
    if (n <= 35) mask |= lowB;
    if (n === 34) mask |= lowBb;
    if (n === 37) mask |= cs;
    if (n === 39) mask |= eb;
    return n >= 40 ? mask | whisper : mask;
  }
  const low = [63 | fs | lowF, 63, 63 | gs, 31, 31 | bb, 15, 7, 7 | lowD | cs, 3, 5, 1, 0];
  if (n < 54) return whisper | low[n - 42];
  if (n < 57) return whisper | HALF_HOLE | low[n - 54] | (n === 55 ? eb : 0);
  if (n < 63) return low[n - 54];
  return [59, 61 | eb, 29 | eb, 30 | eb | bb, 15 | HALF_HOLE | eb | whisper | lowF,
    39 | HALF_HOLE | eb | whisper, 39 | highA | cs | eb, 31 | highA | cs | eb | lowF,
    15 | highA | cs, 7 | highA, 7 | highA | cs, 3 | highA, 5 | highA | eb,
    1 | highA, highA | eb, 30 | highA | bb, 14 | highA | eb, 38 | highA | eb,
    39 | highA | eb, 31 | highA | eb][n - 63];
}

function buildBassoon({ m, turned, ball, doubleReed, anchor, mesh, cylinder, rod, pipe, band, bank, bead, levers }) {
  // Long joint and wing joint terminate in the same rounded boot.
  const a = -2.66, b = 2.48;
  m.maple.color.setHex(0x672214);
  turned(a, [[8, 2.47], [35, 2.50], [84, 2.69], [91.3, 2.79], [92.4, 2.86], [101, 2.96],
    [108, 3.23], [114, 3.62], [119, 4.13], [121.6, 4.46]], m.maple);
  turned(a, [[111.7, 2.49], [117, 2.86], [121.7, 3.62]], m.bore);
  turned(a, [[121, 3.42], [122, 3.64], [122.11, 4.37], [121.8, 4.54], [120.45, 4.37]], m.ivory);
  anchor('bell-opening', 122, 0, a);
  cylinder(a, 112, 0, 2.85, 0.32, m.bore);
  bead(a, 120.45, 4.31, 0.12, m.gold);
  bead(a, 119.94, 4.26, 0.055, m.gold);
  turned(b, [[8, 2.5], [37, 2.43], [58, 2.04], [73, 1.42], [84, 1.24]], m.maple);
  ball(0, 7.3, 0, 5.15, 7.04, 2.63, m.maple);
  ball(0, 3.2, 0, 4.93, 3.18, 2.59);
  for (const y of [3.55, 4.44]) {
    const trim = new THREE.TorusGeometry(1, 0.037, 8, 40).rotateX(Math.PI / 2).scale(4.99, 3.52, 2.58);
    mesh(trim, m.gold, 0, y, 0);
  }
  for (const x of [-3.7, 0, 3.7]) ball(x, 3.98, x ? 1.76 : 2.57, 0.17, 0.17, 0.13, m.gold);
  for (const x of [a, b]) {
    band(x, 9, 2.58, 0.98);
    band(x, 36, 2.61, 1.13);
    cylinder(x, 6.35, 0, 2.46, 5.42, m.maple);
  }
  band(a, 91.7, 2.98, 1.2);
  for (const x of [a, b]) for (const y of [9, 36]) bead(x, y, y === 9 ? 2.59 : 2.62, 0.079, m.gold);
  bead(a, 91.7, 2.99, 0.085, m.gold);
  rod(V(17.7, 93.54, 3.88), V(19.25, 93.66, 4.07), 0.52, m.gold);
  bead(b, 82.0, 1.46, 0.088, m.gold);
  band(b, 83.41, 1.44, 2.53);
  pipe([[b, 83.9, 0], [2.56, 90, 0.32], [5.22, 93.85, 1.08], [9.6, 94.9, 1.92],
    [15.8, 93.52, 3.4], [19.2, 93.66, 4.07]], 0.47);
  doubleReed(19.12, 93.65, 4.07, 1.36, 1.46);
  for (const y of [17.8, 43.6, 63.1]) rod(V(a, y, 0), V(b, y, 0), 0.24);
  bank(b, 2.22, [65, 58, 51], { size: 1.05, rings: [0, 1, 2], side: -1,
    bore: y => y < 58 ? 2.16 : 2.04 - 0.041 * (y - 58) });
  bank(b, 2.47, [31, 24, 17], { size: 1.22, rings: [0, 1], first: 3 });
  bank(a, 2.54, [74, 62, 49, 34, 22, 13], { size: 1.4, first: 6, side: -1 });
  bank(b, 1.58, [77], { size: 0.85, first: 12, bore: () => 1.32 });
  bank(b, 2.48, [13.51, 10.93], { size: 1.15, first: 13, angle: 0.48 });
  bank(a, 2.84, [46.8, 68.0, 81, 87.44], { size: 1.33, first: 15, angle: 0.73,
    bore: y => 2.5 + 0.004 * (y - 35) });
  levers(a, 28.7, 2.38, 1, [15, 16, 17, 18]);
  levers(b, 12.19, 2.48, 1, [14]);
  levers(a, 49, 2.44, -1, [6, 7, 8, 9]);
  levers(b, 25, 2.34, 1, [11, 12, 13]);
  // Bass key rods on the long joint, including connection to the low B-flat cup.
  rod(V(a - 2.2, 12, 1.83), V(a - 2.2, 78, 1.83), 0.14);
  for (const [i, top] of [87.44, 81, 68].entries()) {
    const x = a + 0.99 + 0.39 * i, z = 2.62 - 0.14 * i;
    rod(V(x, 15, z), V(x, top, z), 0.127);
    for (const h of [15, 38, top]) {
      rod(V(x, h, z), V(a + 0.57, h, 1.8), 0.18);
      ball(x, h, z, 0.23, 0.24, 0.23);
    }
    rod(V(x, top, z), V(a + 3.6, top, 0.59), 0.15);
    ball(x, top, z + 0.18, 0.116, 0.116, 0.092, m.gold);
  }
  for (const x of [a, b]) {
    rod(V(x + 0.88, 10, 2.46), V(x + 0.88, 34, 2.46), 0.13);
    for (const y of [10, 34]) rod(V(x + 0.88, y, 2.46), V(x + 0.88, y, 1.81), 0.19);
  }
  for (const y of [12, 42, 78]) rod(V(a - 2.2, y, 1.83), V(a - 1.2, y, 1.33), 0.18);
}

export class Bassoon3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'bassoon', {
      build: buildBassoon, chart: bassoonFingering, intake: { distance: 0.13, count: 8 },
      wave: { ...reedWave(0.042), travel: 0.18 }
    });
  }
}
