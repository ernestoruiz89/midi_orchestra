import { Mallet3D } from './Mallet3D.js';
import { sharp, vec, timber } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

export class BarMallet3D extends Mallet3D {
  buildBody() {
    const large = this.large, count = large ? 61 : 32;
    const steps = large ? 36 : 19;
    const span = large ? 2.56 : 1.22, w = span/steps;
    const top = large ? 0.99 : 0.91;
    const rail = timber(large ? 0x55201b : 0x143352,'x');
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
      this.addResonator?.(top,i,t,x,y,z);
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
      this.addLeg?.(x,d);
    }
    this.buildStand(rail,top,span);
  }
}
