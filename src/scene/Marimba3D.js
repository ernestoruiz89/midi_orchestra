import { BarMallet3D } from './BarMallet3D.js';
import { vec } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

export class Marimba3D extends BarMallet3D {
  addResonator(top,i,t,x,y,z) {
    this.tube ??= polished(0xd49046);
    const bottom = top - 0.14 - 0.675*Math.pow(2,-i/19);
    const r = 0.032-0.012*t;
    this.lathe(this.tube,x,0,z,[[bottom,0],[bottom,r],[y-0.059,r],[y-0.058,r-0.003],[y-0.11,r-0.003]],undefined,20);
    for (const h of [bottom+0.009,y-0.074]) this.ring(this.gold,x,h,z,r,0.002).rotation.x = Math.PI/2;
  }

  addLeg(x,d) {
    this.box(this.dark,x,0.12,0,0.072,0.069,d*1.88,0.011);
    for (const s of [-1,1]) {
      this.rod(this.ebony,vec(x,0.12,s*d*0.66),vec(x,0.92,s*d*0.55),0.029);
      this.rod(this.steel,vec(x,0.6,s*d*0.61),vec(x,0.87,s*d*0.556),0.03);
      this.ring(this.dark,x,0.053,s*d*0.82,0.037,0.016).rotation.y = Math.PI/2;
      this.rod(this.steel,vec(x,0.105,s*d*0.82),vec(x,0.05,s*d*0.82),0.017);
    }
  }

  buildStand() {
    this.rod(this.ebony,vec(-1.3,0.24,0),vec(1.3,0.24,0),0.026);
    this.rod(this.steel,vec(-1.3,0.24,0),vec(0,0.87,0),0.012);
    this.rod(this.steel,vec(1.3,0.24,0),vec(0,0.87,0),0.012);
  }
}
