// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { StringSection3D } from '../src/scene/StringSection3D.js';
import { GM_PROGRAM_TO_INSTRUMENT } from '../src/audio/MidiPlayer.js';

assert.deepEqual([40, 41, 42, 48, 49, 50, 51, 52].map(n => GM_PROGRAM_TO_INSTRUMENT[n]),
  ['violin', 'violin', 'cello', 'strings', 'strings', 'synth', 'synth', 'choir']);

const strings = new StringSection3D(new THREE.Scene());
const desks = strings.players;
assert.deepEqual(desks.map(p => p.kind), ['violin', 'violin', 'violin', 'violin', 'viola', 'viola', 'cello', 'cello']);
assert.equal(new Set(desks.map(p => p.bow)).size, 8);
assert.equal(desks[0].body.children[0].geometry, desks[3].body.children[0].geometry);
const advance = frames => { for (let i = 0; i < frames; i++) strings.update(1 / 60); };
const active = () => desks.filter(p => p.note).length;
strings.onNoteOn(62, 0.8, 0, 0, 6);
assert.equal(active(), 8);
advance(15);
assert.ok(desks.every(p => p.travel < -20 && p.contact > 0.99));
advance(64);
assert.ok(desks.every(p => p.direction === 1));
strings.onNoteOff(62, false, 0);
advance(60);
assert.ok(desks.every(p => p.contact < 0.001 && !p.line.visible));

strings.reset();
const probes = [76, 69, 62, 55, 54, 49, 43, 36];
for (const pitch of probes) strings.onNoteOn(pitch, 0.8, 0, 0, 2);
advance(24);
assert.deepEqual(desks.map(p => p.note.pitch), probes);
for (const p of desks) {
  assert.ok(new THREE.Box3().setFromObject(p.root).min.y > 0.22);
  // Hair edge must land on its own string and clear the other three.
  const gaps = p.paths.map(({ bridge, nut }) => {
    const point = bridge.clone().lerp(nut, (p.bow.position.y / p.scale - bridge.y) / (nut.y - bridge.y));
    const bowLocal = p.bow.worldToLocal(p.body.localToWorld(point));
    assert.ok(Math.abs(bowLocal.x) < 325, 'contact within the hair ribbon');
    return -bowLocal.z;
  });
  assert.equal(gaps.indexOf(Math.min(...gaps)), p.note.index);
  assert.ok(Math.min(...gaps) > 0 && Math.min(...gaps) < 3.5);
}
strings.onNoteOff(probes[0], false, 0);
assert.equal(active(), 7);
strings.reset();
strings.onNoteOn(61, 0.8, 0, 0, 0.01);
strings.onNoteOff(61, false, 0);
advance(1);
assert.ok(desks.every(p => p.contact > 0));
advance(70);
assert.ok(desks.every(p => p.contact < 0.001));

// Four independent tracks, including a unison with different releases.
const score = new midi.Midi();
for (const [i, name] of ['Violins I', 'Violines II', 'Violas', 'Violonchelos'].entries()) {
  const track = score.addTrack();
  track.name = name;
  track.channel = i;
  track.instrument.number = 48 + i % 2;
  track.addNote({ time: 0, midi: [64, 64, 54, 41][i], duration: i ? 8 : 1, velocity: 0.8 });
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
    const section = s.allInstruments.strings;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    const cameras = visible('[data-preset^="strings"]');
    const strips = visible('.mixer-strip[data-inst="strings"]');
    p._processEventsWindow(-0.01, 1.1, { audio: false });
    const sounding = section.players.map(d => d.note?.pitch ?? null);
    p.stop();
    return [p.getActiveInstruments(), cameras, strips, sounding, section.players.every(d => d.speed === 0 && !d.note)
      && section.group.rotation.y === 0];
  }), [['strings'], 5, 1, [null, null, 64, 64, 54, 54, 41, 41], true]);

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(2);
    await p.play();
    const playing = s.allInstruments.strings.players.filter(d => d.note).length;
    const buses = audio.gmChannelBuses.slice(0, 4);
    const programs = p.trackInfos.map(t => t.programNumber);
    p.stop();
    return [playing, buses, programs];
  }), [6, Array(4).fill('strings'), [48, 49, 48, 49]]);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    const tracks = ['Cuerdas', 'Coro'].map((name, channel) => ({
      name, channel, instrument: { number: 0 }, notes: [{ midi: 60, time: 0, duration: 8, velocity: 0.5 }]
    }));
    p._processTracks({ tracks });
    await s.allInstruments.choir.ready;
    const { strings, choir } = s.allInstruments;
    const separate = strings.group.position.x + 4.35 < choir.group.position.x && strings.group.rotation.y > 0;
    const parts = p.trackInfos.map(t => t.programNumber);
    s.cameraController.setPreset('strings_neck', 0);
    p.setTrackInstrument(0, 'violin');
    const removed = !s.allInstruments.strings && s.cameraController.currentPreset === 'overview';
    p.setTrackInstrument(0, 'strings');
    return [parts, separate, removed, s.allInstruments.strings.players.length];
  }), [[48, 52], true, true, 8]);
  assert.deepEqual(errors, []);
  console.log('Verified eight floating strings, bow contact and reversals, divisi, five cameras, MIDI playback, choir staging and reassignment.');
} finally {
  await browser.close();
}
