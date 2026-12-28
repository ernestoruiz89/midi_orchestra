// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { WoodwindSection3D } from '../src/scene/WoodwindSection3D.js';
import { GM_PROGRAM_TO_INSTRUMENT, MidiPlayer } from '../src/audio/MidiPlayer.js';

const programs = [72, 73, 68, 71, 71, 69, 70, 70];
const names = ['Piccolo', 'Flute', 'Oboe', 'Clarinet I', 'Clarinet II', 'English horn', 'Bassoon I', 'Bassoon II'];
const notes = [79, 74, 69, 62, 62, 58, 48, 41];
const winds = new WoodwindSection3D(new THREE.Scene());
const desks = winds.players;
const pose = frames => { for (let i = 0; i < frames; i++) winds.update(1 / 60); };
assert.ok(winds.group.getObjectByName('woodwinds-stage'));
assert.deepEqual(desks.map(d => d.kind),
  ['piccolo', 'flute', 'oboe', 'clarinet', 'clarinet', 'englishHorn', 'bassoon', 'bassoon']);
assert.deepEqual([67, 68, 69, 70, 71, 72, 73, 74, 75].map(n => GM_PROGRAM_TO_INSTRUMENT[n]),
  ['sax', 'woodwinds', 'woodwinds', 'woodwinds', 'clarinet', 'woodwinds', 'flute', 'recorder', 'flute']);
assert.equal(desks[3].keys[0].pivot.children[0].geometry, desks[4].keys[0].pivot.children[0].geometry);
assert.notEqual(desks[3].keys[0].pivot, desks[4].keys[0].pivot);

const tracks = names.map((name, index) => ({ name, index, instrument: 'woodwinds', programNumber: programs[index] }));
winds.setTracks(tracks);
const boxes = [];
for (const [i, desk] of desks.entries()) {
  const box = new THREE.Box3().setFromObject(desk.root, true);
  assert.ok(box.min.y > 0.22 && box.max.y < 2.8);
  assert.ok(boxes.every(other => !box.intersectsBox(other)), 'separate floating bodies: ' + desk.kind);
  boxes.push(box);
  assert.ok(desk.keys.length >= 14);
  const rest = desk.keys.map(k => k.pivot.rotation.y);
  const patterns = new Set();
  for (const pitch of [45, 52, 58, 60, 62, 64, 68, 69, 73, 77, 79, 82]) {
    winds.onNoteOn(pitch, 0.77, 0, i, 2);
    assert.deepEqual(desks.filter(d => d.note).map(d => d.seat), [i]);
    const mask = desk.note.mask;
    patterns.add(mask);
    pose(18);
    for (const [j, key] of desk.keys.entries()) {
      const down = Boolean(mask & (1 << key.index));
      assert.equal(Math.abs(key.pivot.rotation.y - rest[j]) > 0.03, down);
      assert.equal(key.pivot.children.length, 1);
      if (key.touch) assert.equal(Math.abs(key.touch.rotation.x) > 0.1, down);
    }
    winds.onNoteOff(pitch, false, i);
    pose(24);
    assert.ok(desk.keys.every((key, j) => Math.abs(key.pivot.rotation.y - rest[j]) < 1e-5));
  }
  assert.ok(patterns.size >= 6, 'pitch-dependent keys: ' + desk.kind);
}

// A rapid attack and release within one display frame still moves the pads.
winds.onNoteOn(62, 0.8, 0, 2, 0.008);
winds.onNoteOff(62, false, 2);
pose(1);
assert.ok(desks[2].keys.some(k => k.travel > 0));
winds.reset();
assert.ok(desks.every(d => d.keys.every(k => k.travel === 0)));
winds.setTracks([{ index: 0, name: 'Maderas', instrument: 'woodwinds', windSection: true }]);
winds.onNoteOn(72, 0.6, 0, 0, 2);
assert.ok(desks.every(d => d.note?.pitch === 72));
winds.onNoteOn(42, 0.6, 0, 0, 2);
assert.deepEqual(desks.map(d => d.note.pitch), [72, 72, 72, 72, 42, 42, 42, 42]);
winds.reset();
winds.setTracks([{ index: 0, name: 'Bassoons', instrument: 'woodwinds', programNumber: 70 }]);
winds.onNoteOn(41, 0.6, 0, 0, 2);
winds.onNoteOn(57, 0.6, 0, 0, 2);
assert.deepEqual(desks.slice(6).map(d => d.note.pitch), [57, 41]);
winds.reset();

const player = new MidiPlayer({});
const part = (name, channel, number = 0) => ({
  name, channel, instrument: { number }, notes: [{ midi: 68 - channel, time: 0, duration: 8, velocity: 0.7 }]
});
for (const label of ['Maderas', 'Vientos de madera', 'Viento-madera', 'Woodwinds']) {
  player._processTracks({ tracks: [part(label, 0)] });
  assert.deepEqual(player.getActiveInstruments(), ['woodwinds']);
  winds.setTracks(player.trackInfos);
  assert.deepEqual(winds.seats.get(0), [0, 1, 2, 3, 4, 5, 6, 7]);
}
player._processTracks({ tracks: ['Flautín', 'Flauta', 'Oboe', 'Clarinete I', 'Clarinete II',
  'Corno inglés', 'Fagot I', 'Fagot II'].map((name, i) => part(name, i)) });
assert.deepEqual(player.trackInfos.map(t => t.programNumber), programs);
assert.deepEqual(player.getActiveInstruments(), ['woodwinds']);
for (const [number, model] of [[71, 'clarinet'], [73, 'flute'], [74, 'recorder'], [60, 'frenchHorn']]) {
  player._processTracks({ tracks: [part('Part', 0, number)] });
  assert.deepEqual(player.getActiveInstruments(), [model]);
}
player._processTracks({ tracks: [part('Oboe', 9, 68), part('Pan flute', 1, 75)] });
assert.deepEqual(player.getActiveInstruments(), ['drums', 'flute']);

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
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Desks.mid'), [...score.toArray()]);
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const section = s.allInstruments.woodwinds;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    const cameras = visible('[data-preset^="woodwinds"]');
    const strips = visible('.mixer-strip[data-inst="woodwinds"]');
    p._processEventsWindow(-0.01, 1.1, { audio: false });
    const sounding = section.players.map(d => d.note?.pitch ?? null);
    p.stop();
    return [p.getActiveInstruments(), cameras, strips, sounding, section.players.every(d => d.keys.every(v => v.travel === 0) && !d.note)
      && section.group.rotation.y === 0];
  }), [['woodwinds'], 7, 1, [79, 74, 69, null, 62, 58, 48, 41], true]);

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(2);
    await p.play();
    const playing = s.allInstruments.woodwinds.players.filter(d => d.note).length;
    const buses = audio.gmChannelBuses.slice(0, 8);
    const programs = p.trackInfos.map(t => t.programNumber);
    p.stop();
    return [playing, buses, programs];
  }), [7, Array(8).fill('woodwinds'), programs]);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    const tracks = ['Maderas', 'Cuerdas', 'Coro', 'Metales'].map((name, channel) => ({
      name, channel, instrument: { number: 0 }, notes: [{ midi: 60, time: 0, duration: 8, velocity: 0.5 }]
    }));
    p._processTracks({ tracks });
    await s.allInstruments.choir.ready;
    const { woodwinds, strings, choir, brass } = s.allInstruments;
    const separate = strings.group.position.x + 4.35 < woodwinds.group.position.x &&
      woodwinds.group.position.x + 4.35 < brass.group.position.x &&
      brass.group.position.x + 4.35 < choir.group.position.x;
    const parts = p.trackInfos.map(t => t.programNumber);
    s.cameraController.setPreset('woodwinds_neck', 0);
    p.setTrackInstrument(0, 'trumpet');
    const removed = !s.allInstruments.woodwinds && s.cameraController.currentPreset === 'overview';
    p.setTrackInstrument(0, 'woodwinds');
    return [parts, separate, removed, s.allInstruments.woodwinds.players.length];
  }), [[73, 48, 52, 61], true, true, 8]);
  // Exercise the alternate soundfont route without loading a remote sample.
  // The same flute patch must work on both the solo and ensemble faders.
  assert.deepEqual(await page.evaluate(async () => {
    const engine = Object.create(app.soundEngine);
    const calls = [];
    const player = name => ({ play() { calls.push(name); return {}; } });
    Object.assign(engine, {
      gmSynthReady: false, activeMidiOutput: null, activeSoundfontNodes: {},
      soundfontPlayers: { flute: player('solo'), 'woodwinds:flute': player('section') }
    });
    for (const bus of ['flute', 'woodwinds']) engine.triggerNoteOn(bus, 'C4', 0.7, undefined, 73, 0);
    return calls;
  }), ['solo', 'section']);
  assert.deepEqual(errors, []);
  console.log('Verified eight woodwinds, independent hinged keys, MIDI routing, pause, seek, seven cameras and four stages.');
} finally {
  await browser.close();
}
