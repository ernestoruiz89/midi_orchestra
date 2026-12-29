import { varnish } from './Varnish.js';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { polished } from './PolishedMetal.js';
import { mergeStaticMeshes } from './StaticMeshes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Millimetres from the saddle towards the nut. The same dimensions drive
// the neck taper, fretwire, tuning posts, strings and animated stops.
export function fretLayout(kind, variant) {
  const bass = kind === 'bass', acoustic = kind === 'acousticGuitar', banjo = kind === 'banjo';
  const nylon = variant === 'nylonGuitar', five = variant === 'fiveStringBass', fretless = variant === 'fretlessBass';
  const scale = bass ? 864 : banjo ? 670 : nylon ? 650 : 648;
  // Pitch order for the chord solver. The banjo's high drone runs along
  // the outside of the low D, terminating at the fifth fret.
  const tuning = banjo ? [50,55,59,62,67] : bass ? (five ? [23,28,33,38,43] : [28,33,38,43]) : [40,45,50,55,59,64];
  const starts = tuning.map((_, i) => banjo && i === 4 ? 5 : 0);
  const frets = Array.from({ length: (nylon ? 19 : bass || acoustic ? 20 : 22) + 1 }, (_, f) => scale * 2 ** (-f / 12));
  const stringX = (i, y) => {
    if (banjo) return (i === 4 ? -2.5 : i - 1.5) * THREE.MathUtils.lerp(10.7, 8.1, y / scale);
    return (i - (tuning.length - 1) / 2) * THREE.MathUtils.lerp(
      five ? 18.5 : bass ? 19.5 : 11.7, five ? 9.5 : bass ? 10.7 : nylon ? 8.6 : 7.6, y / scale);
  };
  return { bass, acoustic, banjo, nylon, five, fretless, tuning, starts, scale, frets, stringX };
}

export function buildFretted(parent, layout, index, buildBody, lightweight = false) {
  const { acoustic, bass, banjo, nylon, five, fretless, scale, frets, tuning, stringX } = layout;
  const colors = nylon ? [0xffc577, 0xe29c53] : acoustic ? [0xe39750, 0xca7038]
    : fretless ? [0xb85622, 0x984638] : five ? [0x177f78, 0x355fb0] : bass ? [0x17698c, 0x8b3445]
    : [0x167faf, 0xc52825, 0xf5ead4, 0x1a388d];
  const paint = varnish(colors[(index - 1) % colors.length], bass || acoustic ? 0.94 : 0.27, nylon ? 0.14 : acoustic ? 0.65 : 0.84);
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
    // Preserve the flat top and back. Averaging bevel normals into the
    // long triangles across the soundboard creates diagonal reflections.
    const { count } = g.groups[0];
    const smooth = toCreasedNormals(g, 0.82);
    const { normal, position } = smooth.attributes;
    for (let i=0; i<count; i++) normal.setXYZ(i,0,0,position.getZ(i)>0 ? 1 : -1);
    return add(smooth, mat, 0, 0, top - depth + bevel);
  }
  function trim(path, z, radius, mat) {
    const points = path.getSpacedPoints(lightweight ? 100 : 166).map(p => V(p.x,p.y,z));
    const curve = new THREE.CatmullRomCurve3(points, true);
    return add(new THREE.TubeGeometry(curve, lightweight ? 128 : 210, radius, lightweight ? 4 : 6, true), mat);
  }
  const head = new THREE.Shape();
  const halfNut = Math.abs(stringX(0, scale)) + 5.75;
  head.moveTo(-halfNut, 0);
  buildBody({ body: new THREE.Shape(), head, ...layout, add, block, disc, ring, rod,
    slab, trim, paint, back, ebony, ivory, steel, gold, black, maple, V, lightweight });

  const edge = y => Math.abs(stringX(0,y)) + 5.75;
  const left = y => banjo && y <= frets[5] ? stringX(4,y) - 5.5 : -edge(y);
  const lower = frets.at(-1) - 10;
  const board = new THREE.Shape();
  board.moveTo(left(lower), lower);
  if (banjo) {
    board.lineTo(left(frets[5]), frets[5]);
    board.quadraticCurveTo(left(frets[5]), frets[5]+13, -edge(frets[5]), frets[5]+17);
  }
  board.lineTo(-halfNut,scale);
  board.lineTo(halfNut,scale);
  board.lineTo(edge(lower),lower);
  board.closePath();
  slab(board, 3, 24, 2.8, acoustic || banjo ? back : maple);
  slab(board, 10, 8, 1.12, ebony);
  if (banjo || five || (acoustic && !nylon)) {
    // Follow the straight board edges and the banjo's short-string step.
    const points = board.getPoints(6);
    for (let i=1; i<points.length; i++) {
      const a = points[i-1], b = points[i];
      rod(V(a.x,a.y,6.7),V(b.x,b.y,6.7),1.15,ivory);
    }
  }
  block(0,scale,12.2,halfNut*2.07,5.1,7.6,1.3,ivory);
  for (let f = 1; f < frets.length; f++) {
    const y = frets[f], mid = (y + frets[f-1])/2;
    if (!fretless) rod(V(left(y),y,10.34),V(edge(y),y,10.34),1.45,steel);
    if (![3,5,7,9,12,15,17,19,21].includes(f)) continue;
    if (fretless || nylon) {
      // Side dots only. The unlined board stays clear for slides.
      for (const dy of (f === 12 ? [-4,4] : [0])) {
        add(new THREE.SphereGeometry(1.65, 8, 6), ivory, left(y)-0.5, (nylon ? mid : y)+dy, 7.1);
      }
    } else if (banjo || five) {
      const w = banjo ? 5 : 7;
      for (const x of (f === 12 ? [-9,9] : [0])) {
        add(new THREE.BoxGeometry(w,w,0.6), ivory,x,mid,10.2).rotation.z = Math.PI/4;
        if (banjo) {
          for (const dir of [-1,1]) disc(x + dir*5.6,mid,10.22,1.25,0.6,gold);
        }
      }
    } else {
      for (const x of (f === 12 ? [-10,10] : [0])) disc(x,mid,10.18,3.22,0.48,ivory);
    }
  }

  head.lineTo(-halfNut,0);
  const headPart = slab(head, 6, 19, 2.45, acoustic || banjo ? back : maple);
  headPart.position.y = scale;
  if (nylon || banjo || five) trim(head, 4, 1.3, ivory).position.y = scale;
  // Classical rollers, banjo pegs and the 3+2 bass machines are built with the head.
  if (!nylon && !banjo && !five) for (const i of tuning.keys()) {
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
