import * as THREE from 'three';
import { TraditionalWind3D } from './TraditionalWind3D.js';
import { vec, timber, tau } from './AnimatedSolo.js';

export class Shakuhachi3D extends TraditionalWind3D {
  buildBody() {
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
}
