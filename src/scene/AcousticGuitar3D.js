import * as THREE from 'three';
import { Fretted3D } from './Fretted3D.js';

function buildBody({ body, head, tuning, stringX, scale, add, block, disc, ring, rod, slab, trim,
  paint, back, ebony, ivory, gold, V }) {
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b0504 });
  body.moveTo(0, -160);
  for (const d of [-1, 1]) {
    const curves = [[120,-160,198,-104,198,-8], [198,63,113,78,120,150],
      [123,187,154,209,145,267], [138,326,78,353,0,353]];
    if (d < 0) for (const [a,b,c,e,x,y] of curves) body.bezierCurveTo(-a,b,-c,e,-x,y);
    else for (let i = 3; i >= 0; i--) {
      const [a,b,c,e] = curves[i];
      body.bezierCurveTo(c,e,a,b,...(i ? curves[i-1].slice(4) : [0,-160]));
    }
  }
  // Separate soundboard and sides, with a recessed well behind the actual aperture.
  slab(body, -12, 91, 5.2, back).castShadow = true;
  disc(0, 113, -10.8, 59, 1.5, dark);
  const hole = new THREE.Path();
  hole.absarc(0,113,51,0,Math.PI*2,true);
  body.holes.push(hole);
  slab(body, 0, 12, 2.7, paint).castShadow = true;
  trim(body, -0.91, 2.6, ivory);
  trim(body, -6.7, 1.52, gold);
  for (const [r, width, mat] of [[50,1.6,ivory],[54,1,ebony],[58,3.4,back],[62,1.6,ivory],[66,0.86,ebony]]) {
    ring(0,113,0.34,r,width,mat);
  }
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24;
    add(new THREE.BoxGeometry(3.48,3.48,1), i%2 ? gold : ivory,
      58*Math.cos(a),113+58*Math.sin(a),3.75).rotation.z = a+Math.PI/4;
  }
  block(0,-7,4,154,32,9,4,ebony);
  block(0,-5,7,86,27,8,3,back);
  block(0,0,12,74,3.3,7,1.4,ivory);
  for (const i of tuning.keys()) {
    const x = stringX(i,0);
    disc(x,-12,12,3.83,4,ivory);
    disc(x,-12,14.5,1.88,1,ebony);
    rod(V(x,-12,14),V(x,0,16),0.65,gold);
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
