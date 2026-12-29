// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { Flute3D } from '../src/scene/Flute3D.js';
import { Clarinet3D } from '../src/scene/Clarinet3D.js';
import { instrumentFactories, prepareInstrumentModels } from '../src/scene/InstrumentFactory.js';
import { GM_PROGRAM_TO_INSTRUMENT, MidiPlayer } from '../src/audio/MidiPlayer.js';
import { songPresetKey } from '../src/audio/SongPresets.js';

const names = ['Flautín', 'Flauta', 'Oboe', 'Clarinete I', 'Clarinete II', 'Corno inglés', 'Fagot I', 'Fagot II'];
const programs = [72, 73, 68, 71, 71, 69, 70, 70];
const ids = ['piccolo', 'flute', 'oboe', 'clarinet', 'clarinet_2', 'englishHorn', 'bassoon', 'bassoon_2'];
const notes = [79, 74, 69, 62, 62, 58, 48, 41];
const player = new MidiPlayer({});
const part = (name, channel, number = 0, time = 0) => ({
  name, channel, instrument: { number }, notes: [{ midi: 68 - channel, time, duration: 1, velocity: 0.7 }]
});
const semantic = ['oboe', 'englishHorn', 'bassoon', 'clarinet', 'piccolo', 'flute'];
for (const [i, kind] of semantic.entries()) {
  assert.equal(GM_PROGRAM_TO_INSTRUMENT[68 + i], kind);
  await player._processTracks({ tracks: [part('Woodwinds', 0, 68 + i)] });
  assert.deepEqual(player.getActiveInstruments(), [kind]);
  assert.equal(player.trackInfos[0].programNumber, 68 + i);
}
await player._processTracks({ tracks: names.map((name, i) => part(name, i)) });
assert.deepEqual(player.getActiveInstruments(), ids);
assert.deepEqual(player.trackInfos.map(t => t.programNumber), programs);
assert.deepEqual(player.trackInfos.map(t => t.mixerId), ids);
await player._processTracks({ tracks: [part('Oboe', 0, 68), part('Split', 0, 68), part('Flute', 3, 73, 12)] });
assert.deepEqual(player.getActiveInstruments(), ['oboe', 'flute']);
assert.deepEqual(player.getVisibleInstruments(0.1), ['oboe']);
assert.deepEqual(player.getVisibleInstruments(12), ['flute']);
await player._processTracks({ tracks: [part('Fagot', 9, 70), part('Recorder', 0, 74), part('Horn', 1, 60)] });
assert.deepEqual(player.getActiveInstruments(), ['drums', 'recorder', 'frenchHorn']);
player.trackInstrumentOverrides = { 0: 'woodwinds', 1: 'woodwinds', 2: 'woodwinds' };
await player._processTracks({ tracks: [part('Maderas', 0, 69), part('Maderas', 1), part('Oboe', 2)] });
assert.deepEqual(player.getActiveInstruments(), ['englishHorn', 'flute', 'oboe']);

await prepareInstrumentModels(semantic);
for (const kind of ['piccolo', 'oboe', 'englishHorn', 'bassoon', 'clarinet', 'flute']) {
  const scene = new THREE.Scene();
  const wind = instrumentFactories[kind](scene);
  assert.equal(scene.children.length, 1);
  assert.equal(wind.group.children.length, 1);
  assert.ok(new THREE.Box3().setFromObject(wind.group, true).min.y > 0.22);
  assert.ok(wind.keys.length >= 14);
  const rest = wind.keys.map(k => k.pivot.rotation.y);
  const patterns = new Set();
  for (const pitch of [45, 52, 58, 60, 62, 64, 68, 69, 73, 77, 79, 82]) {
    wind.onNoteOn(pitch, 0.77, 0, 0, 2);
    const { mask } = wind.note;
    patterns.add(mask);
    for (let f = 0; f < 18; f++) wind.update(1 / 60);
    for (const [j, key] of wind.keys.entries()) {
      const down = Boolean(mask & (1 << key.index));
      assert.equal(Math.abs(key.pivot.rotation.y - rest[j]) > 0.03, down);
      if (key.touch) assert.equal(Math.abs(key.touch.rotation.x) > 0.1, down);
    }
    wind.onNoteOff(pitch, false, 0);
    for (let f = 0; f < 24; f++) wind.update(1 / 60);
    assert.ok(wind.keys.every((key, j) => Math.abs(key.pivot.rotation.y - rest[j]) < 1e-5));
  }
  assert.ok(patterns.size >= 6, 'pitch-dependent keys: ' + kind);
  wind.onNoteOn(62, 0.8, 0, 2, 0.008);
  wind.onNoteOff(62, false, 2);
  wind.update(1 / 60);
  assert.ok(wind.keys.some(k => k.travel > 0));
  wind.onNoteOn(58, 0.7, 1, 0, 1);
  wind.onNoteOn(58, 0.8, 1, 1, 2);
  wind.onNoteOff(58, false, 0);
  assert.equal(wind.note.track, 1);
  wind.reset();
  assert.ok(!wind.note && wind.keys.every(k => k.travel === 0));
}

// Concert flute. The stream runs across the lip, while the wave travels
// down the bore. Covering the low C closes both foot keys and all six fingers.
const flute = new Flute3D(new THREE.Scene());
const advance = frames => { for (let f = 0; f < frames; f++) flute.update(1 / 60); };
const down = index => flute.keys.find(k => k.index === index).travel > 0.999;
const fingers = () => [0, 1, 2, 3, 4, 5].filter(down);
flute.onNoteOn(60, 0.87, 0, 0, 5);
advance(6);
const jet = flute.airIntake.rings[2].mesh;
const pulse = flute.waves.rings[0];
assert.ok(jet.visible && jet.position.x > 0 && jet.position.y === 0 && jet.position.z > 0);
assert.ok(pulse.visible && pulse.position.y < 0 && pulse.scale.x > 1);
const distance = jet.position.length();
advance(1);
assert.ok(jet.position.length() < distance);
advance(120);
assert.ok(!pulse.visible && flute.airIntake.active);
assert.deepEqual(fingers(), [0, 1, 2, 3, 4, 5]);
assert.ok(down(12) && down(13) && !down(7) && down(16));
assert.equal(flute.keys.filter(k => k.index === 2 && k.travel > 0.999).length, 2);
assert.equal(flute.keys[0].finish.color.getHex(), 0xffbf60);

// Octave venting and trills must not be derived from pitch class alone.
for (const [pitch, pressed, extras] of [
  [62, [0, 1, 2, 3, 4, 5], []], [74, [1, 2, 3, 4, 5], []],
  [86, [1, 2], [7]], [94, [3], [8]], [95, [0, 2], [9]], [96, [0, 1, 2, 3], [6]]
]) {
  flute.onNoteOn(pitch, 0.55, 2.2, 1, 0.25);
  advance(12);
  assert.deepEqual(fingers(), pressed);
  assert.deepEqual([6, 7, 8, 9, 12, 13].filter(down), extras);
  flute.onNoteOff(pitch, false, 1);
}
advance(14);
assert.ok(flute.note.pitch === 60 && down(13) && flute.airIntake.velocity === 0.87);
flute.onNoteOff(60, false, 0);
advance(48);
assert.ok(flute.airIntake.rings.every(r => !r.mesh.visible));
flute.onNoteOn(80, 0.7, 7, 0, 0.005);
flute.onNoteOff(80, false, 0);
advance(1);
assert.ok(flute.airIntake.active && flute.waves.rings.some(r => r.visible));
flute.reset();
assert.ok(!flute.airIntake.active && flute.waves.rings.every(r => !r.visible));
assert.ok(flute.keys.every(k => k.finish.color.getHex() === 0xe4e9f2));

// A B-flat clarinet overblows at the twelfth. The same six rings close on
// concert D3 and A4, but only the latter opens the register vent.
const clarinet = new Clarinet3D(new THREE.Scene());
const tick = n => { for (let i = 0; i < n; i++) clarinet.update(1 / 60); };
const closed = i => clarinet.keys.find(k => k.index === i).travel > 0.999;
const mainRings = () => [0, 1, 2, 3, 4, 5].filter(closed);
clarinet.onNoteOn(50, 0.9, 0, 0, 5);
tick(4);
const air = clarinet.airIntake.rings[3].mesh;
const wave = clarinet.waves.rings[0];
assert.equal(air.parent.name, 'mouthpiece-opening');
assert.equal(wave.parent.name, 'bell-opening');
assert.ok(air.visible && air.position.y > 0 && air.material.opacity > 0);
assert.ok(wave.visible && wave.position.y < 0 && wave.material.opacity > 0);
const start = [air.position.y, wave.position.y, wave.scale.x];
tick(1);
assert.ok(air.position.y < start[0] && wave.position.y < start[1] && wave.scale.x > start[2]);
tick(120);
assert.ok(!wave.visible && clarinet.airIntake.active);
assert.deepEqual(mainRings(), [0, 1, 2, 3, 4, 5]);
assert.ok(!closed(6) && closed(14));
clarinet.onNoteOn(69, 0.6, 2.2, 1, 0.4);
tick(18);
assert.ok(closed(6) && closed(14));
assert.deepEqual(mainRings(), [0, 1, 2, 3, 4, 5]);
clarinet.onNoteOff(69, false, 1);
tick(18);
assert.ok(!closed(6) && clarinet.note.pitch === 50 && clarinet.airIntake.velocity === 0.9);
clarinet.onNoteOn(61, 0.72, 3, 0, 4);
clarinet.onNoteOff(50, false, 0);
tick(20);
assert.deepEqual(mainRings(), [0, 1]);
assert.ok(closed(9) && clarinet.airIntake.active);
clarinet.onNoteOff(61, false, 0);
tick(42);
assert.ok(clarinet.airIntake.rings.every(r => !r.mesh.visible));
clarinet.onNoteOn(68, 0.8, 0, 0, 0.005);
clarinet.onNoteOff(68, false, 0);
tick(1);
assert.ok(clarinet.airIntake.active && wave.visible && clarinet.keys.some(k => k.travel > 0));
clarinet.onNoteOff(68, true, 0);
assert.ok(!clarinet.note && !clarinet.airIntake.active && !wave.visible);
assert.ok(clarinet.keys.every(k => !k.travel && k.finish.color.getHex() === 0xe4e9f2));

// Same pitch on two clarinet tracks, but only the first releases at one second.
const score = new midi.Midi();
for (const [i, name] of names.entries()) {
  const track = score.addTrack();
  track.name = name;
  track.channel = i;
  track.instrument.number = programs[i];
  track.addNote({ time: 0, midi: notes[i], duration: i === 3 ? 1 : 8, velocity: 0.8 });
}
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  for (const [i, kind] of semantic.entries()) {
    assert.deepEqual(await page.evaluate(async program => {
      const { midiPlayer: p, sceneManager: s } = app;
      p.stop();
      await p._processTracks({ tracks: [{ name: 'Woodwinds', channel: 0, instrument: { number: program },
        notes: [{ midi: 65, time: 0, duration: 8, velocity: 0.8 }] }] });
      p._emitVisibleInstruments(0, true);
      s.cameraController.setPreset('overview', 0);
      s.renderer.render(s.scene, s.camera);
      const visible = (sel, field) => [...document.querySelectorAll(sel)]
        .filter(el => el.style.display !== 'none').map(el => el.dataset[field]);
      return [Object.keys(s.allInstruments), visible('.cam-btn[data-preset]', 'preset'),
        visible('.mixer-strip', 'inst'), !!s.scene.getObjectByName('woodwinds-stage'), s.renderer.getContext().getError()];
    }, 68 + i), [[kind], ['overview', kind], [kind], false, 0]);
  }

  // Old songs used a shared fader. Manual flute assignments had their own.
  assert.deepEqual(await page.evaluate(async (bytes, key) => {
    const { midiPlayer: p, soundEngine: audio } = app;
    localStorage.setItem(key, JSON.stringify({
      version: 1, instruments: { 0: 'woodwinds', 1: 'flute' },
      mixer: { volumes: { woodwinds: 0.42, flute: 0.75 }, muted: { woodwinds: true }, solo: { woodwinds: true } }
    }));
    await p.loadMidiData(new Uint8Array(bytes).buffer, 'Legacy.mid');
    const result = p.trackInfos.map(({ mixerId: id }) => [audio.volumes[id], audio.muted[id], audio.solo[id]]);
    audio.setInstrumentVolume('bassoon_2', 0.95);
    p.saveSongPreset();
    await p.loadMidiData(new Uint8Array(bytes).buffer, 'Legacy.mid');
    return [result, p.trackInstrumentOverrides[0], audio.volumes.bassoon, audio.volumes.bassoon_2];
  }, [...score.toArray()], songPresetKey('Legacy.mid')),
  [ids.map(id => id === 'flute' ? [0.75, false, false] : [0.42, true, true]), 'piccolo', 0.42, 0.95]);

  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Winds.mid'), [...score.toArray()]);
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const sorted = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none')
      .map(el => el.dataset.inst || el.dataset.preset).sort();
    const models = Object.values(s.allInstruments);
    const separate = new Set(models.map(m => m.group.position.x)).size;
    p._processEventsWindow(-0.01, 1.1, { audio: false });
    const reeds = [s.allInstruments.clarinet, s.allInstruments.clarinet_2];
    for (const reed of reeds) for (let i = 0; i < 48; i++) reed.update(1 / 60);
    const separateBreaths = reeds.map(reed => reed.airIntake.active);
    const bassoons = [s.allInstruments.bassoon.note.pitch, s.allInstruments.bassoon_2.note.pitch];
    p.stop();
    return [p.getActiveInstruments(), sorted('.cam-btn[data-preset]'), sorted('.mixer-strip'), separate, separateBreaths,
      bassoons, !s.allInstruments.bassoon.note, s.allInstruments.bassoon !== s.allInstruments.bassoon_2];
  }), [ids, ['overview', ...ids].sort(), [...ids].sort(), 8, [false, true], [48, 41], true, true]);

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(2);
    await p.play();
    const bassoons = [s.allInstruments.bassoon.note.pitch, s.allInstruments.bassoon_2.note.pitch];
    const reeds = [s.allInstruments.clarinet, s.allInstruments.clarinet_2];
    const restored = reeds.map(reed => reed.airIntake.active);
    const buses = audio.gmChannelInstances.slice(0, 8);
    const programList = p.trackInfos.map(t => t.programNumber);
    p.stop();
    document.querySelector('[data-inst="bassoon_2"] .btn-mute').click();
    document.querySelector('[data-preset="bassoon_2"]').click();
    return [buses, programList, bassoons, restored, reeds.every(reed => !reed.airIntake.active), !!audio.muted.bassoon_2, !!audio.muted.bassoon, s.cameraController.currentPreset];
  }), [ids, programs, [48, 41], [false, true], true, true, false, 'bassoon_2']);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    await p.setTrackInstrument(7, 'strings');
    const removed = !s.allInstruments.bassoon_2 && s.cameraController.currentPreset === 'overview';
    const strings = s.allInstruments.strings;
    p._processEventsWindow(-0.01, 0.18, { audio: false });
    const bowed = strings.players.filter(part => part.note).length;
    await p.setTrackInstrument(7, 'englishHorn');
    return [removed, bowed, p.trackInfos[7].instanceId, p.trackInfos[7].programNumber, !s.allInstruments.strings];
  }), [true, 8, 'englishHorn_2', 69, true]);

  assert.deepEqual(await page.evaluate(() => {
    const engine = Object.create(app.soundEngine);
    const calls = [];
    const player = name => ({ play() { calls.push(name); return {}; } });
    Object.assign(engine, {
      gmSynthReady: false, activeMidiOutput: null, activeSoundfontNodes: {}, muted: {},
      soundfontPlayers: { oboe: player('oboe'), bassoon: player('bassoon'), 'bassoon_2:bassoon': player('second') }
    });
    engine.triggerNoteOn('oboe', 'C4', 0.7, undefined, 68, 0);
    engine.triggerNoteOn('bassoon', 'C4', 0.7, undefined, 70, 1);
    engine.triggerNoteOn('bassoon', 'C4', 0.7, undefined, 70, 2, 'bassoon_2');
    return calls;
  }), ['oboe', 'bassoon', 'second']);
  const duet = new midi.Midi();
  for (const channel of [0, 1]) {
    const t = duet.addTrack();
    t.channel = channel;
    t.instrument.number = 73;
    t.addNote({ midi: 60, time: 0, duration: channel ? 5 : 1, velocity: 0.85 });
  }
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Flutes.mid'), [...duet.toArray()]);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    p.seek(2);
    await p.play();
    const { flute: a, flute_2: b } = s.allInstruments;
    const active = [a.airIntake.active, b.airIntake.active, b.note.pitch];
    const separate = b.group.position.x - a.group.position.x > 1.6 && a.keys[0].finish !== b.keys[0].finish;
    p.stop();
    return [active, separate, !a.note && !b.note && !b.airIntake.active];
  }), [[false, true, 60], true, true]);

  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewport({ width, height });
    await page.waitForFunction(() => Math.abs(app.sceneManager.camera.aspect - innerWidth / innerHeight) < 0.01);
    assert.ok(await page.evaluate(() => {
      const s = app.sceneManager;
      const f = s.allInstruments.flute_2;
      s.cameraController.setPreset('flute_2', 0);
      s.camera.updateMatrixWorld();
      f.onNoteOn(86);
      for (let i = 0; i < 21; i++) f.update(1 / 60);
      f.group.updateWorldMatrix(true, true);
      const point = f.group.position.clone();
      let fits = true;
      f.group.traverseVisible(mesh => {
        if (!mesh.isMesh) return;
        const coords = mesh.geometry.attributes.position;
        for (let i = 0; i < coords.count; i++) {
          point.fromBufferAttribute(coords, i).applyMatrix4(mesh.matrixWorld).project(s.camera);
          if (Math.abs(point.x) > 0.99 || Math.abs(point.y) > 0.70) fits = false;
        }
      });
      f.reset();
      return fits && f.group.visible && s.cameraController.currentPreset === 'flute_2';
    }), 'Whole flute and effects fit the camera at ' + width);
  }
  assert.deepEqual(errors, []);
  console.log('Verified six independent woodwinds, flute and clarinet keys, air, bell waves, overlapping notes, MIDI playback and strings.');
} finally {
  await browser.close();
}
