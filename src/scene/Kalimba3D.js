import { Tine3D } from './Tine3D.js';
import { vec, timber, tau } from './AnimatedSolo.js';

export class Kalimba3D extends Tine3D {
  buildBody() {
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
}
