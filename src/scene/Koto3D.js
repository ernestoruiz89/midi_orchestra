import { Plucked3D } from './Plucked3D.js';
import { vec, timber } from './AnimatedSolo.js';

export class Koto3D extends Plucked3D {
  buildBody() {
    const top = timber(0x9e511e,'x'), rim=timber(0x57271a,'x');
    const arch = z => 0.57-0.95*z*z;
    const board=this.box(top,0,0.48,0,2.63,0.18,0.497,0.038);
    const pos=board.geometry.attributes.position;
    for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-0.95*pos.getZ(i)**2);
    board.geometry.computeVertexNormals();
    board.castShadow=true;
    for (const s of [-1,1]) {
      this.box(rim,0,0.392,s*0.24,2.628,0.083,0.023,0.009);
      this.box(this.gold,0,0.414,s*0.253,2.627,0.005,0.004);
      this.box(rim,s*1.236,0.453,0,0.18,0.222,0.517,0.024);
      this.rod(this.ivory,vec(s*1.148,0.593,-0.23),vec(s*1.148,0.593,0.23),0.012);
      for(const z of [-0.17,0.17]){
        this.rod(this.ebony,vec(s*1.17,0.025,z),vec(s*1.074,0.403,z),0.03,0.045);
        this.oval(this.gold,s*1.17,0.022,z,0.043,0.022,0.043);
      }
      this.box(this.ebony,s*1.075,0.339,0,0.089,0.078,0.498,0.012);
      this.box(this.gold,s*1.25,0.565,0,0.012,0.008,0.481);
    }
    this.tuning.forEach((p,i)=>{
      const z=(6-i)*0.0345, x=0.992-1.99*2**(-(p-50)/12);
      const y=arch(z);
      for(const s of [-1,1]) {
        this.rod(this.ivory,vec(x+s*0.054,y,z),vec(x,y+0.099,z),0.013,0.008);
        this.box(this.ivory,x+s*0.05,y+0.006,z,0.044,0.012,0.026,0.004);
        this.oval(this.gold,s*1.284,0.571,z,0.009,0.01,0.009);
        this.rod(this.ivory,vec(s*1.284,0.577,z),vec(s*1.148,0.605,z),0.0016);
      }
      this.box(this.ivory,x,y+0.096,z,0.044,0.018,0.019,0.005);
      const bridge=vec(x,y+0.105,z);
      this.rod(this.ivory,vec(-1.148,0.605,z),bridge,0.0016);
      this.wire(bridge,vec(1.148,0.605,z),0.0021,p);
    });
    this.pick=this.node(this.root,1.02,0.628,0);
    this.box(this.ivory,0,0.025,0,0.026,0.059,0.012,0.004,this.pick);
    this.ring(this.gold,0,0.068,0,0.024,0.005,this.pick).rotation.y=Math.PI/2;
  }
}
