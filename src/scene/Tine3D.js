import * as THREE from 'three';
import { AnimatedSolo, fold, vec, timber, satin, tau } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

const amber = new THREE.Color(0xffad2e);
const diatonic = [60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,86,88];

export class Tine3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind,1.24);
    this.boxed = kind === 'musicBox';
    this.turn = 0;
    if (this.boxed) this.musicBox();
    else this.kalimba();
    this.finish();
  }

  tine(x,y,z,length,w) {
    const pivot = this.node(this.root,x,y,z);
    const metal = polished(0xd4e5f4);
    this.box(metal,0,-length/2,0,w,length,0.009,0.004,pivot);
    this.oval(metal,0,-length,0,w/2,0.013,0.005,pivot);
    this.batch(pivot);
    this.keys.push({pivot,metal,base:metal.color.clone()});
  }

  kalimba() {
    const face = timber(0xc36b28);
    const mahogany = timber(0x60220d);
    this.box(mahogany,0,0,-0.045,0.91,1.12,0.245,0.085).castShadow = true;
    this.box(face,0,0,0.074,0.90,1.11,0.059,0.039);
    this.rod(this.dark,vec(0,-0.19,0.101),vec(0,-0.19,0.106),0.146,0.146,undefined,64);
    for (const r of [0.146,0.157,0.188,0.194]) this.ring(r<0.157?this.ebony:this.gold,0,-0.19,0.107,r,0.0045);
    for (let i=0;i<36;i++) {
      const a = i*tau/36;
      this.box(i%3===0?this.ivory:this.ebony,0.172*Math.sin(a),-0.19+0.172*Math.cos(a),0.107,
        0.012,0.012,0.004).rotation.z = Math.PI/4-a;
    }
    for (const side of [-1,1]) {
      this.curve(this.ebony,[[0.38*side,-0.41,0.105],[0.26*side,-0.312,0.105],[0.19*side,-0.41,0.105],[0.065*side,-0.45,0.105]],0.005);
      for(let j=0;j<4;j++) this.oval(this.gold,side*(0.24+j*0.036),-0.35-j*j*0.009,0.106,0.01,0.029,0.003).rotation.z=side*0.7;
    }
    for (const y of [0.293,0.478]) {
      this.box(mahogany,0,y,0.13,0.82,0.038,0.054,0.009);
      this.rod(this.gold,vec(-0.408,y,0.159),vec(0.408,y,0.159),0.009);
    }
    this.box(this.steel,0,0.382,0.187,0.83,0.046,0.032,0.008);
    for (let i=0;i<17;i++) {
      const slot = i%2===0? i/2 : -(i+1)/2;
      const x=0.046*slot;
      this.tine(x,0.293,0.173,0.342-i*0.0124,0.033);
      this.box(this.steel,x,0.401,0.173,0.033,0.22,0.009,0.004);
      if (i%4===0) this.box(this.wood,x,0.255,0.18,0.032,0.04,0.004,0.001);
    }
    for (const x of [-0.388,-0.189,0,0.189,0.388]) this.oval(this.gold,x,0.382,0.208,0.015,0.015,0.007);
  }

  gear(x,y,z,r,count) {
    const wheel = this.node(this.root,x,y,z);
    this.rod(this.gold,vec(0,-0.009,0),vec(0,0.009,0),r,r,wheel,40);
    this.ring(this.ebony,0,0.01,0,r*0.75,0.003,wheel).rotation.x=Math.PI/2;
    this.rod(this.steel,vec(0,-0.02,0),vec(0,0.02,0),r*0.24,r*0.24,wheel);
    for(let i=0;i<count;i++){
      const a = i*tau/count;
      this.box(this.gold,r*Math.sin(a),0,r*Math.cos(a),0.015,0.017,0.021,0,wheel).rotation.y=a;
    }
    this.batch(wheel);
    return wheel;
  }

  musicBox() {
    const rose = timber(0x702016,'x'), velvet = satin(0x390f22);
    this.box(rose,0,-0.241,0,1.25,0.298,0.805,0.045).castShadow = true;
    this.box(this.gold,0,-0.343,0,1.255,0.01,0.806,0.004);
    this.box(this.gold,0,-0.098,0,1.26,0.016,0.813,0.007);
    this.box(velvet,0,-0.09,0,1.19,0.02,0.749,0.005);
    this.box(this.gold,0,-0.14,0.41,0.145,0.124,0.026,0.012);
    this.oval(this.dark,0,-0.139,0.424,0.015,0.025,0.004);
    for (const s of [-1,1]) {
      for (const z of [-0.31,0.31]) this.oval(this.gold,s*0.51,-0.397,z,0.055,0.045,0.055);
      this.rod(this.gold,vec(s*0.53,-0.085,0.08),vec(s*0.53,0.31,-0.418),0.009);
      this.rod(this.gold,vec(0.52*s,-0.07,-0.37),vec(0.32*s,-0.07,-0.37),0.023);
    }
    const lid = this.node(this.root,0,-0.081,-0.37);
    lid.rotation.x=-0.29;
    this.box(rose,0,0.403,0,1.25,0.806,0.106,0.04,lid);
    this.box(this.gold,0,0.403,0.058,1.135,0.692,0.014,0.007,lid);
    this.box(velvet,0,0.403,0.067,1.106,0.662,0.012,0.006,lid);
    for (let i=0;i<16;i++) {
      const a=i*tau/16;
      this.ring(i%2 ? this.gold : this.ivory,0.111*Math.sin(a),0.425+0.111*Math.cos(a),0.078,
        0.077,0.0026,lid).scale.set(0.41,1.57,1);
      lid.children.at(-1).rotation.z=-a;
    }
    this.oval(this.gold,0,0.425,0.079,0.026,0.026,0.01,lid);
    for(const s of [-1,1]) for(const h of [0.188,0.427,0.643]){
      this.box(this.gold,0.426*s,h,0.078,0.04,0.04,0.005,0,lid).rotation.z=0.785;
      this.ring(this.gold,0.426*s,h,0.078,0.042,0.002,lid);
    }
    this.batch(lid);
    const axle = this.node(this.root,-0.083,0.063,-0.081);
    this.axle = axle;
    this.rod(this.gold,vec(-0.374,0,0),vec(0.374,0,0),0.129,0.129,axle,60);
    for(const s of [-1,1]) {
      this.rod(this.steel,vec(s*0.373,0,0),vec(s*0.393,0,0),0.133,0.133,axle,48);
      this.box(this.gold,s*0.416-0.083,-0.002,-0.082,0.042,0.179,0.123,0.017);
    }
    this.rod(this.steel,vec(-0.54,0.063,-0.081),vec(0.54,0.063,-0.081),0.022);
    this.box(this.gold,-0.083,-0.021,0.311,0.776,0.089,0.074,0.005);
    for (let i=0;i<30;i++) {
      const x = (i-14.5)*0.0248;
      this.tine(x-0.083,0.024,0.3,0.256-i*0.0006,0.018);
      this.keys[i].pivot.rotation.x=Math.PI/2;
      for (let j=0;j<6;j++) {
        const a=tau*(j/6 + ((i*19+j*i*7)%23)/138);
        this.rod(this.steel,vec(x,0.124*Math.cos(a),0.124*Math.sin(a)),vec(x,0.143*Math.cos(a),0.143*Math.sin(a)),0.004,0.004,axle,6);
      }
    }
    this.batch(axle);
    this.largeGear=this.gear(0.438,-0.046,0.122,0.102,28);
    this.smallGear=this.gear(0.477,-0.046,0.276,0.052,14);
    this.crank=this.node(this.root,0.65,-0.23,0);
    this.rod(this.gold,vec(-0.05,0,0),vec(0.086,0,0),0.014,0.014,this.crank);
    for (const z of [-0.048,0.048]) this.ring(this.gold,0.089,0,z,0.045,0.008,this.crank).rotation.y=Math.PI/2;
  }

  select(pitch) {
    const p = fold(pitch,this.boxed?55:60,this.boxed?84:88);
    return this.keys[this.boxed?p-55:diatonic.findIndex(value => value >= p)];
  }

  animateKey(k) {
    const amp = k.level*0.032 + k.velocity*Math.exp(-4*k.age)*0.16;
    k.pivot.rotation.x = (this.boxed?Math.PI/2:0) + (amp ? amp*Math.sin(k.age*83) : 0);
    k.metal.color.copy(k.base).lerp(amber,Math.min(1,k.level+amp*3));
  }

  animate(dt,strength) {
    if (this.boxed) {
      this.turn += dt*strength*2.7;
      this.axle.rotation.x = this.turn;
      this.crank.rotation.x = -this.turn*0.53;
      this.largeGear.rotation.y = this.turn;
      this.smallGear.rotation.y = -this.turn*2;
    } else {
      this.root.rotation.set(-0.26+strength*0.05,-0.21+Math.sin(this.time)*0.05,-0.098);
      this.root.position.y = 0.014*Math.sin(this.time*1.4);
    }
  }
}
