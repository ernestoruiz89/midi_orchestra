import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// C-foot concert flute. Bits 0–5 are the six finger keys, from the headjoint
// to the foot. The next four levers open normally closed vents.
const gSharp = 1 << 6;
const eFlat = 1 << 7;
const trillD = 1 << 8;
const trillDs = 1 << 9;
const lowCs = 1 << 12;
const lowC = 1 << 13;
const thumb = 1 << 14;
const bFlatPad = 1 << 15;
const fSharpPad = 1 << 16;

const firstOctave = [
  // C4 through E-flat4
  63 | lowCs | lowC, 63 | lowCs, 63, 63 | eFlat,
  // E4 through B4, with the right index for B-flat.
  31 | eFlat, 15 | eFlat, 39 | eFlat, 7 | eFlat,
  7 | gSharp | eFlat, 3 | eFlat, 9 | eFlat, 1 | eFlat
];
const upper = [
  // D6 through C7 use cross fingerings and the two trill keys.
  thumb | 6 | eFlat, thumb | 63 | gSharp | eFlat, thumb | 27 | eFlat,
  thumb | 13 | eFlat, thumb | 37 | eFlat, 7 | eFlat, 6 | gSharp | eFlat,
  thumb | 10 | eFlat, thumb | 8 | trillD, thumb | 5 | trillDs, 15 | gSharp
];

export function fluteFingering(pitch, kind) {
  if (kind === 'piccolo') {
    pitch -= 12;
    while (pitch < 62) pitch += 12;
  }
  // Fold out-of-range MIDI into the playable register for display only.
  while (pitch < 60) pitch += 12;
  while (pitch > 96) pitch -= 12;
  let mask;
  if (pitch >= 86) mask = upper[pitch - 86];
  else if (pitch === 72 || pitch === 84) mask = 1 | eFlat;
  else if (pitch === 73 || pitch === 85) mask = eFlat;
  else {
    mask = thumb | firstOctave[pitch % 12];
    if (pitch === 74 || pitch === 75) mask &= ~1; // Vent the left index on D5 and E-flat5.
  }
  // The B-flat pad closes with left middle or right index. Any right-hand
  // finger key drives the common F-sharp pad via the bridge.
  if (mask & 0b001010) mask |= bFlatPad;
  if (mask & 0b111000) mask |= fSharpPad;
  return mask;
}

// Roll a continuous lip plate over the tube, including the bevel and the
// inside wall of the oval blow hole. Each row runs around the opening.
export function lipPlate() {
  const rows = [
    [1.32, 2.18, 1.37], [1.37, 2.23, 1.42], [1.35, 2.21, 1.48],
    [1.23, 2.05, 1.50], [1.04, 1.72, 1.52], [0.81, 1.32, 1.52],
    [0.58, 0.85, 1.51], [0.51, 0.65, 1.49], [0.48, 0.62, 1.44],
    [0.46, 0.60, 1.22]
  ];
  const points = [], uv = [], indices = [];
  const segments = 48;
  rows.forEach(([width, length, height], row) => {
    for (let i = 0; i < segments; i++) {
      const t = 2 * Math.PI * i / segments;
      const x = width * Math.cos(t);
      const y = length * Math.sin(t);
      points.push(x, y, height - 0.29 * x * x - 0.035 * y * y);
      uv.push(x / 3 + 0.5, y / 5 + 0.5);
      if (row) {
        const a = (row - 1) * segments + i;
        const b = (row - 1) * segments + (i + 1) % segments;
        indices.push(a, b, a + segments, b, b + segments, a + segments);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Turn a dished key cup around its chimney. The five French open-hole
// keys have a rolled inner rim. Pointed arms stop short of the aperture.
export function addFluteCup(add, span, size, openHole) {
  const profile = [[0.74, -0.29], [0.88, -0.22], [0.93, -0.09], [0.91, 0.035],
    [0.83, 0.09], [0.73, 0.075], [0.62, 0.012]];
  if (openHole) {
    profile.push([0.46, 0.018], [0.38, 0.068], [0.32, 0.04], [0.32, -0.29], [0.74, -0.29]);
    add(new THREE.TorusGeometry(size * 0.37, 0.035, 8, 24), -span, 0, 0.063, 0xffcb72);
  } else {
    profile.push([0.32, 0.072], [0, 0.09]);
    add(new THREE.SphereGeometry(1, 16, 8).scale(0.13, 0.13, 0.07), -span, 0, 0.10, 0xffc364);
  }
  const outline = profile.map(([r, z]) => new THREE.Vector2(r * size, z));
  add(new THREE.LatheGeometry(outline, 32).rotateX(Math.PI / 2), -span, 0, 0);
  const reach = Math.abs(span) - (openHole ? 0.47 * size : 0.12);
  const arm = new THREE.CylinderGeometry(0.022, 0.13, reach, 10);
  arm.rotateZ(Math.sign(span) * Math.PI / 2);
  add(arm, -Math.sign(span) * reach / 2, 0, 0.112);
}

// Dimensions in cm. The foot opens at y=0 and the headjoint ends at y=67.
// Woodwind3D turns this local axis across the stage.
export function buildFlute({ anchor, m, mesh, turned, cylinder, ball, rod, pipe, bead, band, bank, levers }) {
  const r = 1.04;
  const silver = m.nickel;
  const gold = m.gold;

  // Open foot with a rolled rim, tenon sleeves and a subtly tapered head.
  turned(0, [[0, r], [10.45, r], [10.55, 1.08], [11.12, 1.08], [11.2, r],
    [43.55, r], [44.0, 1.14], [47.38, 1.14], [47.52, 1.04],
    [49.9, 1.04], [55, 1.01], [60.9, 0.975], [66.1, 0.945]], silver);
  turned(0, [[3, 0.963], [0, 0.963]], m.bore);
  cylinder(0, 3, 0, 0.97, 0.09, m.bore);
  turned(0, [[0.3, 0.95], [0, 0.95], [-0.045, 1.015], [0, 1.105], [0.38, 1.07]], silver);
  anchor('bell-opening', 0, 0);
  for (const [y, radius, width] of [[0.41, 1.09, 0.42], [10.82, 1.15, 0.80],
    [43.93, 1.18, 0.52], [47.32, 1.18, 0.55], [65.5, 1.02, 0.42]]) {
    band(0, y, radius, width);
    bead(0, y, radius + 0.012, 0.048, gold);
  }

  // Chased leaf motif around the socket and gold crown with a recessed button.
  for (let i = 0; i < 8; i++) {
    for (const side of [-1, 1]) {
      const scroll = [0, 0.25, 0.5, 0.75, 1].map(t => {
        const angle = i * Math.PI / 4 + side * 0.28 * Math.sin(t * Math.PI) + t * 0.26;
        return [1.15 * Math.sin(angle), 44.52 + 2.2 * t, 1.15 * Math.cos(angle)];
      });
      pipe(scroll, 0.026, gold);
    }
  }
  turned(0, [[65.82, 0.94], [65.93, 1.02], [66.11, 1.13], [66.48, 1.13],
    [66.67, 1.02], [66.85, 0.74], [66.9, 0.58], [66.78, 0.55], [66.78, 0]], silver);
  for (const y of [66.12, 66.47]) bead(0, y, 1.12, 0.052, gold);
  ball(0, 66.83, 0, 0.55, 0.17, 0.55, gold);

  const lip = 60.9;
  mesh(new THREE.CylinderGeometry(0.77, 0.78, 0.65, 32).rotateX(Math.PI / 2).scale(1, 1.31, 1), gold, 0, lip, 0.96);
  mesh(lipPlate(), gold, 0, lip, 0);
  ball(0, lip, 1.30, 0.56, 0.72, 0.058, m.bore);
  anchor('mouthpiece-opening', lip, 1.49);

  // Main stack, offset G and its linked cup, right hand and the thumb key.
  bank(0, r, [35.5], { size: 0.76 });
  bank(0, r, [28.9, 26.32], { first: 1, angle: -0.12, size: 0.97, rings: [0, 1] });
  bank(0, r, [24.20], { first: 2, angle: -0.12, size: 0.92 });
  bank(0, r, [18.55, 16.02, 13.36], { first: 3, size: 0.99, rings: [0, 1, 2] });
  bank(0, r, [33.39], { first: 14, size: 0.90 });
  bank(0, r, [31.24], { first: 15, size: 0.91 });
  bank(0, r, [21.31], { first: 16, size: 0.98 });

  // G-sharp, E-flat, two trill vents and the C-sharp/C foot cups.
  bank(0, r, [23.77], { first: 6, angle: -1.52, side: -1, size: 0.79 });
  bank(0, r, [8.76], { first: 7, angle: -0.74, side: -1, size: 0.95 });
  bank(0, r, [40.16, 37.89], { first: 8, angle: -0.30, side: -1, size: 0.71 });
  bank(0, r, [6.15, 3.05], { first: 12, angle: 0.15, size: 1.03 });

  // Touch pieces operate the same pivots as the remote pads.
  levers(0, 30.33, r, -1, [14, 15]);
  levers(0, 21.7, r, -1, [6]);
  levers(0, 13.13, r, -1, [9, 8]);
  levers(0, 6.25, r, 1, [13, 12, 7]);

  // Steel shafts, two transmission bridges and screw heads along the ribs.
  for (const [x, bottom, top, bearings] of [
    [1.3, 11.88, 36.84, [11.9, 14.65, 17.3, 19.93, 22.7, 25.25, 27.69, 30.05, 32.31, 34.49, 36.82]],
    [-1.25, 11.95, 41.55, [12, 20.1, 26.48, 33.92, 36.52, 41.5]],
    [1.47, 1.37, 10.02, [1.46, 4.64, 7.66, 9.94]]
  ]) {
    const z = x < 0 ? 0.64 : 1.07;
    rod(V(x, bottom, z), V(x, top, z), 0.097);
    for (const y of bearings) {
      rod(V(x * 0.56, y, z * 0.52), V(x, y, z), 0.11);
      ball(x, y, z, 0.158, 0.16, 0.158);
      ball(x, y, z + 0.115, 0.082, 0.081, 0.066, gold);
    }
    cylinder(x, (bottom + top) / 2, z, 0.125, 1.21);
  }
}
