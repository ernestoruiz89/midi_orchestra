import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const octave1 = 1 << 6, octave2 = 1 << 7, gs = 1 << 8, eb = 1 << 9, f = 1 << 10;
const cs = 1 << 11, c = 1 << 12, b = 1 << 13, bb = 1 << 14;
export const HALF_HOLE = 1 << 20;

// Principal conservatoire fingerings. Bits 0–5 follow the six finger plates.
// The English horn sounds a fifth below the written note.
const low = [63 | c | b | bb, 63 | c | b, 63 | c, 63 | cs];
const middle = [63, 63 | eb, 31, 31 | f, 15, 7, 7 | gs, 3, 11, 1, 9];
const high = [14 | c, 7 | c | HALF_HOLE, 55 | eb | HALF_HOLE,
  55 | octave1 | gs | eb | HALF_HOLE, 51 | octave1 | gs | eb | HALF_HOLE];
export function oboeFingering(pitch, kind) {
  const horn = kind === 'englishHorn';
  let n = pitch + (horn ? 7 : 0);
  while (n < (horn ? 59 : 58)) n += 12;
  while (n > 89) n -= 12;
  if (n < 62) return low[n - 58];
  if (n < 73) return middle[n - 62];
  if (n >= 85) return high[n - 85];
  if (n === 73) return 63 | HALF_HOLE | cs;
  return middle[n - 74] | (n < 76 ? HALF_HOLE : n < 81 ? octave1 : octave2);
}

export function buildOboe({ kind, m, turned, band, bank, levers, doubleReed, cylinder, bead, anchor, ball, pipe, rod }) {
  const horn = kind === 'englishHorn';
  const r = horn ? 1.74 : 1.48;
  const top = horn ? 71 : 55;
  const joint = horn ? 39 : 31;
  const socket = horn ? 13.8 : 10.6;
  const wood = m.ebony;
  wood.color.setHex(horn ? 0x241516 : 0x141215);

  // Sample a flared cone or a pear-shaped bell. Follow the same contour
  // back inside the lip so an oblique camera sees a hollow wooden bore.
  const profile = [];
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const radius = horn
      ? r + (0.43 + 10.35 * t) * Math.exp(-9 * (t - 0.19) ** 2) * (1 - t ** 2)
      : r + 1.94 * (1 - t) ** 2.8 + 0.25 * Math.exp(-400 * (t - 0.048) ** 2);
    profile.push([t * socket, radius]);
  }
  const lip = profile[0][1];
  turned(0, profile, wood);
  turned(0, profile.map(([y, radius]) => [y, radius - 0.34 - 0.026 * y]).reverse(), m.bore);
  cylinder(0, socket - 0.2, 0, r - 0.49, 0.2, m.bore);
  turned(0, [[0.14, lip - 0.37], [-0.045, lip - 0.25], [-0.04, lip], [0.15, profile[1][1]]], m.nickel);
  bead(0, 0.03, lip, 0.065, m.gold);
  for (const i of [4, 29, 31]) bead(0, profile[i][0], profile[i][1], i === 29 ? 0.066 : 0.039, m.gold);
  anchor('bell-opening', 0, 0);

  // The two main joints have a subtle swelling at the ferrules.
  turned(0, [[socket - 0.18, r], [socket + 0.5, r + 0.06], [socket + 2, r],
    [joint - 1, r], [joint, r + 0.065], [joint + 1.4, r], [top - 2, r],
    [top, r + 0.04], [top + 0.48, r - 0.08], [top + 1.1, 0.85], [top + 1.45, 0.57]], wood);
  for (const y of [socket, joint, top - 0.36]) {
    band(0, y, r + 0.13, y === joint ? 0.65 : 0.9);
    bead(0, y, r + 0.143, 0.043, m.gold);
  }
  band(0, top + 1.39, 0.6, 0.44, m.gold);
  if (horn) {
    pipe([[0, 72.2, 0], [0.14, 75.9, 0], [1.56, 79.39, 0.61], [4.15, 81.67, 1.38]], 0.395);
    rod(V(3.5, 81.14, 1.18), V(4.23, 81.74, 1.38), 0.46, m.gold);
    doubleReed(4.13, 81.66, 1.38, 0.92, 1.13);
  } else {
    cylinder(0, 57.48, 0, 0.455, 2.53, m.ivory);
    band(0, 58.55, 0.49, 0.49, m.gold);
    doubleReed(0, 58.62, 0, 0, 1);
  }

  const [l1, l2, l3] = horn ? [62, 56.3, 50.6] : [48, 43.88, 39.44];
  const [r1, r2, r3] = horn ? [34.8, 29.1, 23.1] : [27.9, 23.6, 19.2];
  bank(0, r, [l1, l2, l3], { side: -1, size: 0.93, rings: [0] });
  bank(0, r, [r1, r2, r3], { first: 3, size: 0.96, rings: [1] });
  bank(0, r, [top - 2.2, l1 + 2.3], { first: 6, size: 0.57, angle: 0.6 });
  bank(0, r, [l3 - 2.3], { first: 8, size: 0.76, angle: -0.66, side: -1 });
  bank(0, r, [r3 - 1.76, r2 - 1.91, r3 - 3.85], { first: 9, side: -1, size: 0.73, angle: -0.89 });
  bank(0, r, horn ? [r3 - 3.0, socket + 2.81] : [r3 - 3.0, socket + 2.81, socket - 1.59], { first: 12, size: 1.01, angle: 0.11 });
  // Auxiliary cups move with the corresponding finger plates.
  bank(0, r, [l1 - 2.1, l2 - 2.1, l3 - 3.6], { angle: 0.66, size: 0.77 });
  bank(0, r, [r1 - 2.05, r2 - 2.18, r3 - 1.46], { first: 3, angle: 0.92, size: 0.70 });
  levers(0, r3 - 5.04, r, -1, [12, 11, 9]);
  levers(0, r2 - 2.44, r, 1, [10]);
  levers(0, l3 - 7.55, r, 1, horn ? [13, 8] : [14, 13, 8]);
  levers(0, l1 - 2.11, r, -1, [6, 7]);

  for (const side of [-1, 1]) {
    const x = side * (r + 0.25), z = r * 0.56;
    rod(V(x, socket - 2, z), V(x, top - 1.4, z), 0.111);
    for (const h of [socket - 1.67, socket + 1.4, r3, r1, joint - 1, joint + 1, l3, l2, l1, top - 1.7]) {
      rod(V(side * r * 0.76, h, z * 0.56), V(x, h, z), 0.117);
      ball(x, h, z, 0.18, 0.19, 0.18);
      ball(x, h, z + 0.15, 0.081, 0.086, 0.062, m.gold);
    }
    cylinder(x, joint, z, 0.18, 1.55);
    for (const dy of [-0.68, 0.68]) cylinder(x, joint + dy, z, 0.198, 0.15, m.gold);
  }
  rod(V(0, r1, -r), V(0, r1, -r - 0.81), 0.24);
  ball(0, r1, -r - 0.82, 0.96, 0.14, 0.57);
}
