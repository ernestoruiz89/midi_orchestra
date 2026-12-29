import * as THREE from 'three';

export function pistonDetails(model, kind) {
  const tuba = kind === 'tuba';
  const steel = model.finishes.nickel;
  const ring = pistonRing(steel);
  for (const { group } of model.valves) {
    const x = group.position.x;
    const radius = tuba ? 0.0162 : 0.0155;
    const top = tuba ? 0.062 : 0.058;
    for (const offset of [-0.003, 0.003]) {
      ring(group.parent, radius, x, top + offset, 0);
      ring(group.parent, tuba ? radius : 0.0145, x, -top + offset, 0);
    }
    ring(group.parent, 0.014, x, -0.044, 0);
    ring(group, 0.011, 0, tuba ? 0.036 : 0.029, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0068, 0.004, 24), steel);
    collar.position.set(x, group.position.y + 0.0015, 0);
    group.parent.add(collar);
  }
}

export function pistonRing(steel) {
  return (parent, radius, x, y, z, thickness = 0.0007) => {
    const bead = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 6, 32), steel);
    bead.rotation.x = Math.PI / 2;
    bead.position.set(x, y, z);
    parent.add(bead);
  };
}
