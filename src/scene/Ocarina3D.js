import { TraditionalWind3D } from './TraditionalWind3D.js';
import { vec, satin } from './AnimatedSolo.js';

export class Ocarina3D extends TraditionalWind3D {
  buildBody() {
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
}
