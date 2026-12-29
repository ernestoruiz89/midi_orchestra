import { Mallet3D } from './Mallet3D.js';
import { vec, tau } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

const steelHeight = r => 0.925 + 0.227*(r/0.48)**2;

export class SteelDrums3D extends Mallet3D {
  buildBody() {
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
}
