import assert from 'node:assert/strict';
import * as THREE from 'three';
import gsap from 'gsap';
import { Piano3D } from '../src/scene/Piano3D.js';
import { Synth3D } from '../src/scene/Synth3D.js';
import { Stage } from '../src/scene/Stage.js';
import { Tambourine3D } from '../src/scene/Tambourine3D.js';
import { InstrumentDetail, releaseInstruments } from '../src/scene/InstrumentDetail.js';
import { SceneManager } from '../src/scene/SceneManager.js';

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
gsap.ticker.sleep();
console.log('Verified piano and synth instances, retriggers, resets, disposal, shadows and close-ups.');
