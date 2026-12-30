// Set TEST_URL to the running app. Use --models for the headless geometry checks only.
import './verify-catalog.mjs';
import { CATALOG_PROGRAMS } from '../src/audio/SoloCatalog.js';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { instrumentFactories, prepareInstrumentModels } from '../src/scene/InstrumentFactory.js';

const models = {
  marimba: [12, 60], glockenspiel: [9, 79], steelDrums: [114, 72], celesta: [8, 72], harpsichord: [6, 60],
  kalimba: [108, 64], musicBox: [10, 67], sitar: [104, 50], shamisen: [106, 57], koto: [107, 62],
  ocarina: [79, 77], shakuhachi: [77, 62], bagpipe: [109, 71],
  oboe: [68, 62], recorder: [74, 73], bassoon: [70, 34], englishHorn: [69, 55],
  piccolo: [72, 74], harmonica: [22, 64], guitar: [27, 54], acousticGuitar: [25, 52], bass: [34, 31]
};
await prepareInstrumentModels(Object.keys(models));
const make = kind => instrumentFactories[kind](new THREE.Scene());
const step = (model, frames) => { for (let i = 0; i < frames; i++) model.update(1/60); };
const keyTravel = (wind, index) => wind.keys.find(key => key.index === index).travel;
for (const kind of ['oboe', 'recorder', 'bassoon', 'englishHorn', 'piccolo']) {
  const w = make(kind);
  const pitch = models[kind][1];
  const plus = kind === 'bassoon' ? 1 : -1;
  const wave = w.waves.rings[0], air = w.airIntake.rings[2].mesh;
  const anchor = air.parent;
  assert.equal(anchor.name, 'mouthpiece-opening');
  assert.equal(wave.parent.name, 'bell-opening');
  assert.ok(anchor.position.y > wave.parent.position.y || plus === 1);
  w.onNoteOn(pitch, 0.93, 0, 0, 5);
  step(w, 5);
  const distance = air.position.length();
  assert.ok(air.visible && wave.visible && wave.position.y * plus > 0 && wave.scale.x > 1);
  step(w, 1);
  assert.ok(air.position.length() < distance);
  step(w, 90);
  assert.ok(w.airIntake.active && !wave.visible);
  if (kind === 'recorder') {
    assert.ok(keyTravel(w, 7) > 0.99 && keyTravel(w, 8) === 0);
    assert.ok(w.keys[7].cover.visible && !w.keys[8].cover.visible);
  } else {
    assert.ok(w.keys.every(k => Number.isFinite(k.pivot.rotation.y)));
    assert.ok(w.keys.some(k => k.finish.color.getHex() === 0xffbf60));
    assert.ok(w.keys.some(k => k.finish.color.getHex() === 0xe4e9f2));
  }
  w.onNoteOn(pitch + (kind === 'recorder' ? 15 : 12), 0.52, 2, 1, 0.4);
  step(w, 12);
  if (kind === 'recorder') assert.ok(Math.abs(keyTravel(w, 9) - 0.56) < 0.01);
  if (kind === 'oboe' || kind === 'englishHorn') assert.ok(Math.abs(keyTravel(w, 0) - 0.56) < 0.01);
  if (kind === 'piccolo') assert.ok(keyTravel(w, 0) < 0.01 && keyTravel(w, 1) > 0.99);
  w.onNoteOff(w.note.pitch, false, 1);
  step(w, 12);
  assert.equal(w.note.pitch, pitch);
  assert.equal(w.airIntake.velocity, 0.93);
  if (kind === 'bassoon') assert.ok(keyTravel(w, 18) > 0.99 && anchor.position.x > 20);
  w.onNoteOff(pitch, false, 0);
  step(w, 54);
  assert.ok(w.keys.every(k => k.travel < 0.00001) && !air.visible);
  w.onNoteOn(pitch, 0.91, 4, 1, 0.008);
  w.onNoteOff(pitch, false, 1);
  step(w, 1);
  assert.ok(w.airIntake.active && wave.visible);
  w.reset();
  assert.ok(!w.airIntake.active && !wave.visible && !w.note);
}

const harp = make('harmonica');
assert.equal(harp.holes.length, 10);
const harmonicaWidth = new THREE.Box3().setFromObject(harp.group,true).getSize(new THREE.Vector3()).x;
assert.ok(harmonicaWidth > 0.55 && harmonicaWidth < 0.7, 'Harmonica stage width');
for (const pitch of [60, 64, 67]) harp.onNoteOn(pitch, 0.8, 0, 0, 4);
step(harp, 4);
assert.deepEqual(harp.holes.map(h => h.note?.pitch).slice(0,2), [60,67]);
const draw = harp.holes[1], blow = harp.holes[0];
assert.ok(draw.air.reverse && !blow.air.reverse && draw.light.visible && blow.light.visible);
const distance = hole => hole.air.rings[2].mesh.position.length();
const a = distance(draw), b = distance(blow);
step(harp, 1);
assert.ok(distance(draw) > a && distance(blow) < b);
harp.onNoteOff(67, false, 0);
assert.equal(draw.note.pitch, 64);
assert.ok(!draw.air.reverse && draw.waves.rings.some(r => r.visible));
harp.onNoteOff(60, false, 0);
step(harp, 40);
assert.ok(!blow.air.active && !blow.light.visible && draw.air.active && draw.reed.rotation.x > 0);
harp.reset();
assert.ok(harp.holes.every(h => !h.light.visible && !h.air.active && !h.waves.rings.some(r => r.visible)));

for (const kind of ['guitar','acousticGuitar','bass']) {
  const g = make(kind);
  const { tuning, frets, scale } = g.layout;
  assert.equal(tuning.length, kind === 'bass' ? 4 : 6);
  assert.equal(frets[12], scale/2);
  for (const pitch of tuning) g.onNoteOn(pitch + 3, 0.9, 1, 0, 2);
  step(g, 1);
  const pickX = g.pick.position.x;
  step(g, 4);
  assert.ok(g.pick.visible && g.pick.position.x !== pickX);
  for (const s of g.strings) {
    assert.ok(s.stop.visible && s.fret === 3 && s.stop.position.y > frets[3] && s.stop.position.y < frets[2]);
    const pos = s.pos.array;
    let moved = false;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i+1] >= frets[3] || pos[i+1] === 0) assert.ok(Math.abs(pos[i]-s.rest[i]) < 1e-5);
      else if (Math.abs(pos[i]-s.rest[i]) > 0.4) moved = true;
    }
    assert.ok(moved);
  }
  g.onNoteOff(tuning[0] + 3, false, 0);
  step(g, 48);
  assert.ok(!g.strings[0].stop.visible && g.strings[1].stop.visible);
  g.reset();
  // A simultaneous attack can move the first note onto a different string.
  g.onNoteOn(tuning[1] + 1, 0.8, 1, 0, 2);
  step(g, 2);
  const first = g.strings.find(s => s.note);
  g.onNoteOn(tuning[1] + 9, 0.8, 1, 0, 2);
  step(g, 1);
  assert.equal(g.strings.filter(s => s.note).length, 2);
  assert.ok(!first.note && !first.stop.visible && !first.energy);
  assert.deepEqual(first.pos.array, first.rest);
  g.reset();
  // Only the highest string can play these pitches. Restore its held note.
  const highest = tuning.at(-1) + frets.length - 1;
  g.onNoteOn(highest, 0.8, 0, 1, 5);
  g.onNoteOn(highest - 1, 0.6, 1, 2, 1);
  g.onNoteOff(highest - 1, false, 2);
  assert.equal(g.strings.at(-1).note.pitch, highest);
  g.reset();
  for (let pitch = 0; pitch < 128; pitch++) {
    g.onNoteOn(pitch, 0.8, pitch, 2, 0.1);
    assert.ok(g.strings.some(s => s.note?.pitch === pitch && Number.isFinite(s.fret)));
    g.onNoteOff(pitch, true, 2);
  }
  assert.ok(!g.pick.visible && g.strings.every(s => !s.stop.visible && !s.energy && !s.note));
}
console.log('Verified nine solo models, fingerings, pressure, reed direction, chord placement, vibration and release.');

if (!process.argv.includes('--models')) {
  const browser = await puppeteer.launch({ headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(process.env.TEST_URL || 'http://localhost:5173/', { waitUntil: 'networkidle2' });
    await page.waitForFunction(() => window.app?.midiPlayer.duration > 0);
    for (const [kind, [program, pitch]] of Object.entries(models)) {
      const duet = new midi.Midi();
      for (const channel of [0, 1]) {
        const track = duet.addTrack();
        track.channel = channel;
        track.instrument.number = program;
        track.addNote({ midi: pitch, velocity: 0.9, time: 0, duration: channel ? 6 : 1 });
      }
      await page.evaluate(bytes => app.midiPlayer.loadMidiData(new Uint8Array(bytes).buffer, 'Independent.mid'), [...duet.toArray()]);
      assert.deepEqual(await page.evaluate(async kind => {
        const { midiPlayer: p, sceneManager: s } = app;
        p.seek(2);
        await p.play();
        const first = s.allInstruments[kind], other = s.allInstruments[kind + '_2'];
        const animated = model => !!(model.airIntake?.active || model.keys?.some(k => k.note) || model.holes?.some(h => h.air?.active) ||
          model.strings?.some(w => w.note));
        const independent = first.group !== other.group && [kind,kind+'_2'].every(id =>
          ['.cam-btn[data-preset="' + id + '"]', '.mixer-strip[data-inst="' + id + '"]'].every(selector => {
            const el = document.querySelector(selector);
            return el && el.style.display !== 'none';
          }));
        const playing = [animated(first), animated(other), independent];
        s.cameraController.setPreset(kind + '_2', 0);
        s.renderer.render(s.scene, s.camera);
        const camera = s.cameraController.currentPreset;
        p.stop();
        return [...playing, camera, animated(other), s.renderer.getContext().getError()];
      }, kind), [false, true, true, kind + '_2', false, 0], kind);
    }

    const views = [...Object.entries(models), ['harmonica', models.harmonica, 'harmonica_closeup']];
    for (const [width,height] of [[1280,720],[390,844]]) {
      await page.setViewport({ width, height });
      await page.waitForFunction(() => Math.abs(app.sceneManager.camera.aspect - innerWidth/innerHeight) < 0.01);
      for (const [kind,[program,pitch],preset = 'overview'] of views) {
        const stats = await page.evaluate(async ([kind, program, pitch, preset]) => {
          const { midiPlayer: p, sceneManager: s } = app;
          await p._processTracks({ tracks: [{ channel: 0, instrument: { number: program },
            notes: [{ midi: pitch, time: 0, duration: 4, velocity: 0.9 }] }] });
          p._emitVisibleInstruments(0, true);
          s.cameraController.setPreset(preset, 0);
          const model = s.allInstruments[kind];
          model.onNoteOn(pitch, 0.9, 0, 0, 4);
          if (kind === 'harmonica') {
            for (const end of [60,96]) model.onNoteOn(end, 0.9, 0, 0, 4);
          }
          for (let i = 0; i < 16; i++) model.update(1/60);
          s.renderer.render(s.scene, s.camera);
          const point = model.group.position.clone();
          let x = 0, y = 0;
          model.group.traverseVisible(part => {
            if (!part.isMesh) return;
            const coords = part.geometry.attributes.position;
            for (let i = 0; i < coords.count; i++) {
              point.fromBufferAttribute(coords, i).applyMatrix4(part.matrixWorld).project(s.camera);
              x = Math.max(x, Math.abs(point.x));
              y = Math.max(y, Math.abs(point.y));
            }
          });
          model.reset();
          return [Object.keys(s.allInstruments), x, y, s.renderer.getContext().getError()];
        }, [kind, program, pitch, preset]);
        assert.deepEqual(stats[0], [kind]);
        assert.ok(stats[1] > 0.05 && stats[1] < 0.99 && stats[2] > 0.05 && stats[2] < 0.73,
          [kind, preset, width, ...stats].join(' '));
        assert.equal(stats[3], 0);
      }
    }
    // All thirteen families can coexist. Their stage footprints must remain
    // separated even when the score is wider than one row of the stage.
    const combined = await page.evaluate(async programs => {
      const { midiPlayer:p, sceneManager:s, uiManager:ui, soundEngine:sound, i18n } = app;
      const ids = Object.keys(programs);
      await p._processTracks({tracks:ids.map((id,i)=>({
        channel: i >= 9 ? i+1 : i, instrument:{number:programs[id]},
        notes:[{midi:72,time:0,duration:5,velocity:0.72}]
      }))});
      p._emitVisibleInstruments(0,true);
      await sound.prepareTrackInstruments(p.trackInfos);
      const buses = p.trackInfos.map(track => sound.gmChannelInstances[track.channel]);
      const boxes = ids.map(id => {
        const pos = s.allInstruments[id].group.position;
        const { width, depth } = s._getLayoutFootprint(id);
        return {x:pos.x,z:pos.z,width,depth};
      });
      const overlaps = boxes.some((a,i) => boxes.slice(i+1).some(b =>
        Math.abs(a.x-b.x) < (a.width+b.width)/2 - 0.001 &&
        Math.abs(a.z-b.z) < (a.depth+b.depth)/2 - 0.001));
      i18n.setLocale('es');
      ui._renderTracksTable();
      const selects = [...ui.dom.tracksTableBody.querySelectorAll('.inst-select')];
      const matching = ids.every((id,i) => selects[i].value===id &&
        [...selects[0].options].some(o=>o.value===id && o.textContent.includes(i18n.t('camera.'+id))));
      selects[0].value = 'ocarina';
      selects[0].dispatchEvent(new Event('change',{bubbles:true}));
      return [buses, overlaps, matching, p.trackInfos[0].programNumber, !!s.allInstruments.ocarina_2, !!s.allInstruments.marimba];
    }, CATALOG_PROGRAMS);
    assert.deepEqual(combined,[Object.keys(CATALOG_PROGRAMS), false, true, 79, true, false]);
    assert.deepEqual(errors, []);
    console.log('Verified independent channels, MIDI playback, seek, stop and framing on desktop and mobile.');
  } finally {
    await browser.close();
  }
}
