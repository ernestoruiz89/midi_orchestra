import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStaticMeshes } from './StaticMeshes.js';
import { polished } from './PolishedMetal.js';

const V = (x,y,z=0) => new THREE.Vector3(x,y,z);
const foldCount = 16;
const whiteCount = 24;
const pressed = new THREE.Color(0xff4905);
const lamp = new THREE.Color();
const blackKeys = [1,3,6,8,10];

function pearl(color) {
  const material = new THREE.MeshStandardMaterial({color,roughness:0.22,metalness:0.24});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vShell;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvShell = position;');
    shader.fragmentShader = 'varying vec3 vShell;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec2 p = vec2(vShell.x + 0.58*vShell.z, vShell.y) * 0.105;
      float veins = sin(p.x*1.24 + 3.5*sin(p.y*0.76 + sin(p.x))) + 0.4*cos(p.y*2.41+p.x);
      float m = pow(0.5 + 0.5*sin(p.y + 1.8*veins + 0.5*sin(p.x*2.1)), 2.0);
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float edge = pow(1. - max(0., dot(normal,normalize(vViewPosition))), 2.0);
      float strip = 1. - smoothstep(0.,0.18,abs(r.y+0.46*r.x-0.6));
      outgoingLight = 0.29*outgoingLight + diffuseColor.rgb * (0.39 + 0.61*m);
      outgoingLight += vec3(0.56,0.79,1.0)*(0.065*m+0.31*edge+0.24*strip);
      #include <opaque_fragment>`);
  };
  return material;
}

// Alternating valleys and crests run continuously around all four faces.
// Both cases and the last cross-section use the same moving hinge.
function section(t,angle) {
  const a = angle*(1-2*t);
  return { x:(t-0.5)*(159+230*angle), c:Math.cos(a), s:Math.sin(a), a };
}

function bellows(root) {
  const geometry = new THREE.BufferGeometry();
  const faces = [], colors = [], vertices = [];
  const weave = new THREE.Color(0x8f2032), crease = new THREE.Color(0x240e20);
  const piping = new THREE.Color(0x161322), tip = new THREE.Color(0xffb947);
  const profiles = [];
  for (let j=0;j<=foldCount*2;j++) {
    const peak = j%2===1;
    const h = peak ? 193 : 175, d = peak ? 103 : 84;
    const points = [[h,d-18],[h,d-4],[h-4,d],[h-21,d],[h-24,d],
      [-h+24,d],[-h+21,d],[-h+4,d],[-h,d-4],[-h,d-18]];
    profiles.push([...points,...points.map(([y,z])=>[-y,-z])]);
    for (const [y,z] of profiles[j]) {
      const col = peak ? Math.abs(y)>h-22 ? tip : piping : j%4 ? weave : crease;
      vertices.push(0,y,z);
      colors.push(col.r,col.g,col.b);
    }
  }
  const size = profiles[0].length;
  for (let j=0;j<profiles.length-1;j++) for (let k=0;k<size;k++) {
    const a=j*size+k, b=j*size+(k+1)%size;
    faces.push(a,b,a+size,b,b+size,a+size);
  }
  const pos = new THREE.Float32BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces);
  const cloth = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:0.62,side:THREE.DoubleSide,flatShading:true
  }));
  cloth.frustumCulled = false;
  root.add(cloth);

  // Polished bands and corner caps follow the opening angle of each pleat.
  const rib = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({color:0x141018,roughness:0.47});
  const brass = polished(0xffc76a);
  for (const sign of [-1,1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.8,381,4),dark);
    bar.position.z = sign*103;
    rib.add(bar);
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.8,4,207),dark);
    top.position.y = sign*193;
    rib.add(top);
    for (const z of [-1,1]) {
      const cap = new THREE.Mesh(new RoundedBoxGeometry(6,24,23,1,2),brass);
      cap.position.set(0,sign*183,z*94);
      rib.add(cap);
    }
  }
  mergeStaticMeshes(rib,[...rib.children]);
  const ribs = Array.from({length:foldCount},()=>rib.clone());
  root.add(...ribs);
  return {cloth,ribs, pose(angle) {
    profiles.forEach((row,j)=>{
      const {x,c,s,a} = section(j/(2*foldCount),angle);
      row.forEach(([y,z],k)=>pos.setXYZ(j*size+k,x-s*(y+193),c*(y+193)-193,z));
      if (j%2) {
        const band = ribs[(j-1)/2];
        band.position.set(x-s*193,c*193-193,0);
        band.rotation.z = a;
      }
    });
    pos.needsUpdate = true;
  }};
}

export class Accordion3D {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'accordion';
    this.group.position.y = 1.21;
    this.root = new THREE.Group();
    this.root.scale.setScalar(0.00152);
    this.group.add(this.root);
    this.trebleKeys = [];
    this.bassButtons = [];
    this.activeNotes = [];
    this.bellows = bellows(this.root);
    this._buildCases();
    this.hoverTime = 0;
    this.reset();
    scene.add(this.group);
  }

  _buildCases() {
    const violet = pearl(0x623b96), ivory = pearl(0xffefd2);
    const chrome = polished(0xd2e4ef), gold = polished(0xffcb68);
    const black = new THREE.MeshStandardMaterial({color:0x110f19,roughness:0.32});
    const leather = new THREE.MeshStandardMaterial({color:0x301922,roughness:0.61});
    const box = (w,h,d,r=2)=>new RoundedBoxGeometry(w,h,d,1,r);
    for (const sign of [-1,1]) {
      const side = new THREE.Group();
      this.root.add(side);
      const fixed = new THREE.Group();
      side.add(fixed);
      function add(geom,mat,x,y,z) {
        const mesh = new THREE.Mesh(geom,mat);
        mesh.position.set(x,y,z);
        fixed.add(mesh);
        return mesh;
      }
      const disc = (x,y,z,r,d,mat) => add(new THREE.CylinderGeometry(r,r,d,16).rotateX(Math.PI/2),mat,x,y,z);
      const rail = (points,r,mat) => add(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),Math.max(12,points.length*2),r,6),mat,0,0,0);
      const width = sign<0 ? 196 : 146;
      add(box(width,406,216,15),violet,sign*width/2,0,0).castShadow = true;
      for (const x of [6,16,width-8]) add(box(3,404,218,1),x===16 ? gold : chrome,sign*x,0,0);
      for (const dir of [-1,1]) {
        add(box(width-6,7,211,3),chrome,sign*width/2,197*dir,0);
        add(box(width-12,3,215,1),gold,sign*width/2,188*dir,0);
        for (const x of [28,width-24]) disc(sign*x,dir*182,108,3.5,3,chrome);
      }

      if (sign<0) {
        this.trebleGroup = side;
        // Black mesh behind a scalloped Art Deco grille with a central rosette.
        add(box(65,332,10,5),black,-54,0,111);
        for (let y=-153;y<=153;y+=9) add(new THREE.BoxGeometry(58,1.3,2),chrome,-54,y,116);
        for (const dir of [-1,1]) {
          for (const lateral of [-1,1]) {
            const v = (dx,y)=>V(-54+lateral*dx,dir*y,120);
            for (let k=0;k<3;k++) rail([v(26-k*7,159),v(27-k*8,115),v(11-k*4,73),v(26-k*5,30),v(25-k*7,6)],2,k===1 ? gold : chrome);
          }
          disc(-54,dir*111,121,8,4,gold);
          disc(-54,dir*111,124,5,3,violet);
        }
        disc(-54,0,119,26,6,gold);
        disc(-54,0,123,22,4,black);
        for (let j=0;j<8;j++) {
          const a = j*Math.PI/4;
          add(box(4.5,13,3,1.4),ivory,-54+12*Math.sin(a),12*Math.cos(a),126).rotation.z = -a;
        }
        disc(-54,0,127,6,5,gold);
        for (let j=0;j<7;j++) {
          const y = (j-3)*27;
          add(box(17,24,10,4),black,-98,y,116);
          add(box(14,21,6,3),ivory,-98,y,121);
          for (let k=0;k<3;k++) if ((j+1)&(1<<k)) disc(-98,y+5*(k-1),124,1.7,1,black);
        }
        add(box(90,356,16,5),black,-151,0,114);
        const step = 334/whiteCount;
        const naturals = box(80,step-0.8,9,1.5), sharps = box(47,step*0.6,11,1.6);
        let n = 0;
        for (let midi=53;midi<=93;midi++) {
          const isBlack = blackKeys.includes(midi%12);
          const hinge = new THREE.Group();
          hinge.position.set(-111,167-(n+(isBlack ? 0 : 0.5))*step,isBlack ? 134 : 124);
          const key = new THREE.Mesh(isBlack ? sharps : naturals,
            new THREE.MeshStandardMaterial({color:isBlack ? 0x14121a : 0xfff6e3,roughness:0.23,emissive:0xffa52c}));
          key.userData.keyboardKey = true;
          key.position.x = isBlack ? -23.5 : -40;
          hinge.add(key);
          side.add(hinge);
          this.trebleKeys.push({midi,isBlack,hinge,mesh:key});
          if (!isBlack) n++;
        }
      } else {
        this.bassGroup = side;
        add(box(111,342,9,4),black,81,0,110);
        add(box(105,336,6,3),violet,81,0,114);
        const button = new THREE.CylinderGeometry(5,5.4,11,12).rotateX(Math.PI/2);
        this.buttons = new THREE.InstancedMesh(button,ivory,120);
        this.buttons.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        side.add(this.buttons);
        // Six Stradella rows. The two bass rows are offset by a major third.
        for (let col=0;col<20;col++) for (let row=0;row<6;row++) {
          const x = 40+row*16, y = (col-9.5)*15.4+(row-2.5)*4.3;
          const marked = row===1 && [6,10,14].includes(col);
          disc(x,y,117,6.4,2,marked ? gold : black);
          const index = this.bassButtons.length;
          const matrix = new THREE.Matrix4().makeTranslation(x,y,124);
          this.buttons.setMatrixAt(index,matrix);
          this.bassButtons.push({index,matrix,marked,row,col,pc:((col-10)*7+120+(row===0?4:0))%12});
        }
        rail([V(124,-169,0),V(183,-146,0),V(202,0,0),V(183,146,0),V(124,169,0)],12,leather);
        for (const y of [-166,166]) add(box(17,31,34,4),gold,149,y,0);
      }
      mergeStaticMeshes(fixed,[...fixed.children]);
    }
  }

  _touches() {
    const bass = new Set();
    for (const k of this.trebleKeys) k.down = false;
    for (const b of this.bassButtons) b.down = false;
    for (const {pitch} of this.activeNotes) {
      if (pitch<53) bass.add(pitch%12);
      else {
        let value = pitch;
        while (value>93) value-=12;
        this.trebleKeys[value-53].down = true;
      }
    }
    const buttonFor = (pc,row) => {
      const matches = this.bassButtons.filter(b=>b.pc===pc && b.row===row);
      return matches.reduce((a,b)=>Math.abs(a.col-10)<Math.abs(b.col-10) ? a : b);
    };
    for (const pc of bass) {
      buttonFor(pc,1).down = true;
      const has = interval => bass.has((pc+interval)%12);
      const chord = has(3) && has(6) ? 5 : has(4) && has(10) ? 4 :
        has(3) && has(7) ? 3 : has(4) && has(7) ? 2 : null;
      if (chord) buttonFor(pc,chord).down = true;
    }
  }

  onNoteOn(pitch,velocity=0.8,time=0,track,duration=0.5) {
    this.activeNotes.push({pitch,velocity,track,end:time+duration});
    this.accent = Math.min(1,this.accent+velocity*0.75);
    this._touches();
    for (const control of this.controls) {
      if (control.down) control.hold = 0.065;
    }
  }

  onNoteOff(pitch,force,track) {
    if (force) return this.reset();
    let i = -1;
    this.activeNotes.forEach((n,j)=>{
      if (n.pitch===pitch && n.track===track && (i<0 || n.end<this.activeNotes[i].end)) i = j;
    });
    if (i<0) return;
    this.activeNotes.splice(i,1);
    this._touches();
  }

  reset() {
    this.activeNotes.length = 0;
    this.angle = 0.065;
    this.speed = this.accent = 0;
    this.direction = 1;
    this.controls = [...this.trebleKeys,...this.bassButtons];
    for (const control of this.controls) {
      control.down = false;
      control.hold = control.travel = 0;
      this._move(control);
    }
    this.update(0);
  }

  _move(control) {
    const {travel,hinge} = control;
    if (hinge) {
      hinge.rotation.y = -travel*(control.isBlack ? 0.155 : 0.115);
      control.mesh.material.emissiveIntensity = 0.64*travel;
    } else {
      control.matrix.elements[14] = 124-6.5*travel;
      this.buttons.setMatrixAt(control.index,control.matrix);
      const light = lamp.setHex(control.marked ? 0xfbb52b : 0xffffff).lerp(pressed,travel);
      this.buttons.setColorAt(control.index,light);
      this.buttons.instanceMatrix.needsUpdate = true;
      this.buttons.instanceColor.needsUpdate = true;
    }
  }

  update(dt) {
    this.hoverTime += dt;
    const velocity = this.activeNotes.at(-1)?.velocity || 0;
    this.speed = THREE.MathUtils.damp(this.speed,velocity ? 0.23+0.21*velocity : 0,velocity ? 9 : 4,dt);
    this.angle += this.direction*this.speed*dt;
    if (this.angle>=0.32 || this.angle<=0.05) {
      this.direction = this.angle>=0.32 ? -1 : 1;
      this.angle = THREE.MathUtils.clamp(this.angle,0.05,0.32);
    }
    if (!velocity && this.speed<0.01) this.angle = THREE.MathUtils.damp(this.angle,0.065,2,dt);
    this.accent *= Math.exp(-12*dt);
    const angle = this.angle+0.029*this.accent;
    if (Math.abs(angle-(this.poseAngle ?? -1))>0.00001) {
      this.poseAngle = angle;
      this.bellows.pose(angle);
      for (const [t,side] of [[0,this.trebleGroup],[1,this.bassGroup]]) {
        const {x,c,s,a} = section(t,angle);
        side.position.set(x-s*193,c*193-193,0);
        side.rotation.z = a;
      }
    }
    for (const control of this.controls) {
      const down = control.down || control.hold>0;
      control.hold = Math.max(0,control.hold-dt);
      if (!down && !control.travel) continue;
      control.travel = THREE.MathUtils.damp(control.travel,down ? 1 : 0,down ? 62 : 36,dt);
      if (control.travel<0.001) control.travel = 0;
      this._move(control);
    }
    this.root.position.y = 0.008*Math.sin(this.hoverTime*1.63);
    this.root.rotation.set(-0.075,0.13+0.042*Math.sin(this.hoverTime),0.05*this.direction*this.speed);
  }
}
