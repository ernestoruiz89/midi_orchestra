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
  return {
    nickel: polished(0xd4dfe9), gold: polished(0xffbc55),
    ebony: timber(0x241811), maple: timber(0x6c2c19),
    bore: satin(0x080505), cane: satin(0xedbd79), cord: satin(0x962831), ivory: satin(0xf8dfb9)
  };
}

// Centimetres. Bore runs up Y. All finger holes face +Z before posing.
export function buildWoodwind(kind, metalColor, buildSolo, addCup) {
  const m = finishes();
  const body = new THREE.Group();
  const keys = [];
  const metal = m.nickel;
  if (metalColor !== undefined) metal.color.setHex(metalColor);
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
      if (addCup) {
        addCup(add, span, size, ring);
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

  buildSolo({ kind, body, keys, toneHole, doubleReed, anchor, m, mesh, turned, cylinder, ball, rod, pipe, bead, band, bank, levers });
  mergeStaticMeshes(body, [...body.children]);
  return { body, keys };
}
