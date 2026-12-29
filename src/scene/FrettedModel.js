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

export function buildFretted(parent, layout, index, buildBody, lightweight = false) {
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
  const head = new THREE.Shape();
  head.moveTo(-24,0);
  buildBody({ body: new THREE.Shape(), head, bass, tuning, stringX, scale, add, block, disc, ring, rod,
    slab, trim, paint, back, ebony, ivory, steel, gold, black, V });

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
  mergeStaticMeshes(fixed, [...fixed.children]);
  return paint;
}
