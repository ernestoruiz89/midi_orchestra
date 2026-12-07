import * as THREE from 'three';

// Extrusions repeat vertices at material, normal and UV seams. The opaque
// depth pass needs only identical XYZ positions, with no rounding tolerance.
function shadowGeometry(g) {
  const result = new THREE.BufferGeometry();
  const position = g.attributes.position;
  if (g.index) {
    result.setAttribute('position', position);
    result.setIndex(g.index);
  } else {
    const vertices = [];
    const index = [];
    const ids = new Map();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const key = x + ',' + y + ',' + z;
      if (!ids.has(key)) {
        ids.set(key, vertices.length / 3);
        vertices.push(x, y, z);
      }
      index.push(ids.get(key));
    }
    result.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    result.setIndex(index);
  }
  return result;
}

// One multi-draw per side per light. The color pass keeps the original
// materials, while the depth pass only needs positions and world matrices.
export class StageShadows {
  constructor(renderer, scene, depth) {
    this.depth = depth;
    this.scene = scene;
    this.root = new THREE.Group();
    this.batches = [];
    this.instances = new Map();
    const shadows = renderer.shadowMap;
    const render = shadows.render.bind(shadows);
    shadows.render = (lights, source, camera) => {
      if (source !== scene || !shadows.enabled || !lights.length || !this.batches.length) {
        return render(lights, source, camera);
      }
      render(lights, this.collect(camera), camera);
    };
  }

  rebuild() {
    this.root.children.length = 0;
    this.instances.clear();
    for (const batch of this.batches) {
      batch.dispose();
      batch.material.dispose();
    }
    this.batches.length = 0;
    const groups = new Map();
    this.scene.traverse(mesh => {
      if (!mesh.castShadow || !mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh ||
          mesh.customDepthMaterial !== this.depth || Array.isArray(mesh.material) ||
          mesh.material.wireframe || mesh.material.shadowSide !== null ||
          mesh.morphTargetInfluences || mesh.geometry.drawRange.count !== Infinity) return;
      const side = mesh.material.side;
      if (!groups.has(side)) groups.set(side, []);
      groups.get(side).push(mesh);
    });
    for (const [side, meshes] of groups) {
      if (meshes.length < 4) continue;
      const geometries = new Map();
      for (const { geometry } of meshes) {
        if (!geometries.has(geometry)) geometries.set(geometry, shadowGeometry(geometry));
      }
      let vertices = 0, indices = 0;
      for (const g of geometries.values()) {
        vertices += g.attributes.position.count;
        indices += g.index.count;
      }
      const batch = new THREE.BatchedMesh(meshes.length, vertices, indices, new THREE.MeshBasicMaterial({ side }));
      batch.customDepthMaterial = this.depth;
      batch.castShadow = true;
      batch.sortObjects = false;
      // BatchedMesh culls each instance against each shadow camera.
      batch.frustumCulled = false;
      this.batches.push(batch);
      const ids = new Map();
      for (const [g, positions] of geometries) ids.set(g, batch.addGeometry(positions));
      for (const mesh of meshes) {
        const id = batch.addInstance(ids.get(mesh.geometry));
        this.instances.set(mesh, { batch, id, visible: false });
      }
    }
  }

  collect(camera) {
    // Borrow the originals for special casters (instanced keys, cutouts,
    // etc.). Never reparent them or modify their transforms.
    const list = this.root.children;
    list.length = 0;
    list.push(...this.batches);
    this.scene.traverseVisible(mesh => {
      if (!mesh.castShadow || !mesh.isMesh || !mesh.layers.test(camera.layers)) return;
      const item = this.instances.get(mesh);
      if (!item || mesh.matrixWorld.determinant() < 0) {
        list.push(mesh);
      } else if (mesh.material.visible) {
        item.batch.setMatrixAt(item.id, mesh.matrixWorld);
        item.visible = true;
      }
    });
    for (const item of this.instances.values()) {
      item.batch.setVisibleAt(item.id, item.visible);
      item.visible = false;
    }
    return this.root;
  }
}
