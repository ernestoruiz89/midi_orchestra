import * as THREE from 'three';

// Resting keys share one draw per material group, including in shadow passes.
// Sounding keys retain their individual pivots, materials and GSAP animations.
export function batchRestingKeys(keybed, keyboard, white, black) {
  const all = Object.values(keyboard);
  for (const isBlack of [false, true]) {
    const keys = all.filter(key => key.isBlack === isBlack);
    if (!keys.length) continue;
    const first = keys[0];
    const surface = isBlack ? black : white;
    // The piano's white key has contrasting side faces. Preserve these.
    const material = Array.isArray(first.mesh.material)
      ? first.mesh.material.map(face => face === first.mat ? surface : face)
      : surface;
    const batch = new THREE.InstancedMesh(first.mesh.geometry, material, keys.length);
    batch.castShadow = first.mesh.castShadow;
    batch.receiveShadow = first.mesh.receiveShadow;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.count = 0;
    const rest = { batch, keys: [] };
    for (const key of keys) {
      // A key must not vanish when switching from the row to its moving mesh.
      key.mesh.userData.keyboardKey = true;
      key.mesh.updateMatrix();
      key.restMatrix = key.mesh.matrix.clone();
      if (key.pivot) {
        key.pivot.updateMatrix();
        key.restMatrix.premultiply(key.pivot.matrix);
      }
      key.rest = rest;
      restKey(key);
    }
    // The full row encloses every later subset, even when all keys are down.
    batch.computeBoundingSphere();
    batch.computeBoundingBox();
    keybed.add(batch);
  }
}

export function restKey(key) {
  const object = key.pivot || key.mesh;
  if (!object.visible || key.activeCount) return;
  const { batch, keys } = key.rest;
  key.restIndex = keys.length;
  keys.push(key);
  batch.setMatrixAt(key.restIndex, key.restMatrix);
  batch.count = keys.length;
  batch.instanceMatrix.needsUpdate = true;
  object.visible = false;
}

export function animateKey(key) {
  const object = key.pivot || key.mesh;
  if (object.visible) return;
  const { batch, keys } = key.rest;
  const last = keys.pop();
  if (last !== key) {
    // Fill the vacant instance without shifting the rest of the row.
    last.restIndex = key.restIndex;
    keys[last.restIndex] = last;
    batch.setMatrixAt(last.restIndex, last.restMatrix);
    batch.instanceMatrix.needsUpdate = true;
  }
  batch.count = keys.length;
  object.visible = true;
}
