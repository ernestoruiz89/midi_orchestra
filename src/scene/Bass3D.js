import * as THREE from 'three';
import { Fretted3D } from './Fretted3D.js';

function buildBody({ body, head, scale, tuning, stringX, five, fretless,
  paint, steel, maple, ebony, ivory, gold, black, block, disc, ring, rod, slab, trim, V }) {
  const hardware = five ? gold : steel;
  const stud = (x,y,z) => {
    disc(x,y,z,2.7,1.6,hardware);
    block(x,y,z+0.9,3.9,0.86,0.44,0.2,black).rotation.z = 0.68;
  };
  body.moveTo(0,-86);
  body.bezierCurveTo(-122,-93,-184,-9,-162,78);
  body.bezierCurveTo(-146,145,-88,175,-118,277);
  body.bezierCurveTo(-145,365,-113,444,-83,455);
  body.bezierCurveTo(-45,464,-82,303,-10,301);
  body.bezierCurveTo(63,292,66,330,92,350);
  body.bezierCurveTo(130,381,151,336,125,269);
  body.bezierCurveTo(82,161,170,119,168,34);
  body.bezierCurveTo(167,-55,81,-86,0,-86);
  slab(body,0,48,7.4,paint).castShadow = true;
  trim(body,-7,1.6,five ? gold : ivory);
  trim(body,-41,1.2,black);
  // Rear access to the electronics and the recessed neck plate.
  block(81,63,-49,91,158,3,16,ebony).rotation.z = -0.21;
  block(0,275,-50,58,78,5,5,hardware);
  for (const x of [-21,21]) for (const y of [250,300]) stud(x,y,-53);
  for (const y of [-91,460]) {
    const x = y < 0 ? 0 : -83;
    rod(V(x,y-5,-23),V(x,y+5,-23),5,hardware);
  }
  if (!fretless && !five) {
    const guard = new THREE.Shape();
    guard.moveTo(-42,30);
    guard.bezierCurveTo(-96,110,-42,162,-103,284);
    guard.bezierCurveTo(-118,337,-90,375,-84,347);
    guard.bezierCurveTo(-66,281,-46,258,-25,255);
    guard.lineTo(35,255);
    guard.bezierCurveTo(80,249,85,309,103,296);
    guard.bezierCurveTo(119,275,65,192,114,122);
    guard.bezierCurveTo(139,64,95,5,72,18);
    guard.quadraticCurveTo(35,80,-42,30);
    slab(guard,3.2,3.8,1.2,ivory);
    trim(guard,2,1.15,black);
    for (const [x,y] of [[-54,95],[-69,236],[56,247],[86,160],[105,85],[80,32]]) stud(x,y,3.8);
  }
  // Split coil on the four-string, a pair of narrow single coils on
  // the fretless and double-row soapbars on the extended-range bass.
  const coils = five || fretless ? [[0,tuning.length,72],[0,tuning.length,161]] : [[0,2,146],[2,2,112]];
  for (const [first,count,y] of coils) {
    const left = stringX(first,y), right = stringX(first+count-1,y);
    const x = (left+right)/2, width = right-left+29;
    block(x,y,5.5,width+7,five ? 44 : 28,7,3,hardware);
    block(x,y,10,width,five ? 39 : 23,7.2,3,black);
    for (let i = first; i < first+count; i++) {
      for (const dir of [-1,1]) {
        disc(stringX(i,y)+(five ? 0 : dir*4),y+(five ? dir*8 : 0),13.8,3.08,1.6,hardware);
      }
    }
    for (const side of [-1,1]) stud(x+side*(width/2+0.8),y,10);
  }
  block(0,-6,4,five ? 102 : 88,47,8,3,hardware);
  block(0,-26,10,five ? 100 : 85,6,12,2,hardware);
  for (const i of tuning.keys()) {
    const x = stringX(i,0);
    rod(V(x-7.4,0,11),V(x+7.4,0,11),4.5,hardware);
    rod(V(x,-23,10),V(x,0,16),1.3,steel);
    for (let n = 0; n < 5; n++) {
      disc(x,-20+n*3.3,9,2.7,2,black);
    }
    stud(x,-27,16);
  }
  const knobs = five ? [[91,123],[79,84],[72,45],[61,7]] :
    fretless ? [[89,118],[83,74],[74,32]] : [[86,99],[78,53]];
  for (const [x,y] of knobs) {
    disc(x,y,8,13,10,black);
    disc(x,y,14,11.6,7,hardware);
    ring(x,y,17.1,11.5,0.93,steel);
    block(x+2.8,y+4,17.8,1.66,8,1,0.47,black).rotation.z = -0.6;
    for (let i = 0; i < 9; i++) {
      const a = i*0.58 - 0.74;
      disc(x+16*Math.cos(a),y+16*Math.sin(a),five || fretless ? 0.7 : 3.45,0.94,0.9,hardware);
    }
  }
  ring(103,12,1.6,9,2.8,hardware);
  disc(103,12,1.3,6.5,2.8,black);

  if (five) {
    head.bezierCurveTo(-26,20,-50,18,-48,54);
    head.lineTo(-40,149);
    head.quadraticCurveTo(-2,197,38,126);
    head.bezierCurveTo(62,62,44,30,25,0);
    for (const i of tuning.keys()) {
      const side = i < 3 ? -1 : 1;
      const y = scale + 44 + 43*Math.min(i,4-i);
      const x = side*29;
      disc(x,y,8,10,4,gold);
      disc(x,y,13,5,9,steel);
      ring(x,y,12,5.3,1.4,gold);
      rod(V(stringX(i,scale),scale,16),V(x,y,14),1.25,steel);
      rod(V(x,y,-3),V(side*60,y,-3),3,gold);
      block(side*60,y,-3,13,27,10,5,gold);
    }
  } else {
    head.bezierCurveTo(-22,30,-43,14,-38,48);
    head.lineTo(3,180);
    head.bezierCurveTo(17,217,59,196,40,159);
    head.bezierCurveTo(8,114,41,45,22,0);
    disc(26,scale+177,6.5,10,1,ebony);
    disc(26,scale+177,7.3,6,1,maple);
    ring(26,scale+177,8,11,1,gold);
  }
}

export class Bass3D extends Fretted3D {
  constructor(scene, options) {
    super(scene, 'bass', buildBody, options);
  }
}
