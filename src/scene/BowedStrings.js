import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Instrument coordinates in millimetres, +Y towards the scroll and +Z out of
// the belly. Both the bridge mesh and the bow use the same string endpoints.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { sin, cos, PI } = Math;
const ebony = 0x191313, ivory = 0xf6e2be, maple = 0xddaa62, dark = 0x090404;
const silver = 0xcfc9c3, brass = 0xd99543, mahogany = 0x511b0b;
// Use a smooth transverse arch instead of carrying the pointed corners
// to the centre. This function also seats the f-holes on the same surface.
function carving(x, y) {
  const width = y > 0
    ? 52 + 24 * THREE.MathUtils.smoothstep(y, 0, 72)
    : 52 + 39 * THREE.MathUtils.smoothstep(-y, 0, 99);
  const h = Math.max(0, 1 - (x / width) ** 2 - ((y + 8) / 179) ** 2);
  return 1.82 + 14 * h * h;
}
export const BRIDGE = -24;

export function stringPaths(kind) {
  const step = kind === 'cello' ? 10.8 : 11.5;
  const nutY = kind === 'doubleBass' ? 310 : kind === 'cello' ? 301 : 304;
  return Array.from({ length: 4 }, (_, i) => {
    const x = (i - 1.5) * step;
    const bridge = V(x, BRIDGE, 66 - x * x / 86);
    const nut = V(x * 0.48, nutY, 40 - x * x / 330);
    return { bridge, nut, tail: V(x * 0.7, -85, 43 - x * x / 160) };
  });
}

// Rigid parts share draw calls. The whole section only needs one set of
// geometries per shape, with the moving bow kept separate.
function parts() {
  const batches = new Map();
  function add(geometry, color, finish = 'satin') {
    if (!batches.has(finish)) batches.set(finish, []);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) {
      const c = new THREE.Color(color);
      const data = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < data.length; i += 3) c.toArray(data, i);
      g.setAttribute('color', new THREE.BufferAttribute(data, 3));
    }
    batches.get(finish).push(g);
  }
  function rod(a, b, r, color, finish, r2 = r, n = 10) {
    const axis = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(r2, r, axis.length(), n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()));
    add(g.translate(...a.clone().lerp(b, 0.5).toArray()), color, finish);
  }
  function oval(x, y, z, a, b, c, color, roll = 0, finish) {
    add(new THREE.SphereGeometry(1, 18, 10).scale(a, b, c).rotateZ(roll).translate(x, y, z), color, finish);
  }
  function box(x, y, z, w, h, d, color, finish) {
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, finish);
  }
  function build() {
    return [...batches].map(([finish, batch]) => {
      const geometry = mergeGeometries(batch);
      geometry.computeBoundingSphere();
      return { geometry, finish };
    });
  }
  return { add, rod, oval, box, build };
}

function grid(rows, cols, point) {
  const positions = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    positions.push(...point(j / rows, i / cols, j, i));
    if (!i || !j) continue;
    const a = j * (cols + 1) + i;
    indices.push(a - cols - 2, a - cols - 1, a, a - cols - 2, a, a - 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function outline(kind) {
  const p = new THREE.Path();
  p.moveTo(0, 171);
  if (kind === 'doubleBass') {
    // Gamba shoulders slope away from the heel into a narrow waist.
    p.bezierCurveTo(27, 171, 71, 111, 72, 83);
    p.bezierCurveTo(74, 59, 61, 45, 69, 33);
    p.lineTo(68, 31);
    p.bezierCurveTo(43, 18, 44, -32, 77, -51);
    p.lineTo(80, -53);
    p.bezierCurveTo(80, -62, 103, -87, 103, -127);
    p.bezierCurveTo(103, -165, 60, -185, 0, -185);
  } else {
    p.bezierCurveTo(59, 171, 90, 132, 82, 82);
    p.bezierCurveTo(79, 63, 64, 46, 75, 32);
    p.lineTo(72, 30);
    p.bezierCurveTo(51, 36, 44, -43, 81, -47);
    p.lineTo(84, -50);
    p.bezierCurveTo(69, -60, 104, -79, 104, -115);
    p.bezierCurveTo(104, -157, 63, -185, 0, -185);
  }
  const half = p.getPoints(14);
  const points = [...half, ...half.slice(1, -1).reverse().map(v => new THREE.Vector2(-v.x, v.y))];
  for (const q of points) {
    if (kind === 'viola') q.x *= 1.045;
    if (kind === 'cello') q.x *= q.y < -48 ? 1.017 : 0.965;
  }
  return points;
}

// Continuous edge bands, mirrored along the centre joint.
// Each colored band follows the C-bouts, including the corners.
function plates(p, kind) {
  const edge = outline(kind);
  const back = { violin: -16, viola: -21, cello: -39, doubleBass: -52 }[kind];
  const contour = (i, offset) => {
    const q = edge[i % edge.length];
    const x = q.x - offset * Math.tanh(q.x / 48);
    const y = q.y - offset * (q.y + 7) / 178;
    return [x, y];
  };
  const rim = (rings, color, finish) => {
    p.add(grid(rings.length - 1, edge.length, (r, t, j, i) => {
      const [offset, z] = rings[j];
      return [...contour(i, offset), z];
    }), color, finish);
  };
  rim([[3, back], [3, 16]], 0xaf4c19, 'wood');
  for (const [base, side] of [[16, 1], [back, -1]]) {
    const lip = (profile, c) => rim(profile.map(([r, h]) => [r, base + side * h]), c, 'wood');
    lip([[4, -1], [1.2, -1], [0, 0.4], [0.25, 1.8], [1.5, 2.75], [3.7, 2.2]], 0xe58a31);
    lip([[3.7, 2.2], [4.25, 2.05]], 0x301005);
    lip([[4.25, 2.05], [5.1, 1.93]], 0xf1b35c);
    lip([[5.1, 1.93], [5.75, 1.82]], 0x2b0e06);
    // Carved plate, with a shallow channel just inside the purfling.
    const colors = [];
    // Loft across the bouts. Rows run along the wood grain even at the
    // pointed corners, avoiding folds radiating out from the bridge.
    const plate = grid(edge.length / 2, 36, (r, t, j) => {
      const [w, y] = contour(j, 5.75);
      const x = (t * 2 - 1) * w;
      const height = carving(x, y);
      const c = new THREE.Color(0x843310).lerp(new THREE.Color(0xd88136), Math.min((height - 1.82) * 0.105 + 0.12, 1));
      c.multiplyScalar(1 - 0.35 * Math.exp(-((x / 16) ** 2)));
      colors.push(c.r, c.g, c.b);
      return [x, y, base + side * height];
    });
    const pos = plate.attributes.position;
    // Central differences keep the reflected highlight continuous across the seam.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const n = V(side * (carving(x + 0.5, y) - carving(x - 0.5, y)),
        side * (carving(x, y + 0.5) - carving(x, y - 0.5)), -1).normalize();
      plate.attributes.normal.setXYZ(i, n.x, n.y, n.z);
    }
    plate.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    p.add(plate, null, 'wood');
    if (side > 0) soundHoles(p);
  }
}

function soundHoles(p) {
  // Project the carved edges and the dark interior onto the actual arch.
  const shape = new THREE.Shape();
  shape.moveTo(24, 5);
  shape.bezierCurveTo(18, 3, 17, 14, 25, 13);
  shape.bezierCurveTo(40, 11, 34, -13, 36, -21);
  shape.lineTo(40, -23); shape.lineTo(36.6, -24);
  shape.bezierCurveTo(39, -44, 38, -54, 50, -51);
  shape.bezierCurveTo(56, -49, 56, -60, 50, -60);
  shape.bezierCurveTo(32, -60, 33, -39, 31, -26);
  shape.lineTo(27, -24); shape.lineTo(31, -23);
  shape.bezierCurveTo(31, -11, 34, 12, 26, 10);
  shape.bezierCurveTo(30, 7, 28, 5, 24, 5);
  for (const side of [-1, 1]) {
    const g = new THREE.ShapeGeometry(shape, 10);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * side, y = pos.getY(i);
      pos.setXYZ(i, x, y, 16 + carving(x, y) + 0.57);
    }
    g.computeVertexNormals();
    p.add(g, 0x0c0402, 'cavity');
  }
}

function fittings(p, strings, kind) {
  const bridge = new THREE.Shape();
  bridge.moveTo(-22, 30); bridge.lineTo(-22, 34);
  bridge.lineTo(-16, 36); bridge.lineTo(-18, 43);
  bridge.bezierCurveTo(-9, 42, -10, 51, -20, 49);
  bridge.lineTo(-21, 60);
  for (let x = -20; x <= 21; x++) bridge.lineTo(x, 65.5 - x * x / 86);
  bridge.lineTo(20, 49); bridge.bezierCurveTo(10, 51, 9, 42, 18, 43);
  bridge.lineTo(16, 36); bridge.lineTo(22, 34); bridge.lineTo(22, 30);
  bridge.lineTo(10, 30); bridge.lineTo(10, 34); bridge.lineTo(14, 35);
  bridge.bezierCurveTo(9, 41, -9, 41, -14, 35);
  bridge.lineTo(-10, 34); bridge.lineTo(-10, 30);
  bridge.closePath();
  const heart = new THREE.Path();
  heart.moveTo(0, 47); heart.bezierCurveTo(-11, 54, -4, 58, 0, 54);
  heart.bezierCurveTo(4, 58, 11, 54, 0, 47);
  bridge.holes.push(heart);
  const g = new THREE.ExtrudeGeometry(bridge, { depth: 3, bevelSize: 0.34, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 5 });
  p.add(g.rotateX(PI / 2).translate(0, BRIDGE + 1.5, 0), 0xefbd7b);
  // Tailpiece and saddle.
  p.box(0, -183, 21, 25, 5, 8, ebony);
  p.rod(V(0, -182, 0), V(0, -197, 0), 6, ebony);
  p.rod(V(0, -189, 0), V(0, -191, 0), 6.6, brass, 'metal');
  for (const side of [-1, 1]) {
    p.rod(V(side * 4, -190, 1), V(side * 5, -179, 27), 1.3, ebony);
    p.rod(V(side * 5, -179, 27), V(side * 6, -161, 33), 1.3, ebony);
  }
  const tail = new THREE.Shape();
  tail.moveTo(-10, -173); tail.quadraticCurveTo(-6, -120, -20, -84);
  tail.quadraticCurveTo(0, -79, 20, -84); tail.quadraticCurveTo(6, -120, 10, -173);
  tail.quadraticCurveTo(0, -176, -10, -173);
  p.add(new THREE.ExtrudeGeometry(tail, { depth: 5, bevelThickness: 1.8, bevelSize: 1, bevelSegments: 2 })
    .rotateX(0.105).translate(0, 5, 45), ebony);
  p.rod(V(-18, -82, 43), V(18, -82, 43), 0.68, ivory);
  if (kind === 'doubleBass') {
    // Telescoping steel endpin, locking collar and rubber tip.
    p.rod(V(0, -190, 0), V(0, -202, 0), 6.1, ebony);
    p.rod(V(0, -197, 0), V(0, -200, 0), 6.6, brass, 'metal');
    p.rod(V(4, -198, 0), V(10, -198, 0), 1.3, silver, 'metal');
    p.oval(11, -198, 0, 1.6, 3, 2, brass, 0, 'metal');
    p.rod(V(0, -200, 0), V(0, -235, 0), 2.2, silver, 'metal');
    p.rod(V(0, -231, 0), V(0, -239, 0), 3.2, dark, 'satin', 4.7);
    for (const x of [-16, 16]) {
      p.rod(V(x, BRIDGE, 35), V(x, BRIDGE, 37), 4, brass, 'metal', 4, 20);
    }
  } else if (kind !== 'cello') {
    for (const x of [-42, -20]) {
      p.rod(V(x, -185, -17), V(x, -185, 28), 2.15, silver, 'metal');
      p.rod(V(x, -185, -17), V(x, -155, -22), 2.15, silver, 'metal');
      p.rod(V(x, -185, 28), V(x, -155, 29), 2.6, ebony);
    }
    // Concave ebony cup with a rolled rim.
    p.add(grid(9, 40, (r, t) => {
      const x = cos(t * 2 * PI) * r, y = sin(t * 2 * PI) * r;
      return [-44 + 43 * x + y * 5, -145 + 30 * y - 14 * x, 34 + 8 * r ** 3 - x * 2];
    }), ebony);
    p.add(grid(5, 40, (h, t) => {
      const x = cos(t * 2 * PI), y = sin(t * 2 * PI), r = 0.76 + 0.24 * Math.sin(h * PI / 2);
      return [-44 + (43 * x + y * 5) * r, -145 + (30 * y - 14 * x) * r, 28 + h * (14 - x * 2)];
    }), ebony);
    p.oval(-44, -146, 29, 36, 26, 4, ebony, -0.31);
  }
  for (const [i, { bridge, nut, tail }] of strings.entries()) {
    const r = [0.58, 0.46, 0.38, 0.33][i];
    p.rod(tail, bridge, r, silver, 'metal', r, 6);
    // The bass has individual, deformable strings for pizzicato.
    if (kind !== 'doubleBass') p.rod(bridge, nut, r, i === 0 ? 0xc9a67a : 0xe8e6df, 'metal', r, 6);
    p.rod(tail, tail.clone().lerp(bridge, 0.28), 0.8, [0x7e332a, 0x3e6c73, 0xac6a1a, 0x882219][i]);
    p.rod(V(tail.x, -95, 39), V(tail.x, -95, 46), 1, silver, 'metal');
    p.rod(V(tail.x, -95, 46), V(tail.x, -95, 48), 2.3, brass, 'metal');
    p.rod(V(tail.x, -95, 45), tail, 0.9, silver, 'metal');
  }
}

function bassMachine(p, side, y, z) {
  // Geared tuners with a worm drive, brass wheel and butterfly key.
  const at = (x, dy = 0, dz = 0) => V(side * x, y + dy, z + dz);
  p.rod(at(-13), at(20), 2.8, silver, 'metal');
  p.rod(at(13), at(15), 9.6, 0x87501e, 'metal', 9.6, 24);
  p.rod(at(15), at(18), 7.6, brass, 'metal', 7.6, 24);
  for (let tooth = 0; tooth < 16; tooth++) {
    const a = tooth * PI / 8;
    p.rod(at(16.5, 7 * cos(a), 7 * sin(a)), at(16.5, 8.5 * cos(a), 8.5 * sin(a)), 0.8, brass, 'metal', 0.8, 5);
  }
  p.rod(at(18), at(20), 3.1, 0xe4b25d, 'metal', 3.1, 6);
  p.rod(at(11, -9), at(29, -9), 1.6, brass, 'metal');
  for (let x = 13; x < 22; x += 1.6) p.rod(at(x, -9), at(x + 0.85, -9), 2.3, silver, 'metal');
  for (const d of [-1, 1]) p.oval(side * 30, y - 9 + d * 3, z, 4.3, 4.9, 1.6, brass, side * d * 0.24, 'metal');
}

function neck(p, strings, kind) {
  const height = strings[0].nut.y;
  // Round maple neck, heel and arched ebony fingerboard.
  p.rod(V(0, 145, 14), V(0, 193, 21), 15, maple, 'satin', 12);
  p.rod(V(0, 168, 26), V(0, height + 6, 23), 14, 0xbd7636, 'satin', 11.5, 20);
  p.oval(0, 165, 2, 15, 20, 23, 0x8d330d);
  const board = (t, x) => {
    const width = 21 - 9 * t;
    return [x * width, 34 + (height - 34) * t, 54.5 - 16 * t - (5 - 3 * t) * x * x];
  };
  p.add(grid(6, 24, (t, u) => board(t, 2 * u - 1)), ebony);
  for (const side of [-1, 1]) {
    p.add(grid(1, 6, (h, t) => {
      const [x, y, z] = board(t, side);
      return [x, y, z - h * 6];
    }), ebony);
  }
  p.add(grid(6, 1, (t, u) => [(21 - 9 * t) * (u * 2 - 1), board(t, 0)[1], 43.5 - 13 * t]), ebony);
  p.add(grid(1, 24, (h, u) => {
    const [x, y, z] = board(0, 2 * u - 1);
    return [x, y, h ? z : 43.5];
  }), ebony);
  p.box(0, height, 36, 24, 4, 7, ebony);
  // Hollow pegbox, four wound strings and tuning pegs.
  const end = kind === 'doubleBass' ? 414 : kind === 'cello' ? 397 : 406;
  p.rod(V(0, height, 18), V(0, end - 24, -8), 10, mahogany, 'wood', 8);
  for (const side of [-1, 1]) {
    p.rod(V(10 * side, height, 27), V(8 * side, end - 19, 1), 4.4, 0xb55416, 'wood', 5);
  }
  for (const [i, peg] of [0, 2, 3, 1].entries()) {
    const y = height + 10 + peg * 20, z = 27 - (y - height) * 0.345;
    const side = i < 2 ? -1 : 1;
    if (kind === 'doubleBass') {
      bassMachine(p, side, y, z);
    } else {
      p.rod(V(-side * 15, y, z), V(28 * side, y, z), 3.1, ebony, 'satin', 4);
      p.rod(V(18 * side, y, z), V(20 * side, y, z), 5.3, brass, 'metal');
      p.oval(31 * side, y, z, 7.4, 9, 4.4, ebony, side * (0.24 + 0.26 * i));
    }
    p.rod(strings[i].nut, V(strings[i].nut.x * 0.65, y, z + 3.5), 0.54, silver, 'metal');
  }
  // A continuous spiral relieved on both sides of the volute.
  p.oval(0, end - 8, 2, 12, 20, 15, 0xc76a23, 0, 'wood');
  for (const side of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= 54; k++) {
      const t = k / 54, a = t * 3.75 * PI, r = 17 - 15.5 * t;
      pts.push(V(side * (8 + 5 * t), end - 7 - r * cos(a), 1 + r * sin(a)));
    }
    p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 54, 3.1, 7), 0xca6821, 'wood');
    p.oval(15 * side, end - 7, 1, 2.8, 4, 4, 0x843214);
  }
}

export function makeInstrument(kind) {
  const p = parts(), strings = stringPaths(kind);
  plates(p, kind);
  fittings(p, strings, kind);
  neck(p, strings, kind);
  return p.build();
}

export function makeBow() {
  const p = parts();
  // The origin lies on the underside of the hair, at the bow's midpoint.
  p.box(0, 0, 0.7, 650, 9.7, 1.4, 0xffe9ba);
  for (const y of [-4, -2, 0, 2, 4]) p.box(0, y, 1.4, 648, 0.4, 0.35, 0xdcb783);
  const stick = t => V(-373 + 708 * t, 0, 10.4 + 10.9 * (2 * t - 1) ** 2);
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    p.rod(stick(t), stick(t + 1 / 28), 4.75 - 2 * t, mahogany, 'satin', 4.75 - 2 * (t + 1 / 28));
  }
  // Leather grip and winding.
  p.rod(stick(0.078), stick(0.116), 5.8, ebony);
  p.rod(stick(0.116), stick(0.18), 5.45, silver, 'metal');
  for (let i = 0; i < 12; i++) {
    const t = 0.116 + i * 0.0053;
    p.rod(stick(t), stick(t + 0.001), 5.6, 0x625042);
  }
  const head = new THREE.Shape();
  head.moveTo(318, 18); head.quadraticCurveTo(325, 12, 317, 1);
  head.lineTo(336, 1); head.lineTo(342, 6);
  head.quadraticCurveTo(334, 9, 336, 24);
  head.lineTo(319, 23); head.closePath();
  p.add(new THREE.ExtrudeGeometry(head, { depth: 9, bevelEnabled: false })
    .rotateX(PI / 2).translate(0, 4.5, 0), mahogany);
  p.box(327, 0, 0.9, 20, 10, 1.6, ivory);
  p.box(-342, 0, 10, 44, 12, 18, ebony);
  p.box(-322, 0, 4, 12, 13, 8, silver, 'metal');
  p.box(-342, 0, 0.6, 26, 11, 1.2, ivory);
  for (const side of [-1, 1]) {
    p.rod(V(-345, 6 * side, 10), V(-345, 6.5 * side, 10), 4.3, brass, 'metal');
    p.rod(V(-345, 6.5 * side, 10), V(-345, 7 * side, 10), 2.8, ivory);
  }
  p.rod(V(-387, 0, 21), V(-372, 0, 21), 5.4, silver, 'metal');
  p.rod(V(-384, 0, 21), V(-376, 0, 21), 5.6, ebony);
  return p.build();
}

// Fine longitudinal spruce grain on the belly, cross-grain figuring on
// maple and soft reflections of the overhead lights in the varnish.
function varnish(shader) {
  shader.vertexShader = 'varying vec3 wood;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    wood = position;
  `);
  shader.fragmentShader = 'varying vec3 wood;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    float grain = abs(wood.x) + 0.43 * sin(wood.y * 0.047) + 0.23 * sin(wood.y * 0.08 + wood.x);
    float lines = sin(3.3 * grain + 0.55 * sin(grain * 1.85)) + 0.49 * sin(8.1 * grain);
    float fine = 1. - smoothstep(0.4, 2.1, fwidth(grain));
    float stripe = wood.y * 0.62 + 2.6 * sin(wood.x * 0.063) + wood.z * 0.12;
    float flame = sin(stripe + sin(wood.y * 0.4)) * cos(stripe * 0.28);
    float maple = 1. - smoothstep(15., 19., wood.z);
    float figure = (0.016 + 0.26 * maple) * flame + 0.14 * lines * fine;
    diffuseColor.rgb *= 0.80 + figure + 0.045 * sin(grain * 0.54) + 0.038 * sin(wood.x * 1.7);
    // Ambient occlusion under the bridge and the raised fingerboard.
    float underBridge = exp(-0.00085 * wood.x * wood.x - 0.005 * (wood.y + 24.) * (wood.y + 24.));
    float underNeck = exp(-0.0026 * wood.x * wood.x) * smoothstep(20., 70., wood.y);
    diffuseColor.rgb *= 1. - (0.39 * underBridge + 0.48 * underNeck) * smoothstep(16., 22., wood.z);
  `).replace('#include <opaque_fragment>', `
    vec3 reflectDir = reflect(-normalize(vViewPosition), normal);
    float strip = exp(-48.0 * pow(abs(reflectDir.x + 0.37), 2.0));
    float edge = 1.0 - max(dot(normalize(vViewPosition), normal), 0.0);
    float fill = max(dot(normal, normalize(vec3(-0.55, 0.35, 0.72))), 0.);
    outgoingLight = outgoingLight * vec3(0.82, 0.91, 1.0) / (1. + 0.32 * outgoingLight)
                  + diffuseColor.rgb * (0.18 + 0.39 * fill);
    outgoingLight += vec3(1.0, 0.83, 0.64) * (0.14 * strip * smoothstep(-0.38, 0.63, reflectDir.y) + 0.23 * edge * edge);
    #include <opaque_fragment>
  `);
}

export function finishes() {
  const common = { vertexColors: true, side: THREE.DoubleSide };
  return {
    satin: new THREE.MeshStandardMaterial({ ...common, roughness: 0.51 }),
    wood: new THREE.MeshStandardMaterial({ ...common, roughness: 0.3 }),
    metal: new THREE.MeshStandardMaterial({ ...common, metalness: 0.52, roughness: 0.29 }),
    cavity: new THREE.MeshBasicMaterial(common)
  };
}

export function mount(group, parts, materials, tint) {
  for (const { geometry, finish } of parts) {
    let material = materials[finish];
    if (finish === 'wood') {
      material = material.clone();
      material.color.setHex(tint);
      material.onBeforeCompile = varnish;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = finish === 'wood' || finish === 'satin';
    mesh.receiveShadow = finish === 'wood';
    group.add(mesh);
  }
}
