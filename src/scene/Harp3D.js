import * as THREE from 'three';
import { buildHarp, setPedalTravel } from './HarpGeometry.js';

// Pitch class to candidate [string degree, pedal position] pairs.
// Prefer natural strings and use enharmonic spellings for held neighbours.
const spelling = [
  [[0,0],[6,1]], [[0,1],[1,-1]], [[1,0]], [[2,-1],[1,1]],
  [[2,0],[3,-1]], [[3,0],[2,1]], [[3,1],[4,-1]], [[4,0]],
  [[5,-1],[4,1]], [[5,0]], [[6,-1],[5,1]], [[6,0],[0,-1]]
];
const natural = [0,2,4,5,7,9,11];
const segments = 24;
const sides = 5;
const tint = new THREE.Color();
const flash = new THREE.Color(0xffc65a);

// All 47 strings share a draw call. Their lengths and anchors are set by
// the actual bridge and action, including the tilt towards the tuning pins.
function stringBank(root, endpoints) {
  const geometry = new THREE.BufferGeometry();
  const vertices = [], colors = [], faces = [];
  const strings = endpoints.map(([base,tip],index) => {
    const degree = index%7;
    const color = new THREE.Color(degree===0 ? 0xf23f35 : degree===3 ? 0x4793f6 : index<12 ? 0xbec7cb : 0xf9deb0);
    const radius = THREE.MathUtils.lerp(2.26,1.04,index/46);
    const first = vertices.length/3;
    for (let j=0;j<=segments;j++) {
      const p = base.clone().lerp(tip,j/segments);
      for (let k=0;k<sides;k++) {
        const a = 2*Math.PI*k/sides;
        vertices.push(p.x+radius*Math.cos(a),p.y,p.z+radius*Math.sin(a));
        colors.push(color.r,color.g,color.b);
        if (j===segments) continue;
        const u = first+j*sides+k, v = first+j*sides+(k+1)%sides;
        faces.push(u,u+sides,v,v,u+sides,v+sides);
      }
    }
    return { index, first, degree, color, age: 0, strength: 0, base, tip };
  });
  geometry.setIndex(faces);
  for (const [key,values] of [['position',vertices],['color',colors]]) {
    geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,3).setUsage(THREE.DynamicDrawUsage));
  }
  root.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({ vertexColors:true })));
  return { strings, rest: geometry.attributes.position.array.slice(), ...geometry.attributes };
}

export class Harp3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'harp';
    this.group.rotation.y = -0.24;
    const body = new THREE.Group();
    body.scale.setScalar(0.001);
    body.position.x = 0.14;
    this.group.add(body);
    const { pedals, endpoints } = buildHarp(body,scene.userData.sceneManager?.isMobilePerformanceMode);
    this.pedals = pedals;
    this.bank = stringBank(body,endpoints);
    this.strings = this.bank.strings;
    this.activeNotes = [];
    this.ringing = new Set();
    const flare = new THREE.RingGeometry(10,14,24);
    this.sparks = Array.from({length:12}, () => {
      const spark = new THREE.Mesh(flare,new THREE.MeshBasicMaterial({
        color:0xffd680, transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending
      }));
      spark.visible = false;
      spark.position.y = 1000;
      body.add(spark);
      return spark;
    });
    scene.add(this.group);
  }

  _placement(pitch) {
    let p = pitch;
    while (p<24) p+=12;
    while (p>103) p-=12;
    let best, cost = Infinity;
    for (const [degree, alteration] of spelling[p%12]) {
      const index = (p-24-natural[degree]-alteration)/12*7+degree;
      const string = this.strings[index];
      if (!string) continue;
      const conflict = this.activeNotes.some(n => n.string.degree===degree && n.alteration!==alteration);
      const weight = (conflict ? 10 : 0) + Math.abs(alteration);
      if (weight<cost) {
        best = {string,alteration};
        cost = weight;
      }
    }
    return best;
  }

  onNoteOn(pitch, velocity=0.8, time=0, track, duration=0.5) {
    const {string,alteration} = this._placement(pitch);
    this.activeNotes.push({pitch,track,end:time+duration,string,alteration});
    this.pedals[string.degree].alteration = alteration;
    string.age = 0;
    string.strength = THREE.MathUtils.clamp(velocity,0.15,1);
    this.ringing.add(string);
    const spark = this.sparks.find(s=>!s.visible) || this.sparks[0];
    spark.position.lerpVectors(string.base,string.tip,0.44);
    spark.visible = true;
    spark.userData.age = 0;
    spark.material.opacity = string.strength;
    spark.scale.setScalar(0.4);
  }

  onNoteOff(pitch,force,track) {
    if (force) return this.reset();
    let index = -1;
    this.activeNotes.forEach((n,i)=>{
      if (n.track===track && n.pitch===pitch && (index<0 || n.end<this.activeNotes[index].end)) index = i;
    });
    if (index<0) return;
    const [note] = this.activeNotes.splice(index,1);
    const degree = note.string.degree;
    const held = this.activeNotes.findLast(n=>n.string.degree===degree);
    // A harp pedal stays in its notch until that letter needs to change.
    if (held) this.pedals[degree].alteration = held.alteration;
  }

  _vibrate(s,energy) {
    const { position, color, rest } = this.bank;
    const phase = (34+s.index*1.3)*s.age;
    tint.copy(s.color).lerp(flash,energy);
    for (let j=0;j<=segments;j++) {
      const u = Math.PI*j/segments;
      const wave = energy*(Math.sin(u)*Math.cos(phase)+0.18*Math.sin(2*u)*Math.sin(2*phase));
      for (let k=0;k<sides;k++) {
        const v = s.first+j*sides+k;
        position.setX(v,rest[v*3]+wave*6.8);
        position.setZ(v,rest[v*3+2]+wave*4.2);
        color.setXYZ(v,tint.r,tint.g,tint.b);
      }
    }
    position.needsUpdate = color.needsUpdate = true;
  }

  update(dt) {
    for (const pedal of this.pedals) {
      if (pedal.travel===pedal.alteration) continue;
      const delta = THREE.MathUtils.clamp(pedal.alteration-pedal.travel,-dt*7.5,dt*7.5);
      setPedalTravel(pedal,pedal.travel+delta);
    }
    for (const s of this.ringing) {
      s.age += dt;
      const energy = s.strength*Math.exp(-s.age*(3.5+0.13*s.index));
      if (energy<0.008) this.ringing.delete(s);
      this._vibrate(s,energy<0.008 ? 0 : energy);
    }
    for (const spark of this.sparks) {
      if (!spark.visible) continue;
      const t = (spark.userData.age+=dt)/0.32;
      spark.visible = t<1;
      spark.scale.setScalar(0.4+2.3*t);
      spark.material.opacity = Math.max(0,1-t)**2;
    }
  }

  reset() {
    for (const s of this.ringing) this._vibrate(s,0);
    this.ringing.clear();
    this.activeNotes.length = 0;
    for (const p of this.pedals) {
      p.alteration = 0;
      setPedalTravel(p,0);
    }
    for (const spark of this.sparks) spark.visible = false;
  }
}
