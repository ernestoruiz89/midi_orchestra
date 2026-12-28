import * as THREE from 'three';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { polished } from './PolishedMetal.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0);

// Varnish over longitudinal grain. Read the coordinates before the instrument
// is turned on stage so the grain follows the bore, including on the piccolo.
function timber(color) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.31, metalness: 0.07 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vWood;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvWood = position;');
    shader.fragmentShader = 'varying vec3 vWood;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float x = vWood.x + vWood.z * 0.57 + 0.045*sin(vWood.y * 0.24 + vWood.z);
      float waves = sin(17.0*x + 1.5*sin(5.2*x)) + 0.44*sin(62.0*x + sin(vWood.y*0.76));
      float stripe = 1.0 - smoothstep(0.02, 0.22, fwidth(x));
      float curl = 2.2 * vWood.y + 1.35*sin(vWood.y*0.53 + 0.7*x) + 0.58*x;
      float flame = sin(curl) * 0.16 + 0.07*sin(2.2*curl + x);
      float tint = smoothstep(0.05, 0.16, diffuseColor.r);
      outgoingLight *= 1.0 + tint * (flame + 0.14 * sin(x * 3.42 + 0.3 * vWood.y));
      outgoingLight *= 0.92 + stripe * 0.18 * waves;
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float lacquer = 1.0 - smoothstep(0.005, 0.18, abs(abs(r.x) - 0.64));
      outgoingLight += vec3(0.105,0.088,0.073) * lacquer + vec3(0.16,0.12,0.086) *
        pow(1.0 - max(dot(normal,normalize(vViewPosition)),0.0), 3.0);
      #include <opaque_fragment>
    `);
  };
  return material;
}

function finishes() {
  const satin = color => new THREE.MeshStandardMaterial({ color, roughness: 0.56 });
  const cups = polished(0xe4e9f2);
  cups.vertexColors = true;
  return {
    nickel: polished(0xd4dfe9), gold: polished(0xffbc55), cups,
    ebony: timber(0x241811), blackwood: timber(0x181519), maple: timber(0x6c2c19),
    bore: satin(0x080505), cane: satin(0xedbd79), cord: satin(0x962831), ivory: satin(0xf8dfb9)
  };
}

// Centimetres. Bore runs up Y. All finger holes face +Z before posing.
function makeBody(kind, m) {
  const body = new THREE.Group();
  const keys = [];
  const metal = m.nickel;
  const mesh = (geometry, material, x, y, z) => {
    const piece = new THREE.Mesh(geometry, material);
    piece.position.set(x, y, z);
    body.add(piece);
    return piece;
  };
  const cylinder = (x, y, z, radius, height, finish = metal, top = radius) =>
    mesh(new THREE.CylinderGeometry(top, radius, height, 20), finish, x, y, z);
  const ball = (x, y, z, w, h, d, finish = metal) =>
    mesh(new THREE.SphereGeometry(1, 16, 10).scale(w, h, d), finish, x, y, z);
  const bead = (x, y, radius, thickness, finish = metal) =>
    mesh(new THREE.TorusGeometry(radius, thickness, 8, 32).rotateX(Math.PI / 2), finish, x, y, 0);
  const rod = (a, b, radius, finish = metal) => {
    const delta = b.clone().sub(a);
    const p = a.clone().lerp(b, 0.5);
    const part = mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 10), finish, p.x, p.y, p.z);
    part.quaternion.setFromUnitVectors(up, delta.normalize());
    return part;
  };
  const pipe = (points, radius, finish = metal) => {
    const path = new THREE.CatmullRomCurve3(points.map(p => V(...p)));
    mesh(new THREE.TubeGeometry(path, 40, radius, 12), finish, 0, 0, 0);
  };
  const turned = (x, profile, finish) => {
    const points = profile.map(([y, radius]) => new THREE.Vector2(radius, y));
    const geo = new THREE.LatheGeometry(points, 40);
    mesh(geo, finish, x, 0, 0).castShadow = true;
  };
  const band = (x, y, r, width, finish = metal) => {
    cylinder(x, y, 0, r, width, finish);
    for (const sign of [-1, 1]) bead(x, y + sign * width * 0.4, r, 0.045, finish);
  };
  const doubleReed = (x, y, z, angle, size) => {
    const base = V(x, y, z);
    const at = t => base.clone().addScaledVector(V(Math.sin(angle), Math.cos(angle), 0), t * size);
    rod(at(0), at(1.7), 0.28 * size, m.cord);
    for (const t of [0.15, 0.51, 1.39]) rod(at(t), at(t + 0.12), 0.30 * size, m.gold);
    for (const sign of [-1, 1]) {
      const c = at(2.94);
      const blade = new THREE.CylinderGeometry(0.43, 0.24, 2.72, 12).scale(size, size, size * 0.32);
      const reed = mesh(blade, m.cane, c.x, c.y, z + 0.09 * sign);
      reed.rotation.set(-sign * 0.018, 0, -angle, 'ZXY');
    }
  };

  // A pivot rod and bearings carry a bank of keys. Each pad is built in
  // the closed position against its chimney, then swung away on its axle.
  function bank(x, r, heights, { side = 1, size = 0.74, angle = 0, first = 0, rings = [], bore = () => r } = {}) {
    const radial = V(Math.sin(angle), 0, Math.cos(angle));
    const tangent = V(Math.cos(angle), 0, -Math.sin(angle));
    const point = (dx, y, dz) => V(x, y, 0).addScaledVector(radial, dz).addScaledVector(tangent, dx);
    const span = side * (r + 0.26);
    const axisZ = r + 0.46;
    const min = Math.min(...heights) - size, max = Math.max(...heights) + size;
    rod(point(span, min, axisZ), point(span, max, axisZ), 0.086);
    const supports = [min, max];
    for (let i = 1; i < heights.length; i += 2) supports.push((heights[i] + heights[i - 1]) / 2);
    for (const y of supports) {
      const end = point(span, y, axisZ);
      rod(point(0.72 * side * r, y, r * 0.49), end, 0.105);
      ball(end.x, y, end.z, 0.155, 0.155, 0.155);
    }
    heights.forEach((y, j) => {
      const index = first + j;
      const ring = rings.includes(j);
      const depth = r - bore(y) + 0.4;
      const hole = point(0, y, r + 0.14 - depth / 2);
      const chimney = cylinder(hole.x, y, hole.z, size * 0.74, depth, metal);
      chimney.quaternion.setFromUnitVectors(up, radial);
      const opening = point(0, y, r + 0.15);
      const throat = cylinder(opening.x, y, opening.z, size * 0.58, 0.03, m.bore);
      throat.quaternion.copy(chimney.quaternion);
      const pivot = new THREE.Group();
      pivot.name = 'key-' + keys.length;
      pivot.position.copy(point(span, y, axisZ));
      const add = (geometry, a, b, c, color = 0xffffff) => {
        const tint = new THREE.Color(color);
        const values = new Float32Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < values.length; i += 3) tint.toArray(values, i);
        geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
        const item = new THREE.Mesh(geometry, m.cups);
        item.position.set(a, b, c);
        pivot.add(item);
      };
      const disk = (radius, depth) => new THREE.CylinderGeometry(radius, radius, depth, 20).rotateX(Math.PI / 2);
      add(new THREE.CylinderGeometry(0.134, 0.134, 1.25 * size, 12), 0, 0, 0);
      add(new THREE.BoxGeometry(Math.abs(span) - size * 0.65, 0.24, 0.16),
        -(span - side * size * 0.65) / 2, 0, 0);
      add(new THREE.SphereGeometry(0.158, 10, 6), 0, 0, 0.075, 0xf4cf96);
      add(new THREE.TorusGeometry(size * 0.83, 0.105, 8, 24), -span, 0, 0);
      if (ring) {
        add(new THREE.TorusGeometry(size * 0.71, 0.115, 8, 24), -span, 0, -0.14);
      } else {
        add(disk(size * 0.89, 0.17), -span, 0, -0.05);
        add(disk(size * 0.79, 0.16), -span, 0, -0.215, 0xf2bd77);
        add(new THREE.SphereGeometry(1, 16, 8).scale(size * 0.69, size * 0.69, 0.107), -span, 0, 0.039);
        add(disk(0.112, 0.046), -span, 0, 0.147, 0xffcc77);
      }
      mergeStaticMeshes(pivot, [...pivot.children]);
      pivot.rotation.y = angle;
      body.add(pivot);
      keys.push({ index, angle, side, lift: Math.asin(Math.min(0.56, 0.72 * size / Math.abs(span))) });
    });
  }

  // The side spatulas rock about their pins, mechanically coupled to
  // the same pitches as their pads. Each touch and arm moves as one piece.
  function levers(x, y, r, side, actions) {
    actions.forEach((action, i) => {
      const start = V(x + side * (r * 0.71), y + i * 1.36, r * 0.54);
      const end = V(x + side * (r + 0.38 + i * 0.17), y + 1.78 + i * 1.68, r + 0.17);
      const arm = rod(start, end, 0.103);
      const touch = ball(end.x, end.y, end.z, 0.4, 0.79, 0.164);
      touch.rotation.z = -side * 0.44;
      const lever = new THREE.Group();
      lever.name = 'touch-' + action;
      lever.position.copy(start);
      for (const item of [arm, touch]) {
        item.position.sub(start);
        lever.add(item);
      }
      ball(start.x, start.y, start.z, 0.24, 0.17, 0.17, m.gold);
      mergeStaticMeshes(lever, [...lever.children]);
      body.add(lever);
    });
  }

  if (kind === 'flute' || kind === 'piccolo') {
    const small = kind === 'piccolo';
    const finish = small ? m.ebony : metal;
    const r = small ? 1.33 : 1.15;
    turned(0, [[0, r], [18, r], [48, r], [49, r - 0.05], [65, 1.03], [67, 1.07]], finish);
    cylinder(0, 0.04, 0, r - 0.04, 0.12, m.bore);
    for (const h of [0.24, 12.2, 46, 48.7]) band(0, h, r + 0.075, h === 46 ? 1.7 : 0.35);
    band(0, 66.7, 1.19, 0.96, m.gold);
    ball(0, 67.34, 0, 1.05, 0.31, 1.05, small ? metal : m.gold);
    // Curved lip plate and an oval embouchure, separate from the pad bank.
    ball(0, 60.04, 1.06, 1.44, 2.23, 0.46, small ? metal : m.gold);
    ball(0, 60.04, 1.47, 0.70, 0.57, 0.095, m.bore);
    mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 24).scale(1.16, 0.96, 1), metal, 0, 60.04, 1.52);
    bank(0, r, [39.7, 35.5, 31.2, 25, 20.8, 16.6], { size: 0.96, rings: small ? [] : [1, 2, 3, 4, 5] });
    bank(0, r, [42.5, 37.6, 33.3, 28.1, 22.9, 18.7], { first: 6, side: -1, size: 0.84, angle: -0.33 });
    bank(0, r, [10.4, 7.1, 3.75], { first: 12, size: 0.94 });
    levers(0, 8.2, r, -1, [12, 13, 11]);
    levers(0, 26.1, r, 1, [8, 9]);
  } else if (kind === 'bassoon') {
    // Long joint and wing joint terminate in the same rounded boot.
    const a = -2.66, b = 2.48;
    turned(a, [[8, 2.47], [35, 2.50], [84, 2.69], [100, 2.94], [112, 3.54], [119, 4.04],
      [121, 4.28], [122, 4.22], [122.3, 3.6], [120, 3.45], [111, 2.82]], m.maple);
    cylinder(a, 112, 0, 2.85, 0.32, m.bore);
    band(a, 121.44, 4.33, 1.32, m.ivory);
    bead(a, 120.45, 4.27, 0.09, m.gold);
    turned(b, [[8, 2.5], [37, 2.43], [58, 2.04], [73, 1.42], [84, 1.24]], m.maple);
    ball(0, 7.3, 0, 5.15, 7.04, 2.63, m.maple);
    ball(0, 3.2, 0, 4.93, 3.18, 2.59);
    for (const x of [a, b]) {
      band(x, 9, 2.58, 0.98);
      band(x, 36, 2.61, 1.13);
      cylinder(x, 6.35, 0, 2.46, 5.42, m.maple);
    }
    band(a, 91.7, 2.98, 1.2);
    band(b, 83.41, 1.44, 2.53);
    pipe([[b, 83.9, 0], [2.56, 90, 0.32], [5.22, 93.85, 1.08], [9.6, 94.9, 1.92],
      [15.8, 93.52, 3.4], [19.2, 93.66, 4.07]], 0.47);
    doubleReed(19.12, 93.65, 4.07, 1.36, 1.46);
    for (const y of [17.8, 43.6, 63.1]) rod(V(a, y, 0), V(b, y, 0), 0.24);
    bank(b, 2.22, [65, 58, 51], { size: 1.05, rings: [0, 1, 2], side: -1,
      bore: y => y < 58 ? 2.16 : 2.04 - 0.041 * (y - 58) });
    bank(b, 2.47, [31, 24, 17], { size: 1.22, rings: [0, 1], first: 3 });
    bank(a, 2.54, [74, 62, 49, 34, 22, 13], { size: 1.4, first: 6, side: -1 });
    bank(b, 1.58, [76, 72], { size: 0.85, first: 12, bore: () => 1.32 });
    levers(a, 49, 2.44, -1, [6, 7, 8, 9]);
    levers(b, 25, 2.34, 1, [11, 12, 13]);
    // Bass key rods on the long joint, including connection to the low B-flat cup.
    rod(V(a - 2.2, 12, 1.83), V(a - 2.2, 78, 1.83), 0.14);
    for (const [i, top] of [88, 81, 56].entries()) {
      const x = a + 0.99 + 0.39 * i, z = 2.62 - 0.14 * i;
      rod(V(x, 15, z), V(x, top, z), 0.127);
      for (const h of [15, 38, top]) {
        rod(V(x, h, z), V(a + 0.57, h, 1.8), 0.18);
        ball(x, h, z, 0.23, 0.24, 0.23);
      }
      rod(V(x, top, z), V(a, top, 2.88), 0.15);
      ball(a, top, 2.76, 1.15, 1.15, 0.24);
      mesh(new THREE.TorusGeometry(1.085, 0.12, 8, 24), metal, a, top, 2.83);
    }
    for (const x of [a, b]) {
      rod(V(x + 0.88, 10, 2.46), V(x + 0.88, 34, 2.46), 0.13);
      for (const y of [10, 34]) rod(V(x + 0.88, y, 2.46), V(x + 0.88, y, 1.81), 0.19);
    }
    for (const y of [12, 42, 78]) rod(V(a - 2.2, y, 1.83), V(a - 1.2, y, 1.33), 0.18);
  } else {
    const clarinet = kind === 'clarinet', cor = kind === 'englishHorn';
    const finish = clarinet ? m.blackwood : m.ebony;
    const r = clarinet ? 1.63 : cor ? 1.73 : 1.46;
    const bell = clarinet
      ? [[0, 4.12], [0.33, 4.19], [0.88, 3.98], [2.01, 3.31], [4, 2.56], [7.8, 1.97], [11, r]]
      : cor
        ? [[0, 2.17], [0.51, 3.07], [1.7, 3.89], [3.48, 4.13], [4.87, 3.92], [7, 3.03], [9, 2.18], [12, r]]
        : [[0, 3.42], [0.48, 3.5], [1.1, 3.28], [3, 2.64], [6.8, 1.88], [9.2, r]];
    const length = cor ? 71 : 55;
    turned(0, [...bell, [length - 1, r], [length, r * 0.91]], finish);
    bead(0, 0.29, bell[0][1], 0.122, cor ? m.gold : metal);
    turned(0, [[4, 0.8], [1, bell[0][1] - 0.89], [0, bell[0][1] - 0.33], [0, bell[0][1]]], m.bore);
    cylinder(0, 3.72, 0, 1.75, 0.13, m.bore);
    const joint = cor ? 39 : 31;
    for (const y of [12, joint, length - 0.5]) band(0, y, r + 0.146, y === joint ? 0.57 : 0.88);
    bead(0, 13, r, 0.057, m.gold);
    if (clarinet) {
      // Barrel, faceted black mouthpiece, cane and two-screw ligature.
      turned(0, [[55, 1.58], [55.57, 1.77], [58.2, 1.91], [60.7, 1.66], [61.33, 1.51]], finish);
      band(0, 60.85, 1.74, 0.49);
      turned(0, [[61, 1.47], [63.83, 1.39], [65.71, 1.16], [68.9, 0.71], [69.5, 0.56]], m.bore);
      mesh(new THREE.BoxGeometry(1.04, 6.87, 0.18).rotateX(-0.17), m.cane, 0, 66, 1.165);
      for (const y of [62.9, 64.43]) {
        band(0, y, y > 64 ? 1.4 : 1.56, 0.36, m.gold);
        rod(V(0.93, y, 0.89), V(2.04, y, 0.89), 0.14, m.gold);
        ball(2.08, y, 0.89, 0.13, 0.33, 0.26, m.gold);
      }
    } else {
      turned(0, [[length, 1.21], [length + 0.65, 1.25], [length + 1.1, 0.84], [length + 1.4, 0.58]], finish);
      if (cor) {
        pipe([[0, 72.2, 0], [0.22, 76, 0], [1.68, 79.49, 0.61], [4.15, 81.67, 1.38]], 0.39);
        doubleReed(4.13, 81.66, 1.38, 0.92, 1.13);
      } else {
        cylinder(0, 57.48, 0, 0.47, 2.53, m.ivory);
        band(0, 58.55, 0.49, 0.49, m.gold);
        doubleReed(0, 58.62, 0, 0, 1);
      }
    }
    const left = cor ? [62, 56.3, 50.6] : [48, 43.88, 39.44];
    const right = cor ? [34.8, 29.1, 23.1] : [27.9, 23.6, 19.2];
    bank(0, r, left, { side: -1, size: 0.86, rings: clarinet ? [0, 1, 2] : [0] });
    bank(0, r, right, { first: 3, size: 0.9, rings: clarinet ? [0, 1, 2] : [1] });
    bank(0, r, [left[0] + 2.6, left[1] + 2.1, left[2] + 2.1, left[2] - 2.5, joint + 2.22],
      { first: 6, size: 0.63, angle: 0.78 });
    bank(0, r, [right[0] - 2.2, right[1] - 2.2, right[2] - 2.1, 14.5],
      { first: 11, side: -1, size: 0.72, angle: -0.72 });
    // Bridge keys couple the upper and lower joints. Springs run parallel
    // to the long rods and stay with the stationary side of the hinge.
    for (const side of [-1, 1]) {
      const x = side * (r + 0.14), z = r * 0.52;
      rod(V(x, 14, z), V(x, length - 2, z), 0.095);
      for (const h of [14, joint - 1, joint + 1, length - 2]) {
        rod(V(side * r * 0.83, h, z * 0.65), V(x, h, z), 0.12);
        ball(x, h, z, 0.172, 0.18, 0.172, m.gold);
      }
      rod(V(x, joint - 0.81, z), V(x, joint + 0.81, z), 0.171);
    }
    levers(0, 14.9, r, -1, [11, 12, 13]);
    levers(0, 14.4, r, 1, [14, 10]);
    levers(0, joint + 0.6, r, 1, [7, 8, 9]);
  }
  mergeStaticMeshes(body, [...body.children]);
  return { body, keys };
}

// The two clarinets and the two bassoons share geometry and materials, never
// transforms. All parts on a moving key are batched into a single draw call.
export function woodwindBuilder() {
  const models = new Map(), m = finishes();
  return kind => {
    if (!models.has(kind)) models.set(kind, makeBody(kind, m));
    const model = models.get(kind);
    const body = model.body.clone();
    const keys = model.keys.map((key, i) => ({
      ...key, pivot: body.getObjectByName('key-' + i), touch: body.getObjectByName('touch-' + key.index), travel: 0
    }));
    return { body, keys };
  };
}
