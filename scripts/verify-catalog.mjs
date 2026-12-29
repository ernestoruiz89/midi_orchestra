// Standalone geometry and note tests. Run verify-soloists.mjs with Vite for playback and camera tests.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MidiPlayer, GM_PROGRAM_TO_INSTRUMENT, DEFAULT_GM_PROGRAMS } from '../src/audio/MidiPlayer.js';
import { instrumentFactories, prepareInstrumentModels } from '../src/scene/InstrumentFactory.js';
import { CATALOG_IDS } from '../src/audio/SoloCatalog.js';
import { translations } from '../src/i18n/translations.js';

await prepareInstrumentModels(CATALOG_IDS);
const player = new MidiPlayer({});
const counts = {
  marimba:61, glockenspiel:32, steelDrums:29, celesta:49, harpsichord:61,
  kalimba:17, musicBox:30, sitar:7, shamisen:3, koto:13, ocarina:12, shakuhachi:5, bagpipe:8
};
const track=(name,number,channel=0)=>({name,instrument:{number},channel,notes:[{time:0,duration:4,midi:72,velocity:0.83}]});
const step=(m,n)=>{for(let i=0;i<n;i++) m.update(1/60);};
assert.deepEqual(CATALOG_IDS.slice().sort(),Object.keys(counts).sort());
for(const kind of CATALOG_IDS) {
  const program=DEFAULT_GM_PROGRAMS[kind];
  assert.equal(GM_PROGRAM_TO_INSTRUMENT[program],kind);
  for (const lang of ['en','es']) {
    const name=translations[lang].instruments[kind];
    assert.ok(name && translations[lang].camera[kind]);
    await player._processTracks({tracks:[track(name,0)]});
    assert.deepEqual(player.getActiveInstruments(),[kind],name);
    assert.equal(player.trackInfos[0].programNumber,program);
  }
  await player._processTracks({tracks:[track('Piano',program),track('Piano',program),track('',program,1),track(kind,program,9)]});
  assert.deepEqual(player.trackInfos.map(t=>t.instanceId),[kind,kind,kind+'_2','drums']);
  const m=instrumentFactories[kind](new THREE.Scene());
  assert.equal((m.holes || m.keys).length,counts[kind],kind);
  for(let pitch=0;pitch<128;pitch++) {
    m.onNoteOn(pitch,0.77,0,1,1);
    m.update(1/60);
    assert.ok(m.notes[0].key.level>0);
    m.onNoteOff(pitch,false,1);
  }
  m.reset();
  assert.ok(m.keys.every(k=>!k.note && !k.level));
  m.onNoteOn(72,0.9,0,1,4);
  m.onNoteOn(72,0.51,0.1,2,0.27);
  step(m,2);
  const key=m.notes[0].key;
  if(m.mallets) {
    const at=m.mallets.find(v=>v.g.position.x===key.x && v.g.position.z===key.z);
    assert.ok(at && Math.abs(at.g.position.y-key.y-m.head)<1e-6);
    step(m,4);
    assert.ok(at.g.position.y>key.y+m.head);
  } else if(m.holes) {
    assert.ok(m.airIntake.active && m.waves.every(w=>w.rings[0].visible));
    assert.ok(m.holes.some(h=>h.travel>0));
  } else if(key.string) {
    assert.notDeepEqual(key.pos.array,key.rest);
    assert.ok(m.pick.visible && key.marker.visible);
  } else if(key.action) {
    assert.ok(key.pivot.rotation.x>0);
    assert.ok(key.action.material.emissive.r>0);
  } else {
    assert.ok(Math.abs(key.pivot.rotation.x-(kind==='musicBox'?Math.PI/2:0))>0.001);
    if(kind==='musicBox') assert.ok(m.axle.rotation.x>0 && m.smallGear.rotation.y<0);
  }
  m.onNoteOff(72,false,2);
  step(m,15);
  assert.equal(key.note.track,1);
  m.onNoteOff(72,false,1);
  step(m,135);
  assert.equal(m.notes.length,0);
  assert.ok(m.keys.every(k=>!k.note && k.level===0));
  if(m.holes) assert.ok(!m.airIntake.active && m.holes.every(h=>!h.cover.visible));
  if(m.pick) assert.ok(!m.pick.visible && m.keys.every(k=>!k.marker.visible));
  m.onNoteOn(33,0.7,2,0,2);
  m.onNoteOff(33,true,0);
  assert.equal(m.notes.length,0);
  m.group.updateWorldMatrix(true,true);
  m.group.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),kind));
  const bounds=new THREE.Box3().setFromObject(m.group,true);
  assert.ok(!bounds.isEmpty() && bounds.min.y>=-0.0001 && bounds.max.y<3,kind);
}
// A note light sits inside a real bore. From outside, a ray through its
// centre must reach the back of the recess without hitting the front shell.
const triangleCounts = [];
for (const mobile of [false,true]) {
  const scene = new THREE.Scene();
  scene.userData.sceneManager = { isMobilePerformanceMode: mobile };
  const model = instrumentFactories.ocarina(scene);
  model.onNoteOn(69,0.8);
  step(model,10);
  scene.updateMatrixWorld(true);
  for (const {cover} of model.holes) {
    assert.ok(cover.visible);
    const origin = cover.getWorldPosition(new THREE.Vector3());
    const axis = cover.getWorldDirection(new THREE.Vector3());
    const ray = new THREE.Raycaster(origin.addScaledVector(axis,0.1),axis.negate());
    const hit = ray.intersectObject(model.fixed)[0];
    assert.ok(hit?.distance > 0.1 && hit.distance < 0.13);
  }
  model.onNoteOn(89,0.8);
  step(model,10);
  assert.ok(model.holes.every(h => !h.cover.visible));
  let triangles = 0;
  model.fixed.traverse(m => {
    if (m.isMesh) triangles += (m.geometry.index ?? m.geometry.attributes.position).count / 3;
  });
  triangleCounts.push(triangles);
}
assert.ok(triangleCounts[1] < triangleCounts[0]);
console.log('Verified 13 GM parts, EN/ES labels, channel grouping, 128 pitches per model, mechanics, ocarina bores and release.');
