// Run with Vite on localhost:5173, or set TEST_URL to a local preview.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { DECK, REAR_POSTS, clearPath, fitStageLayout } from '../src/scene/StageLayout.js';

// A slide through a neighbour must be replaced by a direct placement.
const pair = ['a', 'b'].map((id, i) => ({
  id, rank: 3, x: i * 2, z: 0, bounds: { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5 }
}));
const targets = fitStageLayout(pair);
assert.ok(clearPath('a', targets, { x: -1, z: 0 }));
assert.ok(!clearPath('a', targets, { x: 4, z: 0 }));

const lineups = [
  'drums synth synth_2 hammond bass strings guitar acousticGuitar guitar_2 brass',
  'drums bass piano synth hammond guitar guitar_2 acousticGuitar strings brass choir pipeOrgan trumpet flute accordion violin cello',
  'drums timbales congas cabasa triangle guiro tambourine jingleBells whistle clap maracas timpani tubularBells',
  'synth hammond bass strings guitar guitar_2 acousticGuitar',
  'strings brass choir'
];
const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  for (const lineup of lineups) {
    const keys = lineup.split(' ');
    const failures = await page.evaluate(async ({ keys, deck, posts }) => {
      const { midiPlayer: p, sceneManager: s } = app;
      p.stop();
      await s.prepareInstruments(keys);
      s.layoutInstruments(keys, {}, false);
      s.setVisibleInstruments(keys);
      const models = s.allInstruments;
      await models.choir?.ready;
      s.cameraController.setPreset('overview', 0);
      const positions = keys.map(key => models[key].group.position.clone());
      s.setVisibleInstruments(keys.slice(1));
      s.setVisibleInstruments(keys);
      const failures = [];
      if (models.synth_2 && !models.synth.group.position.equals(models.synth_2.group.position)) {
        failures.push('split keyboard stand');
      }
      if (models.drums && models.drums.group.position.y !== s.stage.riserHeight) {
        failures.push('drums off riser');
      }

      // Check real meshes independently of the packing rectangles.
      const geometry = s.stage.drumRiser.geometry;
      geometry.computeBoundingBox();
      const measure = () => {
        const boxes = new Map();
        for (const [i, key] of keys.entries()) {
          const group = models[key].group;
          if (!positions[i].equals(group.position)) failures.push(key + ' moved during a rest');
          const box = geometry.boundingBox.clone().setFromObject(group);
          const { min, max } = box;
          if (box.isEmpty() || min.x < deck.minX - 1e-5 || max.x > deck.maxX + 1e-5 ||
              min.z < deck.minZ - 1e-5 || max.z > deck.maxZ + 1e-5) failures.push(key + ' outside deck');
          for (const [x, z] of posts) {
            if (min.x < x+0.18 && max.x > x-0.18 && min.z < z+0.18 && max.z > z-0.18) {
              failures.push(key + ' hits truss');
            }
          }
          for (const [other, prev] of boxes) {
            if (key === 'synth_2' && other === 'synth') continue;
            if (box.intersectsBox(prev)) failures.push(other + ' intersects ' + key);
          }
          boxes.set(key, box);
        }
        return boxes;
      };
      const boxes = measure();
      if (models.synth_2) {
        for (const key of ['hammond', 'synth', 'synth_2']) {
          if (boxes.get(key).min.z <= boxes.get('strings').max.z) failures.push(key + ' behind strings');
        }
        if (boxes.get('guitar').max.x >= boxes.get('acousticGuitar').min.x) failures.push('guitar stands overlap');
      }
      if (s.stage.drumRiser.visible) {
        const r = s.stage.riserBounds;
        for (const [key, { min, max }] of boxes) {
          const touches = min.x < r.maxX && max.x > r.minX && min.z < r.maxZ && max.z > r.minZ;
          if (touches && (min.x < r.minX || max.x > r.maxX || min.z < r.minZ || max.z > r.maxZ)) {
            failures.push(key + ' straddles riser');
          }
        }
      }
      const controller = s.cameraController;
      const aspect = s.camera.aspect;
      for (const ratio of [aspect, 390 / 844, aspect]) {
        s.camera.aspect = ratio;
        controller.setViewportAspect(ratio);
        s.camera.updateMatrixWorld();
        const projection = s.camera.projectionMatrix.clone().multiply(s.camera.matrixWorldInverse);
        for (const [key, box] of boxes) {
          const { min, max } = box.clone().applyMatrix4(projection);
          if (min.x < -1 || max.x > 1 || min.y < -1 || max.y > 1) failures.push(key + ' cropped at ' + ratio);
        }
      }
      if (models.strings) {
        models.strings.onNoteOn(62, 0.8, 0, 0, 6);
        for (let i = 0; i < 65; i++) {
          models.strings.update(1/60);
          if (i === 20 || i === 60) measure();
        }
        models.strings.reset();
      }
      return failures;
    }, { keys, deck: DECK, posts: REAR_POSTS });
    assert.deepEqual(failures, [], lineup + ' / ' + failures.join(', '));
  }
  assert.deepEqual(errors, []);
  console.log('Verified instrument spacing, stands, riser, bows and framing for five stage layouts.');
} finally {
  await browser.close();
}
