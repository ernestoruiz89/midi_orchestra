import * as THREE from 'three';

export function buildElectricBody({ body, head, bass, tuning, stringX, block, disc, ring, rod, slab, trim,
  paint, steel, ivory, gold, black, V }) {
  function screw(x, y, z) {
    disc(x,y,z,2.54,1.8,steel);
    block(x,y,z+1,3.7,0.72,0.45,0.16,black).rotation.z = 0.51;
  }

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

  const h = bass ? 200 : 177;
  head.bezierCurveTo(-22,30,-43,14,-38,48);
  head.lineTo(3,h-20);
  head.bezierCurveTo(17,h+17,59,h-4,40,h-41);
  head.bezierCurveTo(8,h-86,41,45,24,0);
}
