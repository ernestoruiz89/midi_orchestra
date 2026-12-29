import { BarMallet3D } from './BarMallet3D.js';
import { vec } from './AnimatedSolo.js';

export class Glockenspiel3D extends BarMallet3D {
  buildStand(rail,top,span) {
    this.box(rail,0,top-0.116,0,span,0.025,0.39,0.006);
    this.tripod(0,0.79);
    for (const x of [-0.48,0.48]) this.rod(this.steel,vec(0,0.57,0),vec(x,0.78,0),0.012);
  }
}
