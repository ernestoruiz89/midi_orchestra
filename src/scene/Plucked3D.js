import * as THREE from 'three';
import { AnimatedSolo, fold, vec, timber, satin } from './AnimatedSolo.js';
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
    this.buildBody();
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
