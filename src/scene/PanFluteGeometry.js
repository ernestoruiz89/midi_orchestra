import * as THREE from 'three';
import { mergeStaticMeshes } from './StaticMeshes.js';

const point = (x, y, z) => new THREE.Vector3(x, y, z);
export const pipeDepth = x => -0.42 * x * x;
const TAU = 2 * Math.PI;

function mesh(parent, geometry, material) {
  const part = new THREE.Mesh(geometry, material);
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

function cord(parent, path, radius, material, steps = 12) {
  const center = new THREE.CatmullRomCurve3(path);
  center.arcLengthDivisions = steps * 2;
  return mesh(parent, new THREE.TubeGeometry(center, steps, radius, 7, false), material);
}

// Seeded grain keeps the same cuts of cane across reloads, including in Node.
function texture(width, height, pixel) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const [r, g, b] = pixel(x, y);
      data[i] = Math.min(255, r);
      data[i + 1] = Math.min(255, g);
      data[i + 2] = Math.min(255, b);
      data[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function caneGrain(random) {
  const fibres = Array.from({ length: 512 }, () => 29 * random() + (random() < 0.065 ? 42 : 0));
  return texture(512, 512, (x, y) => {
    const t = TAU * y / 512;
    const s = x + 0.9 * Math.sin(t + x * 0.08) + 0.4 * Math.sin(3 * t + x * 0.04);
    const i = Math.floor(s);
    const line = THREE.MathUtils.lerp(fibres[i & 511], fibres[(i + 1) & 511], s - i);
    const wash = 12 * Math.sin(TAU * 13 * s / 512 + Math.cos(t)) + 6 * Math.cos(TAU * 43 * s / 512);
    const shade = line * (0.77 + 0.23 * Math.sin(t * 2 + s * 0.027)) + wash + 9 * random();
    return [250 - shade * 0.68, 239 - shade, 216 - shade * 1.26];
  });
}

function wovenBand(random) {
  const palette = [
    [133, 28, 21], [252, 188, 77], [249, 224, 170], [15, 81, 80], [49, 20, 13], [195, 55, 27]
  ];
  return texture(256, 128, (x, y) => {
    const u = Math.floor(x / 4), v = Math.floor(y / 4);
    const d = Math.abs((u % 32) - 15.5) + Math.abs(v - 15.5);
    const edge = Math.min(v, 31 - v);
    const warp = Math.sin(x * TAU / 4), weft = Math.sin(y * TAU / 4);
    const light = 0.88 + 0.14 * random() + 0.095 * ((u + v) % 2 ? warp : weft);
    let color = u < 32 ? 0 : 3;
    if (edge < 5) color = [4, 1, 0, 5, 4][edge];
    else if (d <= 3) color = 4;
    else if (d <= 5) color = 1;
    else if (d <= 8) color = u < 32 ? 3 : 0;
    else if (d <= 10 || d >= 22) color = 2;
    else if (d === 11 || d === 21) color = 4;
    else if (Math.abs(v - 15.5) <= 1 && (u % 32 < 2 || u % 32 > 29)) color = 1;
    return palette[color].map(c => c * light);
  });
}

function cane(parent, pipe, material, random) {
  const { radius: r, length: h, mouth } = pipe;
  const ring = 0.012 + 0.015 * random();
  const t = 0.91 + 0.09 * random();
  const shell = new THREE.Color().setHSL(0.088 + 0.018 * random(), 0.64, 0.53 + 0.142 * random(), THREE.SRGBColorSpace);
  const rim = new THREE.Color(0xfed18a);
  const pith = new THREE.Color(0x8c5224);
  // Turn the entire wall in one profile. The foot closes at a bamboo node.
  // The polished blowing edge rolls into a real recessed, dark bore.
  const profile = [
    [0, -h, pith, 0.55], [0.85, -h, pith, 1], [0.975, -h + 0.0015, shell, 0.60],
    [1, -h + 0.004, shell, 0.84], [0.996, -h + ring - 0.004, shell, 0.92],
    [1.02, -h + ring - 0.002, shell, 0.57], [1.045, -h + ring, rim, 0.72],
    [1.02, -h + ring + 0.001, pith, 0.72], [0.99, -h + ring + 0.003, shell, 0.68],
    [0.982, -h + ring + 0.009, shell, t], [0.994, -0.201, shell, 0.91],
    [1, -0.184, shell, 0.38], [1, -0.177, shell, 0.22], [1, -0.08, shell, 0.33],
    [1, -0.068, shell, 0.67], [1, -0.059, shell, t],
    [1, -0.013, shell, 0.97], [0.991, -0.004, shell, 0.86],
    [0.965, -0.0014, rim, 0.93], [0.905, 0, rim, 1], [0.81, 0, rim, 0.94],
    [0.762, -0.001, rim, 0.72], [0.74, -0.003, pith, 1],
    [0.74, -0.011, pith, 0.42], [0.74, -0.042, pith, 0.045],
    [0.74, -h + 0.012, pith, 0.01], [0, -h + 0.012, pith, 0.01]
  ];
  const geo = new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius * r, y)), 36);
  const { position, uv } = geo.attributes;
  const colors = [];
  const offset = random(), angle = random() * TAU;
  for (let i = 0; i < position.count; i++) {
    const j = i % profile.length;
    const [, y, tint, shade] = profile[j];
    const phi = uv.getX(i) * TAU;
    const crossSection = 1 + 0.012 * Math.sin(3 * phi + angle + y * 8) + 0.009 * Math.cos(phi * 5 + angle);
    const relief = j >= 4 && j <= 8 ? Math.sin(phi * 3 + angle) * 0.0013 : 0;
    position.setXYZ(i, position.getX(i) * crossSection, y + relief, position.getZ(i) * crossSection);
    uv.setXY(i, offset + uv.getX(i) * 0.34, offset + y * 2.2);
    // Contact shadow along the narrow gap between neighbouring canes.
    const light = shade * (1 - 0.61 * Math.abs(Math.sin(phi)) ** 8);
    colors.push(tint.r * light, tint.g * light, tint.b * light);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh(parent, geo, material).position.copy(mouth);
}

// Woven sash, continued around both outer pipes and across the back.
function sash(parent, pipes, cloth, edging) {
  const loop = [];
  for (const side of [1, -1]) {
    const row = side === 1 ? pipes : [...pipes].reverse();
    for (const { mouth, radius } of row) {
      loop.push(point(mouth.x, -0.126, mouth.z + side * (radius + 0.003)));
    }
    const { mouth, radius } = row.at(-1);
    for (let j = 1; j < 12; j++) {
      const a = Math.PI * j / 12;
      loop.push(point(mouth.x + side * (radius + 0.003) * Math.sin(a), -0.126,
        mouth.z + side * (radius + 0.003) * Math.cos(a)));
    }
  }
  const path = new THREE.CatmullRomCurve3(loop, true);
  const centers = path.getSpacedPoints(320);
  const vertices = [], indices = [], uv = [];
  centers.forEach((p, i) => {
    for (const y of [-0.035, 0.035]) {
      vertices.push(p.x, p.y + y, p.z);
      uv.push(i / 320 * 14, y > 0 ? 1 : 0);
    }
    const n = i * 2;
    if (i) indices.push(n - 2, n, n - 1, n - 1, n, n + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(parent, geo, cloth);
  for (const y of [-0.035, 0.035]) {
    mesh(parent, new THREE.TubeGeometry(path, 240, 0.0019, 6, true), edging).position.y = y;
  }
}

function lashings(parent, pipes, wood, thread, flax) {
  for (const side of [-1, 1]) {
    for (const y of [-0.078, -0.174]) {
      const knots = pipes.map(({ mouth, radius }) => point(mouth.x, y, mouth.z + side * (radius + 0.007)));
      knots.unshift(knots[0].clone().add(point(-0.034, 0, -0.013)));
      knots.push(knots.at(-1).clone().add(point(0.024, 0, -0.009)));
      cord(parent, knots, 0.009, wood, 64);
      for (let i = 0; i < pipes.length; i++) {
        const p = knots[i + 1];
        const r = pipes[i].radius;
        // Diagonals disappear between the pipes, then return over the cane rail.
        for (const direction of [-1, 1]) {
          const a = direction * r;
          const strand = [
            point(-a, -0.015, -0.016), point(-a * 0.75, -0.012, 0.003),
            point(0, 0, direction === 1 ? 0.014 : 0.0105),
            point(a * 0.75, 0.012, 0.003), point(a, 0.015, -0.016)
          ].map(d => point(p.x + d.x, p.y + d.y, p.z + d.z * side - 0.84 * p.x * d.x));
          cord(parent, strand, 0.0019, direction > 0 ? flax : thread, 9);
        }
      }
      for (const end of [knots[0], knots.at(-1)]) {
        for (let j = 0; j < 4; j++) {
          const knot = mesh(parent, new THREE.TorusGeometry(0.0091, 0.0016, 6, 14), j === 2 ? flax : thread);
          const x = end.x - Math.sign(end.x) * (0.003 + j * 0.0031);
          knot.position.set(x, y, end.z + pipeDepth(x) - pipeDepth(end.x));
          knot.rotation.y = Math.PI / 2 + Math.atan(0.84 * x);
        }
      }
    }
  }
}

function tassel(parent, end, thread, flax, random) {
  const drop = new THREE.Group();
  drop.name = 'panFlute-tassel';
  drop.position.copy(end.mouth).add(point(0.018, -0.174, 0.012));
  parent.add(drop);
  const red = new THREE.MeshStandardMaterial({ color: 0x941f17, roughness: 0.94 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x0c615a, roughness: 0.87 });
  for (const side of [-1, 1]) {
    cord(drop, [point(0, 0, 0), point(0.01 + side * 0.006, -0.033, 0.002),
      point(0.011, -0.066, 0)], 0.002, thread);
  }
  for (const [y, r, mat] of [[-0.06, 0.008, flax], [-0.077, 0.013, teal],
      [-0.094, 0.008, flax], [-0.113, 0.015, red]]) {
    mesh(drop, new THREE.SphereGeometry(r, 16, 10), mat).position.set(0.011, y, 0);
  }
  for (let i = 0; i < 44; i++) {
    const a = i * 2.4;
    const r = 0.008 + 0.017 * random();
    const strand = (d, y) => point(0.011 + Math.cos(a) * d, y, Math.sin(a) * d);
    cord(drop, [strand(0.006, -0.11), strand(0.009, -0.13), strand(r * 0.81, -0.176),
      strand(r, -0.206 - 0.025 * random())], 0.0022, i % 7 ? red : i % 2 ? flax : teal, 6);
  }
  for (let j = 0; j < 3; j++) {
    const wrap = mesh(drop, new THREE.TorusGeometry(0.011, 0.0017, 6, 18), flax);
    wrap.position.set(0.011, -0.124 - j * 0.003, 0);
    wrap.rotation.x = Math.PI / 2;
  }
  mergeStaticMeshes(drop, [...drop.children]);
  return drop;
}

export function buildPanFlute(parent) {
  let seed = 7729;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const bamboo = new THREE.MeshStandardMaterial({
    map: caneGrain(random), vertexColors: true, roughness: 0.42
  });
  const wood = new THREE.MeshStandardMaterial({ color: 0x753012, roughness: 0.45 });
  const thread = new THREE.MeshStandardMaterial({ color: 0x421b0e, roughness: 0.88 });
  const flax = new THREE.MeshStandardMaterial({ color: 0xe6ad5b, roughness: 0.80 });
  const cloth = new THREE.MeshStandardMaterial({ map: wovenBand(random), roughness: 0.95, side: THREE.DoubleSide });

  // A stopped pipe doubles its sounding frequency for each halving in length.
  // Allow a small extra section at each foot for the closed node.
  const pipes = Array.from({ length: 25 }, (_, i) => ({
    radius: 0.025 * 2 ** (-i / 29), length: 0.894 * 2 ** (-i / 12) + 0.018
  }));
  let edge = -pipes.reduce((sum, p) => sum + p.radius, 0);
  for (const pipe of pipes) {
    const x = edge + pipe.radius;
    pipe.mouth = point(x, 0, pipeDepth(x));
    cane(parent, pipe, bamboo, random);
    edge += 2 * pipe.radius;
  }
  sash(parent, pipes, cloth, thread);
  lashings(parent, pipes, wood, thread, flax);
  mergeStaticMeshes(parent, [...parent.children]);
  const fringe = tassel(parent, pipes.at(-1), thread, flax, random);
  return { pipes, fringe };
}
