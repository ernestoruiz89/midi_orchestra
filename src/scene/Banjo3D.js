import * as THREE from 'three';
import { Fretted3D } from './Fretted3D.js';

// A fine frosted finish, darker where the membrane meets the tone ring.
function vellum() {
  const skin = new THREE.MeshStandardMaterial({ color:0xf3e5c9, roughness:0.74 });
  skin.defines = { USE_UV: '' };
  skin.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = 2.0*vUv-1.0;
      float edge = smoothstep(0.7,1.0,length(p));
      float textureGrain = fract(sin(dot(floor(p*320.),vec2(41.8,19.3))) * 18433.37);
      float shade = 0.84 - 0.29*edge + 0.087*textureGrain;
      shade -= 0.14*(1.0-smoothstep(0.,0.29,length(p+vec2(0.0,0.35))));
      outgoingLight = diffuseColor.rgb*shade + 0.17*outgoingLight;
      #include <opaque_fragment>`);
  };
  return skin;
}

const potY = 49;
const radius = 140;

function buildBody({ head, add, block, disc, ring, rod, V, frets, scale, tuning, stringX,
  back, ebony, ivory, gold, steel, black, maple, lightweight }) {
  // Turned resonator, tone ring and nickel-plated flange.
  const profile = [[0,-93],[126,-93],[151,-87],[162,-78],[163,-67],[161,-40],
    [155,-37],[154,-72],[128,-83],[0,-86]].map(p => new THREE.Vector2(...p));
  add(new THREE.LatheGeometry(profile, lightweight ? 48 : 80).rotateX(Math.PI/2),back,0,potY,0).castShadow = true;
  for (const [r,z,w,mat] of [[162,-75,1.6,ivory],[162,-46,2,ivory],[109,-94,1.4,gold],
    [141,-38,3,steel],[150,-36,3,steel],[143,-16,2,gold],[144,1,4.2,steel],[139,1,1.8,gold]]) {
    ring(0,potY,z,r,w,mat);
  }
  add(new THREE.CylinderGeometry(141,141,52,64).rotateX(Math.PI/2),ebony,0,potY,-28);
  add(new THREE.CylinderGeometry(158,158,4,64).rotateX(Math.PI/2),steel,0,potY,-37);
  add(new THREE.CylinderGeometry(144,144,14,64).rotateX(Math.PI/2),steel,0,potY,-8);
  for (let i = 0; i < 24; i++) {
    const a = (i+0.5)*Math.PI/12;
    const point = (r,z) => V(r*Math.cos(a),potY+r*Math.sin(a),z);
    const p = point(151,-12);
    // Bent J-hooks grip the tension hoop and screw through the flange.
    rod(point(151,-53),point(151,0),2.3,steel);
    rod(point(151,0),point(144,4),2.4,steel);
    disc(p.x,p.y,-31,4.3,7,gold);
    add(new THREE.CylinderGeometry(4.6,4.6,12,6).rotateX(Math.PI/2),steel,p.x,p.y,-44);
    disc(p.x,p.y,0,2.4,3,steel);
    const b = a + Math.PI/24;
    block(150*Math.cos(b),potY+150*Math.sin(b),-34.6,8,21,1.2,3,black).rotation.z = b;
  }
  // Three-foot maple bridge and ebony crown resting on the skin.
  for (const x of [-28,0,28]) {
    block(x,0,5,11,6,10,1.5,maple);
    block(x,0,1,15,8,2,0.8,ebony);
  }
  block(0,0,10,76,6,6,2,maple);
  block(0,0,14,74,5,3,1,ebony);
  block(0,-77,6,63,34,8,3,steel);
  for (const i of tuning.keys()) {
    const x = stringX(i,0);
    const anchor = x*0.83;
    disc(anchor,-80,11,3,3,black);
    rod(V(anchor,-80,12),V(x,0,16),0.78,steel);
    block(anchor,-68,11,6.3,6.3,1.6,1,gold).rotation.z = Math.PI/4;
  }

  // Ebony peghead, scalloped crown and four rear-facing planetary tuners.
  head.bezierCurveTo(-22,28,-52,12,-39,51);
  head.bezierCurveTo(-29,74,-54,96,-32,117);
  head.bezierCurveTo(-20,108,-21,148,0,137);
  head.bezierCurveTo(21,148,20,108,32,117);
  head.bezierCurveTo(54,96,29,74,39,51);
  head.bezierCurveTo(52,12,22,28,18,0);
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1;
    const y = scale + 43 + 51*Math.min(i,3-i), x = 26*side;
    disc(x,y,-10,11,29,steel);
    disc(x,y,9,8,6,gold);
    disc(x,y,14,4.8,7,steel);
    block(x+side*11,y,-31,29,15,12,5,ivory);
    rod(V(stringX(i,scale),scale,16),V(x,y,15),0.78,steel);
  }
  for (let j = 0; j < 8; j++) {
    const a = j*Math.PI/4;
    add(new THREE.SphereGeometry(3,10,6),ivory,11*Math.cos(a),scale+73+11*Math.sin(a),7)
      .scale.set(1,1,0.4);
  }
  disc(0,scale+73,7,5,2,gold);
  const x = stringX(4,frets[5]), y = frets[5];
  disc(x,y,13,3.5,6,ivory);
  rod(V(x,y,16),V(x-11,y+10,6),0.75,steel);
  rod(V(x-19,y+10,0),V(x+7,y+10,0),7,steel);
  disc(x-11,y+10,6,4.2,7,gold);
  block(x-24,y+10,0,12,24,13,5,ivory);
}

export class Banjo3D extends Fretted3D {
  constructor(scene, options) {
    super(scene, 'banjo', buildBody, options);
    // Concentric rings share a fixed outer boundary. Animate only the
    // transverse displacement, leaving the hardware and neck rigid.
    const drum = new THREE.RingGeometry(0,radius,48,14);
    this.skin = new THREE.Mesh(drum, vellum());
    this.skin.position.y = potY;
    this.model.add(this.skin);
    const pos = drum.attributes.position;
    pos.setUsage(THREE.DynamicDrawUsage);
    this.modes = Float32Array.from({ length: pos.count }, (_, i) => {
      const r = Math.hypot(pos.getX(i), pos.getY(i))/radius;
      return (1-r*r)*Math.cos(4.1*r);
    });
    this.reset();
  }

  onNoteOn(...args) {
    super.onNoteOn(...args);
    this.impact = Math.max(this.impact, this.stroke.velocity);
    this.sinceHit = 0;
  }

  reset() {
    this.impact = this.sinceHit = 0;
    super.reset();
    if (this.skin) this._flex(0);
  }

  _flex(amount) {
    const pos = this.skin.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i,this.modes[i]*amount);
    pos.needsUpdate = true;
    this.skin.geometry.computeVertexNormals();
  }

  update(dt) {
    super.update(dt);
    if (!this.impact) return;
    this.sinceHit += dt;
    this.impact *= Math.exp(-9*dt);
    if (this.impact < 0.003) this.impact = 0;
    this._flex(3.2*this.impact*Math.sin(71*this.sinceHit));
  }
}
