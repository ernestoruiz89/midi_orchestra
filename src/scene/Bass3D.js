import { buildElectricBody } from './ElectricBody.js';
import { Fretted3D } from './Fretted3D.js';

function buildBody(parts) {
  const { body } = parts;
  body.moveTo(0, -81);
  body.bezierCurveTo(-120,-93,-181,-11,-162,78);
  body.bezierCurveTo(-146,145,-88,175,-118,277);
  body.bezierCurveTo(-145,365,-113,444,-83,455);
  body.bezierCurveTo(-45,464,-82,303,-10,301);
  body.bezierCurveTo(63,292,66,330,92,350);
  body.bezierCurveTo(130,381,151,336,125,269);
  body.bezierCurveTo(82,161,170,119,168,34);
  body.bezierCurveTo(167,-55,81,-82,0,-81);
  buildElectricBody(parts);
}

export class Bass3D extends Fretted3D {
  constructor(scene, options) {
    super(scene, 'bass', buildBody, options);
  }
}
