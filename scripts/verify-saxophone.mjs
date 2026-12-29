// Run against Vite on localhost:5173 or set TEST_URL.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { Saxophone3D } from '../src/scene/Saxophone3D.js';

const scene = new THREE.Scene();
const sax = new Saxophone3D(scene);
const second = new Saxophone3D(scene, 'nickel');
const advance = frames => { for (let i = 0; i < frames; i++) sax.update(1 / 60); };
const key = id => sax.keyPads.find(k => k.id === id);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001);
assert.equal(sax.group.children.length, 1);
assert.equal(sax.group.children[0], sax.saxBody);
assert.equal(sax.brassMaterial.color.getHex(), 0xffba48);
assert.equal(second.brassMaterial.color.getHex(), 0xd3dfef);
assert.ok(new THREE.Box3().setFromObject(sax.group, true).min.y > 0.7);

// Concert F3 is a written D4 on alto. Both stacks stay closed through a hold.
sax.onNoteOn(53, 0.9, 0, 1, 6);
advance(4);
const ring = sax.shockwaveRings.find(r => r.visible);
assert.equal(ring.parent, sax.bellOpening);
assert.ok(ring.position.y > 0 && ring.scale.x > 1);
assert.ok(sax.airIntake.rings.some(r => r.mesh.visible && r.mesh.position.z < sax.airIntake.origin.z));
advance(135);
for (const k of sax.keyPads) near(k.group.rotation.y, k.id === 'Bis' ? k.restAngle : k.pressedAngle);
assert.ok(sax.airIntake.active && !second.airIntake.active);
assert.ok(!ring.visible && second.shockwaveRings.every(r => !r.visible));

// A high note opens the octave vent. Release returns to the held lower note.
sax.onNoteOn(77, 0.6, 3, 2, 0.5);
advance(20);
near(sax.octaveKey.rotation.x, 0.11);
near(key('D').group.rotation.y, key('D').restAngle);
assert.ok(sax.auxKeys.find(k => k.id === 'palm_0').group.rotation.y < -0.3);
sax.onNoteOff(77, false, 2);
advance(20);
near(sax.octaveKey.rotation.x, 0);
near(key('D').group.rotation.y, key('D').pressedAngle);
near(sax.airIntake.velocity, 0.9);
sax.onNoteOff(53, false, 1);
advance(48);
assert.ok(sax.airIntake.rings.every(r => !r.mesh.visible));
sax.onNoteOn(49, 0.75, 5, 0, 0.01);
sax.onNoteOff(49, false, 0);
advance(1);
assert.ok(sax.auxKeys.filter(k => k.isBellKey).every(k => k.group.position.x < k.baseX));
sax.reset();
assert.ok(!sax.airIntake.active && !sax.players[0].note && sax.shockwaveRings.every(r => !r.visible));
for (const k of sax.keyPads) near(k.group.rotation.y, k.restAngle);

const programs = [65, 66, 64, 67];
const pitches = [53, 70, 76, 49];
const ids = ['sax', 'sax_2', 'sax_3', 'sax_4'];
const score = new midi.Midi();
for (const [i, program] of programs.entries()) {
  const track = score.addTrack();
  track.channel = i;
  track.instrument.number = program;
  track.addNote({ time: 0, midi: pitches[i], duration: 8, velocity: 0.8 });
}
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Saxes.mid'), [...score.toArray()]);
  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.sceneManager.allInstruments.sax_4?.airIntake.active);
  assert.deepEqual(await page.evaluate(async ids => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(3);
    await p.play();
    const models = ids.map(id => s.allInstruments[id]);
    const playing = models.map(m => m.airIntake.active && m.players[0].note?.pitch);
    document.querySelector('[data-inst="sax_2"] .btn-mute').click();
    document.querySelector('[data-preset="sax_3"]').click();
    p.stop();
    return [playing, p.trackInfos.map(t => t.programNumber), audio.gmChannelInstances.slice(0, 4),
      ids.map(id => !!audio.muted[id]), s.cameraController.currentPreset,
      models.every(m => !m.airIntake.active && !m.players[0].note)];
  }, ids), [pitches, programs, ids, [false, true, false, false], 'sax_3', true]);

  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewport({ width, height });
    await page.waitForFunction(() => Math.abs(app.sceneManager.camera.aspect - innerWidth / innerHeight) < 0.01);
    assert.ok(await page.evaluate(async () => {
      const { midiPlayer: p, sceneManager: s } = app;
      await p._processTracks({ tracks: [53, 70].map(midi => ({
        channel: 0, instrument: { number: 65 }, notes: [{ midi, time: 0, duration: 4, velocity: 0.7 }]
      })) });
      s.cameraController.setPreset('overview', 0);
      s.camera.updateMatrixWorld();
      const { sax } = s.allInstruments;
      sax.onNoteOn(53);
      for (let i = 0; i < 8; i++) sax.update(1 / 60);
      sax.group.updateWorldMatrix(true, true);
      const point = sax.group.position.clone();
      let fits = Object.keys(s.allInstruments).length === 1;
      sax.group.traverse(mesh => {
        if (!mesh.isMesh || mesh.material.transparent) return;
        const positions = mesh.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(s.camera);
          if (Math.abs(point.x) > 0.98 || Math.abs(point.y) > 0.70) fits = false;
        }
      });
      sax.reset();
      return fits;
    }));
  }
  assert.deepEqual(errors, []);
  console.log('Verified saxophone framing, independent parts, key movement, overlap, breath, bell waves, mixer and seek.');
} finally {
  await browser.close();
}
