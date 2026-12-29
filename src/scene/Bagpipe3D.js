import * as THREE from 'three';
import { TraditionalWind3D } from './TraditionalWind3D.js';
import { vec, satin } from './AnimatedSolo.js';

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

export class Bagpipe3D extends TraditionalWind3D {
  buildBody() {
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
}
