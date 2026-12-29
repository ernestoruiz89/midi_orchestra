// Run after npm run build. Exercise both audio paths against production chunks.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const origin = server.resolvedUrls.local[0];
let browser;
try {
  browser = await puppeteer.launch({ headless: true, args: ['--mute-audio'] });
  for (const fallback of [false, true]) {
    const page = await browser.newPage();
    const errors = [];
    const requests = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = request.url();
      if (/^(data|blob):/.test(url)) return request.continue();
      if (!url.startsWith(origin)) return request.abort();
      requests.push(url.slice(origin.length));
      if (fallback && url.includes('spessasynth_processor')) return request.abort();
      return request.continue();
    });
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 });
    await page.evaluateOnNewDocument(() => {
      Object.defineProperties(navigator, {
        deviceMemory: { value: 8 }, hardwareConcurrency: { value: 4 },
        requestMIDIAccess: { value: undefined }
      });
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
    const initial = await page.evaluate(() => {
      const { sceneManager: scene, soundEngine: sound } = app;
      const { width, height } = scene.renderer.domElement;
      return [scene.quality, width, height, scene.renderer.shadowMap.enabled, sound.preferCompressedGmBank,
        !!sound.audioContext, !!scene.allInstruments.piano.grandPianoGroup];
    });
    assert.deepEqual(initial, ['low', 1280, 720, false, true, false, false]);
    assert.ok(!requests.some(url => /FallbackAudio|soundfonts|spessasynth_processor/.test(url)));
    // Initial CSS hides unassigned cameras. Assigned cameras and the
    // quality selector must still be discoverable by assistive technology.
    const session = await page.createCDPSession();
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const buttons = nodes.filter(node => !node.ignored && node.role.value === 'button');
    const labels = await page.evaluate(() => [
      document.querySelector('[data-preset="piano"]').textContent.trim(),
      document.querySelector('#btn-open-quality').title
    ]);
    for (const label of labels) assert.ok(label && buttons.some(node => node.name.value.includes(label)), label);
    await session.detach();
    await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 2 });
    await page.waitForFunction(() => app.sceneManager.renderer.domElement.width === 960);
    assert.deepEqual(await page.evaluate(() => {
      const s = app.sceneManager;
      s.setQuality('medium', false);
      const medium = [s.renderer.domElement.width, s.renderer.shadowMap.enabled];
      s.setQuality('low', false);
      const piano = s.allInstruments.piano;
      piano.setGrandPianoMode(true);
      const grand = piano.grandPianoGroup;
      piano.setGrandPianoMode(false);
      piano.setGrandPianoMode(true);
      const reused = grand === piano.grandPianoGroup && grand.parent === piano.group;
      piano.setGrandPianoMode(false);
      return [...medium, s.renderer.domElement.width, reused, piano.keybedGroup.parent === piano.keyboardBody];
    }), [1440, true, 960, true, true]);

    const outcome = await page.evaluate(async () => {
      const engine = app.soundEngine;
      const samples = [];
      // Block third-party sample downloads. Exercise the real compatibility
      // rack with a local oscillator if the processor request failed.
      engine._loadSingleSoundfont = async (ctx, name) => { samples.push(name); };
      await engine.init();
      const tracks = [{ instrument: 'piano', channel: 0, programNumber: 0 }];
      await engine.prepareTrackInstruments(tracks);
      engine.setInstrumentVolume('piano', 0.85);
      engine.setMasterVolume(0.8);
      engine.triggerNoteOn('piano', 'C4', 0.7, undefined, 0, 0);
      await new Promise(resolve => setTimeout(resolve, 250));
      const audio = engine.getVisualizerData().some(value => value > -95);
      engine.triggerNoteOff('piano', 'C4', undefined, 0, 0);
      engine.stopAll();
      return { gm: engine.gmSynthReady, fallback: !!engine.limiter, samples, audio };
    });
    assert.deepEqual(outcome, { gm: !fallback, fallback,
      samples: fallback ? ['acoustic_grand_piano'] : [], audio: true });
    assert.equal(requests.some(url => url.includes('FallbackAudio')), fallback);
    assert.ok(!requests.some(url => url.includes('.sf2')));
    if (!fallback) assert.ok(requests.some(url => url.endsWith('mobile.sf3')));
    assert.deepEqual(errors, []);
    await page.close();
    console.log('Verified lightweight desktop, resizing, grand piano and', fallback ? 'fallback audio.' : 'GM worklet.');
  }
} finally {
  await browser?.close();
  await server.close();
}
