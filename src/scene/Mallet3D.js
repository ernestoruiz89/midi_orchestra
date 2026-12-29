import * as THREE from 'three';
import { AnimatedSolo, vec, satin, sharp, fold, timber, tau } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

const up = vec(0,1,0);
const hot = new THREE.Color(0xffb328);
const steelHeight = r => 0.925 + 0.227*(r/0.48)**2;

export class Mallet3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind);
    this.pan = kind === 'steelDrums';
    this.large = kind === 'marimba';
    this.low = this.pan ? 60 : this.large ? 36 : 67;
    this.head = this.pan ? 0.026 : this.large ? 0.024 : 0.014;
    this.bars = [];
    if (this.pan) this.buildPan();
    else this.buildBars();
    this.mallets = Array.from({length:this.large ? 4 : 2},(_,i)=>this.mallet(i));
    this.finish();
  }

  buildBars() {
    const large = this.large, count = large ? 61 : 32;
    const steps = large ? 36 : 19;
    const span = large ? 2.56 : 1.22, w = span/steps;
    const top = large ? 0.99 : 0.91;
    const rail = timber(large ? 0x55201b : 0x143352,'x');
    const tube = polished(0xd49046);
    let slot = 0;
    for (let i=0;i<count;i++) {
      const pitch = this.low+i, black = sharp(pitch);
      const x = -span/2 + w*(slot+(black ? 0 : 0.5));
      if (!black) slot++;
      const t = (x+span/2)/span;
      const len = large ? 0.535-0.326*t : 0.245-0.119*t;
      const z = (black ? -1 : 1)*(len/2+0.009);
      const y = top + (black ? 0.028 : 0);
      const mat = large ? timber(black ? 0x823321 : 0xa74923,'z') : polished(black ? 0x99b7d6 : 0xeaf5ff);
      const bar = this.box(mat,x,y-0.013,z,w-0.005,0.026,len,0.004,this.root);
      bar.castShadow = true;
      this.keys.push({bar,x,y,z,base:mat.color.clone()});
      for (const dir of [-1,1]) {
        const pin = z+dir*len*0.285;
        this.oval(large ? this.ebony : this.gold,x,y,pin,0.005,0.0028,0.005);
      }
      if (large) {
        const bottom = top - 0.14 - 0.675*Math.pow(2,-i/19);
        const r = 0.032-0.012*t;
        this.lathe(tube,x,0,z,[[bottom,0],[bottom,r],[y-0.059,r],[y-0.058,r-0.003],[y-0.11,r-0.003]],undefined,20);
        for (const h of [bottom+0.009,y-0.074]) this.ring(this.gold,x,h,z,r,0.002).rotation.x = Math.PI/2;
      }
    }
    for (const side of [-1,1]) {
      const a = large ? 0.565 : 0.277, b = large ? 0.239 : 0.155;
      const length = Math.hypot(span,a-b);
      for (const [h,depth,mat] of [[-0.071,0.082,rail],[-0.04,0.005,this.gold],[-0.103,0.004,this.gold]]) {
        const beam = this.box(mat,0,top+h,side*(a+b)/2,length,depth,0.03,0.002);
        beam.rotation.y = side*Math.atan((a-b)/span);
      }
      for (const pos of [0.22,0.78]) {
        const y = top+(side===1 ? -0.031 : -0.004);
        this.rod(this.dark,vec(-span/2,y,side*a*pos),vec(span/2,y,side*b*pos),0.006);
      }
      const x = side*(span/2+0.025), d = side < 0 ? a : b;
      this.box(rail,x,top-0.058,0,0.064,0.115,2*d+0.061,0.014);
      for (const z of [-d,d]) this.oval(this.gold,x,top,z,0.012,0.008,0.012);
      if (!large) continue;
      this.box(this.dark,x,0.12,0,0.072,0.069,d*1.88,0.011);
      for (const s of [-1,1]) {
        this.rod(this.ebony,vec(x,0.12,s*d*0.66),vec(x,0.92,s*d*0.55),0.029);
        this.rod(this.steel,vec(x,0.6,s*d*0.61),vec(x,0.87,s*d*0.556),0.03);
        this.ring(this.dark,x,0.053,s*d*0.82,0.037,0.016).rotation.y = Math.PI/2;
        this.rod(this.steel,vec(x,0.105,s*d*0.82),vec(x,0.05,s*d*0.82),0.017);
      }
    }
    if (large) {
      this.rod(this.ebony,vec(-1.3,0.24,0),vec(1.3,0.24,0),0.026);
      this.rod(this.steel,vec(-1.3,0.24,0),vec(0,0.87,0),0.012);
      this.rod(this.steel,vec(1.3,0.24,0),vec(0,0.87,0),0.012);
    } else {
      this.box(rail,0,top-0.116,0,span,0.025,0.39,0.006);
      this.tripod(0,0.79);
      for (const x of [-0.48,0.48]) this.rod(this.steel,vec(0,0.57,0),vec(x,0.78,0),0.012);
    }
  }

  tripod(x,y) {
    this.rod(this.steel,vec(x,0.093,0),vec(x,y,0),0.021);
    for (const h of [0.11,0.26,0.53,y-0.035]) this.rod(this.dark,vec(x,h,0),vec(x,h+0.032,0),0.029);
    for (let i=0;i<3;i++) {
      const dx = Math.cos(tau*i/3)*0.33, z = Math.sin(tau*i/3)*0.33;
      this.rod(this.steel,vec(x,0.28,0),vec(x+dx,0.02,z),0.013);
      this.rod(this.steel,vec(x,0.1,0),vec(x+dx*0.65,0.11,z*0.65),0.007);
      this.oval(this.dark,x+dx,0.021,z,0.034,0.021,0.034);
    }
  }

  buildPan() {
    const skirt = polished(0x176188);
    this.lathe(skirt,0,0,0,[[0.84,0.479],[0.853,0.484],[1.15,0.484],[1.152,0.477],[0.844,0.477]],undefined,72);
    const dish = Array.from({length:33},(_,i)=>[steelHeight(i*0.015),i*0.015]);
    this.lathe(polished(0x748ea4),0,0,0,dish.reverse(),undefined,88);
    for (const h of [0.847,0.865,1.13,1.152]) this.ring(this.steel,0,h,0,0.483,0.006).rotation.x = Math.PI/2;
    for (const x of [-0.542,0.542]) {
      this.tripod(x,1.21);
      this.rod(this.steel,vec(x,1.185,0),vec(x*0.89,1.072,0),0.011);
      this.oval(this.gold,x,1.209,0,0.026,0.026,0.026);
    }
    // Three concentric registers. The outer and middle notes advance by fifths.
    for (let i=0;i<29;i++) {
      const j = Math.floor(i/12), r = [0.38,0.212,0.082][j];
      const theta = j === 2 ? i*tau/5 : ((i*7)%12)*tau/12;
      const x = r*Math.sin(theta), z = r*Math.cos(theta);
      const w = [0.087,0.05,0.036][j], d = [0.098,0.071,0.048][j];
      const y = steelHeight(r);
      const mat = polished(0xc2dbe7);
      const bar = this.oval(mat,x,y+0.009,z,w,0.016,d,this.root);
      bar.rotation.set(-Math.atan(0.454*r/0.48**2),theta,0,'YXZ');
      this.keys.push({bar,x,y:y+0.025,z,base:mat.color.clone()});
    }
  }

  mallet(i) {
    const r = this.head, g = this.node(), size = this.pan ? 0.278 : 0.382;
    const mat = this.large ? satin(0x25999c) : this.pan ? this.dark : this.gold;
    this.oval(mat,0,0,0,r,r*1.07,r,g);
    this.rod(this.ivory,vec(0,0,0),vec(0,size,0),0.005,0.007,g);
    this.rod(this.ebony,vec(0,size*0.7,0),vec(0,size,0),0.0075,0.008,g);
    for (const y of [r*1.2,size*0.71,size-0.01]) this.ring(this.gold,0,y,0,0.007,0.0016,g).rotation.x=Math.PI/2;
    if (this.large) for (let k=-3;k<=3;k++) {
      const h = k*r*0.235;
      this.ring(mat,0,h,0,Math.sqrt(r*r-h*h),0.0015,g).rotation.x=Math.PI/2;
    }
    this.batch(g);
    const home = vec((i-(this.large?1.5:0.5))*0.208,this.pan?1.21:this.large?1.146:1.056,0.07);
    return {g,home,from:home.clone(),to:home.clone(),age:Infinity,side:i<(this.large?2:1)?-1:1};
  }

  select(pitch) { return this.keys[fold(pitch,this.low,this.low+this.keys.length-1)-this.low]; }

  attack({key,velocity}) {
    // Prefer a nearby free head. A freshly struck head has to rebound first.
    let best = Infinity, hit;
    for (const m of this.mallets) {
      const cost = Math.abs(m.g.position.x-key.x) + Math.abs(m.g.position.z-key.z)*0.4 + Math.max(0,0.18-m.age)*20;
      if (cost < best) { best=cost; hit=m; }
    }
    hit.from.copy(hit.g.position);
    hit.to.set(key.x,key.y+this.head,key.z);
    hit.age=0;
    hit.lift=0.065+velocity*0.087;
  }

  resetMotion() {
    for (const m of this.mallets) {
      m.g.position.copy(m.home);
      m.age = Infinity;
    }
  }

  animateKey(k) {
    const pulse = Math.exp(-3.7*k.age)*k.velocity;
    k.bar.material.color.copy(k.base).lerp(hot,Math.min(1,pulse*2+0.19*k.level));
    k.bar.position.y = k.y-(this.pan?0.016:0.013) + (pulse ? 0.0027*pulse*Math.sin(k.age*96) : 0);
  }

  animate(dt) {
    for (const m of this.mallets) {
      const prev=m.age;
      m.age+=dt;
      const t=m.age;
      const point=m.g.position;
      if (t > 0.86) point.copy(m.home);
      else if (t < 0.032) point.lerpVectors(m.from,m.to,THREE.MathUtils.smoothstep(t,0,0.032));
      else {
        point.copy(m.to);
        if (prev>=0.032) {
          point.y += m.lift*(1-Math.exp(-22*(t-0.032)));
          point.lerp(m.home,THREE.MathUtils.smoothstep(t,0.28,0.86));
        }
      }
      const rise = this.pan ? Math.max(0.32,(1.215-point.y)/0.28) : 0.36;
      m.g.quaternion.setFromUnitVectors(up,vec(m.side*0.24,rise,this.pan?0.43:1).normalize());
    }
  }
}
