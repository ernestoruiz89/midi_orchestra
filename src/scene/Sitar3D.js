import { Lute3D } from './Lute3D.js';
import { vec, tau } from './AnimatedSolo.js';

export class Sitar3D extends Lute3D {
  buildResonator(w) {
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
  }

  buildPick() {
    this.ring(this.steel,0,0,0.014,0.023,0.004,this.pick);
    this.rod(this.gold,vec(0,0,0.044),vec(0,0,-0.012),0.006,0.002,this.pick);
  }
}
