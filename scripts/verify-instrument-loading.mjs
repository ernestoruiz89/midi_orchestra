// Build with the real Vite configuration and check requests against the emitted graph.
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { build, preview } from 'vite';
import { songPresetKey } from '../src/audio/SongPresets.js';

const { output } = await build({ logLevel: 'error' });
const chunks = new Map(output.filter(c => c.type === 'chunk').map(c => [c.fileName, c]));
const main = [...chunks.values()].find(c => c.isEntry);
const models = new Map([...chunks.values()]
  .filter(c => c.isDynamicEntry && c.facadeModuleId?.includes('/src/scene/'))
  .map(c => [c.name, c.fileName]));

function dependencies(names) {
  const files = new Set([main.fileName]);
  for (const name of names) {
    assert(models.has(name), 'Missing lazy entry for ' + name);
    files.add(models.get(name));
  }
  for (const file of files) {
    for (const dependency of chunks.get(file).imports) files.add(dependency);
  }
  return files;
}

for (const file of dependencies([])) {
  const eager = Object.keys(chunks.get(file).modules).filter(id =>
    id.includes('/src/scene/') && /(?:3D|Models?)\.js$/.test(id) && !id.endsWith('/StageMonitor3D.js'));
  assert.deepEqual(eager, [], 'The entry bundle must not include instrument models');
}
for (const [name, file] of models) {
  const files = dependencies([name]);
  assert.deepEqual([...models.values()].filter(other => other !== file && files.has(other)), [], name);
  // The section and its soloists reuse meshes, but a solo must not bring in
  // the other players' geometry through a shared static import.
  const brass = ['Trumpet', 'Trombone', 'FrenchHorn', 'Tuba'];
  const sources = [...files].flatMap(path => Object.keys(chunks.get(path).modules));
  for (const part of brass) {
    assert.equal(sources.some(id => id.endsWith('/' + part + 'Model.js')),
      name === part + '3D' || name === 'BrassSection3D', name + ' dependency on ' + part);
  }
}
console.log('Independent 3D entry points:', models.size);

// Synthetic single-note tracks exercise only program, channel and note routing.
function score(...tracks) {
  const song = new midi.Midi();
  tracks.forEach(([program, notes = [60], channel], index) => {
    const track = song.addTrack();
    track.channel = channel ?? index;
    track.instrument.number = program;
    if (!notes.length) track.addCC({ number: 7, value: 0.8, time: 0 });
    for (const pitch of notes) track.addNote({ midi: pitch, time: 0, duration: 1, velocity: 0.7 });
  });
  return Array.from(song.toArray());
}

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const origin = server.resolvedUrls.local[0];
let browser;
const errors = [];

async function open(bytes, instruments, names, overrides) {
  const page = await browser.newPage();
  const scripts = [];
  const intercept = new Map();
  page.on('pageerror', error => errors.push(error));
  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = request.url();
    if (/^(data|blob):/.test(url)) return request.continue();
    if (!url.startsWith(origin)) return request.abort();
    const file = new URL(url).pathname.slice(1);
    if (file === 'midi-proxy') {
      return request.respond({ status: 200, contentType: 'audio/midi', body: Buffer.from(bytes) });
    }
    if (file.endsWith('.js')) scripts.push(file);
    if (intercept.has(file)) return intercept.get(file)(request);
    return request.continue();
  });
  await page.evaluateOnNewDocument((key, overrides) => {
    localStorage.clear();
    if (overrides) localStorage.setItem(key, JSON.stringify({ version: 1, instruments: overrides }));
  }, songPresetKey('Sample.mid'), overrides);
  await page.goto(origin + '?midi=' + encodeURIComponent('https://example.invalid/Sample.mid'));
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  const scene = async expected => assert.deepEqual(
    await page.evaluate(() => Object.keys(window.app.sceneManager.allInstruments).sort()), [...expected].sort());
  const check = loaded => {
    // Also catches repeated requests for different instances of the same model.
    assert.deepEqual([...scripts].sort(), [...dependencies(loaded)].sort());
  };
  await scene(instruments);
  check(names);
  const gzip = scripts.reduce((n, file) => n + gzipSync(chunks.get(file).code).length, 0);
  console.log(instruments.join(' + '), scripts.length, 'scripts,', gzip, 'bytes gzipped');
  return { page, scene, check, intercept };
}

try {
  browser = await puppeteer.launch({ headless: true, args: ['--mute-audio'] });
  const saxes = ['Soprano', 'Alto', 'Tenor', 'Baritone'];
  for (const [i, name] of saxes.entries()) {
    const id = name.toLowerCase() + 'Sax';
    const pair = await open(score([64 + i], [64 + i]), [id, id + '_2'], [name + 'Sax3D']);
    await pair.page.close();
  }
  const quartet = await open(score([64], [65], [66], [67]),
    saxes.map(name => name.toLowerCase() + 'Sax'), saxes.map(name => name + 'Sax3D'));
  await quartet.page.close();
  const { page, scene, check, intercept } = await open(score([0], [0], [57, []]), ['piano'], ['Piano3D']);
  const remap = instrument => page.evaluate(id => window.app.midiPlayer.setTrackInstrument(0, id), instrument);
  const load = (bytes, fileName) => page.evaluate((data, name) =>
    window.app.midiPlayer.loadMidiData(new Uint8Array(data).buffer, name), bytes, fileName);

  // Finish a slow song after a different one has already replaced it.
  const harp = models.get('Harp3D');
  intercept.set(harp, () => {});
  const delayed = page.waitForRequest(request => request.url() === origin + harp);
  await page.evaluate(data => {
    window.slow = window.app.midiPlayer.loadMidiData(new Uint8Array(data).buffer, 'Slow.mid');
  }, score([46]));
  const request = await delayed;
  await scene(['piano']);
  assert.equal(await load(score([73, [54]]), 'Latest.mid'), true);
  await request.continue();
  assert.equal(await page.evaluate(() => window.slow), false);
  await scene(['flute']);
  const loaded = ['Piano3D', 'Harp3D', 'Flute3D'];
  check(loaded);

  assert.equal(await remap('drums'), true);
  await scene(['tambourine']);
  loaded.push('Tambourine3D');
  check(loaded);
  assert.equal(await remap('piano'), true);
  await scene(['piano']);
  check(loaded);

  // A later selection of an already loaded model wins over an in-flight edit.
  const sax = models.get('TenorSax3D');
  intercept.set(sax, () => {});
  const waiting = page.waitForRequest(r => r.url() === origin + sax);
  await page.evaluate(() => { window.edit = window.app.midiPlayer.setTrackInstrument(0, 'tenorSax'); });
  const pending = await waiting;
  assert.equal(await remap('flute'), true);
  await pending.continue();
  assert.equal(await page.evaluate(() => window.edit), false);
  await scene(['flute']);
  loaded.push('TenorSax3D');
  check(loaded);

  intercept.set(models.get('Xylophone3D'), r => r.abort());
  assert.equal(await remap('xylophone'), false);
  await scene(['flute']);
  assert.equal(await page.evaluate(() => window.app.midiPlayer.trackInfos[0].instrument), 'flute');
  intercept.set(models.get('Tuba3D'), r => r.abort());
  assert.equal(await load(score([58]), 'Unavailable.mid'), false);
  await scene(['flute']);
  assert.equal(await page.evaluate(() => window.app.midiPlayer.presetFileName), 'Latest.mid');
  await page.close();

  const preset = await open(score([46]), ['clarinet'], ['Clarinet3D'], { 0: 'clarinet' });
  await preset.page.evaluate(() => window.app.midiPlayer.resetSongPreset());
  await preset.scene(['harp']);
  preset.check(['Clarinet3D', 'Harp3D']);
  await preset.page.close();

  for (const args of [
    [score([56], [56]), ['trumpet', 'trumpet_2'], ['Trumpet3D']],
    [score([68], [68], [68]), ['oboe', 'oboe_2', 'oboe_3'], ['Oboe3D']],
    [score([69]), ['englishHorn'], ['EnglishHorn3D']],
    [score([0, [54, 83], 9]), ['tambourine', 'jingleBells'], ['Tambourine3D', 'JingleBells3D']],
    [score([0, [36, 54, 80], 9]), ['drums', 'tambourine', 'triangle'], ['DrumKit3D', 'Tambourine3D', 'Triangle3D']],
    [score([40], [25]), ['violin', 'acousticGuitar'], ['Violin3D', 'AcousticGuitar3D']],
    [score([24], [25], [33], [34, [23]], [35]),
      ['acousticGuitar', 'acousticGuitar_2', 'bass', 'bass_2', 'bass_3'], ['AcousticGuitar3D', 'Bass3D']],
    [score([46], [21], [105]), ['harp', 'accordion', 'banjo'], ['Harp3D', 'Accordion3D', 'Banjo3D']],
    [score([12], [104]), ['marimba', 'sitar'], ['Marimba3D', 'Sitar3D']],
    [score([61]), ['brass'], ['BrassSection3D']]
  ]) {
    const result = await open(...args);
    await result.page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Verified cold loads, saved assignments, cache reuse, remapping, races and failed downloads.');
} finally {
  await browser?.close();
  await server.close();
}
