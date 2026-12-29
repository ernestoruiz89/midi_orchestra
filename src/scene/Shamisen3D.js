import * as THREE from 'three';
import { Lute3D } from './Lute3D.js';
import { satin } from './AnimatedSolo.js';

export class Shamisen3D extends Lute3D {
  buildResonator() {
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

  buildPick() {
    const bachi=new THREE.Shape();
    bachi.moveTo(0,-0.071);bachi.lineTo(0,0.071);
    bachi.quadraticCurveTo(0.043,0.024,0.175,0.016);
    bachi.lineTo(0.175,-0.016);bachi.quadraticCurveTo(0.043,-0.024,0,-0.071);
    this.mesh(new THREE.ExtrudeGeometry(bachi,{depth:0.009,bevelEnabled:false}),satin(0x96351e),0,0,0,this.pick);
    this.box(this.lacquer,0.172,0,0,0.075,0.041,0.024,0.004,this.pick);
  }
}
