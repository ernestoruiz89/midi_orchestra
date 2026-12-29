import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { polished } from './PolishedMetal.js';

export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
export const satin = (color, roughness = 0.46) => new THREE.MeshStandardMaterial({ color, roughness });
export const tau = Math.PI * 2;
export const sharp = pitch => [1, 3, 6, 8, 10].includes(pitch % 12);
export const fold = (pitch, lo, hi) => {
  while (pitch < lo) pitch += 12;
  while (pitch > hi) pitch -= 12;
  return pitch;
};

// Model-space grain stays attached to the wood as the model moves.
// Use metres throughout, including the fittings on the smallest instruments.
export function timber(color, axis = 'y') {
  const mat = satin(color, 0.31);
  mat.customProgramCacheKey = () => 'timber-' + axis;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vTimber;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvTimber = position;');
    shader.fragmentShader = 'varying vec3 vTimber;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      vec3 p = vTimber.${axis === 'x' ? 'yxz' : axis === 'z' ? 'xzy' : 'xyz'};
      float fibre = 220. * (p.x+0.81*p.z) + 1.3*sin(p.y*7. + p.x*19.) + 0.6*sin(p.y*19. + p.x*37.);
      float curl = sin(p.y*54. + sin(fibre*0.04) + p.x*8.);
      float grain = sin(fibre) * 0.081 + 0.038*sin(fibre*3.7);
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float strip = 1. - smoothstep(0.015,0.18,abs(r.y-0.56));
      float edge = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight = diffuseColor.rgb * (0.62 + 0.32*r.y + 0.062*curl + grain*(1.-smoothstep(1.,5.,fwidth(fibre)))) +
        outgoingLight*0.18 + vec3(1.,0.83,0.61)*(strip*0.078+edge*0.15);
      #include <opaque_fragment>`);
  };
  return mat;
}

export class AnimatedSolo {
  constructor(scene, kind, height = 0) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = kind;
    this.group.position.y = height;
    scene.add(this.group);
    this.root = this.node(this.group);
    this.fixed = this.node(this.root);
    this.gold = polished(0xffba4b);
    this.steel = polished(0xd8e6ef);
    this.ebony = timber(0x17131a);
    this.dark = satin(0x0b0b10);
    this.ivory = satin(0xffe9c1, 0.31);
    this.wood = timber(0x8e3916);
    this.keys = [];
    this.notes = [];
    this.time = 0;
  }

  node(parent = this.root, x = 0, y = 0, z = 0) {
    const node = new THREE.Group();
    node.position.set(x,y,z);
    parent.add(node);
    return node;
  }

  mesh(geo, mat, x, y, z, parent = this.fixed) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  box(mat, x, y, z, w, h, d, r = 0, parent) {
    return this.mesh(r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d), mat,x,y,z,parent);
  }

  oval(mat, x, y, z, rx, ry, rz, parent) {
    return this.mesh(new THREE.SphereGeometry(1,24,14).scale(rx,ry,rz),mat,x,y,z,parent);
  }

  rod(mat, a, b, radius, endRadius = radius, parent, segments = 12) {
    const dir = b.clone().sub(a);
    const at = a.clone().lerp(b,0.5);
    const mesh = this.mesh(new THREE.CylinderGeometry(endRadius,radius,dir.length(),segments),
      mat,at.x,at.y,at.z,parent);
    mesh.quaternion.setFromUnitVectors(vec(0,1,0),dir.normalize());
    return mesh;
  }

  ring(mat, x, y, z, radius, tube, parent) {
    return this.mesh(new THREE.TorusGeometry(radius,tube,8,48),mat,x,y,z,parent);
  }

  lathe(mat, x, y, z, profile, parent, segments = 40) {
    const points = profile.map(([h,r]) => new THREE.Vector2(r,h));
    return this.mesh(new THREE.LatheGeometry(points,segments),mat,x,y,z,parent);
  }

  curve(mat, points, radius, parent) {
    const path = new THREE.CatmullRomCurve3(points.map(p => vec(...p)));
    return this.mesh(new THREE.TubeGeometry(path,points.length*5,radius,8),mat,0,0,0,parent);
  }

  batch(node = this.fixed) {
    mergeStaticMeshes(node,[...node.children]);
  }

  finish() {
    this.batch();
    this.reset();
  }

  // A key, tine or string may be shared by several notes or tracks. Leave it
  // engaged until its last note ends, including repeated notes under sustain.
  onNoteOn(pitch, velocity = 0.8, time = 0, track, duration = 0.5) {
    const key = this.select(pitch);
    const note = { pitch, velocity, time, track, end: time + duration, key };
    this.notes.push(note);
    key.note = note;
    key.age = 0;
    key.attackPending = true;
    key.velocity = velocity;
    this.attack?.(note);
  }

  onNoteOff(pitch, force, track) {
    if (force) return this.reset();
    let index = -1;
    this.notes.forEach((n,i) => {
      if (n.pitch === pitch && n.track === track && (index < 0 || n.end < this.notes[index].end)) index = i;
    });
    if (index < 0) return;
    const [note] = this.notes.splice(index,1);
    const key = note.key;
    key.note = this.notes.findLast(n => n.key === key) ?? null;
    if (key.note) key.velocity = key.note.velocity;
  }

  reset() {
    this.notes = [];
    for (const k of this.keys) {
      k.note = null;
      k.age = Infinity;
      k.attackPending = false;
      k.level = k.velocity = 0;
    }
    this.resetMotion?.();
    this.update(0);
  }

  update(dt) {
    this.time += dt;
    let strength = 0;
    for (const k of this.keys) {
      k.age += k.attackPending ? Math.min(0.04,dt) : dt;
      if (dt) k.attackPending = false;
      const active = k.note || k.age < 0.066;
      k.level = THREE.MathUtils.damp(k.level,active ? k.velocity : 0,active ? 66 : 17,dt);
      if (k.level < 0.001) k.level = 0;
      strength = Math.max(strength,k.level);
      this.animateKey(k);
    }
    this.animate?.(dt,strength);
  }
}
