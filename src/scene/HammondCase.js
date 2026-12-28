import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

// One atlas for the inset lettering, the drawbar scales and the rocker labels.
// These remain attached to the cabinet under every camera angle.
function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#211712';
  ctx.fillRect(0, 0, 2048, 512);
  const print = (text, x, y, size, color = '#fbe3aa') => {
    ctx.font = 'bold ' + size + 'px Georgia, serif';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  ctx.fillStyle = '#ffcf79';
  for (const y of [5, 11, 116, 122]) ctx.fillRect(10, y, 1004, 2);
  print('H A M M O N D', 512, 69, 96, '#ffcf79');
  const labels = ['16′', '5⅓′', '8′', '4′', '2⅔′', '2′', '1⅗′', '1⅓′', '1′'];
  labels.forEach((t, i) => print(t, i * 128 + 64, 191, 50));
  ['VOLUME', 'SWELL', 'GREAT', 'PERCUSSION', 'VOLUME', 'DECAY', 'HARMONIC'].forEach((t, i) => {
    print(t, 128 + i * 256, 293, 32);
    print(['SOFT', 'ON', 'ON', 'ON', 'SOFT', 'FAST', 'THIRD'][i], 128 + i * 256, 343, 33);
  });
  print('VIBRATO   AND   CHORUS', 320, 438, 42);
  print('START', 800, 438, 56);
  print('RUN', 1056, 438, 56);
  for (let j = 1; j <= 8; j++) {
    print(String(j), 1968, 544 - j * 64, 54, '#fff1cc');
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map });
  return (parent, x, y, z, w, h, u, v, du, dv, rotation = -Math.PI / 2) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (u + du * uv.getX(i)) / canvas.width, 1 - (v + dv * (1 - uv.getY(i))) / canvas.height);
    }
    const label = new THREE.Mesh(geometry, material);
    label.position.set(x, y, z);
    label.rotation.x = rotation;
    parent.add(label);
  };
}

export function buildHammondCase(group, m) {
  const fixed = new THREE.Group();
  group.add(fixed);
  const label = lettering();
  // Cut the long boards along the grain. End cheeks and turned legs keep
  // the vertical grain; the broad lid uses a larger sheet of veneer.
  const rails = m.walnut.clone();
  rails.map = m.walnut.map.clone();
  rails.map.rotation = Math.PI / 2;
  rails.map.center.set(0.5, 0.5);
  rails.map.wrapT = THREE.RepeatWrapping;
  rails.map.repeat.set(2.4, 0.5);
  rails.roughness = 0.3;
  const lid = rails.clone();
  lid.map = rails.map.clone();
  lid.map.repeat.set(1.55, 1.42);
  const cube = new THREE.BoxGeometry();
  const cap = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
  const round = new THREE.CylinderGeometry(1, 1, 1, 24);
  const add = (geometry, material, x, y, z, w = 1, h = 1, d = 1) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.receiveShadow = mesh.castShadow = true;
    fixed.add(mesh);
    return mesh;
  };
  const box = (material, x, y, z, w, h, d, radius = 0) =>
    radius ? add(new RoundedBoxGeometry(w, h, d, 2, radius), material, x, y, z) :
      add(cube, material, x, y, z, w, h, d);
  const disc = (material, x, y, z, radius, h) => add(round, material, x, y, z, radius, h, radius);
  const sides = [-1, 1];

  // Turned spindles: the moulding rings, tapered shaft and square capitals
  // meet the two long runners. The pedalboard is a separate removable frame.
  const profile = [
    [38, 0], [40, 5], [40, 14], [32, 19], [32, 23], [37, 28], [37, 33],
    [27, 40], [24, 54], [22, 96], [24, 165], [29, 232], [36, 283],
    [38, 292], [36, 303], [30, 318], [30, 324], [37, 326], [37, 332],
    [27, 337], [24, 351], [29, 371], [38, 383], [44, 396], [44, 405],
    [41, 418], [34, 429], [30, 438], [36, 445], [42, 448], [42, 459]
  ].map(([r, y]) => new THREE.Vector2(r / 1000, y / 1000));
  const leg = new THREE.LatheGeometry(profile, 32);
  for (const s of sides) {
    const x = s * 0.555;
    box(m.dark, x, 0.021, -0.012, 0.101, 0.042, 0.718, 0.012);
    box(m.walnut, x, 0.057, -0.012, 0.097, 0.053, 0.709, 0.012);
    box(m.dark, x, 0.086, -0.012, 0.083, 0.012, 0.688, 0.005);
    for (const z of [-0.303, 0.259]) {
      add(leg, m.walnut, x, 0.09, z);
      box(m.walnut, x, 0.578, z, 0.09, 0.068, 0.09, 0.005);
      for (const y of [0.11, 0.425, 0.535]) disc(m.dark, x, y, z, 0.034, 0.004);
      disc(m.brass, x, 0.089, z, 0.039, 0.004);
    }
  }
  box(rails, 0, 0.125, -0.303, 1.11, 0.073, 0.052, 0.006);
  box(m.dark, 0, 0.091, -0.303, 1.11, 0.013, 0.058, 0.004);

  // The tone generator enclosure hangs behind the knee rail.
  box(m.dark, 0, 0.596, -0.161, 1.179, 0.079, 0.392, 0.012);
  box(rails, 0, 0.758, -0.194, 1.204, 0.36, 0.35, 0.012);
  box(rails, 0, 0.657, 0, 1.211, 0.109, 0.705, 0.011);
  box(m.dark, 0, 0.604, 0, 1.219, 0.019, 0.716, 0.006);
  box(rails, 0, 0.71, 0.011, 1.228, 0.04, 0.711, 0.01);
  box(m.dark, 0, 0.718, 0.367, 1.221, 0.005, 0.004);
  box(m.dark, 0, 0.929, -0.191, 1.22, 0.04, 0.354, 0.009);
  box(lid, 0, 0.957, -0.204, 1.238, 0.037, 0.362, 0.012);
  box(m.dark, 0, 0.937, -0.026, 1.234, 0.004, 0.012);
  box(m.dark, 0, 0.682, 0.353, 1.197, 0.003, 0.002);
  box(m.brass, 0, 0.678, 0.353, 1.198, 0.0016, 0.002);
  box(m.dark, 0, 0.622, 0.353, 1.197, 0.003, 0.002);
  box(rails, 0, 0.943, -0.023, 1.22, 0.043, 0.024, 0.011);

  for (const s of sides) {
    const x = s * 0.565;
    // Stepped end cheeks follow the two recessed keybeds.
    box(m.walnut, x, 0.751, 0.17, 0.087, 0.068, 0.376, 0.011);
    box(m.walnut, x, 0.812, 0.102, 0.087, 0.09, 0.252, 0.013);
    box(m.walnut, x, 0.884, 0.02, 0.087, 0.103, 0.123, 0.014);
    box(m.dark, s * 0.615, 0.774, -0.149, 0.013, 0.329, 0.453, 0.005);
    box(m.walnut, s * 0.617, 0.775, -0.157, 0.014, 0.31, 0.42, 0.006);
    for (const [y, z] of [[0.786, 0.328], [0.858, 0.193], [0.936, 0.055]]) {
      disc(m.brass, x + s * 0.025, y, z, 0.0041, 0.0016);
    }
  }
  for (const [y, z] of [[0.765, 0.352], [0.838, 0.224]]) {
    box(m.shadow, 0, y - 0.036, z - 0.089, 1.053, 0.009, 0.182);
    box(m.felt, 0, y + 0.005, z - 0.15, 1.045, 0.019, 0.007);
    box(m.ebony, -0.348, y - 0.012, z - 0.074, 0.003, 0.025, 0.146);
    box(m.ebony, 0, y + 0.036, z - 0.168, 1.052, 0.039, 0.046, 0.003);
    box(m.brass, 0, y + 0.021, z - 0.144, 1.043, 0.0016, 0.001);
  }
  label(fixed, 0, 0.875, 0.0796, 0.151, 0.022, 0, 0, 1024, 128, 0);

  // Four banks of nine drawbars flank the two bass drawbars. Exposed
  // scales and individual stops follow the pull length of each rod.
  box(m.ebony, 0, 0.892, 0.034, 1.063, 0.028, 0.092, 0.004);
  const brown = new THREE.MeshStandardMaterial({ color: 0x713522, roughness: 0.29 });
  const banks = [
    [-0.281, [8, 5, 8, 4, 0, 0, 0, 2, 3]], [-0.113, [8, 8, 8, 0, 0, 0, 0, 0, 0]],
    [0, [8, 5]], [0.113, [5, 4, 6, 3, 2, 1, 0, 0, 1]], [0.281, [0, 0, 8, 4, 0, 0, 0, 0, 0]]
  ];
  for (const [center, settings] of banks) {
    const bass = settings.length === 2;
    const w = settings.length * 0.0168;
    box(m.shadow, center, 0.924, 0.006, w + 0.005, 0.035, 0.023, 0.002);
    for (const [i, pull] of settings.entries()) {
      const x = center + (i - (settings.length - 1) / 2) * 0.0168;
      const length = pull * 0.0053;
      const tip = 0.027 + length;
      const color = bass || i < 2 ? brown : [4, 6, 7].includes(i) ? m.ebony : m.ivory;
      label(fixed, x, 0.942, 0.006, 0.01675, 0.021, (bass ? i * 2 : i) * 128, 128, 128, 128);
      box(m.lip, x, 0.92, 0.017 + length / 2, 0.01, 0.006, length + 0.011);
      if (pull) {
        label(fixed, x, 0.9231, 0.017 + length / 2, 0.0084, length, 1918, 512 - 64 * pull, 100, 64 * pull);
      }
      add(cap, color, x, 0.921, tip, 0.015, 0.019, 0.018);
      add(cap, color, x, 0.929, tip + 0.006, 0.0156, 0.005, 0.011);
    }
  }

  for (const s of sides) box(m.ebony, s * 0.445, 0.911, 0.009, 0.157, 0.011, 0.023);
  // Volume, vibrato and chorus on the left, percussion tablets on the right.
  [-0.502, -0.473, -0.444, 0.39, 0.422, 0.454, 0.486].forEach((x, i) => {
    const angle = [0, 2, 4].includes(i) ? 0.29 : -0.29;
    label(fixed, x, 0.917, 0.009, 0.03, 0.022, 256 * i, 257, 256, 123);
    box(m.shadow, x, 0.908, 0.054, 0.029, 0.003, 0.045);
    add(cap, m.ivory, x, 0.92, 0.054, 0.026, 0.012, 0.039).rotation.x = angle;
  });
  label(fixed, -0.401, 0.917, 0.009, 0.058, 0.014, 0, 384, 640, 124);
  disc(m.brass, -0.4, 0.908, 0.049, 0.026, 0.003);
  disc(m.ebony, -0.4, 0.92, 0.049, 0.023, 0.025);
  add(cap, m.ebony, -0.4, 0.935, 0.049, 0.014, 0.015, 0.047).rotation.y = 0.55;
  box(m.ivory, -0.406, 0.943, 0.039, 0.002, 0.001, 0.015).rotation.y = 0.55;
  box(m.shadow, 0.565, 0.936, 0.012, 0.063, 0.004, 0.063, 0.002);
  for (const [i, x] of [0.55, 0.579].entries()) {
    label(fixed, x, 0.9382, -0.003, 0.027, 0.013, 672 + i * 256, 384, 256, 120);
    disc(m.lip, x, 0.94, 0.022, 0.009, 0.006);
    disc(m.tin, x, 0.952, 0.022, 0.0035, 0.025).rotation.x = i ? -0.37 : 0.37;
  }
  // Half-moon rotary speaker selector under the lower manual.
  const halfMoon = new THREE.CylinderGeometry(0.068, 0.068, 0.032, 32, 1, false, -Math.PI / 2, Math.PI);
  add(halfMoon, m.ebony, -0.429, 0.682, 0.356);
  add(halfMoon, m.brass, -0.429, 0.69, 0.357, 1.008, 0.05, 1.008);
  add(cap, m.ivory, -0.447, 0.681, 0.422, 0.011, 0.014, 0.043).rotation.y = -0.25;

  // Pedal frame and expression linkage. Leave travel clearance below the
  // natural pedals and space for the shoe to rock around its spindle.
  box(m.dark, 0, 0.058, 0.781, 0.93, 0.097, 0.072, 0.009);
  box(rails, 0, 0.119, 0.799, 0.933, 0.035, 0.059, 0.008);
  box(m.shadow, 0, 0.052, 0.108, 0.99, 0.063, 0.146);
  box(rails, 0, 0.126, 0.035, 0.988, 0.195, 0.067, 0.011);
  box(m.dark, 0, 0.225, 0.04, 0.99, 0.018, 0.075, 0.005);
  for (const s of sides) {
    box(m.walnut, s * 0.47, 0.075, 0.426, 0.035, 0.127, 0.786, 0.007).rotation.y = -s * 0.066;
    box(m.dark, s * 0.47, 0.139, 0.426, 0.034, 0.009, 0.783, 0.004).rotation.y = -s * 0.066;
    disc(m.brass, s * 0.44, 0.138, 0.797, 0.006, 0.002);
    box(m.ebony, 0.166 + s * 0.05, 0.467, 0.119, 0.018, 0.29, 0.035, 0.005).rotation.x = -0.39;
  }
  disc(m.lip, 0.166, 0.357, 0.177, 0.012, 0.15).rotation.z = Math.PI / 2;
  mergeStaticMeshes(fixed, fixed.children);
}
