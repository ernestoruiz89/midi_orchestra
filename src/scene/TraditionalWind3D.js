import * as THREE from 'three';
import { AnimatedSolo, fold, vec, timber, satin, tau } from './AnimatedSolo.js';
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

function tartan() {
  const cloth=satin(0x831222,0.94);
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vWeave;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvWeave=position;');
    shader.fragmentShader='varying vec3 vWeave;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 uv=vec2(vWeave.x+0.26*vWeave.y,vWeave.y-0.26*vWeave.x+vWeave.z*0.12)*8.6;
      vec2 f=abs(fract(uv)-0.5);
      float plaid=step(f.x,0.164)+step(f.y,0.164);
      vec3 red=vec3(0.47,0.017,0.024);
      vec3 check=mix(red,vec3(0.009,0.056,0.047),min(1.,0.72*plaid));
      check*=1.-0.79*max(step(abs(f.x-0.231),0.033),step(abs(f.y-0.231),0.033));
      check+=vec3(0.35,0.24,0.11)*max(step(f.x,0.012),step(f.y,0.012));
      diffuseColor.rgb=check*(0.94+0.06*sin(145.*(uv.x+uv.y)));
      #include <color_fragment>`);
  };
  return cloth;
}

export class TraditionalWind3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind,1.31);
    this.keys.push({});
    this.holes=[];
    this.waves=[];
    this.breath=0;
    if(kind==='ocarina') this.ocarina();
    else if(kind==='bagpipe') this.bagpipe();
    else this.shakuhachi();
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

  ocarina() {
    const glaze=satin(0x11639e,0.18);
    glaze.metalness=0.24;
    const radius=x=>0.314*Math.sqrt(Math.max(0,1-(x/0.635)**2))*(1-0.57*x);
    const profile=Array.from({length:77},(_,i)=>{
      const x=-0.635*Math.cos(Math.PI*i/76);
      return [x,radius(x)];
    });
    const body=this.lathe(glaze,0,0,0,profile,undefined,60);
    body.rotation.z=-Math.PI/2;
    body.scale.z=0.83;
    body.castShadow=true;
    const mouth=this.node(this.root,-0.215,0.201,-0.015);
    mouth.rotation.z=-0.52;
    const nozzle=this.lathe(glaze,0,0,0,[[0,0.177],[0.115,0.119],[0.232,0.086],[0.343,0.084],[0.359,0.076],[0.36,0]],mouth);
    nozzle.scale.z=0.61;
    for(const y of [0.289,0.303,0.35]) this.ring(this.gold,0,y,0,0.084,0.004,mouth).rotation.x=Math.PI/2;
    for(const ring of mouth.children.slice(1)) ring.scale.y=0.61;
    this.box(this.dark,0,0.36,0,0.105,0.005,0.018,0.002,mouth);
    this.inlet(mouth,0,0.364,0,vec(0,1,0));
    this.outlet(this.root,-0.13,-0.307,0,0.039);
    this.oval(this.dark,-0.13,-0.311,0,0.039,0.018,0.031);
    const ports=[[-0.084,0.116,0.043],[-0.232,0.133,0.041],[-0.367,0.069,0.035],[-0.466,-0.033,0.031],
      [0.058,0.049,0.049],[0.195,0.025,0.04],[0.338,-0.021,0.032],[0.453,-0.065,0.025],
      [-0.256,0,0.052],[0.069,0,0.047],[-0.183,0.027,0.021],[0.171,-0.059,0.018]];
    ports.forEach(([x,y,r],i)=>{
      const sign=(i===8||i===9)?-1:1;
      const depth=t=>Math.sqrt(radius(t)**2-y*y)*0.83;
      const z=sign*(depth(x)+0.0035);
      const normal=vec((depth(x-0.001)-depth(x+0.001))*500,0.83**2*y/Math.abs(z),sign).normalize();
      this.port(this.root,x,y,z,r).quaternion.setFromUnitVectors(vec(0,0,1),normal);
    });
    for(const x of [-0.574,-0.559,0.522,0.54]){
      const edge=this.ring(this.gold,x,0,0,radius(x)+0.002,0.004);
      edge.rotation.y=Math.PI/2;
      edge.scale.x=0.83;
    }
    for(let i=0;i<13;i++){
      const x=-0.414+i*0.062, y=-0.139+0.025*Math.sin(i*0.73);
      this.oval(i%2?this.ivory:this.gold,x,y,0.83*Math.sqrt(radius(x)**2-y*y)+0.003,0.012,0.011,0.008);
    }
  }

  shakuhachi() {
    const bamboo=timber(0xd99342);
    this.lathe(bamboo,0,0,0,[[-0.709,0.086],[-0.681,0.089],[-0.555,0.068],[-0.42,0.058],
      [-0.18,0.052],[0.25,0.051],[0.593,0.057],[0.699,0.063],[0.702,0.042]]).castShadow=true;
    this.lathe(this.dark,0,0,0,[[0.702,0.042],[-0.699,0.041],[-0.71,0.084]]);
    for(const [i,h] of [-0.667,-0.597,-0.534,-0.387,-0.122,0.188,0.491].entries()){
      const r=[0.089,0.078,0.071,0.059,0.053,0.052,0.057][i];
      this.lathe(this.wood,0,h,0,[[-0.017,r-0.003],[-0.009,r+0.003],[0.001,r+0.006],[0.011,r+0.002],[0.019,r-0.002]]);
      this.ring(bamboo,0,h,0,r+0.006,0.003).rotation.x=Math.PI/2;
      if(i<3) for(let j=0;j<14;j++){
        const a=j*tau/14+i*0.24;
        this.oval(this.wood,r*Math.cos(a),h-0.013,r*Math.sin(a),0.009,0.013,0.009);
      }
    }
    for(const h of [-0.064,0.563]) for(let j=0;j<7;j++)
      this.ring(j===3?this.gold:this.ebony,0,h+j*0.006,0,h>0?0.058:0.053,0.0034).rotation.x=Math.PI/2;
    const notch=this.mesh(new THREE.ConeGeometry(0.045,0.065,3),this.ebony,0,0.672,0.056);
    notch.rotation.z=Math.PI;
    this.box(this.ivory,0,0.697,0.057,0.08,0.007,0.014,0.003);
    for(const y of [0.134,0.015,-0.194,-0.309]) this.port(this.root,0,y,y<0?0.057:0.052,0.019);
    this.port(this.root,0,0.269,-0.053,0.019,Math.PI);
    this.inlet(this.root,0,0.707,0.056,vec(0,0.93,0.4));
    this.outlet(this.root,0,-0.711,0,0.052);
  }

  bagpipe() {
    const cloth=tartan(), cord=satin(0x972021);
    const bag=new THREE.SphereGeometry(1,60,32);
    const pos=bag.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i),r=1-0.32*x;
      pos.setXYZ(i,0.522*x,0.265*pos.getY(i)*r+0.106*x*x,0.201*pos.getZ(i)*r);
    }
    bag.computeVertexNormals();
    this.bag=this.mesh(bag,cloth,-0.048,-0.233,0,this.root);
    this.bag.castShadow=true;
    const tops=[];
    for(let i=0;i<3;i++) {
      const height=i===0?1.152:0.887;
      const pipe=this.node(this.root,-0.317+i*0.172,-0.129,-0.019);
      pipe.rotation.z=0.316-i*0.191;
      this.lathe(this.ebony,0,0,0,[[0,0.051],[0.146,0.043],[0.242,0.029],[height-0.178,0.024],
        [height-0.124,0.046],[height-0.063,0.038],[height-0.046,0.061],[height,0.06],[height,0.027]],pipe);
      this.oval(this.dark,0,height-0.003,0,0.028,0.003,0.028,pipe);
      for(const h of [0.14,0.25,height*0.52,height-0.166,height-0.04,height]){
        const r=h>height-0.053?0.062:h===0.14?0.049:0.039;
        this.rod(this.ivory,vec(0,h-0.018,0),vec(0,h+0.004,0),r,r,pipe,28);
        this.ring(this.gold,0,h-0.011,0,r,0.003,pipe).rotation.x=Math.PI/2;
        for(let j=1;j<4;j++) this.ring(this.ebony,0,h-0.02-j*0.007,0,r*0.88,0.004,pipe).rotation.x=Math.PI/2;
      }
      this.outlet(pipe,0,height,0,0.046,1);
      this.batch(pipe);
      const h=height-0.158;
      tops.push([pipe.position.x-Math.sin(pipe.rotation.z)*h,pipe.position.y+Math.cos(pipe.rotation.z)*h,0.025]);
    }
    for(let i=0;i<2;i++) {
      const a=tops[i],b=tops[i+1];
      for(const z of [0.026,0.04]) this.curve(cord,[a,[(a[0]+b[0])/2,b[1]-0.143,z],b],0.007);
    }
    const [x,y]=tops[0];
    this.curve(cord,[tops[0],[x-0.09,y-0.098,0.014],[x-0.079,y-0.282,0.014]],0.009);
    this.rod(cord,vec(x-0.079,y-0.396,0.014),vec(x-0.079,y-0.28,0.014),0.041,0.017);
    this.oval(this.gold,x-0.079,y-0.285,0.014,0.023,0.017,0.023);
    const blow=this.node(this.root,0.227,-0.122,0.03);
    blow.rotation.z=-0.525;
    this.lathe(this.ebony,0,0,0,[[0,0.049],[0.158,0.033],[0.361,0.021],[0.455,0.017]],blow);
    this.rod(this.ivory,vec(0,0.114,0),vec(0,0.158,0),0.041,0.041,blow);
    this.inlet(blow,0,0.455,0,vec(0,1,0));
    const chanter=this.node(this.root,0.421,-0.141,0.035);
    chanter.rotation.z=0.249;
    this.lathe(this.ebony,0,0,0,[[-0.814,0.089],[-0.767,0.054],[-0.621,0.035],[-0.278,0.029],
      [-0.185,0.042],[-0.152,0.058],[-0.056,0.046],[0,0.054]],chanter);
    for(const [h,r] of [[-0.807,0.093],[-0.181,0.049],[-0.085,0.057]]){
      this.rod(this.ivory,vec(0,h-0.012,0),vec(0,h+0.017,0),r,r,chanter,32);
      this.ring(this.gold,0,h,0,r,0.003,chanter).rotation.x=Math.PI/2;
    }
    for(let i=0;i<7;i++) this.port(chanter,0,-0.269-i*0.065,0.031+i*0.001,0.013);
    this.port(chanter,0,-0.237,-0.033,0.013,Math.PI);
    this.outlet(chanter,0,-0.823,0,0.073);
    this.batch(chanter);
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
