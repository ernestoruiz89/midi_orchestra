import * as THREE from 'three';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { buildRecorder } from './RecorderModel.js';
import { buildOboe } from './OboeModel.js';
import { buildFlute, addFluteCup, lipPlate } from './FluteModel.js';
import { buildClarinet } from './ClarinetModel.js';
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
  return {
    nickel: polished(0xd4dfe9), gold: polished(0xffbc55),
    ebony: timber(0x241811), maple: timber(0x6c2c19),
    bore: satin(0x080505), cane: satin(0xedbd79), cord: satin(0x962831), ivory: satin(0xf8dfb9)
  };
}

// Centimetres. Bore runs up Y. All finger holes face +Z before posing.
export function buildWoodwind(kind, metalColor) {
  const m = finishes();
  const body = new THREE.Group();
  const keys = [];
  const metal = m.nickel;
  if (metalColor !== undefined) metal.color.setHex(metalColor);
  const buildSolo = { recorder: buildRecorder, clarinet: buildClarinet, flute: buildFlute, oboe: buildOboe, englishHorn: buildOboe }[kind];
  const toneHole = new THREE.MeshBasicMaterial({ color: 0x0a0809 });
  // Model geometry uses cm. The shared air effects use metres.
  const anchor = (name, y, z, x = 0, angle = 0) => {
    const node = new THREE.Object3D();
    node.name = name;
    node.position.set(x, y, z);
    node.rotation.z = -angle;
    node.scale.setScalar(kind === 'bassoon' && name === 'mouthpiece-opening' ? 142 : 100);
    body.add(node);
  };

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
    rod(at(0), at(1.72), 0.28 * size, m.cord);
    for (const t of [0.09, 0.22, 0.42, 1.16, 1.42, 1.59]) rod(at(t), at(t + 0.078), 0.304 * size, m.gold);
    const tip = at(4.3);
    anchor('mouthpiece-opening', tip.y, tip.z, tip.x, angle);
    for (const sign of [-1, 1]) {
      const c = at(2.94);
      const geo = new THREE.CylinderGeometry(0.47, 0.25, 2.72, 20, 8);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const t = pos.getY(i) / 2.72 + 0.5;
        pos.setZ(i, pos.getZ(i) * (0.43 - 0.372 * t) + sign * (0.11 - 0.069 * t));
      }
      geo.computeVertexNormals();
      const reed = mesh(geo.scale(size, size, size), m.cane, c.x, c.y, z);
      reed.rotation.z = -angle;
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
      const throat = cylinder(opening.x, y, opening.z, size * 0.58, 0.03, toneHole);
      throat.quaternion.copy(chimney.quaternion);
      const pivot = new THREE.Group();
      pivot.name = 'key-' + keys.length;
      pivot.position.copy(point(span, y, axisZ));
      // A separate finish lets each moving assembly reflect its own travel.
      const finish = polished(0xe4e9f2);
      finish.vertexColors = true;
      const add = (geometry, a, b, c, color = 0xffffff) => {
        const tint = new THREE.Color(color);
        const values = new Float32Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < values.length; i += 3) tint.toArray(values, i);
        geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
        const item = new THREE.Mesh(geometry, finish);
        item.position.set(a, b, c);
        pivot.add(item);
      };
      const disk = (radius, depth) => new THREE.CylinderGeometry(radius, radius, depth, 20).rotateX(Math.PI / 2);
      add(new THREE.CylinderGeometry(0.134, 0.134, 1.25 * size, 12), 0, 0, 0);
      add(new THREE.BoxGeometry(Math.abs(span) - size * 0.65, 0.24, 0.16),
        -(span - side * size * 0.65) / 2, 0, 0);
      add(new THREE.SphereGeometry(0.158, 10, 6), 0, 0, 0.075, 0xf4cf96);
      add(new THREE.TorusGeometry(size * 0.83, 0.105, 8, 24), -span, 0, 0);
      if (kind === 'flute' || kind === 'piccolo') {
        addFluteCup(add, span, size, ring);
      } else if (ring) {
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
      keys.push({ index, angle, side, pivot, finish, travel: 0, lift: Math.asin(Math.min(0.56, 0.72 * size / Math.abs(span))) });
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
      keys.find(key => key.index === action).touch = lever;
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

  if (buildSolo) {
    buildSolo({ kind, body, keys, toneHole, doubleReed, anchor, m, mesh, turned, cylinder, ball, rod, pipe, bead, band, bank, levers });
  } else if (kind === 'piccolo') {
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
  } else if (kind === 'bassoon') {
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
  mergeStaticMeshes(body, [...body.children]);
  return { body, keys };
}
