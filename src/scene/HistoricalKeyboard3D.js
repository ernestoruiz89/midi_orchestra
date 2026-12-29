import * as THREE from 'three';
import { AnimatedSolo, fold, sharp, vec, satin, timber } from './AnimatedSolo.js';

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
    if (this.plucked) this.harpsichord();
    else this.celesta();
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

  celesta() {
    const wood = this.lacquer;
    // Recess the back panel to expose the hammers and suspended plates.
    this.box(wood,0,0.686,-0.277,1.32,1.213,0.379,0.021).castShadow=true;
    this.box(this.dark,0,1.075,-0.092,1.16,0.33,0.016);
    for(const s of [-1,1]) {
      this.box(wood,s*0.625,0.69,-0.089,0.09,1.232,0.646,0.015);
      this.box(this.gold,s*0.625,0.663,0.237,0.011,1.137,0.006);
      this.box(wood,s*0.623,0.097,0,0.122,0.094,0.86,0.014);
      for(const z of [-0.321,0.323]) this.oval(this.gold,s*0.623,0.046,z,0.042,0.046,0.042);
      this.lathe(wood,s*0.604,0.14,0.37,[[0,0.039],[0.03,0.048],[0.14,0.022],
        [0.44,0.03],[0.468,0.047],[0.502,0.048],[0.56,0.032]]);
      for (const h of [0.17,0.606,0.639]) this.ring(this.gold,s*0.604,h,0.37,0.046,0.003).rotation.x=Math.PI/2;
    }
    this.box(wood,0,0.447,0.006,1.208,0.499,0.06,0.015);
    for(const h of [0.238,0.645]) this.box(this.gold,0,h,0.037,1.10,0.005,0.006);
    for(const x of [-0.55,0.55]) this.box(this.gold,x,0.442,0.037,0.005,0.414,0.006);
    for(const y of [0.866,1.26]) {
      this.box(wood,0,y,0.058,1.211,0.088,0.196,0.008);
      this.box(this.gold,0,y+0.026,0.159,1.206,0.006,0.008);
    }
    this.box(wood,0,1.324,-0.103,1.398,0.061,0.752,0.014);
    this.box(this.gold,0,1.303,-0.103,1.402,0.007,0.754,0.003);
    for(const y of [0.92,1.217]) this.rod(this.gold,vec(-0.598,y,0.089),vec(0.598,y,0.089),0.006);
    for(let i=-2;i<=2;i++) this.box(this.gold,i*0.033,0.86,0.161,0.016,0.016,0.004).rotation.z=0.785;
    this.pedal=this.node(this.root,0,0.073,-0.138);
    this.rod(this.gold,vec(0,0.161,0),vec(0,0,0.296),0.014,0.014,this.pedal);
    this.oval(this.gold,0,0,0.343,0.045,0.021,0.101,this.pedal);
  }

  harpsichord() {
    const wood=this.lacquer, maple=timber(0xd69742,'z');
    const shape = new THREE.Shape();
    shape.moveTo(-0.766,-0.606);
    shape.lineTo(0.766,-0.606);
    shape.lineTo(0.766,-0.268);
    shape.bezierCurveTo(0.734,0.029,0.044,0.083,-0.406,1.4);
    shape.lineTo(-0.766,1.4);
    shape.closePath();
    const slab = (material,h,y,parent) => {
      const g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:52});
      return this.mesh(g.rotateX(-Math.PI/2),material,0,y,0,parent);
    };
    slab(wood,0.165,0.702).castShadow=true;
    slab(this.gold,0.01,0.724);
    slab(maple,0.011,0.866);
    const edge = shape.getPoints(52);
    for(let i=1;i<edge.length;i++){
      const a=edge[i-1],b=edge[i],length=a.distanceTo(b);
      if (!length) continue;
      const x=(a.x+b.x)/2,z=-(a.y+b.y)/2;
      for(const [h,y,mat] of [[0.143,0.927,wood],[0.009,0.998,this.gold],[0.006,0.974,this.gold]]){
        this.box(mat,x,y,z,length+0.003,h,0.025).rotation.y=Math.atan2(b.y-a.y,b.x-a.x);
      }
    }
    const lid=this.node(this.root,-0.766,1.01,0);
    lid.rotation.z=1.18;
    for(const [mat,h,y] of [[wood,0.045,0],[this.gold,0.005,-0.004],[this.rail,0.005,-0.009]]){
      const panel=slab(mat,h,y,lid);
      panel.position.x=0.766;
      if (mat===this.rail) {panel.scale.set(0.958,1,0.961);panel.position.z=-0.017;}
    }
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      const x=0.59+0.136*Math.cos(a),z=-0.23+0.136*Math.sin(a);
      const loop=this.ring(this.gold,x,-0.014,z,0.131,0.003,lid);
      loop.geometry.scale(1,0.36,1).rotateX(-Math.PI/2);
      loop.rotation.y=-a;
    }
    this.batch(lid);
    this.rod(this.gold,vec(0.721,0.99,0.401),vec(-0.254,2.244,0.401),0.009);
    this.box(this.felt,0,0.892,0.508,1.415,0.029,0.044);
    for(const [x,z] of [[-0.688,0.62],[0.688,0.62],[-0.615,-1.24]]) {
      this.lathe(wood,x,0,z,[[0,0.057],[0.03,0.059],[0.1,0.031],[0.477,0.045],[0.516,0.064],
        [0.55,0.043],[0.596,0.067],[0.694,0.067],[0.735,0.094]]);
      for(const [h,r] of [[0.03,0.059],[0.516,0.063],[0.651,0.067]]) this.ring(this.gold,x,h,z,r,0.005).rotation.x=Math.PI/2;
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
