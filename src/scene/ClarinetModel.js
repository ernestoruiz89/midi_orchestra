import * as THREE from 'three';
import { polished } from './PolishedMetal.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Dimensions in centimetres, with the bell lip at y=0. Only the effect
// anchors convert back to metres for the shared reed and bell effects.
export function buildClarinet({ body, keys, m, mesh, turned, cylinder, ball, rod, pipe, bead, band, bank, levers }) {
  const radius = 1.51;
  const silver = m.nickel;
  const wood = m.ebony;
  wood.color.setHex(0x151213);
  const anchor = (name, y, z) => {
    const node = new THREE.Object3D();
    node.name = name;
    node.position.set(0, y, z);
    node.scale.setScalar(100);
    body.add(node);
  };

  // Turn the bell wall back in on itself. The silver lip is an annulus,
  // leaving the bore open even when the camera looks into the bell.
  const flare = y => 1.62 + 2.42 * (1 - y / 10.4) ** 2.7;
  const profile = [];
  for (let i = 0; i <= 40; i++) {
    const y = 10.4 * i / 40;
    profile.push([y, flare(y)]);
  }
  turned(0, profile, wood);
  turned(0, profile.map(([y, r]) => [y, r - 0.35 - y * 0.042]).reverse(), m.bore);
  cylinder(0, 10.3, 0, 0.92, 0.12, m.bore);
  turned(0, [[0.32, 3.49], [0, 3.65], [-0.06, 3.78], [-0.06, 4.01],
    [0.02, 4.11], [0.36, 3.90], [0.60, 3.72]], silver);
  bead(0, 0.035, 4.07, 0.071);
  bead(0, 0.58, flare(0.58), 0.056);
  bead(0, 0.85, flare(0.85), 0.036, m.gold);
  anchor('bell-opening', 0, 0);

  // Inlaid lyre on the flaring surface. Sample the actual radius under each line.
  const inlay = points => pipe(points.map(([x, y]) => [x, y, Math.sqrt(flare(y) ** 2 - x * x) + 0.012]), 0.026, m.gold);
  for (const sign of [-1, 1]) {
    inlay([[0, 3.8], [0.58 * sign, 4.08], [0.68 * sign, 4.61], [0.47 * sign, 5.18],
      [0.56 * sign, 5.51], [0.72 * sign, 5.42]]);
    inlay([[0.16 * sign, 3.94], [0.18 * sign, 4.50], [0.22 * sign, 5.12]]);
  }
  inlay([[-0.52, 5.12], [0, 5.12], [0.52, 5.12]]);
  inlay([[0, 3.82], [0, 4.52], [0, 5.12]]);
  inlay([[-0.40, 3.65], [0, 3.67], [0.40, 3.65]]);

  // Two straight joints with a separate convex barrel and turned socket rings.
  turned(0, [[10.2, 1.63], [10.9, 1.60], [12.3, radius], [29.8, radius],
    [30.5, 1.59], [31.1, 1.58], [32.4, radius], [50.9, radius], [51.6, 1.58]], wood);
  turned(0, [[51.5, 1.64], [52.4, 1.67], [53.4, 1.76], [54.6, 1.81],
    [55.6, 1.81], [56.65, 1.75], [57.75, 1.63], [58.45, 1.6]], wood);
  for (const [y, r, width] of [[10.5, 1.70, 0.82], [30.85, 1.65, 0.58], [51.8, 1.74, 0.8], [58.18, 1.7, 0.79]]) {
    band(0, y, r, width);
    bead(0, y, r + 0.008, 0.035, m.gold);
  }
  for (const y of [52.61, 57.34]) bead(0, y, 1.704, 0.045, m.gold);

  // Ebonite mouthpiece with a curved bite surface, flattened table and thin cane.
  turned(0, [[58.4, 1.52], [58.86, 1.45], [59.14, 1.28], [59.5, 1.20]], m.bore);
  const beak = new THREE.CylinderGeometry(1, 1, 7.6, 32, 28);
  const v = beak.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const t = 0.5 + v.getY(i) / 7.6;
    const taper = THREE.MathUtils.smoothstep(t, 0.32, 1);
    const z = (v.getZ(i) + 1) * (1.2 - 1.06 * taper) - 1.17;
    v.setXYZ(i, v.getX(i) * (1.20 - 0.49 * taper), v.getY(i), Math.max(-0.998, z));
  }
  beak.computeVertexNormals();
  mesh(beak, m.bore, 0, 63.2, 0);
  mesh(new THREE.BoxGeometry(1.32, 6.79, 0.11), m.cane, 0, 63.56, -1.09);
  // Gold double ligature with barrels, tension screws and knurled heads.
  for (const y of [60.55, 62.08]) {
    band(0, y, 1.255, 0.48, m.gold);
    for (const x of [-0.38, 0.38]) cylinder(x, y, 1.23, 0.175, 0.65, m.gold);
    rod(V(-0.61, y, 1.26), V(1.23, y, 1.26), 0.086);
    ball(1.26, y, 1.26, 0.18, 0.31, 0.19, m.gold);
  }
  for (const x of [-1, 1]) cylinder(x * 1.21, 61.31, 0, 0.095, 1.55, m.gold);
  anchor('mouthpiece-opening', 67, -1.02);

  // Six independent rings, plus the thumb ring on the reverse of the upper joint.
  bank(0, radius, [41.6, 38.35, 34.98], { size: 0.86, side: 1, angle: -0.10, rings: [0, 1, 2] });
  bank(0, radius, [28.4, 25.1, 21.72], { size: 0.91, side: -1, first: 3, angle: 0.10, rings: [0, 1, 2] });
  bank(0, radius, [40.7], { first: 15, size: 0.81, rings: [0], angle: Math.PI, side: -1 });

  // Register vent, throat keys, side vents, low G-sharp and three foot cups.
  bank(0, radius, [48.5], { first: 6, angle: Math.PI - 0.35, size: 0.54 });
  bank(0, radius, [46.45, 44.15], { first: 7, angle: 0.13, side: -1, size: 0.81 });
  bank(0, radius, [39.98, 36.65], { first: 9, angle: 0.99, size: 0.65 });
  bank(0, radius, [20.0], { first: 11, angle: -0.74, side: -1, size: 0.86 });
  bank(0, radius, [18.15, 15.59, 12.91], { first: 12, angle: 0.26, size: 1.06 });

  // Secondary pads share the fingering of the rings that drive them.
  bank(0, radius, [43.0, 40.08], { first: 0, angle: -1.05, side: -1, size: 0.59 });
  bank(0, radius, [29.16, 26.85, 23.61], { first: 3, angle: 1.08, size: 0.72 });
  levers(0, 18.92, 1.67, 1, [14, 13, 12]);
  levers(0, 20.56, 1.76, -1, [11, 10]);
  levers(0, 31.87, 1.61, 1, [9, 8, 7]);
  levers(0, 42.65, 1.52, -1, [6]);

  // Give the movable hardware its own finish after batching. No draw calls
  // are added and neighbouring keys can reflect different amounts of light.
  for (const key of keys) {
    key.finish = polished(0xe4e9f2);
    key.finish.vertexColors = true;
    for (const part of key.pivot.children) part.material = key.finish;
  }

  // Long transmission rods, pillar heads and bridge over the centre joint.
  for (const side of [-1, 1]) {
    const x = side * 1.81;
    rod(V(x, 13, 0.79), V(x, 48.6, 0.79), 0.099);
    for (const y of [13, 19.5, 24.0, 29.8, 31.9, 36.8, 42.5, 48.6]) {
      rod(V(side * 1.24, y, 0.52), V(x, y, 0.79), 0.135);
      ball(x, y, 0.79, 0.183, 0.19, 0.184);
      ball(x, y, 0.93, 0.087, 0.092, 0.07, m.gold);
    }
    cylinder(x, 30.85, 0.79, 0.165, 1.5);
    for (const y of [29.96, 31.72]) cylinder(x, y, 0.79, 0.20, 0.17, m.gold);
  }
  // Rear thumb rest.
  rod(V(0, 27.8, -1.4), V(0, 27.8, -2.13), 0.24);
  ball(0, 27.72, -2.26, 0.94, 0.16, 0.58);
}
