// Run with Vite on localhost:5173 or set TEST_URL to a local preview.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const url = process.env.TEST_URL || 'http://localhost:5173/';
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  for (const mode of ['native', 'unsupported', 'denied']) {
    const page = await browser.newPage();
    const errors = [];
    const mobile = mode !== 'native';
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      const local = request.url().startsWith(new URL(url).origin + '/') || /^(data|blob):/.test(request.url());
      return local ? request.continue() : request.abort();
    });
    await page.setViewport(mobile
      ? { width: 320, height: 640, isMobile: true, hasTouch: true }
      : { width: 1280, height: 720 });
    await page.evaluateOnNewDocument(mode => {
      localStorage.setItem('midi_orchestra_lang', 'es');
      if (mode === 'native') return;
      Element.prototype.webkitRequestFullscreen = undefined;
      Element.prototype.requestFullscreen = mode === 'unsupported' ? undefined
        : () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
    }, mode);
    await page.goto(url);
    await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
    const button = '#btn-fullscreen';
    const checkStage = async () => {
      await page.waitForSelector('.playback-bar', { hidden: true, timeout: 5000 });
      const state = await page.evaluate(() => {
        app.uiManager.showToast('Test');
        const stage = document.querySelector('#canvas-container');
        const canvas = stage.querySelector('canvas').getBoundingClientRect();
        const visible = [...document.body.children].filter(el => el.getClientRects().length);
        return [document.fullscreenElement === stage, visible.map(el => el.id),
          canvas.width === innerWidth && canvas.height === innerHeight];
      });
      assert.deepEqual(state, [!mobile, ['canvas-container'], true], mode);
    };
    const checkControls = async () => {
      await page.waitForSelector(button, { visible: true, timeout: 5000 });
      assert.ok(await page.$eval(button, el => {
        const rect = el.getBoundingClientRect();
        return rect.right <= innerWidth && rect.bottom <= innerHeight &&
          el.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
      }), mode);
    };
    await checkControls();
    assert.match(await page.$eval(button, el => el.title), /Pantalla completa/);
    if (mobile) await page.tap(button);
    else await page.click(button);
    await checkStage();
    if (mode === 'denied') {
      // Some devices never increase the click count for repeated taps.
      await page.$eval('#canvas-container canvas', canvas => {
        for (const clientX of [30, 35]) {
          canvas.dispatchEvent(new PointerEvent('click', {
            pointerType: 'touch', detail: 1, bubbles: true, clientX, clientY: 180
          }));
        }
      });
    } else if (mobile) {
      await page.touchscreen.tap(34, 180);
      await page.touchscreen.tap(34, 180);
    } else {
      await page.mouse.click(54, 180, { count: 2 });
    }
    await checkControls();
    if (mobile) await page.setViewport({ width: 640, height: 320, isMobile: true, hasTouch: true });
    await checkControls();
    await page.keyboard.press('f');
    await checkStage();
    await page.keyboard.press('Escape');
    await checkControls();
    await page.keyboard.press('f');
    await checkStage();
    await page.keyboard.press('f');
    await checkControls();
    if (!mobile) {
      await page.keyboard.press('f');
      await checkStage();
      await page.evaluate(() => document.exitFullscreen());
      await checkControls();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'btn-fullscreen');
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Verified stage-only mode, native exit, keyboard, double tap and mobile fallbacks.');
} finally {
  await browser.close();
}
