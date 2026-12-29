import * as THREE from 'three';
import { AnimatedSolo, fold } from './AnimatedSolo.js';
import { polished } from './PolishedMetal.js';

const amber = new THREE.Color(0xffad2e);
const diatonic = [60,62,64,65,67,69,71,72,74,76,77,79,81,83,84,86,88];

export class Tine3D extends AnimatedSolo {
  constructor(scene,kind) {
    super(scene,kind,1.24);
    this.boxed = kind === 'musicBox';
    this.turn = 0;
    this.buildBody();
    this.finish();
  }

  tine(x,y,z,length,w) {
    const pivot = this.node(this.root,x,y,z);
    const metal = polished(0xd4e5f4);
    this.box(metal,0,-length/2,0,w,length,0.009,0.004,pivot);
    this.oval(metal,0,-length,0,w/2,0.013,0.005,pivot);
    this.batch(pivot);
    this.keys.push({pivot,metal,base:metal.color.clone()});
  }

  select(pitch) {
    const p = fold(pitch,this.boxed?55:60,this.boxed?84:88);
    return this.keys[this.boxed?p-55:diatonic.findIndex(value => value >= p)];
  }

  animateKey(k) {
    const amp = k.level*0.032 + k.velocity*Math.exp(-4*k.age)*0.16;
    k.pivot.rotation.x = (this.boxed?Math.PI/2:0) + (amp ? amp*Math.sin(k.age*83) : 0);
    k.metal.color.copy(k.base).lerp(amber,Math.min(1,k.level+amp*3));
  }

  animate(dt,strength) {
    if (this.boxed) {
      this.turn += dt*strength*2.7;
      this.axle.rotation.x = this.turn;
      this.crank.rotation.x = -this.turn*0.53;
      this.largeGear.rotation.y = this.turn;
      this.smallGear.rotation.y = -this.turn*2;
    } else {
      this.root.rotation.set(-0.26+strength*0.05,-0.21+Math.sin(this.time)*0.05,-0.098);
      this.root.position.y = 0.014*Math.sin(this.time*1.4);
    }
  }
}
