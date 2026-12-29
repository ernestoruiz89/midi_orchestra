import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { polished } from './PolishedMetal.js';
import { VibraphonePerformance } from './VibraphonePerformance.js';

const TOP = 0.935, HEAD = 0.021, SPINDLE = 0.823;
const up = new THREE.Vector3(0, 1, 0);
const satin = (color, metalness = 0.26, roughness = 0.42) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const add = (parent, geometry, material, x, y, z) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};
function box(parent, material, x, y, z, w, h, d, bevel = 0) {
  const g = bevel ? new RoundedBoxGeometry(w, h, d, 2, bevel) : new THREE.BoxGeometry(w, h, d);
  return add(parent, g, material, x, y, z);
}
function rod(parent, material, a, b, r, sides = 12) {
  const delta = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const mesh = add(parent, new THREE.CylinderGeometry(r, r, delta.length(), sides), material,
    (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
  return mesh;
}
function ring(parent, material, x, y, z, radius, thickness) {
  const rim = add(parent, new THREE.TorusGeometry(radius, thickness, 6, 32), material, x, y, z);
  rim.rotation.x = Math.PI / 2;
  return rim;
}
function group(parent, name, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Graduated bars share a level striking plane. Accidentals sit over the
// spaces between naturals. The gap is left open across B/C and E/F.
function keyboard() {
  const natural = [0, 2, 4, 5, 7, 9, 11];
  const bars = new Map();
  let edge = -0.704, index = 0;
  for (let pitch = 53; pitch <= 89; pitch++) {
    const front = natural.includes(pitch % 12);
    const step = 0.074 - 0.020 * index / 21;
    const x = front ? edge + step / 2 : edge;
    const length = 0.366 - 0.172 * (x + 0.704) / 1.408;
    const row = front ? 1 : -1;
    bars.set(pitch, { x, z: row * (length / 2 + 0.007), row, pitch, length, width: step - 0.005 });
    if (front) { edge += step; index++; }
  }
  return bars;
}

// One small engraving atlas keeps every note in the same draw call.
function stamps() {
  if (typeof document === 'undefined') return null;
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 512;
  const ctx = atlas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.font = 'bold 23px sans-serif';
  ctx.textAlign = 'center';
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  for (let i = 0; i < 37; i++) {
    const n = 53 + i;
    ctx.fillText(names[n % 12] + (Math.floor(n / 12) - 1), 32 + i % 8 * 64, 488 - 64 * Math.floor(i / 8));
  }
  const map = new THREE.CanvasTexture(atlas);
  map.anisotropy = 4;
  return map;
}

// Long soft-box reflections and fine lengthwise brushing. The head positions
// are local, so contact shadows stay attached even on devices without PCF.
function aluminum(heads) {
  const mat = satin(0xe1ecf4, 0.73, 0.31);
  mat.engraving = stamps();
  mat.onBeforeCompile = shader => {
    shader.uniforms.mallets = { value: heads };
    shader.uniforms.stamps = { value: mat.engraving };
    shader.vertexShader = 'varying vec3 deck, stamp;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      deck = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      stamp = vec3(position.x, position.z, float(gl_InstanceID));
      #include <project_vertex>
    `);
    shader.fragmentShader = 'varying vec3 deck, stamp; uniform vec3 mallets[4]; uniform sampler2D stamps;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float key = ray.x + ray.z * 0.24;
        float strips = pow(0.5 + 0.5*cos(key * 12.0 + 0.85), 6.0);
        float soft = 0.235 + 0.145 * ray.y + 0.62 * strips + 0.12*cos(key*17.0);
        float brushing = fract(sin(dot(floor(deck.xz*vec2(3200., 18.)), vec2(23.41, 12.21))) * 113.23);
        vec3 alloy = vec3(0.67,0.78,0.88) * (soft + (brushing-0.5)*0.045);
        float shadow = 1.0;
        for(int i = 0; i < 4; i++) {
          vec3 d = mallets[i] - deck;
          float h = clamp(d.y, 0.02, 0.25);
          shadow *= 1.0 - 0.016 / h * exp(-dot(d.xz,d.xz)/(0.0005+h*h*0.13));
        }
        vec2 glyph = vec2(stamp.x, sign(deck.z)*0.115-stamp.y) * 36.0;
        float note = floor(stamp.z + 0.5);
        vec2 cell = vec2(mod(note,8.0),floor(note/8.0));
        float ink = texture2D(stamps,(cell+0.5+clamp(glyph,-0.49,0.49))/8.0).a;
        float grain = smoothstep(0.933, 0.935, deck.y) * ink;
        outgoingLight = (outgoingLight*0.29 + alloy*diffuseColor.rgb) * shadow * (1.0 - 0.62 * grain);
        #include <opaque_fragment>
      `);
  };
  return mat;
}

function buildBars(parent, bars, heads) {
  const outline = new THREE.Shape();
  outline.moveTo(-0.1335, 0.007);
  outline.lineTo(-0.1335, -0.007);
  outline.lineTo(-0.08, -0.007);
  outline.quadraticCurveTo(0, 0.007, 0.08, -0.007);
  outline.lineTo(0.1335, -0.007);
  outline.lineTo(0.1335, 0.007);
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: 0.057, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 3, curveSegments: 12
  }).translate(0, 0, -0.0285).rotateY(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geometry, aluminum(heads), bars.size);
  mesh.name = 'aluminum-bars';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(mesh);
  return mesh;
}

function resonators(frame, bars, m) {
  const rotors = [];
  const bore = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true);
  const dark = satin(0x261608);
  dark.side = THREE.BackSide;
  const tube = bore.clone();
  const colors = [];
  for (let i = 0; i < tube.attributes.position.count; i++) {
    const k = tube.attributes.position.getY(i) > 0 ? 0.34 : 1;
    colors.push(k, k, k);
  }
  tube.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const anodized = polished(0xe7a953);
  anodized.vertexColors = true;
  for (const side of [-1, 1]) {
    const z = 0.121 * side;
    const shaft = group(frame.parent, side > 0 ? 'natural-fans' : 'accidental-fans', 0, SPINDLE, z);
    rod(shaft, m.steel, [-0.763, 0, 0], [0.775, 0, 0], 0.0031);
    for (const bar of bars.values()) {
      if (bar.row !== side) continue;
      const { x, pitch, width } = bar;
      const r = width * 0.476;
      const height = 0.49 * Math.pow(2, (53 - pitch) / 12) + 0.022;
      const top = SPINDLE + 0.008, base = top - height;
      add(frame, tube, anodized, x, top - height / 2, z).scale.set(r, height, r);
      add(frame, bore, dark, x, top - height / 2, z).scale.set(r - 0.0016, height, r - 0.0016);
      ring(frame, m.gold, x, top, z, r - 0.0008, 0.0016);
      ring(frame, m.gold, x, base + 0.006, z, r, 0.0011);
      add(frame, new THREE.CylinderGeometry(r, r * 0.94, 0.006, 32), m.gold, x, base, z);
      add(frame, new THREE.CylinderGeometry(r * 0.84, r * 0.84, 0.001, 24), m.graphite, x, base - 0.0031, z);
      add(shaft, new THREE.CylinderGeometry(r - 0.003, r - 0.003, 0.002, 24), m.gold, x, 0, 0);
      rod(shaft, m.graphite, [x - 0.005, 0, 0], [x + 0.005, 0, 0], 0.0045);
    }
    mergeStaticMeshes(shaft, [...shaft.children]);
    rotors.push(shaft);
    rod(frame, m.graphite, [-0.733, SPINDLE - 0.032, z - side * 0.029],
      [0.733, SPINDLE - 0.032, z - side * 0.029], 0.007);
  }
  return rotors;
}

function rails(frame, bars, m) {
  for (const side of [-1, 1]) {
    const outer = (x, ratio) => side * (0.007 + (0.28 - 0.12216 * x) * ratio);
    for (const ratio of [0.224, 0.776]) {
      // Nylon cord at the two vibration nodes runs above the support rails.
      const z = outer(0, ratio), slope = Math.atan(0.12216 * ratio * side);
      const rail = box(frame, m.blue, 0, 0.883, z, 1.47, 0.058, 0.016, 0.003);
      rail.rotation.y = slope;
      for (const y of [0.863, 0.902]) {
        box(frame, m.gold, 0, y, z, 1.47, 0.0016, 0.0166).rotation.y = slope;
      }
      rod(frame, m.cord, [-0.737, 0.926, outer(-0.737, ratio)], [0.737, 0.926, outer(0.737, ratio)], 0.0015, 8);
      for (const bar of bars.values()) {
        if (bar.row !== side) continue;
        const x = bar.x - bar.width / 2 - 0.0025;
        rod(frame, m.steel, [x, 0.911, outer(x, ratio)], [x, 0.93, outer(x, ratio)], 0.0017, 8);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = 0.739 * side, d = side < 0 ? 0.79 : 0.445;
    box(frame, m.blue, x, 0.865, 0, 0.052, 0.121, d, 0.009).castShadow = true;
    box(frame, m.gold, x, 0.915, 0, 0.053, 0.002, d + 0.001, 0.0008);
    box(frame, m.graphite, x, 0.809, 0, 0.053, 0.013, d - 0.005, 0.003);
    for (const z of [0.055, 0.121, d / 2 - 0.024]) {
      for (const sign of [-1, 1]) {
        rod(frame, m.steel, [x, 0.925, sign * z], [x, 0.927, sign * z], 0.005);
        rod(frame, m.rubber, [x, 0.927, sign * z], [x, 0.9273, sign * z], 0.0024, 6);
      }
    }
    for (const z of [-0.121, 0.121]) {
      rod(frame, m.steel, [x, SPINDLE, z], [side * 0.77, SPINDLE, z], 0.013, 24);
    }
  }
  // Drive unit under the treble end, with a speed dial and vent slots.
  box(frame, m.graphite, 0.727, 0.762, 0.046, 0.102, 0.084, 0.293, 0.012);
  for (let i = 0; i < 9; i++) box(frame, m.rubber, 0.778, 0.761, i * 0.012 - 0.065, 0.002, 0.047, 0.006);
  rod(frame, m.steel, [0.727, 0.761, 0.191], [0.727, 0.761, 0.21], 0.023, 28);
  rod(frame, m.rubber, [0.727, 0.761, 0.21], [0.727, 0.761, 0.213], 0.02, 28);
  box(frame, m.ivory, 0.727, 0.773, 0.214, 0.002, 0.012, 0.001);
}

function chassis(frame, m) {
  for (const side of [-1, 1]) {
    const x = side * 0.695, span = side < 0 ? 0.31 : 0.224;
    box(frame, m.blue, x, 0.123, 0, 0.069, 0.052, 2 * span + 0.1, 0.012).castShadow = true;
    box(frame, m.blue, x, 0.789, 0, 0.087, 0.052, 1.72 * span, 0.007);
    box(frame, m.steel, x, 0.662, 0, 0.055, 0.25, 0.077, 0.006);
    box(frame, m.blue, x, 0.367, 0, 0.074, 0.475, 0.1, 0.009).castShadow = true;
    for (const y of [0.158, 0.591]) {
      box(frame, m.graphite, x, y, 0, 0.084, 0.036, 0.109, 0.006);
      box(frame, m.gold, x, y, 0, 0.085, 0.0028, 0.11);
    }
    rod(frame, m.steel, [x, 0.565, 0], [x + side * 0.06, 0.565, 0], 0.01);
    rod(frame, m.rubber, [x + side * 0.058, 0.565, 0], [x + side * 0.076, 0.565, 0], 0.028, 12);
    for (const sign of [-1, 1]) {
      const z = sign * span;
      rod(frame, m.steel, [x, 0.68, 0], [x, 0.78, z * 0.71], 0.013);
      rod(frame, m.steel, [x, 0.078, z], [x, 0.103, z], 0.022, 20);
      const wheel = add(frame, new THREE.TorusGeometry(0.027, 0.012, 10, 28), m.rubber, x, 0.039, z);
      wheel.rotation.y = Math.PI / 2;
      wheel.castShadow = true;
      rod(frame, m.steel, [x - 0.011, 0.039, z], [x + 0.011, 0.039, z], 0.021, 24);
      for (const f of [-1, 1]) {
        box(frame, m.graphite, x + 0.016 * f, 0.06, z, 0.007, 0.059, 0.025, 0.003);
        rod(frame, m.steel, [x + f * 0.019, 0.039, z], [x + f * 0.023, 0.039, z], 0.008, 6);
      }
      box(frame, m.rubber, x, 0.081, z + sign * 0.033, 0.027, 0.006, 0.033, 0.002);
    }
    rod(frame, m.steel, [x, 0.17, 0], [side * 0.228, 0.774, 0], 0.012);
    rod(frame, m.graphite, [x, 0.17, 0], [side * 0.46, 0.473, 0], 0.016);
  }
  box(frame, m.blue, 0, 0.118, 0, 1.39, 0.049, 0.049, 0.005);
  box(frame, m.graphite, 0, 0.776, 0, 1.398, 0.026, 0.035, 0.005);
}

function damper(parent, frame, m) {
  const pedal = group(parent, 'pedal', 0, 0.065, -0.05);
  box(pedal, m.steel, 0, 0, 0.188, 0.091, 0.018, 0.413, 0.008);
  box(pedal, m.rubber, 0, 0.01, 0.278, 0.079, 0.006, 0.218, 0.003);
  for (let i = 0; i < 14; i++) box(pedal, m.graphite, 0, 0.014, 0.186 + i * 0.014, 0.07, 0.003, 0.004);
  rod(frame, m.steel, [-0.057, 0.065, -0.05], [0.057, 0.065, -0.05], 0.011);
  const lift = group(parent, 'damper-rail');
  box(lift, m.graphite, 0, 0.892, 0, 1.413, 0.027, 0.044, 0.005);
  box(lift, m.ivory, 0, 0.912, 0, 1.403, 0.013, 0.048);
  for (const side of [-1, 1]) {
    const x = side * 0.051;
    box(frame, m.graphite, x, 0.09, -0.024, 0.01, 0.074, 0.075, 0.004);
    rod(lift, m.steel, [x, 0.074, 0.05], [x, 0.889, 0.05], 0.005);
    rod(lift, m.steel, [x, 0.889, 0.05], [x, 0.889, 0.01], 0.007);
    rod(lift, m.blue, [x, 0.38, 0.05], [x, 0.431, 0.05], 0.011);
  }
  rod(lift, m.steel, [-0.055, 0.074, 0.05], [0.055, 0.074, 0.05], 0.006);
  for (const g of [pedal, lift]) mergeStaticMeshes(g, [...g.children]);
  return { pedal, lift };
}

// Wound heads with overlapping diagonal wraps, rather than a smooth ball.
function yarn() {
  const mat = satin(0x128c95, 0, 0.92);
  mat.emissive.setHex(0x02343a);
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 wool;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      wool = position;
    `);
    shader.fragmentShader = 'varying vec3 wool;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 p = normalize(wool);
      float a = atan(p.z,p.x);
      float v = asin(clamp(p.y,-1.0,1.0));
      float fiber = sin(a*28.0 + v*54.0 + sin(a*9.0)*2.0);
      float winding = 0.35 + 0.65*pow(abs(cos(3.0*a - v*5.0)),4.0);
      float fade = 1.0 - smoothstep(0.025,0.115,length(fwidth(p)));
      outgoingLight *= 0.88 + fade*(fiber*0.18+winding*0.31);
      outgoingLight += vec3(0.024,0.17,0.18)*pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.0);
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function mallet(parent, m, number) {
  const stick = group(parent, 'mallet-' + number);
  const ball = add(stick, new THREE.SphereGeometry(HEAD, 32, 22), m.yarn, 0, 0, 0);
  ball.castShadow = true;
  const shaft = add(stick, new THREE.CylinderGeometry(0.005, 0.0039, 0.395, 16), m.cane, 0, 0.209, 0);
  shaft.castShadow = true;
  rod(stick, m.blue, [0, 0.018, 0], [0, 0.037, 0], 0.0052);
  for (const y of [0.021, 0.033, 0.036, 0.295, 0.299, 0.404]) ring(stick, m.gold, 0, y, 0, 0.0051, 0.0007);
  rod(stick, m.grip, [0, 0.3, 0], [0, 0.402, 0], 0.0057);
  for (let i = 0; i < 18; i++) ring(stick, m.blue, 0, 0.303 + i * 0.0056, 0, 0.0055, 0.00035);
  add(stick, new THREE.SphereGeometry(0.005, 12, 8), m.cane, 0, 0.406, 0);
  mergeStaticMeshes(stick, [...stick.children]);
  return stick;
}

export class Vibraphone3D {
  constructor(scene) {
    this.group = group(scene, 'vibraphone');
    const frame = group(this.group, 'frame');
    const m = {
      blue: satin(0x223654, 0.42, 0.3), graphite: satin(0x40434a, 0.55),
      rubber: satin(0x11131a, 0, 0.87), steel: polished(0xdbe6ef), gold: polished(0xffcd76),
      cord: satin(0xa52b22), ivory: satin(0xefe7c9), cane: satin(0xffc67e, 0.06),
      grip: satin(0x102739, 0.1, 0.74), yarn: yarn()
    };
    this.bars = keyboard();
    this.heads = Array.from({ length: 4 }, () => new THREE.Vector3());
    this.mallets = this.heads.map((_, i) => mallet(this.group, m, i + 1));
    this.barMesh = buildBars(this.group, this.bars, this.heads);
    rails(frame, this.bars, m);
    this.rotors = resonators(frame, this.bars, m);
    chassis(frame, m);
    this.damper = damper(this.group, frame, m);
    mergeStaticMeshes(frame, [...frame.children]);
    this.matrix = new THREE.Object3D();
    this.tint = new THREE.Color();
    this.direction = new THREE.Vector3();
    this.setScore([]);
  }

  setScore(events) {
    this.score = new VibraphonePerformance(events, this.bars);
    this.reset();
  }

  reset() {
    this.pedalTravel = 0;
    this.previousTime = -Infinity;
    this.renderAt(-1);
    this.playing = false;
  }

  update(delta, transport) {
    if (!transport?.isPlaying) {
      if (this.playing) this.reset();
      return;
    }
    this.playing = true;
    const time = transport.currentTime;
    this.pedalTravel = THREE.MathUtils.damp(this.pedalTravel, +this.score.pedalAt(time), 38, delta);
    this.renderAt(this.score.contactTime(time, this.previousTime));
    this.previousTime = time;
  }

  renderAt(time) {
    this.score.poseAt(time, this.heads);
    for (const head of this.heads) head.y += TOP + HEAD;
    for (let i = 0; i < 4; i++) {
      const head = this.heads[i], mate = this.heads[i ^ 1];
      const stick = this.mallets[i];
      stick.position.copy(head);
      // The handles converge toward a left and a right grip. Pitching around
      // each grip lifts the head while keeping the rattan shaft rigid.
      const dx = THREE.MathUtils.clamp((mate.x - head.x) * 0.51, -0.25, 0.25);
      const dy = 1.047 + (i % 2 ? 0.012 : -0.012) - head.y;
      const dz = Math.sqrt(0.33 ** 2 - dx * dx - dy * dy);
      this.direction.set(dx, dy, dz).normalize();
      stick.quaternion.setFromUnitVectors(up, this.direction);
    }

    const o = this.matrix;
    for (const [pitch, bar] of this.bars) {
      const energy = this.score.energy(pitch, time);
      const wave = energy * Math.sin((time * 72 + pitch) * 1.17);
      o.position.set(bar.x, TOP - 0.0085 + wave * 0.00085, bar.z);
      o.rotation.x = wave * 0.009;
      o.scale.set(bar.width / 0.06, 1, bar.length / 0.27);
      o.updateMatrix();
      const index = pitch - 53;
      this.barMesh.setMatrixAt(index, o.matrix);
      this.tint.setRGB(1 + energy * 2.4, 1 + energy * 0.96, 1 - energy * 0.49);
      this.barMesh.setColorAt(index, this.tint);
    }
    this.barMesh.instanceColor.needsUpdate = this.barMesh.instanceMatrix.needsUpdate = true;
    this.damper.pedal.rotation.x = -0.09 + this.pedalTravel * 0.19;
    this.damper.lift.position.y = -0.019 * this.pedalTravel;
    // Two openings per revolution, driven from one motor.
    for (const rotor of this.rotors) rotor.rotation.x = 0.52 + Math.max(0, time) * Math.PI * 4.2;
  }
}
