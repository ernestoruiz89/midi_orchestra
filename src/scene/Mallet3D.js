import * as THREE from 'three';
import { AnimatedSolo, fold, vec, satin, tau } from './AnimatedSolo.js';

const up = vec(0,1,0);
const hot = new THREE.Color(0xffb328);

export class Mallet3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind);
    this.pan = kind === 'steelDrums';
    this.large = kind === 'marimba';
    this.low = this.pan ? 60 : this.large ? 36 : 67;
    this.head = this.pan ? 0.026 : this.large ? 0.024 : 0.014;
    this.bars = [];
    this.buildBody();
    this.mallets = Array.from({length:this.large ? 4 : 2},(_,i)=>this.mallet(i));
    this.finish();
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
