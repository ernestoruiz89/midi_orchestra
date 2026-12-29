// Run against the Vite development server with node scripts/verify-choir.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import midi from '@tonejs/midi';
import { GM_PROGRAM_TO_INSTRUMENT } from '../src/audio/MidiPlayer.js';

assert.deepEqual([52, 53, 54, 73, 91].map(id => GM_PROGRAM_TO_INSTRUMENT[id]),
  ['choir', 'choir', 'choir', 'flute', 'synth']);

// Isolated voice probes. Two sections sing the same pitch on separate tracks.
const score = new midi.Midi();
for (const [channel, name, program, pitch] of [
  [0, 'Soprano', 52, 64], [1, 'Alto', 53, 64], [2, 'Tenor', 54, 52], [3, 'Bajo', 52, 40]
]) {
  const track = score.addTrack();
  track.channel = channel;
  track.name = name;
  track.instrument.number = program;
  track.addNote({ midi: pitch, time: 0, duration: channel === 0 ? 1 : 9, velocity: 0.8 });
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
  // Hold the detailed faces until after the first note, then deliver a
  // corrupt asset on reassignment. Neither may leave empty risers.
  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  let requests = 0;
  page.on('request', request => {
    if (!request.url().endsWith('/models/choir/singers.glb')) return request.continue();
    if (++requests === 1) return;
    if (requests === 2) return request.respond({ status: 200, contentType: 'model/gltf-binary', body: 'invalid glTF' });
    return request.continue();
  });
  const pending = page.waitForRequest(req => req.url().endsWith('/models/choir/singers.glb'));
  await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Choir test.mid'), [...score.toArray()]);
  const request = await pending;
  const checkPreview = () => page.evaluate(() => {
    const { sceneManager: s } = app;
    const c = s.allInstruments.choir;
    c.onNoteOn(65, 0.8, 0, -1, 4);
    c.update(0.15);
    s.renderer.render(s.scene, s.camera);
    const visible = new Set();
    c.group.traverseVisible(obj => visible.add(obj));
    return c.singers.filter(({ face, body, head, open }) => {
      if (!visible.has(body) || !visible.has(face) || face.parent !== head ||
          !face.name.startsWith('choir-preview-') || open <= 0.2 ||
          face.morphTargetInfluences[0] !== open) return false;
      // A bad blend can collapse every head even when the meshes are visible.
      let top = -Infinity;
      const vertex = head.position.clone();
      for (let i = 0; i < face.geometry.attributes.position.count; i++) {
        face.getVertexPosition(i, vertex);
        top = Math.max(top, vertex.y);
      }
      return top > 0.22;
    }).length;
  });
  assert.equal(await checkPreview(), 8);
  await request.continue();
  const result = await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    const c = s.allInstruments.choir;
    await c.ready;
    const mouths = c.singers.map(singer => singer.face.morphTargetInfluences);
    const uninterrupted = mouths.every(w => w[0] > 0.2) &&
      !c.group.getObjectByName('choir-preview-0');
    c.reset();
    const closed = () => mouths.every(w => w[0] < 0.005 && w[1] < 0.005);
    const atRest = closed();
    p._processEventsWindow(-0.1, 0.15, { audio: false });
    c.update(0.018);
    const start = mouths.map(w => w[0]);
    c.update(0.2);
    const attack = mouths.every((w, i) => w[0] > start[i] && start[i] > 0.01);
    const vowels = mouths[0][0] > mouths[2][0] && mouths[2][1] > mouths[4][1] && mouths[4][1] > mouths[0][1];
    const geometry = c.singers.every(({ face }) => {
      const [jaw, lips, blink, lift] = face.geometry.morphAttributes.position;
      const moved = attr => attr.array.some(n => n !== 0);
      return face.material.map?.image && moved(jaw) && moved(lips) && moved(blink) && moved(lift);
    });
    p._processEventsWindow(0.15, 1.1, { audio: false });
    c.update(0.45);
    const active = mouths.map(w => w[0] > 0.04);
    s.handleNoteOn('choir', 64, 'E4', 0.6, 0.1, 'choir', 1.2, 1);
    s.handleNoteOff('choir', 64, 'E4', false, 'choir', 1);
    const overlap = c.notes.length === 3 && c.singers[2].note.end > 8;
    const visible = selector => [...document.querySelectorAll(selector)].filter(el => el.style.display !== 'none').length;
    const buttons = visible('[data-preset^="choir"]'), strips = visible('.mixer-strip[data-inst="choir"]');
    p.stop();
    return { uninterrupted, atRest, attack, vowels, geometry, active, overlap, buttons, strips, reset: closed(), assigned: p.getActiveInstruments() };
  });
  assert.deepEqual(result, {
    uninterrupted: true, atRest: true, attack: true, vowels: true, geometry: true,
    active: [false, false, true, true, true, true, true, true], overlap: true,
    buttons: 3, strips: 1, reset: true, assigned: ['choir']
  });

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: audio } = app;
    const c = s.allInstruments.choir;
    p.pause();
    p.seek(2);
    await p.play();
    const held = c.notes.length;
    const programs = p.trackInfos.map(t => t.programNumber);
    const buses = audio.gmChannelBuses.slice(0, 4);
    p.stop();
    return [held, programs, buses];
  }), [3, [52, 53, 54, 52], Array(4).fill('choir')]);

  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    const c = s.allInstruments.choir;
    await p._processTracks({ tracks: [{ name: 'Coro', channel: 0, instrument: { number: 0 },
      notes: [{ midi: 65, time: 0, duration: 5, velocity: 0.75 }] }] });
    p._processEventsWindow(-1, 0.1, { audio: false });
    const syl = (text, time) => ({ text, time, endTime: time + 1, duration: 1 });
    p.karaokeData = { hasLyrics: true, lines: [{ startTime: 0, leadTime: 0, endTime: 2,
      syllables: [syl('a', 0), syl('u', 1)] }] };
    p._updateKaraoke(0.5);
    c.update(0.25, p.karaokeFrame);
    const wide = c.singers.every(s => s.open > 0.39 && s.round < 0.1);
    p._updateKaraoke(1.5);
    c.update(0.25, p.karaokeFrame);
    const rounded = c.singers.every(s => s.open < 0.36 && s.round > 0.7);
    p.clearKaraoke();
    p.stop();
    c.onNoteOn(70, 0.8, 0, 0, 2);
    c.onNoteOn(39, 0.7, 0, 0, 1);
    c.onNoteOff(39, false, 0);
    c.update(0.14);
    const remaining = c.singers.filter(s => s.note).length;
    c.onNoteOff(70, false, 0);
    c.update(0.6);
    return [p.trackInfos[0].programNumber, wide, rounded, remaining, c.singers.every(s => s.open < 0.001)];
  }), [52, true, true, 2, true]);

  await page.evaluate(() => document.querySelector('#btn-open-tracks').click());
  await page.select('.inst-select[data-track-index]', 'flute');
  await page.waitForFunction(() => !!app.sceneManager.allInstruments.flute);
  assert.equal(await page.evaluate(() => Boolean(app.sceneManager.allInstruments.choir)), false);
  await page.select('.inst-select[data-track-index]', 'choir');
  await page.evaluate(() => app.sceneManager.allInstruments.choir.ready);
  assert.equal(requests, 2);
  assert.equal(await checkPreview(), 8);
  await page.select('.inst-select[data-track-index]', 'flute');
  await page.select('.inst-select[data-track-index]', 'choir');
  assert.equal(await page.evaluate(async () => {
    const c = app.sceneManager.allInstruments.choir;
    await c.ready;
    return c.singers.filter(s => s.face.material.map?.image).length;
  }), 8);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p } = app;
    p.trackInstrumentOverrides = {};
    await p._processTracks({ tracks: ['Soprano', 'Alto', 'Tenor', 'Bass', 'Soprano Sax', 'Flute'].map((name, i) => ({
      name, channel: i, instrument: { number: i === 5 ? 73 : 0 },
      notes: [{ midi: 64, time: 0, duration: 1, velocity: 0.7 }]
    })) });
    return p.trackInfos.map(t => t.instrument);
  }), ['choir', 'choir', 'choir', 'choir', 'sopranoSax', 'flute']);
  assert.deepEqual(errors, []);
  console.log('Verified eight singing previews during delayed and failed loads, detailed face replacement, SATB, karaoke, playback and reassignment.');
} finally {
  await browser.close();
}
