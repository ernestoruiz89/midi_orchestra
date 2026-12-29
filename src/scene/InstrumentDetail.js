import * as THREE from 'three';
import gsap from 'gsap';

// Hide only sub-pixel hardware at a distance. Keep the original geometry,
// transforms, materials and animation visibility intact for close-ups.
export class InstrumentDetail {
  constructor(group) {
    this.group = group;
    this.localLights = group.children
      .filter(child => child.isPointLight && child.visible && child.layers.mask)
      .map(light => ({ light, intensity: light.intensity }));
    this.parts = [];
    this.center = new THREE.Vector3();
    this.scale = new THREE.Vector3();
    group.updateWorldMatrix(true, true);
    group.traverse(mesh => {
      if (!mesh.isMesh || !mesh.geometry || Array.isArray(mesh.material)) return;
      if (mesh.isInstancedMesh || mesh.userData.keyboardKey) return;
      // Translucent note markers, air effects and glows must keep animating.
      if (mesh.material.transparent || mesh.material.isMeshBasicMaterial) return;
      const geometry = mesh.geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      // The entire hierarchy was just updated. Avoid walking every ancestor
      // again for each screw, key and other small detail.
      this.scale.setFromMatrixScale(mesh.matrixWorld);
      const diameter = geometry.boundingSphere.radius * 2 * Math.max(this.scale.x, this.scale.y, this.scale.z);
      // Long strings, sticks, keys and instrument bodies are not micro-detail.
      if (diameter > 0 && diameter < 0.12) {
        this.parts.push({ mesh, sphere: geometry.boundingSphere, mask: mesh.layers.mask, hidden: false });
      }
    });
  }

  setVisible(visible) {
    this.group.visible = visible;
    // Removing a point light changes the shader for every mesh on stage.
    // During a rest, keep the local lights in the scene at zero
    // intensity. Reparenting with add() preserves their local offsets.
    for (const { light, intensity } of this.localLights) {
      const parent = visible ? this.group : this.group.parent;
      if (parent && light.parent !== parent) parent.add(light);
      light.intensity = visible ? intensity : 0;
    }
  }

  detachLights() {
    for (const { light } of this.localLights) light.removeFromParent();
  }

  update(camera, viewportHeight, forceFullDetail = false) {
    const pixelsPerUnit = viewportHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const part of this.parts) {
      const { mesh, sphere } = part;
      this.center.copy(sphere.center).applyMatrix4(mesh.matrixWorld);
      this.scale.setFromMatrixScale(mesh.matrixWorld);
      const diameter = sphere.radius * 2 * Math.max(this.scale.x, this.scale.y, this.scale.z);
      const pixels = diameter * pixelsPerUnit / Math.max(0.1, camera.position.distanceTo(this.center));
      // Hysteresis avoids flickering while orbiting near the detail threshold.
      const hidden = !forceFullDetail && pixels < (part.hidden ? 3.5 : 2.5);
      if (hidden !== part.hidden) {
        mesh.layers.mask = hidden ? 0 : part.mask;
        part.hidden = hidden;
      }
    }
  }
}

// Remove the entire outgoing set first, then check the remaining scene once.
// A material or texture can be shared by multiple models or the stage.
export function releaseInstruments(instruments, scene) {
  if (!instruments.length) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const retainedMaterials = new Set();
  const targets = new Set();

  const visit = (root, retained) => root.traverse(object => {
    if (!retained) {
      if (object.isInstancedMesh) object.dispose();
      targets.add(object);
      targets.add(object.position);
      targets.add(object.rotation);
      targets.add(object.scale);
      targets.add(object.quaternion);
    }
    if (object.geometry) {
      if (retained) geometries.delete(object.geometry);
      else geometries.add(object.geometry);
    }
    if (!object.material) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material) continue;
      if (retained) {
        if (retainedMaterials.has(material)) continue;
        retainedMaterials.add(material);
        materials.delete(material);
      } else {
        if (materials.has(material)) continue;
        materials.add(material);
      }
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        if (retained) textures.delete(value);
        else textures.add(value);
      }
    }
  });

  for (const instrument of instruments) {
    targets.add(instrument);
    instrument.group.removeFromParent();
    visit(instrument.group, false);
  }
  visit(scene, true);
  for (const material of materials) {
    targets.add(material);
    if (material.color) targets.add(material.color);
    if (material.emissive) targets.add(material.emissive);
  }
  // Inspect each tween once, including delayed tweens that haven't started.
  // A tween shared with a retained model must keep animating that model.
  for (const tween of gsap.globalTimeline.getChildren(true, true, false)) {
    const animated = tween.targets();
    const removed = animated.filter(target => targets.has(target));
    if (!removed.length) continue;
    if (removed.length === animated.length) tween.kill();
    else tween.kill(removed);
  }
  geometries.forEach(resource => resource.dispose());
  materials.forEach(resource => resource.dispose());
  textures.forEach(resource => resource.dispose());
}
