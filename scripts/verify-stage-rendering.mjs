import assert from 'node:assert/strict';
import * as THREE from 'three';
import gsap from 'gsap';
import { Piano3D } from '../src/scene/Piano3D.js';
import { Synth3D } from '../src/scene/Synth3D.js';
import { Stage } from '../src/scene/Stage.js';
import { Tambourine3D } from '../src/scene/Tambourine3D.js';
import { InstrumentDetail, releaseInstruments } from '../src/scene/InstrumentDetail.js';
import { SceneManager } from '../src/scene/SceneManager.js';
import { Violin3D } from '../src/scene/Violin3D.js';
import { DrumKit3D } from '../src/scene/DrumKit3D.js';
import { StageShadows } from '../src/scene/StageShadows.js';
import { configureStageLighting } from '../src/scene/StageLighting.js';
import { mergeStaticMeshes } from '../src/scene/StaticMeshes.js';

// Exercise the real keyboard geometry without the chassis' canvas textures.
const piano = Object.assign(Object.create(Piano3D.prototype), {
  keyMeshes: {}, activeNoteCount: 0, tier: 1, keyboardBody: new THREE.Group(),
  pressedWhiteColor: new THREE.Color(0x00b9d4)
});
piano._buildMaterials();
piano._build88Keys();
const scene = new THREE.Scene();
const synth = new Synth3D(scene);

function verifyKeyboard(keyboard, count, animated) {
  const keys = Object.values(keyboard);
  const rows = new Set(keys.map(key => key.rest));
  assert.equal(keys.length, count);
  assert.equal(rows.size, 2);
  const live = keys.filter(key => (key.pivot || key.mesh).visible);
  assert.equal(live.length, animated);
  const drawn = new Set(live);
  for (const row of rows) {
    assert.equal(row.batch.count, row.keys.length);
    for (const [index, key] of row.keys.entries()) {
      assert.equal(key.restIndex, index);
      assert.ok(!drawn.has(key));
      const matrix = new THREE.Matrix4();
      row.batch.getMatrixAt(index, matrix);
      const original = key.restMatrix.elements.map(Math.fround);
      assert.deepEqual(matrix.elements, original);
      drawn.add(key);
    }
  }
  assert.equal(drawn.size, count);
}

verifyKeyboard(piano.keyMeshes, 88, 0);
const white = piano.keyMeshes[60].mesh;
assert.equal(white.geometry.groups.length, 2);
assert.equal(white.geometry.index.count, 36);
const normals = white.geometry.attributes.normal;
for (const { start, count, materialIndex } of white.geometry.groups) {
  for (let i = start; i < start + count; ++i) {
    const index = white.geometry.index.getX(i);
    const ivory = normals.getY(index) > 0 || normals.getZ(index) > 0;
    assert.equal(white.material[materialIndex], ivory ? piano.keyMeshes[60].mat : piano.keySideMaterial);
  }
}
for (const pitch of [60, 61, 60, 108, 21]) piano.onNoteOn(pitch);
verifyKeyboard(piano.keyMeshes, 88, 4);
piano.onNoteOff(60);
assert.equal(piano.keyMeshes[60].activeCount, 1);
piano.onNoteOff(60);
piano.onNoteOn(60);
gsap.globalTimeline.time(gsap.globalTimeline.time() + 0.2);
verifyKeyboard(piano.keyMeshes, 88, 4);
piano.onNoteOff(60);
gsap.globalTimeline.time(gsap.globalTimeline.time() + 0.2);
verifyKeyboard(piano.keyMeshes, 88, 3);
piano.reset();
verifyKeyboard(piano.keyMeshes, 88, 0);
for (const pitch of [36, 37, 36, 84]) synth.onNoteOn(pitch);
verifyKeyboard(synth.keys, 49, 3);
gsap.globalTimeline.time(gsap.globalTimeline.time() + 0.6);
verifyKeyboard(synth.keys, 49, 0);
synth.onNoteOn(44);
synth.reset();
verifyKeyboard(synth.keys, 49, 0);
let disposed = 0;
synth.group.traverse(mesh => {
  if (mesh.isInstancedMesh) mesh.addEventListener('dispose', () => disposed++);
});
releaseInstruments([synth], scene);
assert.equal(disposed, 2);

// Silent but assigned fixtures keep a stable shader layout while resting.
class TestStage extends Stage {
  _buildStageProps() {} // Omit only the monitor canvas textures.
}
const stage = new TestStage(scene);
const assigned = ['piano', 'piano_2', 'bass', 'guitar', 'violin', 'synth', 'drums'];
stage.updateSpotlightsForActiveInstruments(new Set(['piano_2']), assigned);
assert.equal(stage.spotlights.filter(s => s.assigned).length, 5);
assert.equal(stage.spotlights.filter(s => s.light.shadow.autoUpdate).length, 2);
stage.updateSpotlightsForActiveInstruments(new Set(assigned), assigned);
assert.equal(stage.spotlights.filter(s => s.light.shadow.autoUpdate).length, 5);
stage.update(1 / 60);
assert.equal(stage.spotlights.filter(s => s.light.visible).length, 5);
stage.updateSpotlightsForActiveInstruments(new Set(['bass']), ['bass']);
stage.update(1 / 60);
assert.equal(stage.spotlights.filter(s => s.light.visible).length, 2);

const mobile = new TestStage(new THREE.Scene(), { mobilePerformanceMode: true });
mobile.setQuality('medium');
mobile.updateSpotlightsForActiveInstruments(new Set(assigned));
const playing = { isPlaying: true, currentTime: 2, bpm: 100 };
const lit = () => mobile.spotlights.filter(s => s.light.visible);
mobile.update(1 / 60, null, playing);
assert.equal(lit().length, 2);
assert.equal(lit().filter(s => s.light.intensity > 0).length, 1);
mobile.toggleLightShow();
mobile.pulseInstrumentSpotlight('guitar');
mobile.update(1 / 60, null, playing);
assert.equal(lit().length, 2);
assert.ok(lit().some(s => s.name === 'guitar_spot' && s.light.intensity > 0));
mobile.update(1 / 60, null, { isPlaying: false });
assert.equal(lit().length, 2);
assert.equal(lit().filter(s => s.light.intensity > 0).length, 1);
mobile.setQuality('low');
mobile.update(1 / 60, null, playing);
assert.equal(lit().length, 1);
assert.ok(mobile.spotlights.every(s => !s.beam.visible));

const group = new THREE.Group();
const accent = new THREE.PointLight(0xffeedd, 0.8);
accent.position.set(0.14, 0.35, 0.30);
group.add(accent);
scene.add(group);
const detail = new InstrumentDetail(group);
detail.setVisible(false);
assert.equal(accent.parent, scene);
assert.equal(accent.intensity, 0);
detail.setVisible(true);
assert.equal(accent.parent, group);
assert.equal(accent.intensity, 0.8);
assert.deepEqual(accent.position.toArray(), [0.14, 0.35, 0.30]);
detail.setVisible(false);
detail.detachLights();
assert.equal(accent.parent, null);

const originalChildren = scene.children.slice();
const hidden = new Synth3D(scene);
hidden.group.visible = false;
let draws = 0;
let freedSamples = 0;
SceneManager.prototype._renderFirstFrame.call({
  scene, stage, allInstruments: { synth: hidden },
  renderer: {
    compile(effects) {
      assert.ok(effects.children.some(mesh => mesh.material === stage.spotlights[0].beam.material));
      for (const mesh of effects.children) {
        if (mesh.isInstancedMesh) mesh.addEventListener('dispose', () => freedSamples++);
      }
    },
    render() { draws++; }
  }
});
assert.equal(draws, 1);
assert.ok(freedSamples > 0);
assert.equal(hidden.group.visible, false);
releaseInstruments([hidden], scene);
assert.deepEqual(scene.children, originalChildren);

const tambourine = new Tambourine3D(scene);
const camera = new THREE.PerspectiveCamera(48, 16 / 9);
camera.position.z = 14;
scene.updateMatrixWorld();
tambourine.updateDetail(camera, 1080, false);
assert.equal(tambourine.headMaterial.transmission, 0);
tambourine.updateDetail(camera, 1080, true);
assert.equal(tambourine.headMaterial.transmission, 0.35);

// A rigid batch keeps parent-space positions and separates shadow flags.
const rig = new THREE.Group();
const pivot = new THREE.Group();
rig.add(pivot);
pivot.rotation.y = Math.PI / 2;
pivot.position.set(4, 3, 2);
const part = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
const twin = part.clone();
twin.position.x = 1;
const caster = part.clone();
caster.castShadow = true;
pivot.add(part, twin, caster);
const bounds = new THREE.Box3().setFromObject(rig);
mergeStaticMeshes(rig, [part, twin, caster]);
const mergedBounds = new THREE.Box3().setFromObject(rig);
assert.ok(mergedBounds.min.distanceTo(bounds.min) < 1e-6);
assert.ok(mergedBounds.max.distanceTo(bounds.max) < 1e-6);
assert.equal(caster.parent, pivot);
assert.equal(rig.children[1].geometry.index.count, 72);

// Moving, hidden, mirrored and instanced casters must preserve their depth
// silhouettes. Test with a non-indexed input to cover exact vertex reuse.
const shadowScene = new THREE.Scene();
const depth = new THREE.MeshDepthMaterial({ colorWrite: false });
const positions = new THREE.BoxGeometry().toNonIndexed();
const cast = Array.from({ length: 5 }, () => new THREE.Mesh(positions, part.material));
const row = new THREE.InstancedMesh(positions, part.material, 1);
shadowScene.add(...cast, row);
for (const mesh of [...cast, row]) mesh.castShadow = true;
cast[0].receiveShadow = true;
cast[1].visible = false;
cast[2].layers.disableAll();
cast[3].scale.x = -1;
cast[4].position.set(1, 2, 3);
shadowScene.updateMatrixWorld();
configureStageLighting(shadowScene, depth);
const surface = { ...THREE.ShaderLib.standard };
cast[1].material.onBeforeCompile(surface);
assert.match(surface.fragmentShader, /float stageShadow/); // shared with a receiver
let submitted;
const renderer = { shadowMap: { enabled: true, render: (_, root) => { submitted = root; } } };
const shadows = new StageShadows(renderer, shadowScene, depth);
shadows.rebuild();
renderer.shadowMap.render([stage.spotlights[0].light], shadowScene, camera);
const [batch] = submitted.children;
assert.ok(batch.isBatchedMesh);
assert.equal(batch.geometry.attributes.position.count, 8);
assert.equal(batch.geometry.index.count, positions.attributes.position.count);
const original = positions.attributes.position;
for (let i = 0; i < original.count; ++i) {
  const index = batch.geometry.index.getX(i);
  assert.deepEqual(new THREE.Vector3().fromBufferAttribute(batch.geometry.attributes.position, index),
    new THREE.Vector3().fromBufferAttribute(original, i));
}
assert.ok(submitted.children.includes(row) && submitted.children.includes(cast[3]));
assert.ok(row.parent === shadowScene && cast[3].parent === shadowScene);
for (const [i, mesh] of cast.entries()) {
  const { id } = shadows.instances.get(mesh);
  assert.equal(batch.getVisibleAt(id), i === 0 || i === 4);
}
cast[1].visible = true;
cast[4].position.z = 5;
shadowScene.updateMatrixWorld();
shadows.collect(camera);
assert.ok(batch.getVisibleAt(shadows.instances.get(cast[1]).id));
const moved = new THREE.Matrix4();
batch.getMatrixAt(shadows.instances.get(cast[4]).id, moved);
assert.deepEqual(moved.elements, cast[4].matrixWorld.elements);
let disposedBatch = false;
batch.geometry.addEventListener('dispose', () => { disposedBatch = true; });
shadowScene.clear();
shadows.rebuild();
assert.ok(disposedBatch && !shadows.instances.size);
renderer.shadowMap.render([stage.spotlights[0].light], shadowScene, camera);
assert.ok(submitted === shadowScene);

class TestDrums extends DrumKit3D {
  _createCymbalTexture() { return new THREE.Texture(); }
  _createMidiHeadTexture() { return new THREE.Texture(); }
}
const kit = new TestDrums(scene);
const violin = new Violin3D(scene);
const cymbals = [];
kit.group.traverse(mesh => {
  if (mesh.material === kit.cymbalMaterial) cymbals.push(mesh);
});
assert.equal(cymbals.length, 8);
// The solo uses the same batched wood geometry and separate bow as the section.
assert.equal(violin.players.length, 1);
const { body, bow } = violin.players[0];
const plate = body.children.find(mesh => mesh.receiveShadow && mesh.material.vertexColors).geometry;
assert.ok(plate.getAttribute('position').count > 50000);
assert.ok(bow.children.length > 0);
let released = 0;
plate.addEventListener('dispose', () => released++);
releaseInstruments([kit, violin], scene);
assert.equal(released, 1);
gsap.ticker.sleep();
console.log('Verified keyboard faces, retriggers, lighting, batching and disposal.');
