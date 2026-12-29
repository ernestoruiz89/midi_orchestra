import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { polished } from './PolishedMetal.js';
import { varnish } from './Varnish.js';

const V = (x,y,z=0) => new THREE.Vector3(x,y,z);
// Keep the treble end over the player's knees, within reach of the pedal box.
const neck = new THREE.SplineCurve([
  [-563,1817],[-445,1834],[-337,1793],[-224,1610],[-106,1400],
  [6,1302],[111,1284],[205,1300],[290,1355],[360,1350]
].map(([x,y]) => new THREE.Vector2(x,y)));
const foot = V(-425,155), shoulder = V(335,1182);
const run = shoulder.clone().sub(foot);
const rise = Math.atan2(run.y,run.x);

// In millimetres at the wall of the pedal box. The pivot is inside it.
const radius = 195, arm = 125, stepHeight = 24, stepWidth = 14;

export function setPedalTravel(pedal, travel) {
  // A downward change drops through the slot before sliding into the next
  // notch. On the way up, the spring follows the same path in reverse.
  pedal.travel = travel;
  const level = Math.floor(travel), t = travel-level;
  const down = level + THREE.MathUtils.smoothstep(t,0,0.6);
  const inward = level + THREE.MathUtils.smoothstep(t,0.6,1);
  pedal.hinge.rotation.set(Math.atan(down*stepHeight/arm),
    pedal.side*Math.atan(inward*stepWidth/arm),0,'YXZ');
}

// Each panel spans 20 degrees of the rear wall. Unroll the arc to cut
// the stepped slot, then bend both faces and the reveal back into place.
function pedalPanel(side) {
  const half = Math.PI*radius/18;
  const outline = new THREE.Shape();
  outline.moveTo(-half,-50);
  outline.lineTo(half,-50);
  outline.lineTo(half,55);
  outline.lineTo(-half,55);
  outline.closePath();
  if (side) {
    const w = stepWidth, h = stepHeight, r = 10;
    const slot = new THREE.Path([[-w-r,h+r],[-w+r,h+r],[-w+r,r],[r,r],[r,-h+r],
      [w+r,-h+r],[w+r,-h-r],[-r,-h-r],[-r,-r],[-w-r,-r]]
      .map(([x,y])=>new THREE.Vector2(side*x,y)));
    slot.closePath();
    outline.holes.push(slot);
  }
  const g = new THREE.ExtrudeGeometry(outline,{depth:7,bevelEnabled:false});
  const {position,normal} = g.attributes;
  for (let i=0;i<position.count;i++) {
    const a = position.getX(i)/radius;
    const s = Math.sin(a), c = Math.cos(a), r = radius-7+position.getZ(i);
    position.setXYZ(i,r*s,position.getY(i),r*c);
    const x = normal.getX(i), z = normal.getZ(i);
    normal.setXYZ(i,x*c+z*s,normal.getY(i),z*c-x*s);
  }
  return g;
}

// The top edge of the soundbox and the curved brass action carry both
// the string guide hardware and the vibrating endpoints.
export function buildHarp(parent, lightweight) {
  const fixed = new THREE.Group();
  parent.add(fixed);
  const gold = polished(0xffc350), pale = polished(0xffdf96), steel = polished(0xbeced8);
  const mahogany = varnish(0x682515), ebony = varnish(0x260f0b), spruce = varnish(0xe3934c);
  const box = (w,h,d,r) => new RoundedBoxGeometry(w,h,d,1,r);
  function add(geometry,material,x,y,z=0,root=fixed) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }
  function pipe(points,r,mat) {
    const curve = new THREE.CatmullRomCurve3(points);
    return add(new THREE.TubeGeometry(curve,Math.max(8,points.length),r,6),mat,0,0);
  }
  function pin(x,y,z,r,d,mat) {
    return add(new THREE.CylinderGeometry(r,r,d,lightweight ? 8 : 12).rotateX(Math.PI/2),mat,x,y,z);
  }
  function jewel(x,y,z,w,h,mat,a=0) {
    const leaf = add(new THREE.SphereGeometry(1,10,6),mat,x,y,z);
    leaf.scale.set(w,h,w*0.64);
    leaf.rotation.z = a;
  }

  // Rounded rear under the soundbox, tapering towards the column.
  const centre = -248;
  const dark = new THREE.MeshStandardMaterial({color:0x171215,roughness:0.6});
  const felt = new THREE.MeshStandardMaterial({color:0xb51d30,roughness:1});
  function plinth(y,h,r,mat,back=r) {
    const p = new THREE.Shape();
    p.moveTo(centre,-r);
    if (back!==r) p.lineTo(centre,-back);
    p.absarc(centre,0,back,-Math.PI/2,Math.PI/2,false);
    if (back!==r) p.lineTo(centre,r);
    p.lineTo(-448,r);
    p.lineTo(-615,r-55);
    p.quadraticCurveTo(-645,r-65,-645,r-95);
    p.lineTo(-645,95-r);
    p.quadraticCurveTo(-645,65-r,-615,55-r);
    p.lineTo(-448,-r);
    p.closePath();
    const g = new THREE.ExtrudeGeometry(p,{depth:h,curveSegments:lightweight ? 12 : 24,
      bevelSize:2,bevelThickness:2,bevelSegments:2});
    add(g.rotateX(-Math.PI/2),mat,0,y).castShadow = true;
  }
  for (const z of [-1,1]) {
    for (const [x,dz,angle] of [[-566,108,0.32],[-97,127,-0.68]]) {
      add(box(104,19,61,9),ebony,x,19,z*dz).rotation.y = z*angle;
      add(box(89,5,56,2),gold,x,10,z*dz).rotation.y = z*angle;
      add(box(72,9,50,4),dark,x,4.5,z*dz).rotation.y = z*angle;
    }
  }
  plinth(24,9,201,ebony);
  plinth(34,4,200,gold);
  plinth(39,94,radius,mahogany,169);
  plinth(134,5,199,gold);
  plinth(140,11,201,ebony);
  plinth(152,4,197,pale);
  plinth(157,16,193,mahogany);
  add(new THREE.CylinderGeometry(184,184,86,36,1,true,0,Math.PI),dark,centre,84);

  // The player sits at +X looking down the strings towards the column.
  // +Z is their left (D C B), -Z their right (E F G A). Leave the
  // centre open for the soundbox and the space between the player's feet.
  const pedals = [];
  function makeLever() {
    const hinge = new THREE.Group();
    hinge.position.z = radius-arm;
    // Felt protects the slot. A narrow brass shank flares into the oval shoe.
    add(box(12,12,arm+36,4),gold,0,0,(arm+36)/2,hinge);
    add(box(16,16,35,4),felt,0,0,arm+4,hinge);
    add(new THREE.CylinderGeometry(8,11,57,12).rotateX(-Math.PI/2).toNonIndexed(),gold,0,0,arm+49,hinge);
    const pad = new THREE.Shape();
    pad.absarc(0,-12,13,Math.PI,2*Math.PI,false);
    pad.absarc(0,12,13,0,Math.PI,false);
    pad.closePath();
    const shoe = new THREE.ExtrudeGeometry(pad,{depth:10,bevelSize:3,bevelThickness:3,
      bevelSegments:2,curveSegments:6}).rotateX(-Math.PI/2);
    add(shoe,dark,0,-6,arm+97,hinge);
    for (let j=-2;j<=2;j++) add(box(22,3,2,1),dark,0,7,arm+97+j*7,hinge);
    mergeStaticMeshes(hinge,[...hinge.children]);
    return hinge;
  }
  const lever = makeLever();
  const panels = [1,0,6,null,null,2,3,4,5];
  const faces = [pedalPanel(-1),pedalPanel(0),pedalPanel(1)];
  for (const [i,degree] of panels.entries()) {
    const yaw = THREE.MathUtils.degToRad(10+20*i);
    const side = degree===null ? 0 : Math.sign(4-i);
    add(faces[side+1],mahogany,centre,84).rotation.y = yaw;
    if (!side) continue;
    const mount = new THREE.Group();
    mount.position.set(centre,84,0);
    mount.rotation.y = yaw;
    parent.add(mount);
    const hinge = lever.clone();
    mount.add(hinge);
    pedals[degree] = { hinge, side, alteration:0, travel:0 };
  }

  // Gilded, fluted column with turned collars, lotus leaves and a finial.
  const profile = [[0,166],[103,166],[103,193],[93,207],[87,273],[74,282],[62,307],
    [56,371],[47,1530],[55,1642],[75,1690],[80,1742],[86,1815],[98,1882],
    [95,1910],[66,1927],[48,1941],[31,1957],[22,1988],[0,2010]];
  add(new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),40),gold,-534,0).castShadow = true;
  for (const [y,r] of [[205,94],[266,88],[291,73],[325,62],[362,57],[1530,47],[1610,54],
    [1667,70],[1718,80],[1874,98],[1900,97],[1935,56]]) {
    add(new THREE.TorusGeometry(r,5,8,36).rotateX(Math.PI/2),pale,-534,y);
  }
  for (let i = 0; i < 16; i++) {
    const a = Math.PI*i/8;
    const onColumn = (r,y,angle=a) => V(-534+r*Math.cos(angle),y,r*Math.sin(angle));
    pipe([onColumn(55,362),onColumn(52,910),onColumn(47,1530)],4.5,i%2 ? pale : mahogany);
    for (const [bottom,top,h] of [[57,78,1615],[84,96,1807]]) {
      const left = onColumn(bottom,h);
      pipe([left,onColumn(top+5,h+42,a+0.12),onColumn(top,h+65,a+0.19)],4,pale);
    }
  }
  jewel(-534,1981,0,29,37,pale);

  // A rounded, tapered shell below a flat spruce soundboard.
  const length = run.length();
  const panel = new THREE.Shape();
  panel.moveTo(-45,-175);
  panel.lineTo(length+24,-55);
  panel.lineTo(length+24,55);
  panel.lineTo(-45,175);
  panel.closePath();
  const top = new THREE.ExtrudeGeometry(panel,{depth:14,bevelEnabled:false}).rotateX(Math.PI/2);
  add(top,spruce,foot.x,foot.y).rotation.z = rise;
  const local = (d,h,z) => V(d,h,z).applyAxisAngle(V(0,0,1),rise).add(foot);
  const width = t => 175-120*t;
  // Flare the heel into the curved pedestal, keeping the string anchors fixed.
  function heel(p,depth) {
    const weight = Math.max(0,1-Math.max(0,p.y-175)/440)**2;
    p.x += 132*depth*weight;
    p.z *= 1+0.1*weight*4*depth*(1-depth);
    return p;
  }
  const shell = new THREE.CylinderGeometry(1,1,1,32,24);
  const attr = shell.attributes.position;
  for (let i = 0; i < attr.count; i++) {
    const t = attr.getY(i)+0.5;
    const depth = (1+attr.getX(i))/2;
    const p = heel(local(-45+t*(length+69),-13-depth*(160-58*t),attr.getZ(i)*width(t)),depth);
    attr.setXYZ(i,p.x,p.y,p.z);
  }
  shell.computeVertexNormals();
  add(shell,mahogany,0,0).castShadow = true;
  for (const dir of [-1,1]) {
    for (const [offset,height,mat] of [[0,-9,gold],[12,0,ebony],[20,0,gold],[47,-69,pale]]) {
      const pts = [0,0.5,1].map(t=>local(-45+t*(length+69),height,dir*(width(t)-offset)));
      pipe(pts,offset===0 ? 5 : 2.4,mat);
    }
    for (let j = 0; j < 11; j++) {
      const t = 0.126+j*0.08;
      const p = heel(local(-45+t*(length+69),-93+29*t,dir*width(t)),0.5);
      jewel(p.x,p.y,p.z,8,29,gold,-0.72);
      for (const sign of [-1,1]) jewel(p.x+sign*16,p.y-sign*16,p.z,5,18,pale,sign*0.43-0.72);
    }
  }
  pipe([foot,foot.clone().lerp(shoulder,0.5),shoulder],9,ebony);

  const path = neck.getPoints(lightweight ? 56 : 96);
  const band = (lower,upper,depth,z,mat) => {
    const outline = new THREE.Shape([...path.map(p=>new THREE.Vector2(p.x,p.y+upper)),
      ...path.slice().reverse().map(p=>new THREE.Vector2(p.x,p.y+lower))]);
    const g = new THREE.ExtrudeGeometry(outline,{depth,bevelThickness:2,bevelSize:2,bevelSegments:2});
    return add(g,mat,0,0,z);
  };
  band(-72,72,97,-48.5,mahogany).castShadow = true;
  band(-46,32,6,50,gold);
  for (const z of [-50,51]) for (const h of [-64,42,62]) {
    pipe(path.map(p=>V(p.x,p.y+h,z)),h===62 ? 5 : 3.6,pale);
  }
  // Join the short treble end of the neck to the soundbox.
  const joint = shoulder.x+10;
  add(box(82,205,110,31),mahogany,joint,1243);
  pin(joint,1318,58,39,13,gold);
  pin(joint,1318,67,29,10,ebony);
  for (let i=0;i<6;i++) {
    const a = Math.PI*i/3;
    jewel(joint+14*Math.sin(a),1318+14*Math.cos(a),74,5,12,pale,-a);
  }
  const endpoints = [];
  for (let i=0;i<47;i++) {
    const base = foot.clone().lerp(shoulder,(i+1)/49);
    const x = base.x - 54 + i*0.9;
    const j = path.findIndex(p=>p.x >= x);
    const a = path[j-1], b = path[j];
    const y = THREE.MathUtils.lerp(a.y,b.y,(x-a.x)/(b.x-a.x));
    pin(x,y+14,59,6,14,steel);
    pin(x,y-22,61,8,15,pale);
    pin(x,y-22,70,3.6,6,ebony);
    pin(base.x,base.y,0,6,24,gold);
    endpoints.push([base,V(x,y-22,70)]);
  }
  mergeStaticMeshes(fixed,[...fixed.children]);
  return { endpoints, pedals };
}
