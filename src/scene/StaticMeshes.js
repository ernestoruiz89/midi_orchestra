import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Batch rigid, opaque parts before the first render. Geometry is copied in
// the anchor's local space, so the anchor can still move with the instrument.
export function mergeStaticMeshes(anchor, meshes) {
  const batches = new Map();
  for (const mesh of meshes) {
    if (!mesh.isMesh || mesh.isInstancedMesh || mesh.children.length || !mesh.visible ||
        Array.isArray(mesh.material) || mesh.material.transparent) continue;
    const g = mesh.geometry;
    const key = [mesh.material.id, mesh.castShadow, mesh.receiveShadow,
      !!g.index, Object.keys(g.attributes).sort().join(',')].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(mesh);
  }
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    const first = batch[0];
    const parts = batch.map(mesh => {
      // These are new models. None of the input geometries has been uploaded
      // yet, and geometries can also be shared with other, unbatched meshes.
      const transform = new THREE.Matrix4();
      for (let node = mesh; node !== anchor; node = node.parent) {
        node.updateMatrix();
        transform.premultiply(node.matrix);
      }
      return mesh.geometry.clone().applyMatrix4(transform);
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    const merged = new THREE.Mesh(geometry, first.material);
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    for (const mesh of batch) mesh.removeFromParent();
    anchor.add(merged);
  }
}
