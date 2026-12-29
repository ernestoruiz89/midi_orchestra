import * as THREE from 'three';
import { AnimatedSolo, fold, vec, timber, satin, tau } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

const amber = new THREE.Color(0xff8d11);
const tunings = {
  sitar: [36,43,48,53,60,67,72],
  shamisen: [48,53,60],
  koto: [50,55,57,58,62,63,67,69,70,74,75,79,81]
};

export class Plucked3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind,kind==='koto'?0:1.28);
    this.tuning=tunings[kind];
    this.lacquer=timber(0x531618);
    this.maple=timber(0xd57b32);
    if(kind==='koto') this.koto();
    else this.lute(kind==='sitar');
    this.finish();
  }

  // The moving section ends at the bridge. Keep the return to the tuning
  // peg rigid and pin both ends of the travelling wave.
  wire(a,b,r,pitch) {
    const length=a.distanceTo(b);
    const geo=new THREE.CylinderGeometry(r,r,length,6,48,true).translate(0,length/2,0);
    const mat=polished(this.kind==='sitar'?0xffdda7:this.kind==='shamisen'?0x986539:0xfff5dc);
    const string=this.mesh(geo,mat,a.x,a.y,a.z,this.root);
    string.quaternion.setFromUnitVectors(vec(0,1,0),b.clone().sub(a).normalize());
    const pos=geo.attributes.position;
    pos.setUsage(THREE.DynamicDrawUsage);
    const marker=this.oval(satin(0xffb036),0,0,0,0.008,0.013,0.005,string);
    marker.visible=false;
    marker.material.emissive.setHex(0xfd840c);
    this.keys.push({pitch,string,mat,pos,rest:pos.array.slice(),marker,length,base:mat.color.clone()});
  }

  koto() {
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

  lute(sitar) {
    const w=sitar?0.077:0.034;
    if(sitar) {
      // Hollow gourd, carved face, raised brass frets and sympathetic pegs.
      this.oval(this.lacquer,0,-0.543,-0.084,0.271,0.321,0.226).castShadow=true;
      this.oval(this.maple,0,-0.555,0.116,0.264,0.308,0.042);
      for(const r of [0.243,0.251,0.259]){
        const trim=this.ring(r===0.251?this.ebony:this.ivory,0,-0.555,0.13,r,0.003);
        trim.scale.y=1.167;
      }
      for(let i=0;i<48;i++){
        const a=i*tau/48;
        this.oval(i%2?this.ivory:this.lacquer,0.231*Math.sin(a),-0.555+0.269*Math.cos(a),0.142,
          0.008,0.012,0.003).rotation.z=-a;
      }
      for(const side of [-1,1]) {
        this.curve(this.lacquer,[[side*0.134,-0.53,0.155],[side*0.19,-0.46,0.149],
          [side*0.14,-0.383,0.15],[side*0.119,-0.43,0.151]],0.005);
        for(let i=0;i<4;i++) this.oval(this.ivory,side*(0.09+0.029*i),-0.692+0.02*i,0.153,0.007,0.021,0.004).rotation.z=side*0.68;
      }
      this.oval(this.lacquer,0,0.59,-0.106,0.144,0.141,0.145);
      this.ring(this.gold,0,0.59,-0.128,0.145,0.005);
      for(let i=0;i<13;i++){
        const y=0.57-i*0.066;
        this.rod(this.ebony,vec(w,y,0.106),vec(0.121,y,0.106),0.009,0.013);
        this.oval(this.lacquer,0.139,y,0.106,0.029,0.018,0.018);
        this.oval(this.ivory,0.166,y,0.106,0.004,0.007,0.007);
        const x=(i-6)*0.0069;
        this.rod(this.steel,vec(x,-0.605,0.172),vec(x,y,0.151),0.00085);
        this.rod(this.steel,vec(x,y,0.151),vec(w,y,0.118),0.00087);
      }
      for(const semitone of [1,2,3,4,5,6,7,8,9,10,11,12,14,15,16,17,19,21,22,24]){
        const h=-0.565+1.224*2**(-semitone/12);
        this.curve(this.gold,[[-w,h,0.116],[-w*0.88,h,0.168],[0,h,0.175],[w*0.88,h,0.168],[w,h,0.116]],0.004);
      }
    } else {
      this.box(this.lacquer,0,-0.528,0.036,0.524,0.525,0.224,0.082).castShadow=true;
      const skin=satin(0xf0cd97,0.79);
      this.box(skin,0,-0.528,0.105,0.511,0.515,0.105,0.061);
      for(const side of [-1,1]) {
        this.box(this.lacquer,side*0.228,-0.528,0.159,0.004,0.385,0.005);
        this.box(this.lacquer,0,-0.528+side*0.228,0.159,0.385,0.004,0.005);
      }
      this.box(this.ebony,0,-0.646,0.161,0.191,0.048,0.012,0.004);
      const wrap=satin(0xa52624);
      this.box(wrap,0.241,-0.526,0.021,0.069,0.397,0.231,0.029);
      this.box(this.dark,0,-0.838,0.066,0.053,0.113,0.081,0.012);
      for(const x of [-0.028,0,0.028]) this.curve(wrap,[[x,-0.746,0.171],[x,-0.804,0.172],[0,-0.855,0.132]],0.011);
      this.box(this.lacquer,0,0.875,0.062,0.104,0.182,0.098,0.021).rotation.x=-0.38;
    }
    this.box(this.lacquer,0,0.29,0.078,w*2,1.227,0.103,0.014);
    this.box(this.ebony,0,0.246,0.132,w*1.89,1.116,0.017,0.004);
    for(const s of [-1,1]) this.box(this.ivory,w*s,0.291,0.126,0.005,1.188,0.007,0.002);
    for(const h of [-0.29,0.668,0.882]) this.box(this.gold,0,h,0.082,w*2.1,0.009,0.104,0.003);
    const base=sitar?-0.565:-0.644, end=sitar?0.659:0.711;
    this.box(this.ivory,0,base,0.173,0.182,0.048,0.037,0.008);
    this.box(this.gold,0,end,0.16,w*2.02,0.012,0.042,0.003);
    this.tuning.forEach((pitch,i)=>{
      const x=(i-(this.tuning.length-1)/2)*(sitar?0.017:0.021);
      const s=i%2?1:-1, y=end+0.043+i*(sitar?0.032:0.063);
      this.rod(this.ebony,vec(0,y,0.1),vec((w+0.08)*s,y,0.1),0.011,0.018);
      this.oval(sitar?this.lacquer:this.ebony,(w+0.093)*s,y,0.1,0.047,0.025,0.032);
      this.oval(this.ivory,(w+0.137)*s,y,0.1,0.006,0.011,0.011);
      this.rod(this.gold,vec(x,end,0.186),vec(x*0.8,y,0.111),0.0015);
      this.rod(this.ivory,vec(x*0.32,-0.746,0.17),vec(x,base,0.194),0.002);
      this.wire(vec(x,base,0.194),vec(x,end,0.186),0.0021,pitch);
    });
    this.pick=this.node(this.root,0,base+0.093,0.207);
    if(sitar) {
      this.ring(this.steel,0,0,0.014,0.023,0.004,this.pick);
      this.rod(this.gold,vec(0,0,0.044),vec(0,0,-0.012),0.006,0.002,this.pick);
    } else {
      const bachi=new THREE.Shape();
      bachi.moveTo(0,-0.071);bachi.lineTo(0,0.071);
      bachi.quadraticCurveTo(0.043,0.024,0.175,0.016);
      bachi.lineTo(0.175,-0.016);bachi.quadraticCurveTo(0.043,-0.024,0,-0.071);
      this.mesh(new THREE.ExtrudeGeometry(bachi,{depth:0.009,bevelEnabled:false}),satin(0x96351e),0,0,0,this.pick);
      this.box(this.lacquer,0.172,0,0,0.075,0.041,0.024,0.004,this.pick);
    }
  }

  select(pitch) {
    const koto=this.kind==='koto';
    const p=fold(pitch,this.tuning[0],this.tuning.at(-1)+(koto?0:24));
    let best=Infinity, chosen;
    for(const k of this.keys){
      const delta=p-k.pitch;
      if (!koto && (delta<0 || delta>24)) continue;
      const cost=Math.abs(delta)+(k.note?(koto?1.2:30):0);
      if(cost<best) {best=cost;chosen=k;}
    }
    chosen.stop=koto?1:2**(-(p-chosen.pitch)/12);
    return chosen;
  }

  attack(note) { this.last=note.key; note.stop=note.key.stop; }
  resetMotion() { this.last=null; }

  animateKey(k) {
    const energy=k.level*0.38+Math.exp(-5*k.age)*k.velocity;
    const strength=energy<0.001?0:energy;
    if(!strength && !k.moved) return;
    k.moved=strength>0;
    const stop=k.note?.stop ?? k.stop;
    k.mat.color.copy(k.base).lerp(amber,Math.min(1,strength*2));
    k.mat.emissive.copy(amber).multiplyScalar(strength*2);
    k.marker.visible=!!k.moved;
    k.marker.position.y=k.length*stop*(this.kind==='koto'?0.93:1);
    const offset=strength?0.006*strength*Math.sin(k.age*59):0;
    for(let i=0;i<=48;i++){
      const u=Math.min(1,(1-i/48)/stop);
      const v=offset*Math.sin(Math.PI*u);
      for(let j=0;j<7;j++){
        const base=(i*7+j)*3;
        k.pos.array[base]=k.rest[base]+v;
        k.pos.array[base+2]=k.rest[base+2]+v*0.5;
      }
    }
    k.pos.needsUpdate=true;
  }

  animate(dt,strength) {
    const koto=this.kind==='koto', k=this.last;
    if(!koto) {
      this.root.rotation.set(-0.16+strength*0.035,0.24+0.044*Math.sin(this.time),this.kind==='sitar'?-0.41:-0.92,'YXZ');
      this.root.position.y=0.014*Math.sin(this.time*1.47);
    }
    this.pick.visible=!!k && k.age<0.19;
    if(!this.pick.visible) return;
    const t=k.age/0.19;
    if(koto) {
      this.pick.position.z=k.string.position.z+(t-0.5)*0.074;
      this.pick.position.y=0.616+0.12*(t-0.5)**2;
    } else {
      this.pick.position.x=k.string.position.x+(t-0.5)*0.077;
      this.pick.position.z=0.191+0.23*(t-0.5)**2;
      this.pick.rotation.y=-0.32+0.3*t;
    }
  }
}
