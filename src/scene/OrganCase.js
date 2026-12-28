import * as THREE from 'three';
import { mergeStaticMeshes } from './StaticMeshes.js';

const TAU = Math.PI * 2;

// Quarter-sawn grain and a small studio reflection map. The stage does not
// supply an environment, so polished pipes would otherwise read as black.
function texture(w, h, sample) {
  const pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const rgb = sample(i / w, j / h);
      const p = (i + j * w) * 4;
      for (let c = 0; c < 3; c++) pixels[p + c] = THREE.MathUtils.clamp(rgb[c], 0, 255);
      pixels[p + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function organMaterials() {
  const grain = texture(512, 256, (x, y) => {
    const v = x * TAU + 0.051 * Math.sin(y * 6 + x * 9) + 0.012 * Math.cos(y * 15 + x * 52);
    const figure = 1.2 * Math.sin(6 * v) + 0.8 * Math.cos(2 * v + y * 4);
    const tone = 175 + 12 * Math.sin(9 * v + figure) + 9 * Math.cos(37 * v + figure) +
      7 * Math.sin(83 * v) + 6 * Math.sin(163 * v + y) + 8 * Math.cos(x * 1379 + y * 1386);
    return [tone, tone, tone];
  });
  // A dark foot, the reflected stage line and soft vertical bands break
  // up the reflections from the distant lights on the rolled tin.
  const rolledTin = texture(256, 128, (u, v) => {
    const edge = Math.min(1, 0.47 + 5 * v, 0.5 + 5 * (1 - v));
    const value = (178 + 54 * Math.sin(u * TAU * 6 - 1.2) + 21 * Math.cos(u * TAU * 13) +
      28 * Math.sin(u * TAU * 3) + 3 * Math.sin(1260 * v)) * edge;
    return [value * 0.92, value * 0.976, value];
  });
  const envMap = texture(512, 256, (u, v) => {
    const strip = (a, b) => Math.exp(-(((u - a) / b) ** 2));
    const cool = 200 * strip(0.28, 0.03) + 210 * strip(0.52, 0.014) + 145 * strip(0.89, 0.045);
    const warm = 235 * strip(0.12, 0.042) + 205 * strip(0.69, 0.063) + 105 * strip(0.8, 0.01);
    const level = 12 + 31 * v + 18 * Math.cos(v * 24) + (v > 0.79 ? 90 : 0);
    return [level + cool * 0.85 + warm, level + cool + warm * 0.82, level + cool * 1.15 + warm * 0.56];
  });
  envMap.mapping = THREE.EquirectangularReflectionMapping;
  const finish = (color, roughness = 0.46, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(metalness ? { envMap, envMapIntensity: 1.45 } : {}) });
  const wood = color => Object.assign(finish(color, 0.41), { map: grain });
  return {
    walnut: wood(0x70412c), oak: wood(0xa27348), dark: wood(0x41241b),
    gold: finish(0xffc363, 0.245, 0.78), brass: finish(0xba772e, 0.32, 0.62),
    tin: Object.assign(finish(0xc2d4ea, 0.155, 0.93), { map: rolledTin }),
    lip: finish(0x7a899f, 0.34, 0.76),
    shadow: finish(0x140d0b), ebony: finish(0x170f0d, 0.32), felt: finish(0x87192a, 0.95),
    ivory: finish(0xf8e7c1, 0.31), light: new THREE.MeshBasicMaterial({ color: 0xffe6a3 })
  };
}

// The mouths, conical feet, labia and tuning rims are distinct from the
// speaking lengths. Instancing the movable parts is handled by PipeOrgan3D.
export function buildOrganCase(group, m) {
  const fixed = new THREE.Group();
  group.add(fixed);
  const cube = new THREE.BoxGeometry();
  const horizontal = cube.clone();
  const uv = horizontal.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  const rod = new THREE.CylinderGeometry(1, 1, 1, 24);
  const body = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true);
  const foot = new THREE.CylinderGeometry(1, 0.23, 1, 20);
  const bead = new THREE.SphereGeometry(1, 12, 8);
  const hardware = [];
  function part(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = mat === m.walnut || mat === m.dark || geo === body;
    mesh.receiveShadow = mat !== m.light;
    fixed.add(mesh);
    hardware.push(mesh);
    return mesh;
  }
  const box = (mat, x, y, z, w, h, d) => part(w > 2 * h ? horizontal : cube, mat, x, y, z, w, h, d);
  const bar = (mat, x, y, z, r, h) => part(rod, mat, x, y, z, r, h, r);
  const ball = (mat, x, y, z, r) => part(bead, mat, x, y, z, r, r, r);
  const rail = (x, y, z, w, d) => {
    box(m.dark, x, y, z, w, 0.087, d);
    box(m.oak, x, y + 0.025, z, w + 0.035, 0.020, d + 0.026);
    box(m.gold, x, y - 0.015, z, w + 0.012, 0.008, d + 0.016);
    box(m.walnut, x, y + 0.05, z, w + 0.056, 0.021, d + 0.045);
  };
  function carving(x, y, z, radius) {
    part(new THREE.TorusGeometry(radius, radius * 0.055, 6, 36), m.brass, x, y, z);
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      const r = radius * 0.53;
      part(bead, m.gold, x - r * Math.sin(a), y + r * Math.cos(a), z,
        radius * 0.093, radius * 0.34, radius * 0.09).rotation.z = a;
    }
    ball(m.gold, x, y, z, radius * 0.23);
  }

  function pipe(x, bottom, top, z, r) {
    const cut = bottom + Math.min((top - bottom) * 0.34, 0.11 + r * 3.7);
    const height = top - cut;
    part(body, m.tin, x, cut + height / 2, z, r, height, r);
    bar(m.shadow, x, top - 0.012, z, r * 0.955, 0.005);
    bar(m.lip, x, top - 0.005, z, r * 1.025, 0.01);
    part(foot, m.tin, x, (bottom + cut) / 2, z, r, cut - bottom, r);
    bar(m.brass, x, bottom + 0.022, z, r * 0.46, 0.044);
    bar(m.gold, x, cut - 0.022, z, r * 1.02, 0.011);
    bar(m.brass, x, cut - 0.034, z, r * 1.01, 0.004);
    // Flattened upper lip and the dark windway just above the languid.
    box(m.shadow, x, cut + r * 0.32, z + r * 0.93, r * 1.19, r * 0.64, 0.19 * r);
    box(m.lip, x, cut + r * 1.17, z + r * 0.96, r * 1.15, r * 1.17, r * 0.14).rotation.x = 0.11;
    box(m.gold, x, cut + r * 0.59, z + r * 0.96, r * 1.21, r * 0.095, r * 0.105);
    box(m.lip, x, cut, z + r * 0.96, r * 1.21, r * 0.11, r * 0.17);
    for (const s of [-1, 1]) box(m.tin, x + s * r * 0.6, cut + r * 0.42, z + r * 0.954,
      0.062 * r, r * 0.99, 0.29 * r);
  }

  // Five bays. Projecting towers alternate with two recessed pipe flats.
  box(m.walnut, 0, 0.705, -0.53, 3.48, 1.41, 0.62);
  rail(0, 0.05, -0.52, 3.53, 0.69);
  rail(0, 1.405, -0.52, 3.54, 0.70);
  for (const s of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      const x = s * (0.995 + n * 0.451);
      box(m.dark, x, 0.73, -0.196, 0.402, 1.108, 0.045);
      box(m.oak, x, 0.73, -0.170, 0.351, 1.048, 0.029);
      box(m.walnut, x, 0.73, -0.154, 0.329, 1.02, 0.025);
      for (const sign of [-1, 1]) {
        box(m.brass, x + sign * 0.137, 0.73, -0.140, 0.005, 0.95, 0.006);
        box(m.brass, x, 0.73 + sign * 0.475, -0.140, 0.277, 0.005, 0.006);
      }
      carving(x, 0.99, -0.137, 0.092);
    }
    for (const x of [0.78, 1.22, 1.685]) {
      box(m.dark, s * x, 0.73, -0.168, 0.064, 1.26, 0.115);
      for (let i = -1; i <= 1; i++) bar(m.oak, s * x + i * 0.017, 0.73, -0.11, 0.007, 1.12);
    }
  }
  for (let bay = -2; bay <= 2; bay++) {
    const n = Math.abs(bay);
    const tower = n !== 1;
    const x = Math.sign(bay) * [0, 0.705, 1.4][n];
    const width = [0.76, 0.65, 0.735][n];
    const top = [3.63, 2.955, 3.34][n];
    const z = tower ? -0.21 : -0.363;
    const base = tower ? 1.414 : 1.54;
    const height = top - base;
    const center = (top + base) / 2;
    box(m.dark, x, center, -0.645, width, height, 0.36);
    box(m.shadow, x, center, -0.45, width - 0.064, height - 0.028, 0.044);
    for (let index = 0; index < 15; index++) {
      const dx = (index / 14 - 0.5) * (width - 0.115);
      const y = top - 0.14 - 0.09 * Math.cos(dx * 9);
      part(body, m.lip, x + dx, (y + base) / 2, -0.4, 0.017, y - base, 0.017);
    }
    const count = tower ? 7 : 11;
    const spacing = (width - 0.092) / count;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1) * 2 - 1;
      const rise = tower ? Math.abs(f) : 1 - Math.abs(f);
      const r = spacing * (0.485 - 0.044 * rise);
      pipe(x + f * spacing * (count - 1) / 2, base + 0.041,
        top - 0.135 - rise * (tower ? 0.46 : 0.355), z - (tower ? f * f * 0.11 : -0.038), r);
    }
    for (const sign of [-1, 1]) {
      const edge = x + sign * (width / 2 - 0.027);
      box(m.walnut, edge, center, (z - 0.68) / 2, 0.062, height, z + 0.86);
      bar(m.gold, edge, center, z + 0.106, 0.012, height);
      for (const y of [base + 0.064, top - 0.062]) {
        box(m.oak, edge, y, z + 0.072, 0.094, 0.091, 0.112);
        box(m.gold, edge, y, z + 0.08, 0.1, 0.013, 0.13);
      }
    }
    // Arched pipe shades with turned bosses and gilt tracery.
    for (const [offset, radius, material] of [[0, 0.035, m.walnut], [-0.029, 0.008, m.gold], [0.031, 0.011, m.oak]]) {
      const line = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x - width * 0.449, top - 0.4 + offset, z + 0.093),
        new THREE.Vector3(x, top + 0.266 + offset, z + 0.093),
        new THREE.Vector3(x + width * 0.449, top - 0.4 + offset, z + 0.093));
      part(new THREE.TubeGeometry(line, 28, radius, 8, false), material, 0, 0, 0);
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const f = 0.28 + j * 0.088;
        const h = 0.333 * f * f;
        bar(j % 2 ? m.brass : m.oak, x + s * width * 0.45 * f, top - 0.046 - h / 2, z + 0.087, 0.009, h);
      }
    }
    // Pierced scrolls in the spandrels between arch and cornice.
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const r = 0.014 + j * 0.009;
        const dx = x + s * width * (0.189 + j * 0.09);
        const y = top - 0.08 - j * 0.043;
        part(new THREE.TorusGeometry(r, 0.005, 6, 20), m.gold, dx, y, z + 0.11);
        ball(m.brass, dx, y, z + 0.11, 0.009);
      }
    }
    const capDepth = z + 0.99;
    rail(x, top, z - capDepth / 2 + 0.152, width + 0.024, capDepth);
    rail(x, base, z - capDepth / 2 + 0.152, width + 0.024, capDepth);
    if (tower) {
      const crest = n === 0 ? 0.153 : 0.106;
      for (const s of [-1, 1]) {
        const dx = x + s * width * 0.396;
        bar(m.brass, dx, top + 0.104, z, 0.022, 0.117);
        ball(m.gold, dx, top + 0.172, z, 0.039);
        part(foot, m.gold, dx, top + 0.22, z, 0.019, 0.084, 0.019).rotation.z = Math.PI;
      }
      bar(m.walnut, x, top + 0.055, z + 0.171, crest, 0.063).rotation.x = Math.PI / 2;
      carving(x, top + 0.055, z + 0.207, crest * 0.87);
    }
  }

  // Recessed knee space, key cheeks, stop jambs and oak pedal surround.
  box(m.dark, 0, 0.4, -0.072, 1.57, 0.8, 0.27);
  box(m.walnut, 0, 0.964, -0.153, 1.56, 0.52, 0.134);
  box(m.dark, 0, 0.714, 0.115, 1.63, 0.078, 0.524);
  box(m.oak, 0, 0.72, 0.37, 1.65, 0.028, 0.036);
  box(m.gold, 0, 0.711, 0.391, 1.62, 0.004, 0.007);
  box(m.shadow, 0, 0.024, 0.464, 1.326, 0.048, 0.864);
  box(m.dark, 0, 0.14, 0.089, 1.319, 0.159, 0.056);
  box(m.felt, 0, 0.212, 0.118, 1.308, 0.014, 0.012);
  box(m.oak, 0, 0.226, 0.094, 1.325, 0.019, 0.078);
  box(m.brass, 0, 0.24, 0.13, 1.31, 0.005, 0.007);
  box(m.dark, 0, 0.322, 0.053, 1.32, 0.127, 0.042);
  box(m.oak, 0, 0.405, 0.079, 1.325, 0.038, 0.041);
  bar(m.brass, 0, 0.374, 0.198, 0.011, 0.19).rotation.z = Math.PI / 2;
  for (const sign of [-1, 1]) {
    box(m.ebony, sign * 0.079, 0.374, 0.135, 0.014, 0.058, 0.158);
    box(m.walnut, sign * 0.389, 0.54, 0.063, 0.52, 0.227, 0.033);
    box(m.brass, sign * 0.389, 0.448, 0.08, 0.483, 0.005, 0.005);
  }
  box(m.dark, 0, 0.067, 0.8, 1.325, 0.061, 0.057);
  box(m.oak, 0, 0.073, 0.854, 1.37, 0.078, 0.075);
  for (let i = -9; i <= 9; i++) {
    const x = i * 0.0577;
    const y = 0.1 + (i / 9) ** 2 * 0.035;
    box(m.ebony, x, y - 0.036, 0.796, 0.028, 0.049, 0.03);
    bar(m.brass, x, y + 0.021, 0.79, 0.004, 0.003);
  }
  box(m.brass, 0, 0.11, 0.855, 1.35, 0.009, 0.015);
  for (const s of [-1, 1]) {
    const x = s * 0.715;
    box(m.walnut, x, 0.36, 0.105, 0.114, 0.72, 0.513);
    box(m.dark, x, 0.344, 0.366, 0.085, 0.573, 0.032);
    box(m.oak, x, 0.344, 0.384, 0.061, 0.542, 0.019);
    box(m.walnut, s * 0.686, 0.08, 0.475, 0.06, 0.161, 0.84);
    box(m.oak, s * 0.686, 0.161, 0.475, 0.061, 0.012, 0.84);
    box(m.dark, s * 0.619, 0.962, 0.002, 0.296, 0.424, 0.406);
    box(m.walnut, s * 0.619, 0.965, 0.209, 0.277, 0.406, 0.016);
    for (const edge of [-1, 1]) {
      box(m.gold, s * 0.619 + edge * 0.129, 0.966, 0.218, 0.003, 0.389, 0.005);
      box(m.gold, s * 0.619, 0.966 + edge * 0.194, 0.218, 0.26, 0.003, 0.005);
    }
    box(m.walnut, s * 0.619, 1.184, 0.002, 0.31, 0.024, 0.464);
    // Toe studs, with a pair of thin brass collars.
    for (let i = 0; i < 6; i++) {
      const dx = s * (0.185 + i * 0.077);
      bar(m.brass, dx, 0.325, 0.071, 0.029, 0.015).rotation.x = Math.PI / 2;
      bar(m.ebony, dx, 0.325, 0.101, 0.014, 0.069).rotation.x = Math.PI / 2;
      bar(m.gold, dx, 0.325, 0.142, 0.023, 0.016).rotation.x = Math.PI / 2;
    }
  }
  for (let tier = 0; tier < 3; tier++) {
    const y = 0.8 + tier * 0.09;
    const z = 0.36 - tier * 0.125;
    box(m.ebony, 0, y - 0.043, z - 0.114, 0.923, 0.039, 0.22);
    box(m.felt, 0, y + 0.009, z - 0.152, 0.894, 0.018, 0.011);
    for (const sign of [-1, 1]) {
      box(m.dark, sign * 0.46, y - 0.022, z - 0.093, 0.054, 0.092, 0.215);
      box(m.walnut, sign * 0.46, y + 0.022, z - 0.093, 0.052, 0.008, 0.213);
    }
    for (let i = 0; i < 10; i++) {
      const x = (i - 4.5) * 0.057 + Math.sign(i - 4.5) * 0.022;
      bar(m.brass, x, y - 0.041, z - 0.001, 0.012, 0.011).rotation.x = Math.PI / 2;
      bar(m.ivory, x, y - 0.041, z + 0.005, 0.009, 0.011).rotation.x = Math.PI / 2;
    }
  }
  box(m.dark, 0, 1.099, -0.064, 0.945, 0.211, 0.066);
  box(m.brass, 0, 1.088, -0.028, 0.294, 0.051, 0.008);
  box(m.ebony, 0, 1.088, -0.021, 0.286, 0.045, 0.009);
  box(m.gold, 0, 1.176, 0.013, 0.92, 0.015, 0.139);
  box(m.light, 0, 1.168, 0.064, 0.844, 0.006, 0.025);
  for (const s of [-1, 1]) {
    box(m.brass, s * 0.298, 1.088, -0.027, 0.252, 0.004, 0.008);
    carving(s * 0.319, 1.088, -0.021, 0.032);
  }
  // One atlas keeps engraved porcelain stop faces legible in the close camera.
  const atlas = document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 1024;
  const ctx = atlas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f9e3ba';
  ctx.fillRect(0, 0, 1024, 768);
  ctx.fillStyle = '#1c100a';
  ctx.fillRect(0, 768, 1024, 256);
  ctx.fillStyle = '#f8cd80';
  ctx.font = '62px Georgia, serif';
  ctx.fillText('C A N T O R I A', 512, 928);
  const labelMap = new THREE.CanvasTexture(atlas);
  labelMap.colorSpace = THREE.SRGBColorSpace;
  labelMap.anisotropy = 4;
  const labels = new THREE.MeshStandardMaterial({ map: labelMap, roughness: 0.39 });
  function plaque(geometry, x, y, z, col, row, w, h) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (col + uv.getX(i) * w) / 8, 1 - (row + (1 - uv.getY(i)) * h) / 8);
    }
    part(geometry, labels, x, y, z);
  }
  plaque(new THREE.PlaneGeometry(0.28, 0.044), 0, 1.088, -0.016, 0, 6.625, 8, 1.25);
  const stops = [
    'Bourdon 16', 'Principal 8', 'Flûte 8', 'Salicional 8', 'Diapason 8', 'Octave 4', 'Quinte 3', 'Mixture IV',
    'Gedackt 8', 'Gambe 8', 'Céleste 8', 'Prestant 4', 'Flûte 4', 'Piccolo 2', 'Nasard 3', 'Clairon 4',
    'Trompette 8', 'Basson 16', 'Hautbois 8', 'Voix 8', 'Gemshorn 8', 'Cornet V', 'Doublette 2', 'Tromba 8',
    'Flûte 8', 'Dulciana 8', 'Clarinette 8', 'Tierce 1⅗', 'Flageolet 2', 'Tremolo', 'Gamba 8', 'Cromorne 8',
    'Montre 16', 'Soubasse 16', 'Octave 8', 'Bourdon 8', 'Violon 16', 'Flûte 4', 'Bombarde 16', 'Clairon 4',
    'III / I', 'II / I', 'III / II', 'I / P', 'II / P', 'III / P', 'I / II', 'Tutti'
  ];
  stops.forEach((stop, i) => {
    const c = i % 8, row = Math.floor(i / 8);
    const x = (c < 4 ? -0.619 : 0.619) + (c % 4 - 1.5) * 0.062;
    const y = 1.122 - row * 0.062;
    const z = [0, 4, 5, 10, 20, 33, 41].includes(i) ? 0.287 : 0.25;
    bar(m.brass, x, y, 0.222, 0.024, 0.009).rotation.x = Math.PI / 2;
    bar(m.ebony, x, y, (z + 0.217) / 2, 0.01, z - 0.217).rotation.x = Math.PI / 2;
    bar(m.ebony, x, y, z, 0.021, 0.021).rotation.x = Math.PI / 2;
    bar(m.gold, x, y, z + 0.011, 0.020, 0.005).rotation.x = Math.PI / 2;
    const [label, pitch] = stop.split(' ');
    ctx.fillStyle = row === 2 ? '#8c2320' : '#28190d';
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(row === 5 ? stop : label, c * 128 + 64, row * 128 + (row === 5 ? 64 : 50), 105);
    ctx.font = 'bold 29px Georgia, serif';
    if (pitch && row < 5) ctx.fillText(pitch, c * 128 + 64, row * 128 + 82, 90);
    plaque(new THREE.CircleGeometry(0.0188, 24), x, y, z + 0.014, c, row, 1, 1);
  });
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.057 + Math.sign(i - 4.5) * 0.022;
    const u = 0.5 * i;
    ctx.fillStyle = '#f9e3ba';
    ctx.fillRect(u * 128, 768, 64, 64);
    ctx.fillStyle = '#24150d';
    ctx.font = 'bold 29px Georgia, serif';
    ctx.fillText(String(i + 1), u * 128 + 32, 800, 46);
    for (let tier = 0; tier < 3; tier++) {
      plaque(new THREE.CircleGeometry(0.0086, 16), x, 0.759 + tier * 0.09, 0.371 - tier * 0.125,
        u, 6, 0.5, 0.5);
    }
  }
  mergeStaticMeshes(fixed, hardware);
}
