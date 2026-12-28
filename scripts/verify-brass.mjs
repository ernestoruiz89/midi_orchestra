// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { BrassSection3D } from '../src/scene/BrassSection3D.js';
import { GM_PROGRAM_TO_INSTRUMENT } from '../src/audio/MidiPlayer.js';

assert.deepEqual([56, 57, 58, 59, 60, 61, 62, 63].map(n => GM_PROGRAM_TO_INSTRUMENT[n]),
  ['trumpet', 'trombone', 'tuba', 'trumpet', 'frenchHorn', 'brass', 'trumpet', 'trumpet']);

const brass = new BrassSection3D(new THREE.Scene());
const desks = brass.players;
assert.ok(brass.group.getObjectByName('brass-stage'));
assert.deepEqual(desks.map(p => p.kind),
  ['trumpet', 'trumpet', 'trumpet', 'horn', 'horn', 'trombone', 'trombone', 'tuba']);
assert.deepEqual(desks.map(p => p.valves.length), [3, 3, 3, 3, 3, 0, 0, 4]);
const advance = frames => { for (let i = 0; i < frames; i++) brass.update(1 / 60); };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.0001, actual + ' != ' + expected);
for (const [steps, length] of [0, 0.08, 0.16, 0.25, 0.34, 0.43, 0.52].entries()) {
  brass.onNoteOn(53 - steps, 0.8, 0, 1, 2);
  assert.ok(desks.every(p => p.note));
  advance(1);
  if (steps) assert.ok(desks[5].slide.position.x < 0 && desks[5].slide.position.x > -length);
  advance(30);
  for (const p of desks.slice(5, 7)) near(p.slide.position.x, -length);
  brass.onNoteOff(53 - steps, false, 1);
  advance(30);
  for (const p of desks.slice(5, 7)) near(p.slide.position.x, 0);
}

// Exercise every mechanism and hold it through a sustained note.
const probes = [59, 57, 52, 47, 43, 40, 38, 35];
for (const pitch of probes) brass.onNoteOn(pitch, 0.8, 0, 0, 2);
advance(55);
assert.deepEqual(desks.map(p => p.note.pitch), probes);
for (const p of desks) {
  assert.ok(new THREE.Box3().setFromObject(p.root, true).min.y > 0.22);
  const mask = [7, 2, 7, 2, 5, 0, 0, 10][p.seat];
  for (const [i, valve] of p.valves.entries()) {
    const down = (mask & (1 << i)) ? 1 : 0;
    near(valve.travel, down);
    if (valve.rotor) {
      assert.ok(down ? valve.group.rotation.x < -0.13 : valve.group.rotation.x > 0.41);
      near(valve.rotor.rotation.z, down * Math.PI / 2);
    } else {
      near(valve.group.position.y, valve.baseY - down * (p.kind === 'tuba' ? 0.023 : 0.019));
    }
  }
}
brass.onNoteOff(59, false, 0);
advance(30);
assert.equal(desks.filter(p => p.note).length, 7);
assert.ok(desks[0].valves.every(v => v.travel < 0.001));
near(desks[1].valves[1].travel, 1);
brass.reset();
assert.ok(desks.every(p => !p.note && p.valves.every(v => v.travel === 0) && !p.slide?.position.x));
brass.setTracks([{ index: 2, instrument: 'brass', name: 'Horn I' }]);
brass.onNoteOn(42, 0.8, 0, 2, 1);
const { group, rotor, link } = desks[3].valves[0];
for (let frame = 0; frame < 30; frame++) {
  brass.update(1 / 240);
  const joint = new THREE.Vector3(-0.005, 0.014, 0.010).applyQuaternion(group.quaternion).add(group.position);
  const pin = new THREE.Vector3(0.005, 0, 0.002).applyQuaternion(rotor.quaternion).add(rotor.position);
  near(pin.distanceTo(joint), link.geometry.parameters.height);
  near(pin.lerp(joint, 0.5).distanceTo(link.position), 0);
}
brass.reset();
brass.setTracks([{ index: 3, instrument: 'brass', name: 'Trompeta II' }]);
brass.onNoteOn(59, 0.8, 0, 3, 0.01);
brass.onNoteOff(59, false, 3);
advance(1);
assert.deepEqual(desks.map(p => p.valves.some(v => v.travel > 0)), [false, true, false, false, false, false, false, false]);
advance(45);
assert.ok(desks[1].valves.every(v => v.travel < 0.001));

// Four independent tracks, including a unison with different releases.
const score = new midi.Midi();
for (const [i, name] of ['Trumpets', 'Trompas', 'Trombones', 'Tuba'].entries()) {
  const track = score.addTrack();
  track.name = name;
  track.channel = i;
  track.instrument.number = 61;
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
    const section = s.allInstruments.brass;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    const cameras = visible('[data-preset^="brass"]');
    const strips = visible('.mixer-strip[data-inst="brass"]');
    p._processEventsWindow(-0.01, 1.1, { audio: false });
    const sounding = section.players.map(d => d.note?.pitch ?? null);
    p.stop();
    return [p.getActiveInstruments(), cameras, strips, sounding, section.players.every(d => !d.slide?.position.x && d.valves.every(v => v.travel === 0) && !d.note)
      && section.group.rotation.y === 0];
  }), [['brass'], 6, 1, [null, null, null, 64, 64, 54, 54, 41], true]);

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(2);
    await p.play();
    const playing = s.allInstruments.brass.players.filter(d => d.note).length;
    const buses = audio.gmChannelBuses.slice(0, 4);
    const programs = p.trackInfos.map(t => t.programNumber);
    p.stop();
    return [playing, buses, programs];
  }), [5, Array(4).fill('brass'), [61, 61, 61, 61]]);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    const tracks = ['Sección de metales', 'Cuerdas', 'Coro'].map((name, channel) => ({
      name, channel, instrument: { number: 0 }, notes: [{ midi: 60, time: 0, duration: 8, velocity: 0.5 }]
    }));
    p._processTracks({ tracks });
    await s.allInstruments.choir.ready;
    const { brass, strings, choir } = s.allInstruments;
    const separate = strings.group.position.x + 4.35 < brass.group.position.x &&
      brass.group.position.x + 4.35 < choir.group.position.x;
    const parts = p.trackInfos.map(t => t.programNumber);
    s.cameraController.setPreset('brass_neck', 0);
    p.setTrackInstrument(0, 'trumpet');
    const removed = !s.allInstruments.brass && s.cameraController.currentPreset === 'overview';
    p.setTrackInstrument(0, 'brass');
    return [parts, separate, removed, s.allInstruments.brass.players.length];
  }), [[61, 48, 52], true, true, 8]);
  assert.deepEqual(errors, []);
  console.log('Verified eight floating brass, valves, rotors, seven slide positions, six cameras, MIDI playback, choir staging and reassignment.');
} finally {
  await browser.close();
}
