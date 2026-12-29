// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { StringSection3D } from '../src/scene/StringSection3D.js';
import { Violin3D } from '../src/scene/Violin3D.js';
import { Viola3D } from '../src/scene/Viola3D.js';
import { Cello3D } from '../src/scene/Cello3D.js';
import { DoubleBass3D } from '../src/scene/DoubleBass3D.js';
import { GM_PROGRAM_TO_INSTRUMENT, MidiPlayer } from '../src/audio/MidiPlayer.js';

assert.deepEqual([32, 40, 41, 42, 43, 48, 49, 50, 51, 52].map(n => GM_PROGRAM_TO_INSTRUMENT[n]),
  ['doubleBass', 'violin', 'viola', 'cello', 'doubleBass', 'strings', 'strings', 'synth', 'synth', 'choir']);

// With no program change, use the instrument named by the arranger for both model and sound.
const parser = new MidiPlayer({});
const names = ['Violín', 'Viola', 'Violonchelo', 'Trompeta', 'Trombón', 'Tuba', 'Trompa', 'Corno inglés', 'Contrabajo'];
const programs = [40, 41, 42, 56, 57, 58, 60, 69, 32];
await parser._processTracks({ tracks: names.map((name, channel) => ({
  name, channel, instrument: { number: 0 }, notes: [{ midi: 60, time: 0, duration: 1, velocity: 0.5 }]
})) });
assert.deepEqual(parser.trackInfos.map(t => t.programNumber), programs);
assert.deepEqual(parser.trackInfos.map(t => t.instrument), programs.map(n => GM_PROGRAM_TO_INSTRUMENT[n]));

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
  checkBow(p);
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

function checkBow(p) {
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

// Every solo has the corresponding section body and bow, with its own register.
for (const [Model, seat, lowest] of [[Violin3D, 0, 55], [Viola3D, 4, 48], [Cello3D, 6, 36]]) {
  const solo = new Model(new THREE.Scene());
  assert.equal(solo.players.length, 1);
  assert.equal(solo.group.getObjectByName('string-stage'), undefined);
  const [player] = solo.players;
  assert.equal(player.kind, desks[seat].kind);
  assert.equal(player.scale, desks[seat].scale);
  assert.equal(player.lowest, lowest);
  for (const part of ['body', 'bow']) {
    const vertices = p => p[part].children[0].geometry.getAttribute('position').array;
    assert.deepEqual(vertices(player), vertices(desks[seat]));
  }
  for (let i = 0; i < 4; i++) {
    const pitch = lowest + i * 7;
    solo.onNoteOn(pitch, 0.8, 0, 1, 4);
    for (let f = 0; f < 20; f++) solo.update(1 / 60);
    assert.equal(player.note.index, i);
    assert.ok(player.contact > 0.99 && player.line.visible && player.direction === -1);
    checkBow(player);
    for (let f = 0; f < 60; f++) solo.update(1 / 60);
    assert.equal(player.direction, 1);
    solo.onNoteOff(pitch, false, 1);
    solo.reset();
    assert.ok(!player.note && !player.contact && !player.line.visible);
  }
  solo.onNoteOn(74, 0.8, 0, 1, 3);
  solo.onNoteOn(60, 0.8, 1, 2, 1);
  assert.equal(player.note.pitch, 60);
  solo.onNoteOff(60, false, 2);
  assert.equal(player.note.pitch, 74);
  solo.onNoteOff(74, true, 1);
  assert.equal(player.note, null);
}

// Bass strings are tuned in fourths and can be plucked or bowed.
const bass = new DoubleBass3D(new THREE.Scene());
const [upright] = bass.players;
const bounds = new THREE.Box3().setFromObject(bass.group, true);
assert.ok(bounds.min.y > 0 && bounds.max.y - bounds.min.y > 2.4);
for (const [i, pitch] of [28, 33, 38, 43].entries()) {
  const wire = bass.strings[i].mesh;
  const vertices = wire.geometry.getAttribute('position').array;
  const rest = vertices.slice();
  bass.onNoteOn(pitch + 2, 0.8, 0, 1, 0.35);
  bass.update(1 / 60);
  assert.equal(upright.note.index, i);
  assert.ok(!upright.bow.visible && !upright.line.visible);
  assert.ok(wire.material.emissiveIntensity > 0 && vertices.some((v, k) => v !== rest[k]));
  assert.equal(vertices[0], rest[0]);
  assert.equal(vertices.at(-3), rest.at(-3));
  bass.onNoteOff(pitch + 2, false, 1);
  for (let f = 0; f < 90; f++) bass.update(1 / 60);
  assert.deepEqual(vertices, rest);
  bass.onNoteOn(pitch, 0.8, 2, 1, 3);
  for (let f = 0; f < 24; f++) bass.update(1 / 60);
  assert.ok(upright.bow.visible && upright.line.visible && upright.contact > 0.99);
  assert.equal(upright.note.index, i);
  checkBow(upright);
  bass.reset();
  assert.ok(!upright.bow.visible && !upright.line.visible);
}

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
    await p._processTracks({ tracks });
    await s.allInstruments.choir.ready;
    const { strings, choir } = s.allInstruments;
    const separate = strings.group.position.x + 4.35 < choir.group.position.x && strings.group.rotation.y > 0;
    const parts = p.trackInfos.map(t => t.programNumber);
    s.cameraController.setPreset('strings_neck', 0);
    await p.setTrackInstrument(0, 'violin');
    const removed = !s.allInstruments.strings && s.cameraController.currentPreset === 'overview';
    await p.setTrackInstrument(0, 'strings');
    return [parts, separate, removed, s.allInstruments.strings.players.length];
  }), [[48, 52], true, true, 8]);
  const solos = new midi.Midi();
  const ids = ['violin', 'viola', 'cello', 'violin_2', 'viola_2', 'cello_2', 'doubleBass', 'doubleBass_2'];
  const pitches = [74, 63, 50, 69, 53, 43, 34, 36];
  const soloPrograms = [40, 41, 42, 40, 41, 42, 32, 43];
  soloPrograms.forEach((program, channel) => {
    const track = solos.addTrack();
    track.channel = channel;
    track.instrument.number = program;
    track.addNote({ time: 0, midi: pitches[channel], duration: 10, velocity: 0.8 });
  });
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Solos.mid'), [...solos.toArray()]);
  await page.evaluate(() => app.midiPlayer.play());
  await page.waitForFunction(() => app.sceneManager.allInstruments.cello_2?.players[0].contact > 0.9);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none')
      .map(el => el.dataset.inst || el.dataset.preset).sort();
    const models = Object.values(s.allInstruments);
    const locations = new Set(models.map(m => m.group.position.x)).size;
    p.pause();
    p.seek(2);
    await p.play();
    const playing = p.trackInfos.map(t => s.allInstruments[t.instanceId].players[0].note?.pitch);
    const buses = audio.gmChannelInstances.slice(0, 8);
    p.stop();
    document.querySelector('[data-inst="viola_2"] .btn-mute').click();
    document.querySelector('[data-preset="viola_2"]').click();
    return [buses, p.trackInfos.map(t => t.programNumber), playing, locations,
      visible('.cam-btn[data-preset]'), visible('.mixer-strip'), s.cameraController.currentPreset,
      !!audio.muted.viola_2, !!audio.muted.viola, models.every(m => !m.players[0].note && !m.players[0].contact)];
  }), [ids, soloPrograms, pitches, 8, ['overview', ...ids].sort(), [...ids].sort(), 'viola_2', true, false, true]);

  // Solos share a row between both orchestral sections, even with three bows.
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    await p._processTracks({ tracks: [40, 41, 42, 48, 61].map((number, channel) => ({
      channel, instrument: { number }, notes: [{ midi: 60, time: 0, duration: 5, velocity: 0.8 }]
    })) });
    const { strings, violin, viola, cello, brass } = s.allInstruments;
    const x = [strings, violin, viola, cello, brass].map(model => model.group.position.x);
    return [strings.players.length, brass.players.length, x.every((v, i) => !i || v - x[i - 1] > 1.7)];
  }), [8, 8, true]);
  assert.deepEqual(errors, []);
  console.log('Verified solo violin, viola, cello and double bass, pizzicato, eight strings, bow contact, divisi, cameras, MIDI, mixer and stage layout.');
} finally {
  await browser.close();
}
