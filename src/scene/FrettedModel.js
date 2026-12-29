import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { polished } from './PolishedMetal.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Millimetres from the saddle towards the nut. The same dimensions drive
// the neck taper, fretwire, tuning posts, strings and animated stops.
export function fretLayout(kind) {
  const bass = kind === 'bass', acoustic = kind === 'acousticGuitar';
  const scale = bass ? 864 : 648;
  const tuning = bass ? [28, 33, 38, 43] : [40, 45, 50, 55, 59, 64];
  const frets = Array.from({ length: (bass || acoustic ? 20 : 22) + 1 }, (_, f) => scale * 2 ** (-f / 12));
  const stringX = (i, y) => (i - (tuning.length - 1) / 2) * THREE.MathUtils.lerp(
    bass ? 19.5 : 11.7, bass ? 10.7 : 7.6, y / scale);
  return { bass, acoustic, tuning, scale, frets, stringX };
}

function varnish(color, grain, burst) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.28 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.fibre = { value: grain };
    shader.uniforms.burst = { value: burst };
    shader.vertexShader = 'varying vec3 vBoard;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBoard = position;');
    shader.fragmentShader = 'varying vec3 vBoard; uniform float fibre, burst;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
      float edge = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.), 3.0);
      float x = vBoard.x + 0.6*sin(0.031*vBoard.y) + 1.7*sin(vBoard.y*0.011 + vBoard.x*0.035);
      float grain = (sin(x*1.03 + sin(x*0.24)) + 0.6*sin(x*2.45)) * (1.-smoothstep(0.34,2.2,fwidth(x)));
      float flame = sin(vBoard.y*0.19 + sin(x*0.031)*1.4 + abs(x)*0.038);
      float tint = 1. + fibre*(0.106*grain + 0.079*sin(x*0.22)) + 0.038*flame;
      float rim = smoothstep(0.61,1.10,length(vec2(vBoard.x/184., (vBoard.y-73.)/255.)));
      vec3 lacquer = diffuseColor.rgb * tint * (1. - burst*rim);
      float strip = 1. - smoothstep(0.0,0.16,abs(r.y+0.52*r.x-0.35));
      float lights = 1. - smoothstep(0.01,0.11,abs(abs(r.x)-0.74));
      outgoingLight = lacquer*(0.58 + 0.42*smoothstep(-0.7,0.94,r.y)) + 0.057*outgoingLight;
      outgoingLight += vec3(0.65,0.81,1.)*(0.10*strip + 0.17*lights + 0.24*edge);
      #include <opaque_fragment>`);
  };
  return mat;
}

function outline(acoustic, bass) {
  const s = new THREE.Shape();
  if (acoustic) {
    s.moveTo(0, -160);
    for (const d of [-1, 1]) {
      const curves = [[120,-160,198,-104,198,-8], [198,63,113,78,120,150],
        [123,187,154,209,145,267], [138,326,78,353,0,353]];
      if (d < 0) for (const [a,b,c,e,x,y] of curves) s.bezierCurveTo(-a,b,-c,e,-x,y);
      else for (let i = 3; i >= 0; i--) {
        const [a,b,c,e] = curves[i];
        s.bezierCurveTo(c,e,a,b,...(i ? curves[i-1].slice(4) : [0,-160]));
      }
    }
  } else if (bass) {
    s.moveTo(0, -81);
    s.bezierCurveTo(-120,-93,-181,-11,-162,78);
    s.bezierCurveTo(-146,145,-88,175,-118,277);
    s.bezierCurveTo(-145,365,-113,444,-83,455);
    s.bezierCurveTo(-45,464,-82,303,-10,301);
    s.bezierCurveTo(63,292,66,330,92,350);
    s.bezierCurveTo(130,381,151,336,125,269);
    s.bezierCurveTo(82,161,170,119,168,34);
    s.bezierCurveTo(167,-55,81,-82,0,-81);
  } else {
    s.moveTo(0,-142);
    s.bezierCurveTo(-117,-149,-179,-84,-165,23);
    s.bezierCurveTo(-155,95,-95,121,-134,217);
    s.bezierCurveTo(-152,267,-126,363,-78,366);
    s.bezierCurveTo(-44,368,-91,246,-15,238);
    s.bezierCurveTo(58,226,55,261,92,287);
    s.bezierCurveTo(126,309,152,277,126,217);
    s.bezierCurveTo(91,120,163,89,168,2);
    s.bezierCurveTo(172,-93,104,-147,0,-142);
  }
  return s;
}

export function buildFretted(parent, layout, index, lightweight = false) {
  const { acoustic, bass, scale, frets, tuning, stringX } = layout;
  const colors = acoustic ? [0xe59749, 0xb5612a, 0xf4b774, 0x854024]
    : bass ? [0x125672, 0x343440] : [0x167faf, 0xc52825, 0xf5ead4, 0x1a388d];
  const paint = varnish(colors[(index - 1) % colors.length], acoustic ? 1 : 0.27, acoustic ? 0.57 : 0.84);
  const back = varnish(0x502215, 0.93, 0.25);
  const maple = varnish(0xce8847, 0.9, 0);
  const ebony = varnish(0x2b1612, 0.65, 0.14);
  const ivory = varnish(0xf4e2bc, 0.025, 0);
  const steel = polished(0xd6e2ed), gold = polished(0xfabb54);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 0.38 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b0504 });
  const fixed = new THREE.Group();
  parent.add(fixed);
  function add(g, mat, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(g, mat);
    part.position.set(x, y, z);
    fixed.add(part);
    return part;
  }
  // Spend fewer vertices on the bevels of small fittings. Keep the fret
  // positions, string meshes, body contours and animated mechanisms intact.
  const block = (x, y, z, w, h, d, radius, mat) =>
    add(new RoundedBoxGeometry(w, h, d, lightweight ? 1 : 2, radius), mat, x, y, z);
  const disc = (x, y, z, radius, depth, mat) =>
    add(new THREE.CylinderGeometry(radius, radius, depth, lightweight && radius < 16 ? 12 : 24).rotateX(Math.PI / 2), mat, x, y, z);
  const ring = (x, y, z, radius, width, mat) =>
    add(new THREE.TorusGeometry(radius, width, lightweight ? 5 : 8,
      lightweight ? (radius < 16 ? 16 : 40) : 64), mat, x, y, z);
  function rod(a, b, radius, mat) {
    const part = add(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 10), mat);
    part.position.lerpVectors(a, b, 0.5);
    part.quaternion.setFromUnitVectors(V(0,1,0), b.clone().sub(a).normalize());
  }
  function screw(x, y, z) {
    disc(x,y,z,2.54,1.8,steel);
    block(x,y,z+1,3.7,0.72,0.45,0.16,black).rotation.z = 0.51;
  }
  function slab(shape, top, depth, bevel, mat) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2*bevel, bevelSegments: lightweight ? 2 : 5,
      curveSegments: lightweight ? 12 : 20, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel });
    return add(toCreasedNormals(g, 0.82), mat, 0, 0, top - depth + bevel);
  }
  function trim(path, z, radius, mat) {
    const points = path.getPoints(18).map(p => V(p.x,p.y,z));
    const curve = new THREE.CatmullRomCurve3(points, true);
    return add(new THREE.TubeGeometry(curve, lightweight ? 128 : 210, radius, lightweight ? 4 : 6, true), mat);
  }
  const body = outline(acoustic, bass);
  if (acoustic) {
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
  } else {
    slab(body, 0, 48, 7.4, paint).castShadow = true;
    // Contoured multi-ply guard with a neck pocket and countersunk screws.
    const guard = new THREE.Shape();
    guard.moveTo(-41,-26);
    guard.bezierCurveTo(-100,82,-44,110,-93,223);
    guard.bezierCurveTo(-107,263,-87,300,-78,298);
    guard.bezierCurveTo(-57,236,-55,217,-30,215);
    guard.lineTo(34,215);
    guard.bezierCurveTo(73,213,77,241,106,254);
    guard.bezierCurveTo(132,235,72,172,116,75);
    guard.bezierCurveTo(141,0,93,-54,68,-44);
    guard.bezierCurveTo(38,-33,40,17,35,26);
    guard.lineTo(-32,26);
    guard.lineTo(-41,-26);
    const offset = bass ? 53 : 0;
    const guardPart = slab(guard, 3.2, 3.7, 1.2, bass ? black : ivory);
    guardPart.position.y = offset;
    trim(guard, 2.5, 1.25, bass ? ivory : black).position.y = offset;
    for (const [x,y] of [[-54,52],[-70,181],[56,194],[94,123],[104,47],[82,-22]]) screw(x,y+offset,3.8);

    const pickups = bass ? [[0,2,132],[2,2,102]] : [[0,6,49],[0,6,114],[0,6,179]];
    for (const [first,count,y] of pickups) {
      const x = (stringX(first,y)+stringX(first+count-1,y))/2;
      const width = bass ? 48 : 80;
      block(x,y,6,width+10,28,7,3,steel);
      block(x,y,10,width,23,7.2,3,black);
      for (let i = first; i < first+count; i++) {
        for (const dx of bass ? [-4,4] : [0]) disc(stringX(i,y)+dx,y,13.9,3.15,1.8,steel);
      }
      for (const side of [-1,1]) screw(x + side*(width/2+1.8),y,10);
    }
    block(0,-4,4,84,40,8,2.8,steel);
    for (const i of tuning.keys()) {
      const x = stringX(i,0);
      block(x,0,11,bass?14:9,16,8,2,steel);
      rod(V(x,-16,9),V(x,0,16),bass?1.06:0.73,steel);
      screw(x,-15,8.2);
    }
    for (const [x,y] of (bass ? [[84,96],[78,52]] : [[65,58],[81,24],[77,-14]])) {
      disc(x,y,8,13,10,black);
      disc(x,y,14,11.6,7,steel);
      ring(x,y,17.1,11.5,0.93,gold);
      block(x+2.8,y+4,17.8,1.66,8,1,0.47,black).rotation.z = -0.6;
    }
    if (!bass) {
      rod(V(26,-12,11),V(48,10,26),1.83,steel);
      rod(V(48,10,26),V(64,117,27),1.83,steel);
      rod(V(64,117,27),V(68,143,27),3.83,ivory);
      block(91,118,4.5,4,38,2,1,black).rotation.z = -0.37;
      block(92,120,9,6,10,12,2,steel);
    }
  }

  // Taper the board to the string spread at each fret rather than using a
  // rectangular neck. The fret markers sit midway between adjacent wires.
  const edge = y => Math.abs(stringX(0,y)) + 5.75;
  const lower = frets.at(-1) - 10;
  const board = new THREE.Shape();
  board.moveTo(-edge(lower),lower);
  board.lineTo(-edge(scale),scale);
  board.lineTo(edge(scale),scale);
  board.lineTo(edge(lower),lower);
  board.closePath();
  slab(board, 3, 24, 2.8, acoustic ? back : maple);
  slab(board, 10, 8, 1.12, ebony);
  block(0,scale,12.2,edge(scale)*2.07,5.1,7.6,1.3,ivory);
  for (let f = 1; f < frets.length; f++) {
    const y = frets[f];
    rod(V(-edge(y),y,10.34),V(edge(y),y,10.34),1.45,steel);
    if ([3,5,7,9,12,15,17,19,21].includes(f)) {
      for (const x of (f === 12 ? [-10,10] : [0])) disc(x,(y+frets[f-1])/2,10.18,3.22,0.48,ivory);
    }
  }

  // Six inline tuners on the electric, four on the bass, three per side
  // on the acoustic. Wind each string from the nut to its own capstan.
  const head = new THREE.Shape();
  const h = bass ? 200 : 177;
  head.moveTo(-24,0);
  if (acoustic) {
    head.bezierCurveTo(-24,27,-44,18,-40,46);
    head.lineTo(-37,153);
    head.bezierCurveTo(-32,172,-16,155,0,174);
    head.bezierCurveTo(16,155,32,172,37,153);
    head.lineTo(40,46);
    head.bezierCurveTo(44,18,24,27,24,0);
  } else {
    head.bezierCurveTo(-22,30,-43,14,-38,48);
    head.lineTo(3,h-20);
    head.bezierCurveTo(17,h+17,59,h-4,40,h-41);
    head.bezierCurveTo(8,h-86,41,45,24,0);
  }
  head.lineTo(-24,0);
  const headPart = slab(head, 6, 19, 2.45, acoustic ? back : maple);
  headPart.position.y = scale;
  for (const i of tuning.keys()) {
    const side = acoustic && i >= 3 ? 1 : -1;
    const x = acoustic ? 26 * side : -22 + i * (bass ? 11.5 : 7.9);
    const y = scale + (acoustic ? 48 + 38*Math.min(i,5-i) : 38 + (bass ? 39 : 23)*i);
    const length = acoustic ? 27 : 34;
    disc(x,y,8,7.4,4,steel);
    disc(x,y,12.4,4.1,8,gold);
    ring(x,y,14,4.22,0.75,steel);
    rod(V(stringX(i,scale),scale,16),V(x-side*3,y,14),0.7,steel);
    rod(V(x,y,-3),V(x+length*side,y,-3),2.22,steel);
    block(x+length*side,y,-3,12,bass?25:16,9,4,acoustic?ivory:steel);
  }
  if (acoustic) {
    for (const s of [-1,1]) {
      rod(V(0,scale+96,8),V(s*10,scale+115,8),1.25,gold);
      rod(V(0,scale+134,8),V(s*10,scale+115,8),1.25,gold);
    }
  }
  mergeStaticMeshes(fixed, [...fixed.children]);
  return paint;
}
