import * as THREE from 'three';
import { HistoricalKeyboard3D } from './HistoricalKeyboard3D.js';
import { vec, timber } from './AnimatedSolo.js';

export class Harpsichord3D extends HistoricalKeyboard3D {
  buildBody() {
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
}
