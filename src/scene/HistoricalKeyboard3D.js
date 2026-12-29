import * as THREE from 'three';
import { AnimatedSolo, fold, sharp, vec, timber, satin } from './AnimatedSolo.js';

const glow = new THREE.Color(0xff8311);

export class HistoricalKeyboard3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind);
    this.plucked = kind === 'harpsichord';
    this.lo = this.plucked ? 29 : 60;
    this.hi = this.plucked ? 89 : 108;
    this.width = this.plucked ? 1.38 : 1.13;
    this.lacquer = this.plucked ? timber(0x0e5149,'x') : timber(0x271822,'x');
    this.rail = timber(0x722310,'x');
    this.felt = satin(0x8b1322);
    this.buildBody();
    this.keyboard();
    this.finish();
  }

  keyboard() {
    const w=this.width, bw=w/(this.plucked?36:29);
    const white=satin(this.plucked?0x221b1b:0xffedcd,0.29);
    const black=satin(this.plucked?0xffefcb:0x17161c,0.27);
    const z = this.plucked?0.635:0.173;
    this.box(this.dark,0,0.73,z+0.122,w+0.055,0.044,0.296,0.005);
    this.box(this.felt,0,0.781,z,w,0.018,0.015);
    this.box(this.gold,0,0.719,z+0.273,w+0.102,0.006,0.009);
    for(const s of [-1,1]) this.box(this.lacquer,s*(w/2+0.042),0.755,z+0.102,0.08,0.128,0.36,0.012);
    let slot=0;
    for(let p=this.lo;p<=this.hi;p++) {
      const raised=sharp(p);
      const x = -w/2 + bw*(slot+(raised?0:0.5));
      if (!raised) slot++;
      const mat = (raised?black:white).clone();
      const len=raised?0.153:0.255;
      const pivot=this.node(this.root,x,0.764,z);
      const key = this.box(mat,0,raised?0.025:0,len/2,bw*(raised?0.56:0.962),raised?0.028:0.024,len,0.0025,pivot);
      const index = (p-this.lo)/(this.hi-this.lo);
      const sx=(index-0.5)*w;
      let action, hammer;
      if(this.plucked) {
        // A jack lifts the quill at the near end of each brass string.
        const end = -1.29 + 1.635*(1-Math.pow(1-index,2.9));
        const start = 0.515-index*0.032;
        this.rod(this.gold,vec(sx,0.92,start),vec(sx,0.92,end),0.00143,0.00143,undefined,6);
        this.rod(this.steel,vec(sx,0.88,end),vec(sx,0.934,end),0.004);
        action = this.box(satin(0x962a17),sx,0.899,start,0.013,0.066,0.024,0,this.root);
      } else {
        const length=0.223-index*0.104;
        this.box(this.steel,sx,1.104,-0.059,0.019,length,0.021,0.002);
        hammer=this.node(this.root,sx,0.90,0.02);
        this.rod(this.gold,vec(0,0,0),vec(0,0.171,0),0.0035,0.0035,hammer);
        action=this.oval(satin(0xffd8ba),0,0.178,0,0.009,0.021,0.018,hammer);
      }
      this.keys.push({pivot,key,mat,action,hammer,base:mat.color.clone()});
    }
  }

  select(pitch) { return this.keys[fold(pitch,this.lo,this.hi)-this.lo]; }

  animateKey(k) {
    k.pivot.rotation.x=k.level*0.093;
    k.mat.color.copy(k.base).lerp(glow,k.level);
    const attack = k.velocity*Math.exp(-15*k.age);
    k.action.material.emissive.copy(glow).multiplyScalar(k.level*0.9);
    if (this.plucked) k.action.position.y=0.899+0.041*k.level;
    else k.hammer.rotation.x=-0.304*attack;
  }

  animate(dt,strength) {
    if (this.pedal) this.pedal.rotation.x=strength*0.083;
  }
}
