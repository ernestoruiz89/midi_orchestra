import { Plucked3D } from './Plucked3D.js';
import { vec } from './AnimatedSolo.js';

export class Lute3D extends Plucked3D {
  buildBody() {
    const sitar = this.kind === 'sitar';
    const w=sitar?0.077:0.034;
    this.buildResonator(w);
    this.box(this.lacquer,0,0.29,0.078,w*2,1.227,0.103,0.014);
    this.box(this.ebony,0,0.246,0.132,w*1.89,1.116,0.017,0.004);
    for(const s of [-1,1]) this.box(this.ivory,w*s,0.291,0.126,0.005,1.188,0.007,0.002);
    for(const h of [-0.29,0.668,0.882]) this.box(this.gold,0,h,0.082,w*2.1,0.009,0.104,0.003);
    const base=sitar?-0.565:-0.644, end=sitar?0.659:0.711;
    this.box(this.ivory,0,base,0.173,0.182,0.048,0.037,0.008);
    this.box(this.gold,0,end,0.16,w*2.02,0.012,0.042,0.003);
    this.tuning.forEach((pitch,i)=>{
      const x=(i-(this.tuning.length-1)/2)*(sitar?0.017:0.021);
      const s=i%2?1:-1, y=end+0.043+i*(sitar?0.032:0.063);
      this.rod(this.ebony,vec(0,y,0.1),vec((w+0.08)*s,y,0.1),0.011,0.018);
      this.oval(sitar?this.lacquer:this.ebony,(w+0.093)*s,y,0.1,0.047,0.025,0.032);
      this.oval(this.ivory,(w+0.137)*s,y,0.1,0.006,0.011,0.011);
      this.rod(this.gold,vec(x,end,0.186),vec(x*0.8,y,0.111),0.0015);
      this.rod(this.ivory,vec(x*0.32,-0.746,0.17),vec(x,base,0.194),0.002);
      this.wire(vec(x,base,0.194),vec(x,end,0.186),0.0021,pitch);
    });
    this.pick=this.node(this.root,0,base+0.093,0.207);
    this.buildPick();
  }
}
