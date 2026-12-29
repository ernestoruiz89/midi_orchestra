import * as THREE from 'three';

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
