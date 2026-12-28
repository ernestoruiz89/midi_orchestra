import * as THREE from 'three';
import { mergeStaticMeshes } from './StaticMeshes.js';

// The shell travels with the section. All curves are in stage metres.
export function buildSectionStage(parent, family) {
  const metals = family === 'brass';
  const winds = family === 'woodwinds';
  const shell = new THREE.Group();
  shell.name = family === 'strings' ? 'string-stage' : family + '-stage';
  parent.add(shell);
  const finish = (color, roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const gold = finish(0xd2913d, 0.33, 0.63);
  const walnut = finish(winds ? 0x3b1711 : metals ? 0x361719 : 0x47211c, 0.44);
  const lacquer = finish(winds ? 0x19151b : metals ? 0x121719 : 0x27202a, 0.42);
  const brass = new THREE.MeshBasicMaterial({ color: 0xca9154 });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffdb93, toneMapped: false });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  function piece(g, m, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = m.isMeshStandardMaterial === true;
    shell.add(mesh);
    return mesh;
  }
  function moulding(points, radius, material) {
    const curve = new THREE.CatmullRomCurve3(points);
    return piece(new THREE.TubeGeometry(curve, Math.max(8, 3 * points.length), radius, 8), material);
  }

  // Two low, round-fronted steps with a narrow brass nosing.
  const back = x => -1.32 + 0.082 * x * x;
  const arch = x => 2.82 - 0.081 * x * x;
  const deck = (width, front, y, h, material) => {
    const profile = new THREE.Shape();
    profile.moveTo(-width, -back(width));
    profile.quadraticCurveTo(0, 1.32 + 0.082 * width * width, width, -back(width));
    profile.lineTo(width, -front + 0.46);
    profile.bezierCurveTo(width, -front - 0.15, -width, -front - 0.15, -width, -front + 0.46);
    profile.closePath();
    const geo = new THREE.ExtrudeGeometry(profile, { depth: h, bevelEnabled: false, curveSegments: 42 });
    piece(geo.rotateX(-Math.PI / 2), material, 0, y, 0);
  };
  deck(2.18, 1.085, 0, 0.075, walnut);
  deck(2.185, 1.09, 0.058, 0.009, brass);
  deck(2.19, 1.095, 0.075, 0.022, lacquer);
  deck(2.09, 0.929, 0.097, 0.097, walnut);
  deck(2.095, 0.934, 0.17, 0.011, brass);
  deck(2.1, 0.94, 0.192, 0.024, lacquer);

  // Warm pools reflected from the side sconces on the upper step.
  const reflection = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  for (const x of [-1.44, -0.67, 0, 0.67, 1.44]) {
    const pool = new THREE.CircleGeometry(1, 36);
    const falloff = new Float32Array(pool.attributes.position.count * 3);
    falloff.set([0.064, 0.028, 0.009]);
    pool.setAttribute('color', new THREE.BufferAttribute(falloff, 3));
    piece(pool.scale(0.5, 0.81, 1).rotateX(-Math.PI / 2), reflection, x, 0.217, -0.118);
  }

  // Curved midnight velvet. Bake the side lamps and footlights into the
  // fabric colors so the alcove adds no new lights or shadow passes.
  const fabric = new THREE.PlaneGeometry(4.09, 1, 384, 32);
  const pos = fabric.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), t = pos.getY(i) + 0.5;
    const y = 0.18 + (arch(x) - 0.18) * t;
    const a = x * 37 + 0.56 * Math.sin(x * 9 + y * 1.13) + 0.14 * Math.sin(3.5 * y);
    const wave = (1 - Math.cos(a)) / 2;
    const pile = 0.27 + 0.73 * wave * wave;
    const beam = 0.36 + 0.94 * t * t + 0.49 * Math.cos(x * 4.2) ** 6;
    const edge = Math.exp(-6 * (2.04 - Math.abs(x))) * (0.2 + 0.9 * Math.sin(t * Math.PI) ** 2);
    const foot = Math.exp(-6 * t) * (0.08 + 1.35 * Math.cos(x * 3.25) ** 12);
    const warm = (foot + edge) * (0.32 + 0.68 * pile);
    colors.push((winds ? 0.183 : 0.007) * pile * beam + 0.118 * warm,
      (winds ? 0.055 : metals ? 0.054 : 0.037) * pile * beam + 0.047 * warm,
      (winds ? 0.006 : metals ? 0.033 : 0.062) * pile * beam + 0.014 * warm);
    pos.setXYZ(i, x, y, back(x) + 0.064 * wave + 0.012);
  }
  fabric.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  piece(fabric, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));

  const rail = (dy, dz, r, m) => moulding(Array.from({ length: 22 }, (_, i) => {
    const x = (i / 21 - 0.5) * 4.13;
    return V(x, arch(x) + dy, back(x) + dz);
  }), r, m);
  rail(0.024, 0.052, 0.064, walnut);
  rail(0.079, 0.076, 0.017, gold);
  rail(0.045, 0.115, 0.006, brass);
  rail(-0.024, 0.091, 0.012, brass);
  rail(-0.067, 0.09, 0.005, gold);
  for (const sign of [-1, 1]) {
    const x = sign * 2.026, z = back(x) + 0.074;
    const column = (y, r, h, m, dz = 0) => piece(new THREE.CylinderGeometry(r, r, h, 24), m, x, y, z + dz);
    column(1.346, 0.085, 2.3, walnut);
    column(0.342, 0.106, 0.28, lacquer);
    column(2.438, 0.101, 0.12, lacquer);
    for (const y of [0.236, 0.465, 0.51, 2.35, 2.393, 2.505]) column(y, 0.114, 0.018, gold);
    for (const dx of [-0.057, 0.057]) {
      piece(new THREE.CylinderGeometry(0.006, 0.006, 1.86, 8), brass, x + dx, 1.43, z + 0.065);
    }
    // Three frosted reeds in a bronze wall sconce.
    column(1.445, 0.069, 0.83, lacquer, 0.077);
    for (const j of [-1, 0, 1]) {
      const length = j === 0 ? 0.72 : 0.565;
      piece(new THREE.CylinderGeometry(0.011, 0.011, length, 8), lamp, x + 0.032 * j, 1.45, z + 0.151);
    }
    for (const y of [1.06, 1.21, 1.69, 1.84]) column(y, 0.074, 0.022, gold, 0.094);
  }
  const crest = (x, y) => V(x, 2.566 + y, back(0) + 0.124);
  if (winds) {
    // Gilded ginkgo leaves over a pair of reeds.
    for (const side of [-1, 1]) {
      moulding([crest(-0.072 * side, -0.108), crest(0, -0.047), crest(0.059 * side, 0.018),
        crest(0.083 * side, 0.105)], 0.007, brass);
      for (let i = 0; i < 5; i++) {
        const x = 0.032 + i * 0.037;
        const y = 0.145 - i * i * 0.007;
        moulding([crest(0.018 * side, -0.029), crest(0.62 * x * side, y * 0.79),
          crest(x * side, y)], 0.005, brass);
        piece(new THREE.SphereGeometry(0.009, 10, 8), brass, ...crest(x * side, y).toArray());
      }
    }
    mergeStaticMeshes(shell, [...shell.children]);
    return;
  }
  if (metals) {
    // Two crossed fanfare trumpets and a fan of slender brass rays.
    for (const side of [-1, 1]) {
      const a = crest(-0.133 * side, -0.088), b = crest(0.139 * side, 0.082);
      const axis = b.clone().sub(a).normalize();
      moulding([a, b], 0.008, brass);
      const flare = piece(new THREE.CylinderGeometry(0.046, 0.007, 0.085, 18), brass);
      flare.position.copy(b).addScaledVector(axis, -0.01);
      flare.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
      moulding([crest(-0.08 * side, -0.054), crest(-0.044 * side, -0.074),
        crest(0.069 * side, 0), crest(0.054 * side, 0.028)], 0.0045, brass);
    }
    for (let i = -2; i <= 2; i++) {
      moulding([crest(i * 0.013, 0.039), crest(i * 0.038, 0.15 - 0.014 * Math.abs(i))], 0.003, brass);
    }
    mergeStaticMeshes(shell, [...shell.children]);
    return;
  }
  // A small gilded lyre marks the centre of the string arch.
  for (const side of [-1, 1]) {
    moulding([[0, -0.126], [0.109, -0.067], [0.103, 0.035], [0.086, 0.106], [0.128, 0.133]]
      .map(([x, y]) => crest(side * x, y)), 0.011, brass);
    piece(new THREE.SphereGeometry(0.018, 12, 8), gold, ...crest(0.128 * side, 0.133).toArray());
  }
  moulding([crest(-0.123, 0.058), crest(0, 0.048), crest(0.123, 0.058)], 0.009, gold);
  for (let i = -2; i <= 2; i++) {
    moulding([crest(0.02 * i, -0.12 + 0.008 * Math.abs(i)), crest(0.032 * i, 0.05)], 0.0027, brass);
  }
  mergeStaticMeshes(shell, [...shell.children]);
}
