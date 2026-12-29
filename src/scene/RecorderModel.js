import * as THREE from 'three';

// Soprano recorder in C, Baroque layout. Bits 5/6 and 7/8 control the
// individual halves of the twin holes. Bits 9 and 10 vent the thumb.
const full = 1 << 9, vent = 1 << 10;
const fingerings = [
  511, 255, 127, 63, 31, 495, 119, 7, 59, 3, 13, 1, 2,
  3, 2, 126, 31, 111, 23, 7, 11, 3, 123, 27, 15
];
export function recorderFingering(pitch) {
  while (pitch < 72) pitch += 12;
  while (pitch > 96) pitch -= 12;
  return fingerings[pitch - 72] | (pitch <= 84 ? full : pitch >= 88 ? vent : 0);
}

export function buildRecorder({ anchor, body, keys, m, turned, bead, mesh, cylinder, ball, pipe, toneHole }) {
  const wood = m.maple;
  wood.color.setHex(0x77321a);
  // The foot, middle and head are separate turned pieces. The flared
  // opening and windway are dark even under a moving stage spotlight.
  turned(0, [[0, 1.7], [0.28, 1.77], [0.59, 1.69], [0.83, 1.49], [1.2, 1.38],
    [2.3, 1.17], [3.85, 1.14], [4.43, 1.22], [4.7, 1.29], [5.1, 1.24],
    [5.45, 1.13], [6, 1.065], [18.1, 1.14], [18.64, 1.31], [19.2, 1.4],
    [19.85, 1.35], [20.3, 1.26], [21.3, 1.37], [23.2, 1.41],
    [25.35, 1.32], [26.1, 1.4], [26.85, 1.29], [27.34, 1.19]], wood);
  turned(0, [[2.9, 0.69], [0.89, 0.99], [0, 1.3]], m.bore);
  cylinder(0, 2.64, 0, 0.81, 0.1, m.bore);
  turned(0, [[0.34, 1.15], [-0.06, 1.26], [-0.07, 1.71], [0.11, 1.8], [0.38, 1.78]], m.ivory);
  anchor('bell-opening', 0, 0);
  for (const [y, r] of [[0.56, 1.7], [4.74, 1.29], [19.2, 1.42], [26.16, 1.41]]) {
    bead(0, y, r, 0.109, m.ivory);
    for (const sign of [-1, 1]) bead(0, y + sign * 0.164, r - 0.019, 0.04, m.gold);
  }

  // Flatten the underside of the beak and carry its curved top into the
  // narrow windway. The cutting edge sits just below a recessed window.
  const beak = new THREE.CylinderGeometry(1, 1, 4.9, 40, 18);
  const p = beak.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / 4.9 + 0.5;
    const taper = THREE.MathUtils.smoothstep(t, 0.05, 1);
    p.setXYZ(i, p.getX(i) * (1.214 - 0.41 * t), p.getY(i),
      p.getZ(i) * (1.212 - 0.98 * taper) + 0.76 * taper);
  }
  beak.computeVertexNormals();
  mesh(beak, m.ivory, 0, 29.65, 0);
  mesh(new THREE.BoxGeometry(1.08, 0.029, 0.13), toneHole, 0, 32.1, 0.78);
  anchor('mouthpiece-opening', 32.1, 0.78);
  mesh(new THREE.BoxGeometry(1.08, 1.39, 0.18), toneHole, 0, 26.93, 1.227);
  for (const sign of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.13, 1.51, 0.26), m.ivory, sign * 0.57, 26.87, 1.241);
    pipe([[0, 21.13, 1.39], [0.34 * sign, 21.58, 1.36], [0.29 * sign, 22.07, 1.38],
      [0, 22.47, 1.42]], 0.032, m.gold);
  }
  mesh(new THREE.BoxGeometry(1.07, 0.81, 0.16), wood, 0, 26.32, 1.395).rotation.x = -0.21;
  mesh(new THREE.BoxGeometry(1.03, 0.088, 0.05), m.cane, 0, 26.72, 1.39);
  ball(0, 21.78, 1.405, 0.127, 0.185, 0.05, m.gold);

  // Never attach metal keys to a recorder. Each lit inset follows the
  // fingertip coverage, including the partially vented rear hole.
  const holes = [[16.62, 1.14, 0.28, 0], [14.74, 1.13, 0.306, 0.04],
    [12.88, 1.12, 0.275, -0.05], [10.64, 1.105, 0.303, 0.05], [8.84, 1.10, 0.256, -0.07],
    [6.96, 1.087, 0.176, -0.20], [6.96, 1.087, 0.143, 0.22],
    [3.31, 1.156, 0.18, 0.17], [3.31, 1.156, 0.14, 0.56], [15.86, 1.14, 0.31, Math.PI]];
  holes.forEach(([y, radius, size, angle], index) => {
    const x = Math.sin(angle), z = Math.cos(angle);
    const edge = mesh(new THREE.TorusGeometry(size, 0.035, 8, 24), m.cane, x * radius, y, z * radius);
    edge.rotation.y = angle;
    const hole = mesh(new THREE.CircleGeometry(size, 24), toneHole, x * radius, y, z * radius);
    hole.rotation.y = angle;
    const pivot = new THREE.Group();
    pivot.position.copy(hole.position);
    pivot.rotation.y = angle;
    body.add(pivot);
    const cover = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10).scale(size, size, 0.064), m.gold);
    cover.position.z = 0.021;
    pivot.add(cover);
    keys.push({ index, pivot, cover, travel: 0 });
  });
}
