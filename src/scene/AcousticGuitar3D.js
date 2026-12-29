import * as THREE from 'three';
import { Fretted3D } from './Fretted3D.js';
import { varnish } from './Varnish.js';

function buildBody({ body, head, nylon, tuning, stringX, scale, add, block, disc, ring, rod, slab, trim,
  paint, back, ebony, ivory, gold, steel, V }) {
  // The Spanish guitar joins the neck at fret 12. The broad shoulders
  // of the steel-string meet the neck at fret 14.
  const curves = nylon ? [
    [111,-155,181,-101,181,-4], [181,66,106,84,110,142],
    [114,187,144,204,130,251], [116,301,69,325,0,325]
  ] : [
    [134,-162,201,-108,201,1], [201,77,145,92,145,154],
    [145,193,174,230,160,277], [145,333,85,358,0,358]
  ];
  const bottom = curves[0][1];
  body.moveTo(0,bottom);
  for (const [a,b,c,d,x,y] of curves) body.bezierCurveTo(-a,b,-c,d,-x,y);
  for (let i = curves.length-1; i >= 0; i--) {
    const [a,b,c,d] = curves[i];
    body.bezierCurveTo(c,d,a,b,...(i ? curves[i-1].slice(4) : [0,bottom]));
  }
  const y = nylon ? 133 : 121, radius = nylon ? 44 : 51;
  const depth = nylon ? 93 : 113;
  const dark = new THREE.MeshBasicMaterial({ color: 0x100704 });
  slab(body,-12,depth-12,4,back).castShadow = true;
  disc(0,y,-11, radius+3, 1.4,dark);
  const hole = new THREE.Path();
  hole.absarc(0,y,radius,0,Math.PI*2,true);
  body.holes.push(hole);
  slab(body,0,12,2.2,paint).castShadow = true;
  trim(body,-0.91,2.6,nylon ? ebony : ivory);
  trim(body,-5,1.13,nylon ? ivory : gold);
  trim(body,-depth+2,2.1,ivory);

  // Mosaic rosette in alternating diamonds of boxwood and stained wood.
  const red = varnish(0x983520,0.4,0);
  const green = varnish(0x125247,0.2,0);
  for (const [r,w,mat] of [[0,1.25,ebony],[3,0.94,ivory],[8,3.85,ebony],[13,1.1,ivory],[15,0.9,ebony]]) {
    ring(0,y,0.2,radius+r,w,mat);
  }
  const n = nylon ? 84 : 56;
  for (let i = 0; i < n; i++) {
    const a = i*2*Math.PI/n;
    const x = (radius+8)*Math.cos(a), dy = (radius+8)*Math.sin(a);
    const mat = nylon ? [red,ivory,green,ivory][i%4] : (i%2 ? gold : ivory);
    add(new THREE.BoxGeometry(nylon ? 2.76 : 3.8,nylon ? 2.76 : 3.8,0.8), mat,x,y+dy,4).rotation.z = a+Math.PI/4;
  }
  if (nylon) {
    block(0,-7,3.4,177,27,8,2,back);
    block(0,-8,8,83,25,6,2.2,ebony);
    block(0,-12,11,79,11,2,0.6,ivory);
    block(0,0,12,74,3.3,7,1,ivory);
    for (const i of tuning.keys()) {
      const x = stringX(i,0);
      rod(V(x,0,16),V(x,-16,12.5),0.85,ivory);
      rod(V(x,-16,12.5),V(x+3,-11,13),0.85,ivory);
      ring(x,-11,13,1.8,0.74,ivory);
    }

    head.bezierCurveTo(-29,22,-48,17,-44,42);
    head.lineTo(-39,170);
    head.bezierCurveTo(-21,158,-14,182,0,182);
    head.bezierCurveTo(14,182,21,158,39,170);
    head.lineTo(44,42);
    head.bezierCurveTo(48,17,29,22,27,0);
    for (const sign of [-1,1]) {
      const x = sign*22;
      const slot = new THREE.Path();
      slot.absarc(x,46,11,Math.PI,2*Math.PI);
      slot.lineTo(x+11,132);
      slot.absarc(x,132,11,0,Math.PI);
      slot.closePath();
      head.holes.push(slot);
      block(sign*44,scale+87,-3,3,119,16,1.4,gold);
      for (let j = 0; j < 3; j++) {
        const i = sign < 0 ? j : 5-j;
        const row = scale+52+36*j;
        rod(V(x-11,row,0),V(x+11,row,0),5,ivory);
        rod(V(stringX(i,scale),scale,16),V(x,row,5),0.8,i<3 ? steel : ivory);
        rod(V(sign*40,row,-3),V(sign*58,row,-3),2.4,gold);
        block(sign*59,row,-3,10,18,11,4,ivory);
        disc(sign*44,row,5,5,2,gold);
        disc(sign*44,row,6,2,2,steel);
      }
    }
    return;
  }

  // Tortoiseshell pickguard and a pinned, compensated bridge.
  const guard = new THREE.Shape();
  guard.moveTo(68,176);
  guard.bezierCurveTo(163,140,132,52,88,47);
  guard.bezierCurveTo(62,42,36,53,39,64);
  guard.bezierCurveTo(77,91,77,121,68,176);
  slab(guard,1.6,1.7,0.6,varnish(0x682318,1.5,0.55));
  const bridge = new THREE.Shape();
  bridge.moveTo(-79,6);
  bridge.bezierCurveTo(-78,-46,-43,-17,0,-30);
  bridge.bezierCurveTo(43,-17,78,-46,79,6);
  bridge.quadraticCurveTo(0,12,-79,6);
  slab(bridge,9,9,2.3,ebony);
  block(0,0,12,74,3.3,7,1.4,ivory).rotation.z = 0.044;
  for (const i of tuning.keys()) {
    const x = stringX(i,0);
    disc(x,-13,10,3.9,4,ivory);
    disc(x,-13,12.4,1.8,1,ebony);
    rod(V(x,-13,12),V(x,0,16),0.74,gold);
  }
  head.bezierCurveTo(-24,27,-44,18,-40,46);
  head.lineTo(-37,153);
  head.bezierCurveTo(-32,172,-16,155,0,174);
  head.bezierCurveTo(16,155,32,172,37,153);
  head.lineTo(40,46);
  head.bezierCurveTo(44,18,24,27,24,0);
  for (const s of [-1,1]) {
    rod(V(0,scale+96,8),V(s*10,scale+115,8),1.25,gold);
    rod(V(0,scale+134,8),V(s*10,scale+115,8),1.25,gold);
  }
}

export class AcousticGuitar3D extends Fretted3D {
  constructor(scene, options) {
    super(scene, 'acousticGuitar', buildBody, options);
  }
}
