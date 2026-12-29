// Run with Vite on localhost:5173 or set TEST_URL to the local server.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { Vibraphone3D } from '../src/scene/Vibraphone3D.js';
import { MidiPlayer } from '../src/audio/MidiPlayer.js';

const vibes = new Vibraphone3D(new THREE.Scene());
const hit = (midi, time, velocity = 0.88) => ({
  type: 'on', midi, time, velocity, duration: 0.16, channel: 2, instanceId: 'vibraphone'
});
const pedal = (time, value) => ({ type: 'cc', time, channel: 2, controller: 64, value });
const near = (x, y) => Math.abs(x - y) < 1e-6;
const contact = () => vibes.mallets.filter(m => near(m.position.y, 0.935 + 0.021));
const chord = [60, 64, 70, 75];
assert.equal(vibes.bars.size, 37);
assert.equal(vibes.barMesh.count, 37);
assert.equal(vibes.mallets.length, 4);
assert.equal(vibes.rotors.length, 2);
assert.ok(near(new THREE.Box3().setFromObject(vibes.group).min.y, 0));
const chromatic = Array.from(vibes.bars.keys(), (pitch, i) => hit(pitch, i * 0.17));
vibes.setScore(chromatic);
for (const e of chromatic) {
  vibes.renderAt(e.time);
  assert.equal(contact().length, 1);
  const bar = vibes.bars.get(e.midi);
  const head = contact()[0].position;
  assert.ok(near(bar.x, head.x) && near(bar.z, head.z));
}

vibes.setScore([pedal(0.8, 1), ...chord.map(n => hit(n, 1)), pedal(1.7, 0)]);
vibes.update(0.05, { isPlaying: true, currentTime: 0.92 });
const before = vibes.mallets.map(m => m.quaternion.clone());
const rotors = vibes.rotors.map(r => r.rotation.x);
assert.ok(vibes.damper.pedal.rotation.x > 0 && vibes.damper.lift.position.y < 0);
vibes.update(0.05, { isPlaying: true, currentTime: 1.012 });
assert.equal(contact().length, 4);
vibes.mallets.forEach((stick, i) => {
  const { x, z } = vibes.bars.get(chord[i]);
  assert.ok(near(x, stick.position.x) && near(z, stick.position.z));
  assert.ok(stick.quaternion.angleTo(before[i]) > 0.1);
});
assert.ok(vibes.rotors.every((r, i) => r.rotation.x !== rotors[i]));
vibes.renderAt(1.08);
assert.ok(vibes.heads.every(h => h.y > 1.02));
assert.ok(vibes.score.energy(60, 1.42) > 0.3 && vibes.score.energy(60, 1.88) < 0.001);
vibes.renderAt(1);
assert.equal(contact().length, 4);
vibes.reset();
assert.ok(!contact().length && !vibes.pedalTravel);

const roll = Array.from({ length: 16 }, (_, i) => hit(66, i * 0.085));
vibes.setScore(roll);
let last;
for (const e of roll) {
  vibes.renderAt(e.time);
  assert.equal(contact().length, 1);
  assert.notEqual(contact()[0], last);
  last = contact()[0];
}
const wide = [29, 64, 70, 75, 113].map(pitch => hit(pitch, 0.1));
vibes.setScore(wide);
vibes.renderAt(0.1);
assert.equal(contact().length, 4);
assert.deepEqual([...vibes.score.hits.keys()], [53, 64, 70, 75, 89]);
assert.equal(wide[0].midi, 29);
const lifts = [0.25, 0.96].map(velocity => {
  vibes.setScore([hit(70, 1, velocity)]);
  vibes.renderAt(0.92);
  return Math.max(...vibes.heads.map(h => h.y));
});
assert.ok(lifts[1] > lifts[0]);
const sequence = [];
for (let i = 0; i < 48; i++) {
  for (let j = 0; j <= i % 4; j++) sequence.push(hit(53 + ((17 * i + j * (i + 3)) % 37), i * 0.125));
}
vibes.setScore(sequence);
for (let frame = 0; frame < 720; frame++) {
  vibes.renderAt(frame / 120);
  for (const [i, h] of vibes.heads.entries()) {
    assert.ok(h.y >= 0.956 - 1e-6);
    assert.ok(vibes.heads.slice(0, i).every(other => h.distanceTo(other) >= 0.042));
    assert.ok(near(vibes.mallets[i].quaternion.length(), 1));
  }
}

const player = new MidiPlayer({});
for (const [name, number, channel, expected] of [
  ['Vibes', 0, 0, 'vibraphone'], ['Vibráfono', 0, 0, 'vibraphone'],
  ['Piano', 11, 1, 'vibraphone'], ['Vibraphone', 13, 0, 'xylophone'],
  ['Marimba', 12, 3, 'marimba'], ['Vibes', 11, 9, 'drums']
]) {
  await player._processTracks({ tracks: [{ name, instrument: { number }, channel, notes: [hit(channel === 9 ? 36 : 60, 0)] }] });
  assert.deepEqual(player.getActiveInstruments(), [expected]);
  if (expected === 'vibraphone') assert.equal(player.trackInfos[0].programNumber, 11);
}

// Two tracks share the instrument. Their channels and the xylophone stay independent.
const score = new midi.Midi();
for (let i = 0; i < 3; i++) {
  const t = score.addTrack();
  t.channel = i;
  t.instrument.number = i === 2 ? 13 : 11;
  if (!i) {
    t.addCC({ number: 64, value: 1, time: 0.05 });
    t.addCC({ number: 64, value: 0, time: 4.5 });
  }
  const pitches = i === 2 ? [81] : chord.slice(2 * i, 2 * i + 2);
  for (const pitch of pitches) for (const time of [0.12, 1, 3, 6, 9]) {
    t.addNote({ midi: pitch, time, velocity: 0.75, duration: 0.45 });
  }
}
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.text().includes('GL_INVALID')) errors.push(msg.text());
  });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Vibes probe.mid'), [...score.toArray()]);
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const shown = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    const v = s.allInstruments.vibraphone;
    v.renderAt(1);
    return [p.getActiveInstruments(), shown('[data-preset^="vibraphone"]'), shown('.mixer-strip[data-inst="vibraphone"]'),
      v.heads.every(h => Math.abs(h.y - 0.956) < 1e-6), p.trackInfos.map(t => t.programNumber)];
  }), [['vibraphone', 'xylophone'], 4, 1, true, [11, 11, 13]]);
  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.sceneManager.allInstruments.vibraphone.pedalTravel > 0);
  assert.deepEqual(await page.evaluate(async () => {
    const { sceneManager: s, soundEngine: audio, midiPlayer: p } = app;
    const v = s.allInstruments.vibraphone;
    p.pause();
    const reset = !v.playing && !v.pedalTravel;
    p.seek(2.1);
    p.setPlaybackRate(0.5);
    await p.play();
    return [audio.gmChannelBuses.slice(0, 3), reset, p.playbackRate, v.score.poses.length];
  }), [['vibraphone', 'vibraphone', 'xylophone'], true, 0.5, 5]);
  await page.waitForFunction(() => app.sceneManager.allInstruments.vibraphone.pedalTravel > 0.5);
  await page.evaluate(async () => {
    const { sceneManager: s, midiPlayer: p } = app;
    p.stop();
    s.cameraController.setPreset('vibraphone_closeup', 0);
    await p.setTrackInstrument(0, 'piano');
    await p.setTrackInstrument(1, 'piano');
  });
  assert.deepEqual(await page.evaluate(async () => {
    const { sceneManager: s, midiPlayer: p } = app;
    const removed = !s.allInstruments.vibraphone && s.cameraController.currentPreset === 'overview';
    await p.setTrackInstrument(2, 'vibraphone');
    return [removed, p.trackInfos[2].programNumber, s.allInstruments.vibraphone.score.hits.has(81)];
  }), [true, 11, true]);
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewport({ width, height });
    assert.equal(await page.evaluate(async () => {
      const s = app.sceneManager;
      await new Promise(requestAnimationFrame);
      for (const preset of ['vibraphone', 'vibraphone_overhead', 'vibraphone_closeup', 'vibraphone_low']) {
        s.cameraController.setPreset(preset, 0);
        s.renderer.render(s.scene, s.camera);
        if (!s.allInstruments.vibraphone.group.visible || s.renderer.getContext().getError()) return false;
      }
      return true;
    }), true);
  }
  assert.deepEqual(errors, []);
  console.log('Verified four mallets, 37 bars, rolls, pedal, rotors, MIDI sound routing, remapping, transport and four cameras.');
} finally {
  await browser.close();
}
