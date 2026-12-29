import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const hairColors = [0x17171d, 0x26191a, 0x694634, 0x513023, 0x493323, 0x21191a, 0x16151a, 0x582e23];

// A self-contained head for the time before the facial asset is available.
// Match its scale, attachment point and four expression channels so a singer
// can change detail in the middle of a syllable without restarting the note.
export function choirPreview(index, skin) {
  const hair = new THREE.Color(hairColors[index]);
  const dark = new THREE.Color(0x281313);
  const lips = skin.clone().lerp(new THREE.Color(0x731e21), 0.65);
  const parts = [];
  const width = index < 4 ? 0.076 : 0.081;

  function oval(color, x, y, z, w, h, d, kind = '') {
    const geo = new THREE.SphereGeometry(1, kind === 'jaw' ? 20 : 12, kind === 'jaw' ? 16 : 8);
    const p = geo.attributes.position;
    const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
    const targets = Array.from({ length: 4 }, () => new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
    const [open, round, blink, lift] = targets;
    for (let i = 0; i < p.count; i++) {
      let dx = w * p.getX(i), dy = h * p.getY(i), dz = d * p.getZ(i);
      if (kind === 'jaw') {
        const jaw = Math.max(0, -p.getY(i));
        dx *= 1 - 0.23 * jaw;
        dz += jaw * 0.023;
        open.setY(i, -0.023 * jaw);
      } else if (kind === 'mouth') {
        open.setY(i, 0.019 * p.getY(i) - 0.011);
        round.setXYZ(i, -0.47 * dx, 0.004 * p.getY(i), 0.003);
      } else if (kind === 'eye') {
        blink.setY(i, -dy * 0.94);
      } else if (kind === 'brow') {
        dy += dx * Math.sign(x) * -0.12;
        lift.setY(i, 0.006);
      } else if (kind === 'fringe') {
        dy += dx * (index % 2 ? 0.25 : -0.25);
      }
      p.setXYZ(i, x + dx, y + dy, z + dz);
      colors.setXYZ(i, color.r, color.g, color.b);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', colors);
    geo.morphAttributes.position = targets;
    parts.push(geo);
  }

  oval(skin, 0, 0.03, 0.021, 0.049, 0.074, 0.05);
  oval(skin, 0, 0.132, 0.044, width, 0.104, 0.09, 'jaw');
  oval(hair, 0, 0.16, -0.002, width + 0.009, 0.087, 0.084);
  oval(hair, 0, 0.207, 0.053, width + 0.003, 0.046, 0.079, 'fringe');
  if (index === 1 || index === 2) oval(hair, 0, 0.218, -0.032, 0.065, 0.065, 0.061);
  for (const side of [-1, 1]) {
    oval(skin, side * width, 0.113, 0.037, 0.012, 0.021, 0.011);
    if (index === 0 || index === 3) {
      oval(hair, side * width, 0.108, 0.012, 0.021, index === 3 ? 0.146 : 0.086, 0.058);
    }
    oval(dark, side * 0.03, 0.13, 0.127, 0.012, 0.0045, 0.003, 'eye');
    oval(hair, side * 0.03, 0.146, 0.126, 0.019, 0.0032, 0.004, 'brow');
  }
  oval(skin, 0, 0.112, 0.13, 0.011, 0.019, 0.014);
  oval(lips, 0, 0.081, 0.133, 0.026, 0.006, 0.004, 'mouth');
  oval(dark, 0, 0.081, 0.136, 0.023, 0.002, 0.003, 'mouth');

  const geometry = mergeGeometries(parts);
  geometry.morphTargetsRelative = true;
  const face = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  face.name = 'choir-preview-' + index;
  return face;
}
