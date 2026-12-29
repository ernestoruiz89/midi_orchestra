import { HistoricalKeyboard3D } from './HistoricalKeyboard3D.js';
import { vec } from './AnimatedSolo.js';

export class Celesta3D extends HistoricalKeyboard3D {
  buildBody() {
    const wood = this.lacquer;
    // Recess the back panel to expose the hammers and suspended plates.
    this.box(wood,0,0.686,-0.277,1.32,1.213,0.379,0.021).castShadow=true;
    this.box(this.dark,0,1.075,-0.092,1.16,0.33,0.016);
    for(const s of [-1,1]) {
      this.box(wood,s*0.625,0.69,-0.089,0.09,1.232,0.646,0.015);
      this.box(this.gold,s*0.625,0.663,0.237,0.011,1.137,0.006);
      this.box(wood,s*0.623,0.097,0,0.122,0.094,0.86,0.014);
      for(const z of [-0.321,0.323]) this.oval(this.gold,s*0.623,0.046,z,0.042,0.046,0.042);
      this.lathe(wood,s*0.604,0.14,0.37,[[0,0.039],[0.03,0.048],[0.14,0.022],
        [0.44,0.03],[0.468,0.047],[0.502,0.048],[0.56,0.032]]);
      for (const h of [0.17,0.606,0.639]) this.ring(this.gold,s*0.604,h,0.37,0.046,0.003).rotation.x=Math.PI/2;
    }
    this.box(wood,0,0.447,0.006,1.208,0.499,0.06,0.015);
    for(const h of [0.238,0.645]) this.box(this.gold,0,h,0.037,1.10,0.005,0.006);
    for(const x of [-0.55,0.55]) this.box(this.gold,x,0.442,0.037,0.005,0.414,0.006);
    for(const y of [0.866,1.26]) {
      this.box(wood,0,y,0.058,1.211,0.088,0.196,0.008);
      this.box(this.gold,0,y+0.026,0.159,1.206,0.006,0.008);
    }
    this.box(wood,0,1.324,-0.103,1.398,0.061,0.752,0.014);
    this.box(this.gold,0,1.303,-0.103,1.402,0.007,0.754,0.003);
    for(const y of [0.92,1.217]) this.rod(this.gold,vec(-0.598,y,0.089),vec(0.598,y,0.089),0.006);
    for(let i=-2;i<=2;i++) this.box(this.gold,i*0.033,0.86,0.161,0.016,0.016,0.004).rotation.z=0.785;
    this.pedal=this.node(this.root,0,0.073,-0.138);
    this.rod(this.gold,vec(0,0.161,0),vec(0,0,0.296),0.014,0.014,this.pedal);
    this.oval(this.gold,0,0,0.343,0.045,0.021,0.101,this.pedal);
  }
}
