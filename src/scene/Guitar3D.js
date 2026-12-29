import { buildElectricBody } from './ElectricBody.js';
import { Fretted3D } from './Fretted3D.js';

function buildBody(parts) {
  const { body, rod, block, V, steel, ivory, black } = parts;
  body.moveTo(0,-142);
  body.bezierCurveTo(-117,-149,-179,-84,-165,23);
  body.bezierCurveTo(-155,95,-95,121,-134,217);
  body.bezierCurveTo(-152,267,-126,363,-78,366);
  body.bezierCurveTo(-44,368,-91,246,-15,238);
  body.bezierCurveTo(58,226,55,261,92,287);
  body.bezierCurveTo(126,309,152,277,126,217);
  body.bezierCurveTo(91,120,163,89,168,2);
  body.bezierCurveTo(172,-93,104,-147,0,-142);
  buildElectricBody(parts);
  rod(V(26,-12,11),V(48,10,26),1.83,steel);
  rod(V(48,10,26),V(64,117,27),1.83,steel);
  rod(V(64,117,27),V(68,143,27),3.83,ivory);
  block(91,118,4.5,4,38,2,1,black).rotation.z = -0.37;
  block(92,120,9,6,10,12,2,steel);
}

export class Guitar3D extends Fretted3D {
  constructor(scene, options) {
    super(scene, 'guitar', buildBody, options);
  }
}
