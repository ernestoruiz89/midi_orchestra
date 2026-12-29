// Run with Vite on localhost:5173, or set TEST_URL to the local development server.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import { Trumpet3D } from '../src/scene/Trumpet3D.js';
import { Trombone3D } from '../src/scene/Trombone3D.js';
import { FrenchHorn3D } from '../src/scene/FrenchHorn3D.js';
import { Tuba3D } from '../src/scene/Tuba3D.js';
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

// A solo uses the corresponding section model with its own breath and bell waves.
function hardware(root) {
  const parts = [];
  root.traverse(m => {
    if (m.isMesh && !m.material.transparent) {
      parts.push([m.material.color.getHex(), m.geometry.attributes.position.array]);
    }
  });
  return parts;
}
assert.deepEqual(hardware(new Trumpet3D(new THREE.Scene(), 'nickel').players[0].root), hardware(desks[1].root));
const threeValves = [0, 2, 1, 3, 6, 5, 7];
for (const [Model, seat, partial, positions] of [
  [Trumpet3D, 0, 58, threeValves],
  [FrenchHorn3D, 4, 48, threeValves],
  [Trombone3D, 5, 53, [0, 0.08, 0.16, 0.25, 0.34, 0.43, 0.52]],
  [Tuba3D, 7, 34, [0, 2, 1, 3, 6, 8, 10]]
]) {
  const scene = new THREE.Scene();
  const solo = new Model(scene);
  const [player] = solo.players;
  assert.equal(scene.children.length, 1);
  assert.equal(solo.players.length, 1);
  assert.equal(solo.group.getObjectByName('brass-stage'), undefined);
  assert.deepEqual(hardware(player.root), hardware(desks[seat].root));
  if (player.kind === 'trumpet') assert.ok(player.valves[0].group.position.x > player.valves[2].group.position.x);
  const mouth = player.root.getObjectByName('mouthpiece-opening');
  const bell = player.root.getObjectByName('bell-opening');
  const axis = ['trumpet', 'trombone'].includes(player.kind) ? 'x' : 'y';
  assert.ok(solo.airIntake.rings.every(r => r.mesh.parent === mouth && !r.mesh.visible));
  assert.ok(solo.shockwaveRings.every(r => r.parent === bell && !r.visible));
  for (const opening of [mouth, bell]) assert.equal(desks[seat].root.getObjectByName(opening.name).children.length, 0);
  for (const [steps, position] of positions.entries()) {
    solo.onNoteOn(partial - steps, 0.8, 0, 1, 2);
    solo.update(1 / 60);
    const air = solo.airIntake.rings.find(r => r.mesh.visible && r.material.opacity > 0 && r.mesh.position[axis] > 0);
    const wave = solo.shockwaveRings.find(r => r.visible);
    const fromMouth = air.mesh.position[axis];
    const fromBell = wave.position[axis];
    assert.ok(axis === 'x' ? fromBell < 0 : fromBell > 0);
    solo.update(1 / 60);
    assert.ok(air.mesh.position[axis] < fromMouth);
    assert.ok(Math.abs(wave.position[axis]) > Math.abs(fromBell) && wave.scale.x > 1);
    for (let i = 0; i < 50; i++) solo.update(1 / 60);
    assert.ok(solo.shockwaveRings.every(r => !r.visible));
    assert.ok(solo.airIntake.active);
    if (player.slide) near(player.slide.position.x, -position);
    else player.valves.forEach((v, i) => {
      const down = (position >> i) & 1;
      near(v.travel, down);
      if (v.rotor) near(v.rotor.rotation.z, down * Math.PI / 2);
      else near(v.group.position.y, v.baseY - down * (player.kind === 'tuba' ? 0.023 : 0.019));
    });
    assert.ok(desks.every(p => !p.note));
    solo.onNoteOff(partial - steps, false, 1);
    for (let i = 0; i < 40; i++) solo.update(1 / 60);
    assert.ok(player.valves.every(v => v.travel < 0.001));
    if (player.slide) near(player.slide.position.x, 0);
    assert.ok(solo.airIntake.rings.every(r => !r.mesh.visible));
  }
  solo.onNoteOn(partial - 1, 0.9, 0, 1, 2);
  solo.onNoteOn(partial - 2, 0.4, 1, 2, 0.5);
  solo.onNoteOff(partial - 2, false, 2);
  assert.equal(player.note.pitch, partial - 1);
  assert.equal(solo.airIntake.velocity, 0.9);
  solo.onNoteOff(partial - 1, true, 1);
  assert.ok(!player.note && !solo.airIntake.active && solo.shockwaveRings.every(r => !r.visible));
}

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
    await p._processTracks({ tracks });
    await s.allInstruments.choir.ready;
    const { brass, strings, choir } = s.allInstruments;
    const separate = strings.group.position.x + 4.35 < brass.group.position.x &&
      brass.group.position.x + 4.35 < choir.group.position.x;
    const parts = p.trackInfos.map(t => t.programNumber);
    s.cameraController.setPreset('brass_neck', 0);
    await p.setTrackInstrument(0, 'trumpet');
    const removed = !s.allInstruments.brass && s.cameraController.currentPreset === 'overview';
    await p.setTrackInstrument(0, 'brass');
    return [parts, separate, removed, s.allInstruments.brass.players.length];
  }), [[61, 48, 52], true, true, 8]);
  const solos = new midi.Midi();
  for (const [channel, program] of [56, 59, 61].entries()) {
    const track = solos.addTrack();
    track.channel = channel;
    track.instrument.number = program;
    track.addNote({ time: 0, midi: 57 - channel, duration: 8, velocity: 0.8 });
  }
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Trumpets.mid'), [...solos.toArray()]);
  await page.evaluate(() => app.midiPlayer.play());
  await page.waitForFunction(() => app.sceneManager.allInstruments.trumpet_2?.airIntake.active);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    const { trumpet, trumpet_2, brass } = s.allInstruments;
    p.pause();
    p.seek(2);
    await p.play();
    const pitches = [trumpet, trumpet_2, brass].map(m => m.players[0].note.pitch);
    const channels = audio.gmChannelInstances.slice(0, 3);
    const programs = p.trackInfos.map(t => t.programNumber);
    const breathing = trumpet.airIntake.active && trumpet_2.airIntake.active;
    document.querySelector('[data-inst="trumpet_2"] .btn-mute').click();
    document.querySelector('[data-preset="trumpet_2"]').click();
    p.stop();
    const clear = [trumpet, trumpet_2].every(t => !t.airIntake.active && t.shockwaveRings.every(r => !r.visible));
    return [pitches, channels, programs, breathing, !!audio.muted.trumpet_2, !!audio.muted.trumpet,
      !!audio.muted.brass, s.cameraController.currentPreset, clear];
  }), [[57, 56, 55], ['trumpet', 'trumpet_2', 'brass'], [56, 59, 61], true, true, false, false, 'trumpet_2', true]);

  // Two simultaneous channels per instrument, plus a separate eight-player section.
  const scoreWithSolos = new midi.Midi();
  const programs = [57, 58, 60, 57, 58, 60, 61];
  const pitches = [47, 29, 42, 53, 34, 48, 56];
  const families = ['trombone', 'tuba', 'frenchHorn'];
  const ids = [...families, ...families.map(name => name + '_2'), 'brass'];
  for (const [channel, program] of programs.entries()) {
    const track = scoreWithSolos.addTrack();
    track.channel = channel;
    track.instrument.number = program;
    track.addNote({ time: 0, midi: pitches[channel], duration: 8, velocity: 0.8 });
  }
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Solos.mid'), [...scoreWithSolos.toArray()]);
  await page.evaluate(() => app.midiPlayer.play());
  await page.waitForFunction(() => app.sceneManager.allInstruments.frenchHorn_2?.airIntake.active);
  assert.deepEqual(await page.evaluate(async ids => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    p.pause();
    p.seek(2);
    await p.play();
    const models = ids.map(id => s.allInstruments[id]);
    const individuals = models.slice(0, -1);
    const playing = models.map(m => m.players[0].note.pitch);
    const breathing = individuals.every(m => m.airIntake.active && m.players.length === 1);
    const counts = [Object.keys(s.allInstruments).length, s.allInstruments.brass.players.length];
    const cameras = ids.slice(3, 6).map(id => {
      document.querySelector('[data-inst="' + id + '"] .btn-mute').click();
      document.querySelector('[data-preset="' + id + '"]').click();
      return s.cameraController.currentPreset;
    });
    const muted = ids.map(id => !!audio.muted[id]);
    p.stop();
    const clear = individuals.every(t => !t.airIntake.active && !t.players[0].note && t.shockwaveRings.every(r => !r.visible));
    return [playing, audio.gmChannelInstances.slice(0, 7), p.trackInfos.map(t => t.programNumber),
      counts, cameras, muted, breathing, clear];
  }, ids), [pitches, ids, programs, [7, 8], ids.slice(3, 6), [false, false, false, true, true, true, false], true, true]);

  // Measure the row at rest, then extend the slide fully without moving the camera.
  assert.ok(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    await p._processTracks({ tracks: [57, 58, 60].map((number, channel) => ({
      channel, instrument: { number }, notes: [{ midi: 47, time: 0, duration: 2, velocity: 0.8 }]
    })) });
    s.cameraController.setPreset('overview', 0);
    s.camera.updateMatrixWorld();
    const { trombone } = s.allInstruments;
    trombone.onNoteOn(47);
    for (let i = 0; i < 45; i++) trombone.update(1 / 60);
    const { slide } = trombone.players[0];
    slide.updateWorldMatrix(true, true);
    const point = slide.position.clone();
    let inside = true;
    slide.traverse(mesh => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(s.camera);
        if (Math.abs(point.x) > 0.99 || Math.abs(point.y) > 0.99) inside = false;
      }
    });
    return inside && slide.position.x < -0.51;
  }));

  // Splitting a voice into tracks on the same channel still produces just one soloist.
  for (const program of [56, 57, 58, 60]) {
    const family = GM_PROGRAM_TO_INSTRUMENT[program];
    assert.deepEqual(await page.evaluate(async ({ family, program }) => {
      const { midiPlayer: p, sceneManager: s } = app;
      await p._processTracks({ tracks: [57, 60].map(midi => ({
        channel: 2, instrument: { number: program }, notes: [{ midi, time: 0, duration: 2, velocity: 0.8 }]
      })) });
      s.cameraController.setPreset(family, 0);
      return [Object.keys(s.allInstruments), p.trackInfos.map(t => t.mixerId), s.cameraController.currentPreset];
    }, { family, program }), [[family], [family, family], family]);
  }
  assert.deepEqual(errors, []);
  console.log('Verified four brass solos, independent air effects, pistons, rotors, slides, eight-player section, cameras, MIDI playback and mixer routing.');
} finally {
  await browser.close();
}
