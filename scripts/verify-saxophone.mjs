// Run against Vite on localhost:5173 or set TEST_URL.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { instrumentFactory, prepareInstrumentModels } from '../src/scene/InstrumentFactory.js';
import { songPresetKey } from '../src/audio/SongPresets.js';
import { SAXES, namedSax } from '../src/audio/SaxParts.js';

const scene = new THREE.Scene();
const heights = [];
await prepareInstrumentModels(SAXES);
assert.deepEqual(['Soprano Sax', 'Saxofón Alto', 'TenorSax', 'Saxo barítono'].map(namedSax), SAXES);
for (const [i, id] of SAXES.entries()) {
  const transpose = [2, 9, 14, 21][i];
  const sax = instrumentFactory(id)(scene);
  const second = instrumentFactory(id + '_2')(scene);
  const advance = frames => { for (let i = 0; i < frames; i++) sax.update(1 / 60); };
  const key = id => sax.keyPads.find(k => k.id === id);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001);
  assert.equal(sax.family, id);
  assert.equal(sax.group.children.length, 1);
  assert.equal(sax.group.children[0], sax.saxBody);
  assert.equal(sax.brassMaterial.color.getHex(), 0xffba48);
  assert.equal(second.brassMaterial.color.getHex(), 0xd3dfef);
  const bounds = new THREE.Box3().setFromObject(sax.group, true);
  assert.ok(bounds.min.y > 0.4);
  heights.push(bounds.getSize(new THREE.Vector3()).y);
  const opening = sax.bellOpening;
  const axis = new THREE.Vector3(0, 1, 0).transformDirection(opening.matrixWorld);
  assert.ok(id === 'sopranoSax' ? axis.y < -0.8 : axis.y > 0.7);
  const mouth = sax.airIntake.rings[0].mesh.parent;
  const intake = sax.airIntake.direction.clone().transformDirection(mouth.matrixWorld);
  assert.ok(id === 'sopranoSax' ? intake.y > 0.75 : Math.abs(intake.y) < 0.4);

  // Written D4 closes both stacks. MIDI pitch and velocity stay at concert values.
  const low = 62 - transpose;
  const high = 86 - transpose;
  sax.onNoteOn(low, 0.9, 0, 1, 6);
  advance(4);
  assert.equal(sax.players[0].note.pitch, low);
  const ring = sax.shockwaveRings.find(r => r.visible);
  assert.equal(ring.parent, sax.bellOpening);
  assert.ok(ring.position.y > 0 && ring.scale.x > 1);
  assert.ok(sax.airIntake.rings.some(r => r.mesh.visible && r.mesh.position.z < sax.airIntake.origin.z));
  advance(135);
  for (const k of sax.keyPads) near(k.group.rotation.y, k.id === 'Bis' ? k.restAngle : k.pressedAngle);
  assert.ok(sax.airIntake.active && !second.airIntake.active);
  assert.ok(!ring.visible && second.shockwaveRings.every(r => !r.visible));

  // A high note opens the octave vent. Release returns to the held lower note.
  sax.onNoteOn(high, 0.6, 3, 2, 0.5);
  advance(20);
  near(sax.octaveKey.rotation.x, 0.11);
  near(key('D').group.rotation.y, key('D').restAngle);
  assert.ok(sax.auxKeys.find(k => k.id === 'palm_0').group.rotation.y < -0.3);
  sax.onNoteOff(high, false, 2);
  advance(20);
  near(sax.octaveKey.rotation.x, 0);
  near(key('D').group.rotation.y, key('D').pressedAngle);
  near(sax.airIntake.velocity, 0.9);
  sax.onNoteOff(low, false, 1);
  advance(48);
  assert.ok(sax.airIntake.rings.every(r => !r.mesh.visible));
  const lowest = (id === 'baritoneSax' ? 57 : 58) - transpose;
  sax.onNoteOn(lowest, 0.75, 5, 0, 0.01);
  sax.onNoteOff(lowest, false, 0);
  advance(1);
  assert.equal(sax.auxKeys.some(k => k.id === 'lowA'), id === 'baritoneSax');
  assert.ok(sax.auxKeys.filter(k => k.isBellKey).every(k => k.group.position.x < k.baseX));
  sax.reset();
  assert.ok(!sax.airIntake.active && !sax.players[0].note && sax.shockwaveRings.every(r => !r.visible));
  for (const k of sax.keyPads) near(k.group.rotation.y, k.restAngle);
}
assert.deepEqual(heights, [...new Set(heights)].sort((a, b) => a - b));

const programs = [65, 66, 64, 67];
const pitches = [53, 70, 76, 49];
const ids = ['altoSax', 'tenorSax', 'sopranoSax', 'baritoneSax'];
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
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.sceneManager.allInstruments.baritoneSax?.airIntake.active);
  assert.deepEqual(await page.evaluate(async ids => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(3);
    await p.play();
    const models = ids.map(id => s.allInstruments[id]);
    const playing = models.map(m => m.airIntake.active && m.players[0].note?.pitch);
    document.querySelector('[data-inst="tenorSax"] .btn-mute').click();
    document.querySelector('[data-preset="sopranoSax"]').click();
    p.stop();
    return [playing, p.trackInfos.map(t => t.programNumber), audio.gmChannelInstances.slice(0, 4),
      ids.map(id => !!audio.muted[id]), s.cameraController.currentPreset,
      models.every(m => !m.airIntake.active && !m.players[0].note)];
  }, ids), [pitches, programs, ids, [false, true, false, false], 'sopranoSax', true]);

  // Both the old shared camera names and saved mixer IDs resolve in channel order.
  assert.deepEqual(await page.evaluate(async key => {
    const { uiManager: ui, midiPlayer: p, soundEngine: a, sceneManager: s } = app;
    const mixer = { volumes: { sax: 0.55, sax_2: 0.41 }, muted: { sax_3: true } };
    localStorage.setItem(key, JSON.stringify({ version: 1, mixer, instruments: { 1: 'sax' } }));
    await p._processTracks(p.midiData, { fileName: 'Legacy.mid' });
    ui._applySharedCameraPreset('sax_4');
    const result = [s.cameraController.currentPreset, a.volumes.altoSax, a.volumes.tenorSax,
      a.muted.sopranoSax, p.trackInfos[1].instrument, p.trackInfos[1].programNumber];
    localStorage.removeItem(key);
    return result;
  }, songPresetKey('Legacy.mid')), ['baritoneSax', 0.55, 0.41, true, 'tenorSax', 66]);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, uiManager: ui } = app;
    p.trackInstrumentOverrides = {};
    await p._processTracks({ tracks: ['Soprano Sax', 'Saxofón alto', 'Saxo tenor', 'Bari Sax', 'Alto Sax'].map((name, channel) => ({
      name, channel, instrument: { number: 0 }, notes: [{ midi: 60, time: 0, duration: 1, velocity: 0.7 }]
    })) });
    ui._renderTracksTable();
    return [p.trackInfos.map(t => t.programNumber), p.trackInfos.map(t => t.instanceId),
      !!s.cameraController.presets.altoSax_2, !!document.querySelector('[data-inst="altoSax_2"]'),
      [...ui.dom.tracksTableBody.querySelectorAll('.inst-select')].map(el => el.value)];
  }), [[64, 65, 66, 67, 65], [...SAXES, 'altoSax_2'], true, true, [...SAXES, 'altoSax']]);

  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewport({ width, height });
    await page.waitForFunction(() => Math.abs(app.sceneManager.camera.aspect - innerWidth / innerHeight) < 0.01);
    for (const [i, id] of ids.entries()) {
      const [visible, maxX, maxY] = await page.evaluate(async (id, program) => {
        const { midiPlayer: p, sceneManager: s } = app;
        await p._processTracks({ tracks: [53, 70].map(midi => ({
          channel: 0, instrument: { number: program }, notes: [{ midi, time: 0, duration: 4, velocity: 0.7 }]
        })) });
        s.cameraController.setPreset('overview', 0);
        s.camera.updateMatrixWorld();
        const sax = s.allInstruments[id];
        sax.onNoteOn(53);
        for (let j = 0; j < 8; j++) sax.update(1 / 60);
        sax.group.updateWorldMatrix(true, true);
        const point = sax.group.position.clone();
        let maxX = 0, maxY = 0;
        sax.group.traverse(mesh => {
          if (!mesh.isMesh || mesh.material.transparent) return;
          const positions = mesh.geometry.attributes.position;
          for (let j = 0; j < positions.count; j++) {
            point.fromBufferAttribute(positions, j).applyMatrix4(mesh.matrixWorld).project(s.camera);
            maxX = Math.max(maxX, Math.abs(point.x));
            maxY = Math.max(maxY, Math.abs(point.y));
          }
        });
        sax.reset();
        return [Object.keys(s.allInstruments), maxX, maxY];
      }, id, programs[i]);
      assert.deepEqual(visible, [id]);
      assert.ok(maxX <= 0.98 && maxY <= 0.70, [id, width, maxX, maxY].join(' '));
    }
  }
  assert.deepEqual(errors, []);
  console.log('Verified saxophone framing, independent parts, key movement, overlap, breath, bell waves, mixer and seek.');
} finally {
  await browser.close();
}
