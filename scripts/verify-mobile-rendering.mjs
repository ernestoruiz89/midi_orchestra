import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const browser = await puppeteer.launch({ headless: true });
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
  const initial = await page.evaluate(() => {
    const { sceneManager: scene, midiPlayer: midi } = window.app;
    let meshes = 0;
    scene.scene.traverse(object => { if (object.isMesh) meshes++; });
    const lights = [];
    scene.scene.traverseVisible(object => {
      if (object.isLight && object.layers.test(scene.camera.layers)) lights.push(object.type);
    });
    const spots = scene.stage.spotlights.filter(spot => spot.light.visible);
    const steadyOnly = spots.length === 1 && spots[0].steady && !spots[0].light.castShadow;
    return { assigned: midi.getActiveInstruments().sort(), created: Object.keys(scene.allInstruments).sort(), meshes, lights, steadyOnly };
  });
  assert.deepEqual(initial.created, initial.assigned);
  // The low quality stage retains its central wash, with no moving spotlights.
  assert.equal(initial.steadyOnly, true);
  assert.equal(initial.lights.filter(type => type === 'SpotLight').length, 1);
  assert.equal(initial.lights.includes('PointLight'), false);
  console.log('Initial scene:', initial);

  // Rest visibility must not unload/rebuild models belonging to this song.
  assert.equal(await page.evaluate(() => {
    const scene = window.app.sceneManager;
    const piano = scene.allInstruments.piano;
    scene.setVisibleInstruments([]);
    scene.setVisibleInstruments(window.app.midiPlayer.getActiveInstruments());
    return piano === scene.allInstruments.piano;
  }), true);

  // Reassign an actual MIDI track, exercising UI callbacks and camera layout.
  const reassigned = await page.evaluate(async () => {
    const { midiPlayer: midi, sceneManager: scene } = window.app;
    const track = midi.trackInfos.find(track => track.instrument === 'harmonica');
    await midi.setTrackInstrument(track.index, 'tenorSax');
    return { sax: !!scene.allInstruments.tenorSax, harmonica: !!scene.allInstruments.harmonica, camera: !!scene.cameraController.presets.tenorSax };
  });
  assert.deepEqual(reassigned, { sax: true, harmonica: false, camera: true });

  // Sub-pixel details return with exactly the same layers and visibility.
  const detail = await page.evaluate(() => {
    const scene = window.app.sceneManager;
    scene.scene.updateMatrixWorld(true);
    const lod = scene.instrumentDetails.get('drums');
    const camera = scene.camera.clone();
    camera.position.set(0, 20, 80);
    const visibility = lod.parts.map(part => part.mesh.visible);
    lod.update(camera, 844);
    const distantHidden = lod.parts.filter(part => part.hidden).length;
    lod.update(camera, 844, true);
    return {
      distantHidden,
      restored: lod.parts.every(part => !part.hidden && part.mesh.layers.mask === part.mask),
      sameVisibility: lod.parts.every((part, i) => part.mesh.visible === visibility[i])
    };
  });
  assert.ok(detail.distantHidden > 0);
  assert.equal(detail.restored && detail.sameVisibility, true);
  console.log('Distance detail:', detail);

  // Replacing the song releases old resources and creates only the new set.
  await page.evaluate(() => window.app.uiManager.loadDemoSong('cordelia_juan_arenosa', { autoplay: false }));
  const replacement = await page.evaluate(() => ({
    assigned: window.app.midiPlayer.getActiveInstruments().sort(),
    created: Object.keys(window.app.sceneManager.allInstruments).sort(),
    groups: window.app.sceneManager.scene.children.filter(object => object.userData.instrumentKey).length
  }));
  assert.deepEqual(replacement.created, replacement.assigned);
  assert.equal(replacement.groups, replacement.created.length);

  // Two piano channels in a full band share one keyboard and one camera.
  await page.evaluate(() => app.uiManager.loadDemoSong('roxette_it_must_have_been_love', { autoplay: false }));
  const keyboard = await page.evaluate(() => {
    const { midiPlayer, sceneManager } = app;
    const tracks = midiPlayer.trackInfos.filter(track => track.instrument === 'piano');
    return {
      tracks: tracks.length,
      models: Object.keys(sceneManager.allInstruments).filter(key => key.startsWith('piano')),
      grand: sceneManager.allInstruments.piano.isGrandPiano,
      secondCamera: document.querySelector('[data-preset="piano_2"]').style.display
    };
  });
  assert.deepEqual(keyboard, { tracks: 2, models: ['piano'], grand: false, secondCamera: 'none' });

  // Check actual drum channel dispatch, including simultaneous auxiliary hits.
  const percussion = await page.evaluate(async () => {
    const { midiPlayer: midi, sceneManager: scene } = app;
    await midi._processTracks({ tracks: [{
      instrument: 'drums', channel: 9,
      notes: [36, 54, 83].map(midi => ({ midi, time: 0, duration: 0.1, velocity: 0.8 }))
    }] });
    midi._processEventsWindow(-1, 0, { audio: false });
    return ['tambourine', 'jingleBells'].map(id => {
      const model = scene.allInstruments[id];
      const button = document.querySelector(`[data-preset="${id}"]`);
      return [model.group.visible, model.sparkleParticles.some(p => p.mesh.visible),
        button.style.display !== 'none', !!scene.cameraController.presets[id + '_closeup']];
    });
  });
  assert.deepEqual(percussion, [[true, true, true, true], [true, true, true, true]]);

  // Every supported factory works independently, even a duplicate without tier 1.
  const factoryCount = await page.evaluate(async () => {
    const { instrumentFactories } = await import('/src/scene/InstrumentFactory.js');
    const scene = window.app.sceneManager;
    for (const key of Object.keys(instrumentFactories)) {
      await scene.prepareInstruments([key]);
      scene.layoutInstruments([key], {}, false);
      if (Object.keys(scene.allInstruments).join() !== key) throw Error(`Factory mismatch: ${key}`);
      scene.setVisibleInstruments([key]);
      scene.handleNoteOn(key.replace(/_\d+$/, ''), 60, 'C4', 0.8, 0.15, key);
      scene.handleNoteOff(key.replace(/_\d+$/, ''), 60, 'C4', true, key);
    }
    scene.layoutInstruments([], {}, false);
    return Object.keys(instrumentFactories).length;
  });
  assert.equal(factoryCount, 85);
  assert.deepEqual(errors, []);
  console.log(`PASS: assignment, visibility, LOD restoration, shared piano and ${factoryCount} isolated factories.`);
} finally {
  await browser.close();
}
