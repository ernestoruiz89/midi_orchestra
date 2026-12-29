// Run with Vite on localhost:5173 or TEST_URL pointing to the dev server.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { MidiPlayer } from '../src/audio/MidiPlayer.js';
import { PanFlute3D } from '../src/scene/PanFlute3D.js';

const player = new MidiPlayer({});
const part = (name, number, channel = 0) => ({
  name, instrument: { number }, channel,
  notes: [{ midi: 60, time: 0, duration: 1, velocity: 0.74 }]
});
for (const name of ['Pan Flute', 'Panpipes', 'pan_flute', 'Flauta de Pan', 'Zampoña', 'Siku']) {
  await player._processTracks({ tracks: [part(name, 0)] });
  assert.deepEqual(player.getActiveInstruments(), ['panFlute'], name);
  assert.equal(player.trackInfos[0].programNumber, 75);
}
await player._processTracks({ tracks: [part('Flute', 75), part('Pan Flute', 73, 1), part('Siku', 75, 9),
  part('Recorder', 74, 2), part('Pan Flute', 75), part('Flute', 75, 4)] });
assert.deepEqual(player.trackInfos.map(t => t.mixerId),
  ['panFlute', 'flute', 'drums', 'recorder', 'panFlute', 'panFlute_2']);

const model = new PanFlute3D(new THREE.Scene());
const note = (midi, time, duration = 0.14, velocity = 0.75) =>
  ({ type: 'on', midi, time, duration, velocity, instanceId: 'panFlute' });
assert.equal(model.pipes.length, 25);
assert.ok(new THREE.Box3().setFromObject(model.group, true).min.y > 0.3);
const sequence = model.pipes.map((p, i) => note(60 + i, i * 0.15));
model.setScore(sequence);
let x = Infinity;
function aligned(index) {
  const center = model.pipes[index].mouth.clone().applyQuaternion(model.body.quaternion).add(model.body.position);
  assert.ok(center.distanceTo(model.lip) < 1e-8, 'unaligned pipe ' + index);
}
for (const [i, e] of sequence.entries()) {
  model.renderAt(e.time);
  assert.equal(model.note.index, i);
  aligned(i);
  assert.ok(model.body.position.x < x, 'the rack must slide left as pitch increases');
  x = model.body.position.x;
  if (i) assert.ok(model.pipes[i - 1].length > model.pipes[i].length);
  model.renderAt(e.time + 0.045);
  aligned(i);
}
model.setScore([note(60, 0, 0.98), note(84, 1, 0.1), note(84, 1.12, 0.1), note(60, 3)]);
model.renderAt(0.89);
assert.ok(Math.abs(model.body.position.x) < 0.15, 'anticipated glide across two octaves');
model.renderAt(1);
aligned(24);
const attack = model.body.rotation.x;
model.renderAt(1.095);
assert.ok(model.body.rotation.x < attack);
model.renderAt(1.12);
aligned(24);
assert.ok(model.body.rotation.x > attack - 0.004, 'a repeated pitch has its own breath');
model.renderAt(2);
assert.equal(model.note, null);
assert.ok(Math.abs(model.body.position.x) < 0.001);
model.renderAt(0.2);
aligned(0);
model.setScore([note(72, 0, 1.8), note(67, 0.5, 0.13, 0.2), note(78, 0.5, 0.13, 0.9)]);
model.renderAt(0.5);
assert.equal(model.note.midi, 78);
model.renderAt(0.7);
assert.equal(model.note.midi, 72);
model.setScore([note(60, 0, 0.008), note(84, 0.032, 0.008), note(60, 0.061)]);
model.update(0.016, { isPlaying: true, currentTime: 0.02 });
model.update(0.016, { isPlaying: true, currentTime: 0.049 });
aligned(24);
model.update(0.016, { isPlaying: true, currentTime: 0.075 });
aligned(0);
model.setScore([note(32, 0), note(101, 1)]);
for (const n of model.phrase) assert.ok(n.index >= 0 && n.index < 25);
model.reset();
assert.equal(model.note, null);

const score = new midi.Midi();
for (const [channel, program, pitches] of [[0, 75, [60, 72, 84]], [1, 75, [84, 71, 60]], [2, 73, [65, 64, 63]]]) {
  const track = score.addTrack();
  track.channel = channel;
  track.instrument.number = program;
  pitches.forEach((pitch, i) => track.addNote({ midi: pitch, time: i * 1.5, duration: 1.4, velocity: 0.78 }));
}
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.setViewport({ width: 1280, height: 760 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Pan-test.mid'), [...score.toArray()]);
  const ids = ['panFlute', 'panFlute_2', 'flute'];
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    app.i18n.setLocale('es');
    const label = document.querySelector('[data-preset="panFlute"]').textContent;
    const options = [...document.querySelectorAll('.inst-select[data-track-index]')].map(el => el.value);
    return [p.getActiveInstruments(), Object.keys(s.allInstruments).sort(), options, label,
      visible('[data-preset^="panFlute"]'), visible('.mixer-strip[data-inst^="panFlute"]')];
  }), [ids, [...ids].sort(), ['panFlute', 'panFlute', 'flute'], 'Flauta de Pan', 4, 2]);

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady &&
    app.sceneManager.allInstruments.panFlute?.note?.midi === 60);
  const check = async (a, b) => {
    await page.waitForFunction((a, b) => {
      const { panFlute: first, panFlute_2: second } = app.sceneManager.allInstruments;
      return first.note?.midi === a && second.note?.midi === b;
    }, {}, a, b);
    assert.deepEqual(await page.evaluate(() => {
      const { sceneManager: s, soundEngine: audio } = app;
      const aligned = [s.allInstruments.panFlute, s.allInstruments.panFlute_2].map(m => {
        const mouth = m.body.localToWorld(m.pipes[m.note.index].mouth.clone());
        return m.group.localToWorld(m.lip.clone()).distanceTo(mouth) < 1e-6;
      });
      return [aligned, audio.gmChannelInstances.slice(0, 3), Array.from(audio.currentPrograms.slice(0, 3))];
    }), [[true, true], ids, [75, 75, 73]]);
  };
  await check(60, 84);
  await page.evaluate(() => app.midiPlayer.setPlaybackRate(1.5));
  await check(72, 71);
  await page.evaluate(() => { app.midiPlayer.pause(); app.midiPlayer.seek(3.25); });
  await check(84, 60);
  await page.evaluate(async () => {
    app.midiPlayer.setPlaybackRate(0.5);
    app.midiPlayer.seek(0.3);
    await app.midiPlayer.play();
  });
  await check(60, 84);
  assert.deepEqual(await page.evaluate(async () => {
    const { sceneManager: s, soundEngine: audio, midiPlayer: p } = app;
    p.stop();
    document.querySelector('[data-inst="panFlute_2"] .btn-mute').click();
    document.querySelector('[data-preset="panFlute_2_closeup"]').click();
    const stopped = !s.allInstruments.panFlute.note && !s.allInstruments.panFlute_2.note;
    const result = [stopped, !!audio.muted.panFlute_2, !!audio.muted.panFlute,
      !!audio.muted.flute, s.cameraController.currentPreset];
    await p.setTrackInstrument(1, 'oboe');
    result.push(!s.allInstruments.panFlute_2, s.cameraController.currentPreset);
    await p.setTrackInstrument(1, 'panFlute');
    result.push(p.trackInfos[1].programNumber, s.allInstruments.panFlute_2.phrase.length);
    s.renderer.render(s.scene, s.camera);
    return [...result, s.renderer.getContext().getError()];
  }), [true, true, false, false, 'panFlute_2_closeup', true, 'overview', 75, 3, 0]);
  assert.deepEqual(errors, []);
  console.log('Verified 25 pipe contacts, rapid glides, breath attacks, GM 75, dual playback, rate, seek, mixer and camera.');
} finally {
  await browser.close();
}
