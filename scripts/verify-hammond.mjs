// Run against Vite with node scripts/verify-hammond.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import midi from '@tonejs/midi';

// Key travel probes, including the same pitch on two manuals. Expression
// arrives in a track with no notes, on the same channel as the lower part.
const file = new midi.Midi();
for (const [channel, name, program, pitch] of [
  [0, 'Lower', 17, 61], [1, 'Upper', 18, 61], [2, 'Pedalera', 16, 41], [3, 'Great', 19, 60]
]) {
  const t = file.addTrack();
  t.name = name;
  t.channel = channel;
  t.instrument.number = program;
  t.addNote({ midi: pitch, time: 0, duration: channel === 1 ? 1 : 10, velocity: 0.5 });
  if (channel === 3) t.addCC({ number: 11, time: 0.1, value: 96 / 127 });
}
const expression = file.addTrack();
expression.channel = 0;
expression.addCC({ number: 11, time: 0.1, value: 32 / 127 });

const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  const load = data => page.evaluate(bytes =>
    app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Hammond test.mid'), [...data.toArray()]);
  await load(file);
  const result = await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const { hammond: h, pipeOrgan: pipe } = s.allInstruments;
    const keys = [h.manuals[0][25], h.manuals[1][25], h.pedals[5]];
    const height = key => {
      const { mesh, id } = key.parts[0];
      return mesh.instanceMatrix.array[id * 16 + 13];
    };
    const rest = keys.map(height);
    const shoe = h.shoe.rotation.x;
    p._processEventsWindow(-0.01, 0.2, { audio: false });
    h.update(0.016);
    const mid = keys.map(height);
    h.update(0.08);
    const down = keys.map(height);
    const expressions = [h.expression, pipe.expression].map(x => Math.round(x * 127));
    const treadle = h.shoe.rotation.x > shoe + 0.2;
    p._processEventsWindow(0.2, 1.2, { audio: false });
    h.update(0.1);
    const releases = keys.map(k => k.holds);
    h.onNoteOn(29, 1, 1.3, 2);
    h.onNoteOff(29, false, 2);
    h.update(0.1);
    const overlap = h.pedals[5].holds === 1 && h.pedals[5].depth === 1;
    p.stop();
    const reset = keys.every((k, i) => !k.holds && height(k) === rest[i]) && h.shoe.rotation.x === shoe;
    h.onNoteOn(60, 0.9, 0, 2);
    h.onNoteOff(60, false, 2);
    h.update(0.05);
    const shortStrike = h.pedals[24].depth === 1;
    h.update(0.1);
    const visible = selector => [...document.querySelectorAll(selector)].filter(b => b.style.display !== 'none').length;
    return {
      active: p.getActiveInstruments().sort(), sizes: [...h.manuals, h.pedals, ...h.presets].map(row => row.length),
      travel: mid.every((v, i) => rest[i] > v && v > down[i]), expressions, treadle, releases, overlap, reset,
      shortStrike: shortStrike && h.pedals[24].depth === 0,
      views: visible('[data-preset^="hammond"]'), strips: visible('.mixer-strip[data-inst="hammond"]')
    };
  });
  assert.deepEqual(result, {
    active: ['hammond', 'pipeOrgan'], sizes: [61, 61, 25, 12, 12], travel: true, expressions: [32, 96],
    treadle: true, releases: [1, 0, 1], overlap: true, reset: true, shortStrike: true, views: 3, strips: 1
  });

  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.1);
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s, soundEngine: engine } = app;
    const { hammond: h, pipeOrgan: pipe } = s.allInstruments;
    p.pause();
    p.seek(2);
    await p.play();
    const held = [h, pipe].map(o => o.keys.filter(k => k.holds).length);
    const expression = [h, pipe].map(o => Math.round(o.expression * 127));
    const buses = engine.gmChannelBuses.slice(0, 4);
    const programs = p.trackInfos.map(t => t.programNumber);
    p.stop();
    return [held, expression, buses, programs];
  }), [[2, 1], [32, 96], ['hammond', 'hammond', 'hammond', 'pipeOrgan'], [17, 18, 16, 19]]);

  const single = new midi.Midi();
  const track = single.addTrack();
  for (const pitch of [36, 47, 48, 59, 60, 96]) track.addNote({ midi: pitch, time: 0, duration: 2, velocity: 0.5 });
  await load(single);
  await page.evaluate(() => document.querySelector('#btn-open-tracks').click());
  await page.select('.inst-select[data-track-index]', 'hammond');
  assert.deepEqual(await page.evaluate(() => {
    const { midiPlayer: p, sceneManager: s } = app;
    const h = s.allInstruments.hammond;
    p._processEventsWindow(-1, 0.1, { audio: false });
    h.update(0.05);
    return [p.trackInfos[0].programNumber, ...[...h.manuals, h.pedals].map(row => row.filter(k => k.depth === 1).length)];
  }), [16, 2, 2, 2]);
  await page.select('.inst-select[data-track-index]', 'piano');
  assert.equal(await page.evaluate(() => Boolean(app.sceneManager.allInstruments.hammond)), false);
  // Program-zero imports often include only a track name. Lower comes
  // first here to exercise the register heuristic independently of order.
  assert.deepEqual(await page.evaluate(async () => {
    const { midiPlayer: p, sceneManager: s } = app;
    p.trackInstrumentOverrides = {};
    const tracks = ['B-3', 'Hammond', 'Hammond'].map((name, i) => ({
      name, channel: i, instrument: { number: i === 2 ? 19 : 0 },
      notes: [{ midi: [55, 71, 60][i], time: 0, duration: 2, velocity: 0.5 }]
    }));
    await p._processTracks({ tracks });
    p._processEventsWindow(-1, 0.1, { audio: false });
    const h = s.allInstruments.hammond;
    let finite = true;
    h.group.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const attr of Object.values(mesh.geometry.attributes)) {
        if (!attr.array.every(Number.isFinite)) finite = false;
      }
    });
    return [finite, ...p.trackInfos.map(t => t.programNumber), h.manuals[0][19].holds, h.manuals[1][35].holds];
  }), [true, 16, 16, 19, 1, 1]);
  assert.deepEqual(errors, []);
  console.log('Verified Hammond manuals, presets, pedals, expression, audio, transport, mixed organs and reassignment.');
} finally {
  await browser.close();
}
