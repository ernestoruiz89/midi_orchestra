import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { choirPreview } from './ChoirPreview.js';

const TAU = Math.PI * 2;
const cloth = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });

function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.castShadow = part.receiveShadow = true;
  group.add(part);
  return part;
}

function box(group, material, x, y, z, w, h, d, bevel = 0) {
  const geometry = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : null;
  return mesh(group, geometry || new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function oval(group, material, x, y, z, w, h, d) {
  const part = mesh(group, new THREE.SphereGeometry(1, 14, 10), material, x, y, z);
  part.scale.set(w, h, d);
  return part;
}

// Join rings of fabric. Matching the seam at the back keeps a continuous
// normal across each pleat, including the point of the satin yoke.
function surface(group, material, rows, at, steps = 64) {
  const positions = [], triangles = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < steps; i++) {
      const t = TAU * i / steps;
      positions.push(...at(j, t));
      if (j === 0) continue;
      const a = (j - 1) * steps + i, b = (j - 1) * steps + (i + 1) % steps;
      triangles.push(a, b, b + steps, a, b + steps, a + steps);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(rows * steps * 2), 2));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  mesh(group, geo, material);
}

function robe(group, m, width, phase) {
  // Height, half-width, depth, fore/aft offset, pleat depth in metres.
  const rings = [
    [0.126, 0.226, 0.173, 0.008, 0.016], [0.141, 0.226, 0.173, 0.008, 0.016],
    [0.33, 0.218, 0.166, 0.003, 0.015], [0.58, 0.207, 0.151, 0, 0.014],
    [0.87, 0.19, 0.132, -0.005, 0.012], [1.04, 0.176, 0.12, 0.001, 0.011],
    [1.17, 0.181, 0.126, 0.008, 0.009], [1.26, 0.193, 0.13, 0.012, 0.009],
    [1.337, 0.206, 0.115, 0.012, 0.005], [1.391, 0.191, 0.092, 0.004, 0.003],
    [1.417, 0.113, 0.071, 0.002, 0], [1.445, 0.064, 0.063, 0, 0]
  ];
  surface(group, m.robe, rings.length, (j, t) => {
    const [y, w, d, z, amplitude] = rings[j];
    const angle = t * 22 + Math.sin(t * 6 + phase) + 0.68 * Math.sin(y * 3 + phase + t * 4);
    const pleat = amplitude * (Math.cos(angle) + 0.32 * Math.sin(2 * angle - 1.3));
    return [Math.sin(t) * (w * width + pleat), y + amplitude * 0.42 * Math.sin(5 * t + phase),
      (d + pleat) * Math.cos(t) + z];
  }, 128);
  // A contoured V runs down the chest, shallower across the shoulder blades.
  const band = (low, high, material) => surface(group, material, 5, (j, t) => {
    const a = low + (high - low) * j / 4;
    const front = Math.cos(t);
    const drop = 0.096 + (front > 0 ? 0.24 : 0.12) * (1 - Math.abs(Math.sin(t)));
    const y = 1.454 - drop * a;
    const w = 0.064 + 0.154 * Math.sin(a * 1.66);
    const d = 0.07 + (front > 0 ? 0.112 : 0.083) * Math.sin(a * 1.97)
      + 0.0021 * Math.sin(t * 16) * a;
    return [Math.sin(t) * w * width, y, d * front + 0.002];
  });
  band(0, 0.075, m.gold);
  band(0.075, 0.575, m.satin);
  band(0.575, 0.63, m.gold);
  band(0.63, 0.91, m.trim);
  band(0.91, 1, m.gold);
  surface(group, m.trim, 4, (j, t) => {
    const radius = [0.066, 0.068, 0.062, 0.032][j];
    return [radius * width * Math.sin(t), [1.451, 1.473, 1.475, 1.459][j], (radius + 0.003) * Math.cos(t) + 0.002];
  });
  oval(group, m.gold, 0, 1.288, 0.169, 0.016, 0.018, 0.006);
  oval(group, m.trim, 0, 1.288, 0.174, 0.009, 0.011, 0.003);
}

function sleeve(group, m, side, width) {
  // From the book, around the bent elbow, to the gathered shoulder seam.
  const rings = [
    [0.194, 1.119, 0.222, 0.051, 0.058, 0.63], [0.199, 1.097, 0.209, 0.057, 0.066, 0.76],
    [0.214, 1.025, 0.134, 0.078, 0.121, 1.29], [0.219, 1.013, 0.071, 0.079, 0.115, 0.88],
    [0.218, 1.026, 0.043, 0.079, 0.107, 0.47], [0.21, 1.089, 0.015, 0.077, 0.096, 0.12],
    [0.209, 1.14, 0.011, 0.073, 0.089, -0.04], [0.2, 1.26, 0.006, 0.075, 0.09, 0],
    [0.188, 1.33, 0.005, 0.081, 0.094, 0], [0.185, 1.366, 0.005, 0.062, 0.078, 0],
    [0.17, 1.39, 0.005, 0.025, 0.047, 0], [0.165, 1.394, 0.005, 0, 0, 0]
  ];
  function ring(j, t) {
    const [x, y, z, w, d, pitch] = rings[j];
    const fold = 1 + 0.056 * Math.sin(8 * t + y * 6) + 0.024 * Math.sin(12 * t - y * 13);
    const r = d * fold * Math.cos(t);
    return [side * x * width + w * fold * Math.sin(t), y + r * Math.sin(pitch), z + r * Math.cos(pitch)];
  }
  surface(group, m.robe, rings.length - 1, (j, t) => ring(j + 1, t), 40);
  surface(group, m.gold, 2, (j, t) => ring(j, t), 40);
  surface(group, m.trim, 2, (j, t) => {
    const [x, y, z] = ring(0, t);
    return j ? [x, y, z] : [side * 0.2 * width, 1.089, 0.2];
  }, 40);
}

function folder(group, m, skin, side) {
  const cover = new THREE.Group();
  cover.rotation.y = side * 0.36;
  group.add(cover);
  box(cover, m.leather, side * 0.091, 0, 0, 0.181, 0.244, 0.006, 0.002);
  box(cover, m.pages, side * 0.091, 0, -0.007, 0.176, 0.239, 0.01);
  for (const y of [-0.11, 0.11]) box(cover, m.gold, side * 0.091, y, 0.0034, 0.158, 0.0013, 0.0005);
  for (const x of [0.012, 0.17]) box(cover, m.gold, side * x, 0, 0.0034, 0.0013, 0.22, 0.0005);
  // Gilt lyre stamped into the front cover.
  if (side === -1) {
    for (const dir of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.09 + 0.024 * dir, 0.056, 0.004),
        new THREE.Vector3(-0.09 + 0.017 * dir, 0.048, 0.004),
        new THREE.Vector3(-0.09 + 0.021 * dir, 0.018, 0.004),
        new THREE.Vector3(-0.09, 0.005, 0.004)
      ]);
      mesh(cover, new THREE.TubeGeometry(path, 12, 0.0015, 5), m.gold);
    }
    for (let i = -2; i <= 2; i++) box(cover, m.gold, -0.09 + i * 0.005, 0.026, 0.004, 0.0007, 0.034, 0.001);
    for (const y of [0.044, 0.004]) box(cover, m.gold, -0.09, y, 0.004, 0.034, 0.002, 0.001);
  }
  // The thumb rests inside the cover. The fingers curl over the outer edge.
  oval(cover, skin, side * 0.192, -0.041, -0.012, 0.032, 0.046, 0.025);
  oval(cover, skin, side * 0.17, -0.011, -0.023, 0.014, 0.04, 0.013).rotation.z = side * 0.56;
  for (let i = 0; i < 4; i++) {
    const y = -0.013 - i * 0.017;
    const length = [0.057, 0.065, 0.055, 0.044][i];
    oval(cover, skin, side * 0.184, y, 0.009, 0.018, 0.009, 0.012);
    oval(cover, skin, side * (0.181 - length / 2), y, 0.013, length / 2, 0.0086, 0.0084)
      .rotation.z = -side * (0.22 - i * 0.11);
  }
}

function robeMaterials() {
  return {
    robe: cloth(0x192341), trim: cloth(0x193952, 0.55), satin: cloth(0xe0ccab, 0.45),
    gold: cloth(0xcb9540, 0.4, 0.38), leather: cloth(0x23171b, 0.58),
    pages: cloth(0xe7d6b9), shoe: cloth(0x100e16, 0.35)
  };
}

function backdrop(group, m) {
  const geo = new THREE.PlaneGeometry(4.04, 2.64, 240, 12);
  const p = geo.attributes.position;
  const tint = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const a = x * 44 + 0.45 * Math.sin(13 * x + y * 1.5);
    const r = 0.5 + 0.5 * Math.sin(a);
    p.setZ(i, x * x * 0.045 + 0.045 * r);
    const light = (0.14 + 0.86 * r) * (0.33 + (y + 1.25) * 0.24 + 0.34 * Math.cos(x * 6.5) ** 4);
    tint.set([0.066 * light, 0.009 * light, 0.017 * light], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  geo.computeVertexNormals();
  const fabric = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  fabric.position.set(0, 1.326, -0.825);
  group.add(fabric);
  // Curved suspension rail and freestanding uprights behind the risers.
  const rail = new THREE.CatmullRomCurve3([-2.04, -1, 0, 1, 2.04].map(x =>
    new THREE.Vector3(x, 2.657, x * x * 0.045 - 0.768)));
  mesh(group, new THREE.TubeGeometry(rail, 32, 0.015, 8), m.gold);
  for (const x of [-2.024, 2.024]) {
    box(group, m.shoe, x, 0.013, -0.631, 0.146, 0.026, 0.42, 0.007);
    mesh(group, new THREE.CylinderGeometry(0.017, 0.019, 2.65, 12), m.leather, x, 1.325, -0.618);
    oval(group, m.gold, x, 2.658, -0.595, 0.034, 0.034, 0.041);
  }
}

export function buildChoir(group) {
  const m = robeMaterials();
  const tiers = new THREE.Group();
  group.add(tiers);
  const wood = cloth(0x41241f), edge = cloth(0x19131b);
  for (const [top, z, depth] of [[0.085, 0.045, 1.61], [0.435, -0.336, 0.845]]) {
    box(tiers, wood, 0, top / 2, z, 3.23, top, depth, 0.012);
    box(tiers, edge, 0, top - 0.012, z, 3.248, 0.028, depth + 0.01, 0.006);
    box(tiers, m.gold, 0, top - 0.038, z + depth / 2, 3.215, 0.006, 0.003);
  }
  backdrop(tiers, m);
  mergeStaticMeshes(tiers, tiers.children);
  const skinColors = [0xb58367, 0x5d3627, 0xc08f74, 0xc1937b, 0xad7758, 0xb68467, 0x5f3c2a, 0xab7356];
  // Cast the head silhouette over the collar and folder without drawing the
  // eight animated face meshes again for each shadow-casting light.
  const shadow = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const heights = [1.01, 0.978, 0.995, 0.963, 1.043, 1.071, 1.039, 1.063];
  const widths = [1, 1.03, 0.96, 0.975, 1.055, 1, 1.05, 1.046];
  return heights.map((height, i) => {
    const back = i >= 4;
    const x = (i % 4 - 1.5) * 0.637 + (back ? 0.159 : -0.159);
    const root = new THREE.Group();
    root.position.set(x, back ? 0.435 : 0.085, (back ? -0.384 : 0.364) + x * x * 0.075);
    root.rotation.y = -x * 0.2 + 0.063 * Math.sin(i * 1.8);
    root.scale.setScalar(height);
    group.add(root);
    const body = new THREE.Group();
    root.add(body);
    const skin = cloth(skinColors[i]);
    robe(body, m, widths[i], i * 0.95);
    const book = new THREE.Group();
    book.rotation.x = 0.52 + (i % 3) * 0.043;
    book.position.set(0, 1.149 + 0.013 * Math.cos(i * 5), 0.345);
    book.rotation.z = 0.043 * Math.sin(i * 4.5);
    box(book, m.leather, 0, 0, 0, 0.014, 0.245, 0.011, 0.003);
    body.add(book);
    for (const side of [-1, 1]) {
      sleeve(body, m, side, widths[i]);
      folder(book, m, skin, side);
      oval(body, skin, side * 0.187, 1.123, 0.229, 0.029, 0.062, 0.032).rotation.x = 0.54;
      const shoe = oval(root, m.shoe, side * 0.096, 0.056, 0.044, 0.05, 0.055, 0.132);
      shoe.rotation.y = side * (0.11 + 0.056 * Math.cos(i));
      oval(root, m.shoe, side * 0.096, 0.106, -0.007, 0.044, 0.096, 0.058);
    }
    const fixed = [];
    body.traverse(part => { if (part.isMesh) fixed.push(part); });
    mergeStaticMeshes(body, fixed);
    mergeStaticMeshes(root, root.children);
    const head = new THREE.Group();
    head.position.set(0, 1.458, 0.004);
    oval(head, shadow, 0, 0.146, 0.013, 0.085, 0.118, 0.099);
    const face = choirPreview(i, skin.color);
    head.add(face);
    body.add(head);
    return { body, head, phase: i * 2.399, face, open: 0, round: 0 };
  });
}
