// Run against Vite with node scripts/verify-pipe-organ.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import midi from '@tonejs/midi';
import { GM_PROGRAM_TO_INSTRUMENT } from '../src/audio/MidiPlayer.js';

assert.deepEqual([16, 17, 18, 19, 20].map(p => GM_PROGRAM_TO_INSTRUMENT[p]),
  ['hammond', 'hammond', 'hammond', 'pipeOrgan', 'piano']);

// A simultaneous synthetic test, including a unison between two manuals.
const file = new midi.Midi();
for (const [channel, name, pitch] of [[0, 'Positif', 48], [1, 'Great', 61], [2, 'Swell', 61], [3, 'Pedal', 38]]) {
  const track = file.addTrack();
  track.name = name;
  track.channel = channel;
  track.instrument.number = 19;
  track.addNote({ midi: pitch, time: 0, duration: channel === 1 ? 1 : 10, velocity: 0.55 });
  if (channel === 2) track.addCC({ number: 11, time: 0.1, value: 0.25 });
}

const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1200, height: 800 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Organ test.mid'), [...file.toArray()]);

  const result = await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const o = s.allInstruments.pipeOrgan;
    const keys = [o.manuals[0][12], o.manuals[1][25], o.manuals[2][25], o.pedals[2]];
    const height = k => {
      const { mesh, id } = k.parts[0];
      return mesh.instanceMatrix.array[id * 16 + 13];
    };
    const rest = keys.map(height);
    const shoe = o.shoe.rotation.x;
    p._processEventsWindow(-0.01, 0.2, { audio: false });
    o.update(0.016);
    const mid = keys.map(height);
    o.update(0.08);
    const down = keys.map(height);
    const expression = o.shoe.rotation.x > shoe + 0.2;
    p._processEventsWindow(0.2, 1.2, { audio: false });
    o.update(0.1);
    const released = keys.map(k => k.holds);
    // Verify repeat counts even when two written pitches share the same physical pedal.
    s.handleNoteOn('pipeOrgan', 26, 'D1', 1, 0.1, 'pipeOrgan', 1.2, 3);
    s.handleNoteOff('pipeOrgan', 26, 'D1', false, 'pipeOrgan', 3);
    o.update(0.1);
    const shared = o.pedals[2].holds === 1 && o.pedals[2].depth === 1;
    p.stop();
    let finite = true;
    o.group.traverse(mesh => {
      if (mesh.isMesh && !mesh.geometry.attributes.uv.array.every(Number.isFinite)) finite = false;
    });
    const visible = selector => [...document.querySelectorAll(selector)].filter(b => b.style.display !== 'none').length;
    return {
      active: p.getActiveInstruments(), sizes: [...o.manuals.map(keys => keys.length), o.pedals.length],
      moving: mid.every((v, i) => rest[i] > v && v > down[i]), expression, released, shared,
      reset: keys.every((k, i) => !k.holds && height(k) === rest[i]) && o.shoe.rotation.x === shoe,
      finite, views: visible('[data-preset^="pipeOrgan"]'), strips: visible('.mixer-strip[data-inst="pipeOrgan"]')
    };
  });
  assert.deepEqual(result, {
    active: ['pipeOrgan'], sizes: [61, 61, 61, 32], moving: true, expression: true,
    released: [1, 0, 1, 1], shared: true, reset: true, finite: true, views: 3, strips: 1
  });

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    const organ = s.allInstruments.pipeOrgan;
    p.pause();
    p.seek(2);
    await p.play();
    const held = organ.keys.filter(k => k.holds).length;
    const expression = Math.abs(organ.expression - 0.25) < 0.01;
    const channels = audio.gmChannelBuses.slice(0, 4);
    const programs = p.trackInfos.map(t => t.programNumber);
    p.stop();
    return [held, expression, channels, programs];
  }), [3, true, Array(4).fill('pipeOrgan'), [19, 19, 19, 19]]);

  // Reassigning from the tracks dialog must also work on single-part files.
  const single = new midi.Midi();
  const track = single.addTrack();
  for (const pitch of [36, 50, 64, 74]) track.addNote({ midi: pitch, time: 0, duration: 2, velocity: 0.45 });
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Keyboard test.mid'), [...single.toArray()]);
  await page.evaluate(() => document.querySelector('#btn-open-tracks').click());
  await page.select('.inst-select[data-track-index]', 'pipeOrgan');
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const o = s.allInstruments.pipeOrgan;
    p._processEventsWindow(-1, 0.1, { audio: false });
    o.update(0.05);
    return [p.trackInfos[0].programNumber, ...[...o.manuals, o.pedals].map(row => row.filter(k => k.depth === 1).length)];
  }), [19, 1, 1, 1, 1]);
  await page.select('.inst-select[data-track-index]', 'piano');
  assert.equal(await page.evaluate(() => Boolean(app.sceneManager.allInstruments.pipeOrgan)), false);
  assert.deepEqual(errors, []);
  console.log('Verified organ mapping, three manuals, pedals, independent releases, expression, transport, audio routing and reassignment.');
} finally {
  await browser.close();
}
