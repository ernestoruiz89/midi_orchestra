// Run after npm run build. Profile the production code with a cold browser
// cache, a local demo and no third-party requests or audio playback.
import puppeteer from 'puppeteer';
import { preview } from 'vite';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const origin = server.resolvedUrls.local[0];
let browser;
try {
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', error => { console.error(error); process.exitCode = 1; });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.emulateCPUThrottling(4);
  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  page.on('request', request => request.url().startsWith(origin) || /^(data|blob):/.test(request.url())
    ? request.continue() : request.abort());
  await page.evaluateOnNewDocument(() => {
    const stats = window.loadStats = { cls: 0, blockingMs: 0 };
    const watch = (type, callback) => new PerformanceObserver(list => {
      for (const entry of list.getEntries()) callback(entry);
    }).observe({ type, buffered: true });
    watch('largest-contentful-paint', e => { stats.lcpMs = Math.round(e.startTime); });
    watch('layout-shift', e => { if (!e.hadRecentInput) stats.cls += e.value; });
    watch('longtask', e => { stats.blockingMs += Math.max(0, e.duration - 50); });
    const frame = () => {
      const scene = window.app?.sceneManager;
      if (window.app?.midiPlayer.duration && !scene._needsEffectWarmup && scene.renderer.info.render.calls) {
        stats.sceneMs = Math.round(performance.now());
      } else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  if (process.env.TRACE_PATH) await page.tracing.start({ path: process.env.TRACE_PATH });
  await page.goto(origin);
  await page.waitForFunction(() => window.loadStats.sceneMs, { timeout: 60000 });
  await new Promise(resolve => setTimeout(resolve, 2800));
  if (process.env.TRACE_PATH) await page.tracing.stop();
  const result = await page.evaluate(async () => {
    const scene = window.app.sceneManager;
    const { renderer, allInstruments, quality, stage } = scene;
    const { info, domElement } = renderer;
    const scripts = performance.getEntriesByType('resource')
      .filter(r => r.name.startsWith(location.origin + '/assets/') && r.name.endsWith('.js'))
      .map(r => new URL(r.name).pathname);
    const result = { ...window.loadStats, quality, width: domElement.width, height: domElement.height,
      calls: info.render.calls, triangles: info.render.triangles, scripts };
    const start = performance.now();
    const frames = info.render.frame;
    await new Promise(resolve => setTimeout(resolve, 2000));
    result.idleFps = Math.round(1000 * (info.render.frame - frames) / (performance.now() - start));

    // Keep the framing fixed and count a full band, even during opening rests.
    scene.setVisibleInstruments(Object.keys(allInstruments));
    const frame = info.render.frame;
    const deadline = performance.now() + 10000;
    while (info.render.frame < frame + 2) {
      if (performance.now() > deadline) throw new Error('Full band failed to render');
      await new Promise(requestAnimationFrame);
    }
    result.bandTriangles = info.render.triangles;
    result.bandCalls = info.render.calls;
    const byModel = {};
    for (const [id, instrument] of Object.entries({ stage, ...allInstruments })) {
      let triangles = 0;
      instrument.group.traverseVisible(mesh => {
        if (!mesh.isMesh || !mesh.layers.mask) return;
        triangles += (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3 *
          (mesh.isInstancedMesh ? mesh.count : 1);
      });
      byModel[id] = Math.round(triangles);
    }
    return { ...result, byModel };
  });
  const files = result.scripts.map(path => readFileSync('dist' + path));
  result.jsBytes = files.reduce((sum, file) => sum + file.length, 0);
  result.jsGzipBytes = files.reduce((sum, file) => sum + gzipSync(file).length, 0);
  console.log(result);
} finally {
  await browser?.close();
  await server.close();
}
