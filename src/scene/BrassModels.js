import * as THREE from 'three';
import { Trumpet3D } from './Trumpet3D.js';
import { Trombone3D } from './Trombone3D.js';
import { FrenchHorn3D } from './FrenchHorn3D.js';
import { Tuba3D } from './Tuba3D.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

const TYPES = { trumpet: Trumpet3D, trombone: Trombone3D, horn: FrenchHorn3D, tuba: Tuba3D };

// Reflections of the long footlights and overhead light panels in the lacquer.
// Use world directions so reflections glide along the tubing as the camera moves.
// The bell's axial UV measures how far inside the flare we are.
function polished(color, inside = false) {
  const material = new THREE.MeshStandardMaterial({
    color, metalness: 0.82, roughness: 0.23, side: inside ? THREE.BackSide : THREE.FrontSide
  });
  material.defines = { USE_UV: '', ...(inside ? { BELL_INSIDE: '' } : {}) };
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float top = smoothstep(0.16, 0.57, r.y);
      float window = smoothstep(0.22, 0.28, r.z) * (1.0 - smoothstep(0.47, 0.55, r.z));
      float trim = 1.0 - smoothstep(0.006, 0.024, abs(r.y + 0.18));
      float strip = 1.0 - smoothstep(0.015, 0.09, abs(r.y - 0.56));
      float floorStrip = 1.0 - smoothstep(0.015, 0.13, abs(r.y + 0.52));
      float sides = 1.0 - smoothstep(0.018, 0.10, abs(abs(r.x) - 0.78));
      float edge = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0);
      vec3 reflected = vec3(0.022 + top * 0.51 + (1.0 - smoothstep(-0.53, -0.16, r.y)) * 0.2);
      reflected += vec3(0.48, 0.74, 0.67) * (0.09 + window * 0.68) + vec3(trim * 0.94);
      reflected += vec3(1.0,0.84,0.65) * (strip * 3.2 + floorStrip * 1.35);
      reflected += vec3(0.85,0.93,1.0) * (sides * 1.68 + edge * 0.87);
      outgoingLight = 0.105 * outgoingLight + diffuseColor.rgb * reflected * 0.83;
      #ifdef BELL_INSIDE
        outgoingLight *= 0.006 + 0.99 * pow(smoothstep(0.44, 1.0, vUv.y), 2.0);
        float band = abs(vUv.y - 0.953);
        outgoingLight *= 1.0 - 0.64 * (1.0 - smoothstep(0.001, 0.005, band));
      #endif
      #include <opaque_fragment>
    `);
  };
  return material;
}

function pistonDetails(model, kind) {
  const tuba = kind === 'tuba';
  const steel = model.silverMaterial;
  const ring = (parent, radius, x, y, z, thickness = 0.0007) => {
    const bead = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 6, 32), steel);
    bead.rotation.x = Math.PI / 2;
    bead.position.set(x, y, z);
    parent.add(bead);
  };
  for (const { group } of model.valves) {
    const x = group.position.x;
    const radius = tuba ? 0.0162 : 0.0155;
    const top = tuba ? 0.062 : 0.058;
    for (const offset of [-0.003, 0.003]) {
      ring(group.parent, radius, x, top + offset, 0);
      ring(group.parent, tuba ? radius : 0.0145, x, -top + offset, 0);
    }
    ring(group.parent, 0.014, x, -0.044, 0);
    ring(group, 0.011, 0, tuba ? 0.036 : 0.029, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0068, 0.004, 24), steel);
    collar.position.set(x, group.position.y + 0.0015, 0);
    group.parent.add(collar);
  }
  if (tuba) {
    // Protection bands on the bottom bow, and a second tuning branch.
    const body = model.bellGroup.parent;
    for (const x of [-0.14, 0.14]) {
      ring(body, 0.025, x, -0.16, 0, 0.0022);
      ring(body, 0.026, x, -0.132, 0, 0.0016);
    }
    ring(body, 0.046, 0.14, 0.318, 0, 0.002);
    const path = new THREE.CatmullRomCurve3([
      [-0.074, 0.04, 0.081], [-0.107, 0.07, 0.095], [-0.107, 0.18, 0.099],
      [-0.082, 0.205, 0.099], [-0.057, 0.18, 0.099], [-0.057, 0.04, 0.083]
    ].map(point => new THREE.Vector3(...point)));
    body.add(new THREE.Mesh(new THREE.TubeGeometry(path, 48, 0.009, 16), model.brassMaterial));
    for (const x of [-0.107, -0.057]) ring(body, 0.010, x, 0.154, 0.099, 0.0015);
  }
}

// The two pins and the fixed-length link are measured in metres.
const leverPin = new THREE.Vector3(-0.005, 0.014, 0.010);
const crankPin = new THREE.Vector3(0.005, 0, 0.002);
const linkLength = 0.0288;
const axis = new THREE.Vector3(0, 1, 0);
const pivot = new THREE.Vector3();
const offset = new THREE.Vector3();

export function moveRotor({ group, rotor, link, travel }) {
  rotor.rotation.z = travel * Math.PI / 2;
  pivot.copy(crankPin).applyQuaternion(rotor.quaternion).add(rotor.position);
  offset.subVectors(group.position, pivot);
  // Solve |offset + Rx(angle) * leverPin| = linkLength for the lever angle.
  // This keeps the rod rigid during the full quarter turn of the eccentric.
  const u = offset.y * leverPin.y + offset.z * leverPin.z;
  const v = offset.z * leverPin.y - offset.y * leverPin.z;
  const w = (linkLength ** 2 - offset.lengthSq() - leverPin.lengthSq()) / 2 - offset.x * leverPin.x;
  group.rotation.x = Math.atan2(v, u) + Math.acos(THREE.MathUtils.clamp(w / Math.hypot(u, v), -1, 1));
  offset.copy(leverPin).applyQuaternion(group.quaternion).add(group.position).sub(pivot);
  link.position.copy(pivot).addScaledVector(offset, 0.5);
  link.quaternion.setFromUnitVectors(axis, offset.normalize());
}

function hornMechanics(model) {
  const part = (parent, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const nickel = model.silverMaterial;
  const winding = new THREE.CatmullRomCurve3([
    [0.012, 0.009, 0.041], [0.071, 0.052, 0.02], [0.092, 0.098, 0.018],
    [0.04, 0.131, 0.018], [-0.074, 0.108, 0.016], [-0.121, 0.035, 0.024],
    [-0.116, -0.071, 0.03], [-0.044, -0.117, 0.018], [0.058, -0.083, 0],
    [0.056, -0.023, -0.008], [0.012, 0.009, 0.033]
  ].map(point => new THREE.Vector3(...point)));
  part(model.hornBody, new THREE.TubeGeometry(winding, 90, 0.0068, 12), model.brassMaterial, 0, 0, 0);
  part(model.hornBody, new THREE.CylinderGeometry(0.004, 0.004, 0.095, 12).rotateZ(-1.18),
    nickel, 0.108, 0.032, 0);
  model.valves.forEach(({ group }, i) => {
    const casing = group.parent;
    // Separate valve loops of different lengths, with paired nickel ferrules.
    const length = [0.092, 0.061, 0.112][i];
    const curve = new THREE.CatmullRomCurve3([
      [-0.008, -0.005, 0], [-0.012, -0.019, 0.024], [-0.012, -length, 0.031],
      [0, -length - 0.012, 0.031], [0.012, -length, 0.031], [0.012, -0.019, 0.024], [0.008, -0.005, 0]
    ].map(p => new THREE.Vector3(...p)));
    part(casing, new THREE.TubeGeometry(curve, 48, 0.0048, 10), model.brassMaterial, 0, 0, 0);
    for (const x of [-0.012, 0.012]) {
      part(casing, new THREE.CylinderGeometry(0.0058, 0.0058, 0.01, 16), nickel, x, -0.034, 0.027);
    }
    part(casing, new THREE.CylinderGeometry(0.003, 0.003, 0.026, 12), nickel, 0, 0.012, 0.005);
    part(casing, new THREE.CylinderGeometry(0.003, 0.003, 0.03, 12).rotateZ(Math.PI / 2), nickel, 0, 0.018, 0.006);
    if (i !== 2) {
      part(casing, new THREE.CylinderGeometry(0.005, 0.005, 0.029, 14).rotateZ(1.212),
        model.brassMaterial, 0.016, -0.006, 0);
    }
    // Crank and ball joint on the lever. Keep the link independent of both pivots.
    part(group, new THREE.CylinderGeometry(0.0022, 0.0022, 0.012, 12).rotateX(Math.PI / 2),
      nickel, leverPin.x, leverPin.y, leverPin.z / 2);
    const link = part(casing, new THREE.CylinderGeometry(0.0015, 0.0015, linkLength, 10), nickel, 0, 0, 0);
    link.name = 'link-' + i;
    const rotor = new THREE.Group();
    rotor.name = 'rotor-' + i;
    rotor.position.z = 0.015;
    casing.add(rotor);
    part(rotor, new THREE.BoxGeometry(0.011, 0.005, 0.004), model.brassMaterial, 0.0025, 0, 0);
    part(rotor, new THREE.CylinderGeometry(0.003, 0.003, 0.004, 12).rotateX(Math.PI / 2), nickel, crankPin.x, crankPin.y, crankPin.z);
  });
}

function template(kind, finishes) {
  const model = new TYPES[kind](new THREE.Group(), { section: true });
  const root = model.group;
  root.removeFromParent();
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  if (kind === 'horn') hornMechanics(model);
  if (kind === 'tuba' || kind === 'trumpet') pistonDetails(model, kind);
  if (kind === 'trumpet') model.valves.reverse(); // first valve nearest the mouthpiece
  model.valves?.forEach(({ group }, i) => { group.name = 'valve-' + i; });
  if (model.slideGroup) model.slideGroup.name = 'slide';

  // Batch each rigid assembly independently, preserving its original hinge.
  const batches = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.material === model.brassMaterial) mesh.material = finishes.gold;
    else if (mesh.material === model.innerBellMaterial) mesh.material = finishes.bell;
    else if (mesh.material === model.silverMaterial || mesh.material === model.chromeMaterial) {
      mesh.material = finishes.nickel;
    }
    if (mesh.name.startsWith('link-')) return;
    let anchor = mesh.parent;
    while (anchor !== root && !/^(valve-|rotor-|slide$)/.test(anchor.name)) anchor = anchor.parent;
    mesh.castShadow = anchor === root && mesh.material === finishes.gold;
    if (!batches.has(anchor)) batches.set(anchor, []);
    batches.get(anchor).push(mesh);
  });
  for (const [anchor, meshes] of batches) mergeStaticMeshes(anchor, meshes);
  return { root, extensions: model.positionExtensions, count: model.valves?.length ?? 0 };
}

// Build only one set of geometry per family, shared by all desks.
export function brassBuilder() {
  const finishes = {
    gold: polished(0xffba48), nickel: polished(0xd3dfef), copper: polished(0xf59a52),
    bell: polished(0xffac35, true), silverBell: polished(0xdfe6f6, true)
  };
  const templates = new Map();
  return (kind, finish) => {
    if (!templates.has(kind)) templates.set(kind, template(kind, finishes));
    const body = templates.get(kind);
    const root = body.root.clone();
    if (finish !== 'gold') root.traverse(mesh => {
      if (mesh.material === finishes.gold) mesh.material = finishes[finish];
      if (mesh.material === finishes.bell && finish === 'nickel') mesh.material = finishes.silverBell;
    });
    const valves = Array.from({ length: body.count }, (_, i) => {
      const group = root.getObjectByName('valve-' + i);
      const rotor = root.getObjectByName('rotor-' + i);
      const link = root.getObjectByName('link-' + i);
      return { group, baseY: group.position.y, rotor, link, travel: 0 };
    });
    return { root, valves, slide: root.getObjectByName('slide'), extensions: body.extensions };
  };
}
