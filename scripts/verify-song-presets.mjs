import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { createRequire } from 'node:module';
const { Midi } = createRequire(import.meta.url)('@tonejs/midi');

const midi = new Midi();
midi.name = 'Same embedded song title';
for (const [channel, program, volume] of [[0, 0, 32 / 127], [1, 4, 100 / 127], [2, 21, 80 / 127]]) {
  const track = midi.addTrack();
  track.channel = channel;
  track.instrument.number = program;
  track.addCC({ number: 7, value: volume, time: 0 });
  track.addCC({ number: 11, value: 90 / 127, time: 0 });
  track.addNote({ midi: 60 + channel, time: 0, duration: 12, velocity: 0.7 });
}
const bytes = [...midi.toArray()];
const hands = new Midi();
for (const channel of [0, 1]) {
  const track = hands.addTrack();
  track.channel = channel;
  track.instrument.number = 0;
  track.addNote({ midi: 48 + 24 * channel, time: 0, duration: 1, velocity: 0.7 });
}
const handBytes = [...hands.toArray()];
const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const url = process.env.TEST_URL || 'http://localhost:5173/';
  const ready = () => page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  const load = (name, data = bytes) => page.evaluate((data, name) => app.midiPlayer.loadMidiData(new Uint8Array(data).buffer, name), data, name);
  const state = () => page.evaluate(() => ({
    volumes: app.soundEngine.volumes, muted: app.soundEngine.muted, solo: app.soundEngine.solo,
    tracks: app.midiPlayer.trackInfos.map(t => [t.instrument, t.programNumber]),
    sliders: [...document.querySelectorAll('.mixer-strip')].map(s => [s.dataset.inst, Number(s.querySelector('input').value)]),
    overrides: app.midiPlayer.trackInstrumentOverrides
  }));
  const slider = (inst, value) => page.evaluate((inst, value) => {
    const input = document.querySelector(`.mixer-strip[data-inst="${inst}"] input`);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, inst, value);

  await page.goto(url, { waitUntil: 'networkidle2' });
  await ready();
  await load('Preset A.mid');
  const original = await state();
  assert.ok(Object.values(original.volumes).every(v => v === 1));
  assert.deepEqual(original.tracks, [['piano', 0], ['piano', 4], ['accordion', 21]]);
  await slider('piano', 0.4);
  await slider('piano_2', 1.5);
  await page.evaluate(() => {
    document.querySelector('.mixer-strip[data-inst="piano"] .btn-mute').click();
    app.uiManager._renderTracksTable();
    const select = document.querySelector('.inst-select[data-track-index="2"]');
    select.value = 'harmonica';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => app.midiPlayer.trackInfos[2].instrument === 'harmonica');
  await slider('harmonica', 0.6);
  assert.deepEqual((await state()).tracks[2], ['harmonica', 22]);

  // Same embedded MIDI title, different file name: no settings leak.
  await load('Preset B.mid');
  const other = await state();
  assert.ok(Object.values(other.volumes).every(v => v === 1));
  assert.ok(Object.values(other.muted).every(v => !v));
  assert.deepEqual(other.tracks, original.tracks);

  await page.reload({ waitUntil: 'networkidle2' });
  await ready();
  await load('Preset A.mid');
  const restored = await state();
  assert.equal(restored.volumes.piano, 0.4);
  assert.equal(restored.volumes.piano_2, 1.5);
  assert.equal(restored.volumes.harmonica, 0.6);
  assert.equal(restored.muted.piano, true);
  assert.equal(restored.muted.piano_2, false);
  assert.deepEqual(restored.tracks[2], ['harmonica', 22]);
  assert.equal(Object.fromEntries(restored.sliders).piano_2, 1.5);

  // Exercise the real GM graph: faders multiply the file's CC state.
  await page.click('#btn-play');
  await page.waitForFunction(() => app.soundEngine.gmSynthReady && app.midiPlayer.currentTime > 0.3);
  const audio = await page.evaluate(() => {
    const s = app.soundEngine;
    return { gains: s.gmChannelInputs.slice(0, 3).map(g => g.gain.value), cc: s.midiChannelState.slice(0, 3) };
  });
  assert.ok(audio.gains[0] < 0.01);
  assert.ok(Math.abs(audio.gains[1] - 1.5) < 0.01);
  assert.ok(Math.abs(audio.cc[0].volume - 32 / 127) < 0.001);
  assert.ok(Math.abs(audio.cc[1].volume - 100 / 127) < 0.001);

  // Reset during playback restores original instruments and keeps playback going.
  await page.evaluate(() => app.midiPlayer.resetSongPreset());
  assert.equal(await page.evaluate(() => app.midiPlayer.isPlaying), true);
  await page.evaluate(() => app.midiPlayer.pause());
  const reset = await state();
  assert.deepEqual(reset.tracks, original.tracks);
  assert.ok(Object.values(reset.volumes).every(v => v === 1));
  assert.ok(Object.values(reset.muted).every(v => !v));
  assert.equal(await page.evaluate(() => localStorage.getItem('midi_orchestra_song_preset_v1:Preset%20A.mid')), null);
  await load('Preset A.mid');
  assert.deepEqual((await state()).tracks, original.tracks);
  assert.ok(Object.values((await state()).volumes).every(v => v === 1));

  // Invalid browser data cannot poison gain values or instrument factories.
  await page.evaluate(() => localStorage.setItem('midi_orchestra_song_preset_v1:Broken.mid', '{invalid'));
  await load('Broken.mid');
  assert.ok(Object.values((await state()).volumes).every(v => v === 1));

  // Visual piano grouping must leave both mixer strips and MIDI channels intact.
  const both = ['piano', 'piano_2'];
  const checkPianos = async (mode, models, grand) => {
    const result = await page.evaluate(() => {
      document.querySelector('#btn-open-tracks').click();
      const select = document.querySelector('#piano-layout');
      const instruments = app.sceneManager.allInstruments;
      const visible = (selector, key) => [...document.querySelectorAll(selector)]
        .filter(el => el.style.display !== 'none' && el.dataset[key].startsWith('piano'))
        .map(el => el.dataset[key]);
      return {
        mode: select.getClientRects().length ? select.value : null,
        models: Object.keys(instruments).filter(key => key.startsWith('piano')),
        grand: instruments.piano.isGrandPiano,
        cameras: visible('.cam-btn[data-preset]', 'preset'),
        mixer: visible('.mixer-strip[data-inst]', 'inst'),
        channels: app.soundEngine.gmChannelInstances.slice(0, 2)
      };
    });
    assert.deepEqual(result, { mode, models, grand, cameras: models, mixer: both, channels: both });
  };
  await load('Mixed.mid');
  await checkPianos('auto', both, false);
  await page.select('#piano-layout', 'single');
  await checkPianos('single', ['piano'], false);
  await load('Hands.mid', handBytes);
  await checkPianos('auto', ['piano'], true);
  assert.deepEqual(await page.evaluate(() => {
    app.midiPlayer._processEventsWindow(-1, 0, { audio: false });
    return [48, 72].map(pitch => app.sceneManager.allInstruments.piano.keyMeshes[pitch].activeCount);
  }), [1, 1]);
  await page.select('#piano-layout', 'tracks');
  await checkPianos('tracks', both, false);
  await page.evaluate(() => app.sceneManager.cameraController.setPreset('piano_2', 0));
  await page.select('#piano-layout', 'auto');
  assert.equal(await page.evaluate(() => app.sceneManager.cameraController.currentPreset), 'piano');
  await page.select('#piano-layout', 'tracks');
  await load('Mixed.mid');
  await checkPianos('single', ['piano'], false);
  await load('Hands.mid', handBytes);
  await checkPianos('tracks', both, false);
  await page.evaluate(() => app.midiPlayer.resetSongPreset());
  await checkPianos('auto', ['piano'], true);
  await page.select('.inst-select[data-track-index="1"]', 'violin');
  await page.waitForFunction(() => !!app.sceneManager.allInstruments.violin);
  assert.equal(await page.$eval('#piano-layout', el => el.getClientRects().length), 0);
  await page.select('.inst-select[data-track-index="1"]', 'piano');
  await checkPianos('auto', ['piano'], true);
  assert.deepEqual(errors, []);
  console.log('PASS: unity defaults, per-file persistence, reload, instrument mapping, piano layouts, boost, independent mute, MIDI CCs, reset during playback and invalid storage.');
} finally {
  await browser.close();
}
