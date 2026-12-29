import * as THREE from 'three';
import { AnimatedSolo, fold } from './AnimatedSolo.js';
import { AirIntakeEffect } from './AirIntakeEffect.js';
import { BellWaves } from './BellWaves.js';

// Covered ports in playing order. The masks choose one representative
// fingering per pitch. Bends and pitches between chanter notes are visual approximations.
function fingering(kind,pitch) {
  if(kind==='bagpipe'){
    // Top to bottom, followed by the rear thumb. Written low G to high A.
    const n=fold(pitch,67,81)-67;
    return [255,255,191,191,159,207,207,199,199,187,187,185,184,184,60][n];
  }
  if(kind==='shakuhachi'){
    // 1.8 in D, four front holes and a thumb hole.
    return [31,31,23,23,19,19,17,17,17,16,16,0][(pitch+10)%12];
  }
  // Alto C, left then right, both thumbs and two subholes. Lowest A to upper F.
  return [4095,3071,2047,1023,1919,895,1855,831,799,847,783,845,779,841,777,776,808,264,72,8,0][fold(pitch,69,89)-69];
}

export class TraditionalWind3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind,1.31);
    this.keys.push({});
    this.holes=[];
    this.waves=[];
    this.breath=0;
    this.buildBody();
    this.finish();
  }

  port(parent,x,y,z,size,angle=0) {
    const pivot=this.node(parent,x,y,z);
    pivot.rotation.y=angle;
    this.ring(this.kind==='shakuhachi'?this.wood:this.gold,0,0,0,size,0.003,pivot);
    this.oval(this.dark,0,0,0,size,size,0.004,pivot);
    const cover=this.oval(this.gold,0,0,0.004,size,size,0.005,pivot);
    this.holes.push({cover,travel:0});
    return pivot;
  }

  inlet(parent,x,y,z,direction) {
    const node=this.node(parent,x,y,z);
    node.name='mouthpiece-opening';
    node.scale.setScalar(2.04);
    this.airIntake=new AirIntakeEffect(node,{outwardDirection:direction,distance:0.105,count:9});
  }

  outlet(parent,x,y,z,r,direction=-1) {
    const node=this.node(parent,x,y,z);
    node.name='bell-opening';
    this.waves.push(new BellWaves(node,{radius:r,thickness:0.003,tubular:true,
      travel:direction*0.198,duration:0.49,growth:2.2,color:0xffdb69}));
    return node;
  }

  select() {return this.keys[0];}
  attack(note) {
    this.last=note;
    this.airIntake.start(note.velocity);
    this.waves.forEach(w=>w.emit(note.velocity));
  }

  resetMotion() {
    this.last=null;
    this.airIntake.stop(true);
    this.waves.forEach(w=>w.reset());
    this.holes.forEach(h=>{h.travel=0;});
  }

  animateKey(k) {
    const note=k.note || (k.age<0.07 ? this.last : null);
    const mask=note?fingering(this.kind,note.pitch):0;
    this.holes.forEach((h,i)=>{
      h.target=(mask>>i)&1;
    });
    if (note && this.airIntake.velocity !== note.velocity) this.airIntake.start(note.velocity);
    if(!note && this.airIntake.active) this.airIntake.stop();
  }

  animate(dt,strength) {
    for(const h of this.holes) {
      h.travel=THREE.MathUtils.damp(h.travel,h.target,51,dt);
      h.cover.visible=h.travel>0.01;
      h.cover.scale.setScalar(h.travel);
    }
    this.airIntake.update(dt);
    this.waves.forEach(w=>w.update(dt));
    if(this.bag) this.bag.scale.set(1,1+strength*0.065,1+strength*0.14);
    const roll=this.kind==='shakuhachi'?0.22:this.bag?-0.054:-0.22;
    this.root.rotation.set(-0.22-strength*0.054,0.19+Math.sin(this.time)*0.049,roll+0.015*Math.cos(this.time));
    this.root.position.y=0.014*Math.sin(this.time*1.22)+0.022*strength;
  }
}
