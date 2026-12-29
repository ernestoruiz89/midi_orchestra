// With Vite running, use TEST_URL to change the local application address.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import midi from '@tonejs/midi';
import puppeteer from 'puppeteer';
import { instrumentFactory, prepareInstrumentModels } from '../src/scene/InstrumentFactory.js';
import { stringVariant } from '../src/audio/StringVariants.js';

const cases = [
  ['harp',46,61], ['accordion',21,45], ['banjo',105,67],
  ['acousticGuitar',24,52,'nylonGuitar'], ['acousticGuitar',25,52],
  ['bass',33,31], ['bass',34,23,'fiveStringBass'], ['bass',35,39,'fretlessBass']
];
const row = cases.map(([kind,,,variant])=>variant || kind);
const names = ['harp','accordion','banjo','acousticGuitar','acousticGuitar_2','bass','bass_2','bass_3'];
await prepareInstrumentModels(names);
const step = (m,n=1) => { for (let i=0;i<n;i++) m.update(1/60); };
const near = (a,b,eps=0.0001) => assert.ok(Math.abs(a-b)<eps,[a,b].join(' != '));

function verifyPedalBox(harp) {
  // Look from the shoulder towards the column. Measure the outermost mesh
  // (the tread) in metres, independent of the harp's rotation on stage.
  const pedals = [1,0,6,2,3,4,5].map(i=>harp.pedals[i]);
  const pads = pedals.map(({hinge})=>{
    for (const part of hinge.children) part.geometry.computeBoundingBox();
    return hinge.children.reduce((a,b)=>a.geometry.boundingBox.max.z>b.geometry.boundingBox.max.z ? a : b);
  });
  const at = alteration=>{
    for (const pedal of pedals) pedal.alteration = alteration;
    step(harp,20);
    harp.group.updateMatrixWorld(true);
    return pads.map(pad=>{
      const bounds = new THREE.Box3().setFromObject(pad,true);
      assert.ok(bounds.min.y>0.02);
      return harp.group.worldToLocal(bounds.getCenter(new THREE.Vector3()));
    });
  };
  const natural = at(0), flat = at(-1), sharp = at(1);
  for (const [i,p] of natural.entries()) {
    const side = i<3 ? 1 : -1;
    assert.ok(side*p.z>0.07);
    assert.ok(flat[i].y>p.y+0.03 && sharp[i].y<p.y-0.03);
    assert.ok(side*(flat[i].z-sharp[i].z)>0);
    if (!i) continue;
    const previous = natural[i-1];
    assert.ok(previous.z>p.z);
    if (i===3) {
      assert.ok(previous.z-p.z>0.18);
    } else {
      assert.ok(side*(p.x-previous.x)>0.03);
      assert.ok(previous.distanceTo(p)>0.09 && previous.distanceTo(p)<0.12);
      for (const a of [flat,natural,sharp]) for (const b of [flat,natural,sharp]) {
        assert.ok(a[i-1].distanceTo(b[i])>0.075);
      }
    }
  }
  harp.reset();
  // Depress before latching. Release the lateral catch before rising.
  const pedal = harp.pedals[0];
  pedal.alteration = 1;
  step(harp,4);
  assert.ok(pedal.hinge.rotation.x>0.15);
  near(pedal.hinge.rotation.y,0);
  step(harp,4);
  assert.ok(pedal.hinge.rotation.y>0.08);
  pedal.alteration = 0;
  step(harp,3);
  assert.ok(pedal.hinge.rotation.x>0.15 && pedal.hinge.rotation.y<0.01);
  harp.reset();
  assert.ok(pedals.every(p=>!p.travel && !p.hinge.rotation.x && !p.hinge.rotation.y));
}

for (const small of [false,true]) {
  const scene = new THREE.Scene();
  scene.userData.sceneManager = {isMobilePerformanceMode:small};
  const instruments = cases.map(([kind,,,variant])=>instrumentFactory(kind)(scene,variant));
  const [harp,accordion,banjo,nylon,steel,bass,five,fretless] = instruments;
  assert.equal(harp.strings.length,47);
  assert.equal(harp.pedals.length,7);
  assert.ok(new THREE.Box3().setFromObject(harp.group,true).min.y>=-0.001);
  verifyPedalBox(harp);
  harp.onNoteOn(61,0.92,0,0);
  harp.onNoteOn(63,0.82,0,0);
  step(harp,8);
  assert.ok(harp.pedals[0].hinge.rotation.x>0.15 && harp.pedals[2].hinge.rotation.x< -0.15);
  assert.ok(harp.sparks.some(s=>s.visible));
  const {position,rest} = harp.bank;
  const wire = harp.activeNotes[0].string;
  const count = harp.strings[1].first;
  for (const offset of [0,count-1]) near(position.getX(wire.first+offset),rest[3*(wire.first+offset)]);
  const mid = wire.first+Math.floor(count/2);
  assert.ok(Math.abs(position.getX(mid)-rest[3*mid])>0.2);
  harp.onNoteOff(61,false,0);
  harp.onNoteOn(60);
  step(harp,32);
  near(harp.pedals[0].hinge.rotation.x,0);
  harp.onNoteOn(61);
  assert.equal(harp.activeNotes.at(-1).string.degree,1);
  harp.reset();
  assert.deepEqual(position.array,rest);
  assert.ok(harp.pedals.every(p=>!p.hinge.rotation.x) && harp.sparks.every(s=>!s.visible));

  assert.equal(accordion.trebleKeys.length,41);
  assert.equal(accordion.bassButtons.length,120);
  const natural = accordion.trebleKeys.find(k=>k.midi===60);
  const sharp = accordion.trebleKeys.find(k=>k.midi===61);
  const cloth = accordion.bellows.cloth.geometry.attributes.position;
  const initial = cloth.array.slice();
  for (const p of [36,40,43,60,61]) accordion.onNoteOn(p,0.85,0,1);
  step(accordion,33);
  assert.ok(natural.hinge.rotation.y< -0.09 && sharp.hinge.rotation.y< -0.12);
  assert.ok(accordion.bassButtons.some(b=>b.row===2 && b.matrix.elements[14]<119));
  assert.ok(accordion.angle>0.17 && initial.some((v,i)=>Math.abs(v-cloth.array[i])>6));
  step(accordion,28);
  assert.equal(accordion.direction,-1);
  accordion.onNoteOn(60,0.8,2,2);
  for (const p of [36,40,43,60,61]) accordion.onNoteOff(p,false,1);
  step(accordion,20);
  assert.ok(natural.down && !sharp.down && accordion.bassButtons.every(b=>b.travel===0));
  accordion.onNoteOff(60,false,2);
  step(accordion,180);
  near(natural.hinge.rotation.y,0);
  assert.ok(accordion.angle<0.085);
  accordion.reset();
  assert.deepEqual(cloth.array,initial);

  assert.equal(banjo.strings.length,5);
  banjo.onNoteOn(67,1);
  step(banjo);
  const drone = banjo.strings[4];
  assert.equal(drone.note.pitch,67);
  near(drone.pos.getY(0),banjo.layout.frets[5]);
  assert.ok(drone.pos.array.some((v,i)=>Math.abs(v-drone.rest[i])>0.2));
  const skin = banjo.skin.geometry.attributes.position;
  assert.ok(Math.abs(skin.getZ(0))>1);
  near(skin.getZ(skin.count-1),0);
  banjo.onNoteOff(67);
  step(banjo,100);
  near(skin.getZ(0),0);
  assert.deepEqual(drone.pos.array,drone.rest);

  assert.ok(nylon.layout.nylon && !steel.layout.nylon);
  assert.ok(nylon.layout.stringX(5,650)>steel.layout.stringX(5,648));
  assert.ok(nylon.strings[5].mesh.material.metalness<steel.strings[5].mesh.material.metalness);
  assert.deepEqual(five.stringTuningMidi,[23,28,33,38,43]);
  assert.deepEqual(bass.stringTuningMidi,[28,33,38,43]);
  for (const p of five.stringTuningMidi) five.onNoteOn(p,0.91,0);
  step(five);
  assert.ok(five.strings.every(s=>s.note && s.fret===0));
  for (const m of [bass,fretless]) {
    m.onNoteOn(31);
    step(m);
  }
  near(fretless.strings[0].stop.position.y,fretless.layout.frets[3]);
  assert.ok(bass.strings[0].stop.position.y>bass.layout.frets[3]);
  for (const m of instruments) {
    m.reset();
    for (let p=0;p<128;p++) {
      m.onNoteOn(p,0.7,p,0);
      step(m);
      m.onNoteOff(p,false,0);
    }
    m.reset();
    if (m.strings && m!==harp) assert.ok(m.strings.every(s=>!s.stop.visible && !s.note && !s.energy));
    const bounds = new THREE.Box3().setFromObject(m.group,true);
    assert.ok(!bounds.isEmpty() && bounds.max.toArray().every(Number.isFinite),m.group.name);
  }
}
assert.equal(stringVariant('bass',33,{name:'Bajo 5 cuerdas',notes:[]}), 'fiveStringBass');
assert.equal(stringVariant('bass',33,{name:'4-string bass',notes:[{midi:23}]}), undefined);
assert.equal(stringVariant('bass',35,{name:'Bass',notes:[{midi:23}]}), 'fretlessBass');
assert.equal(stringVariant('acousticGuitar',0,{name:'Guitarra española'}), 'nylonGuitar');
console.log('Verified harp action and string nodes, accordion keys, bass buttons and pleats, banjo head and drone, five guitar/bass variants, all pitches and reset.');

if (!process.argv.includes('--models')) {
  const score = new midi.Midi();
  for (const [channel,[,program,pitch]] of cases.entries()) {
    const t = score.addTrack();
    t.channel = channel;
    t.instrument.number = program;
    t.addNote({midi:pitch,velocity:0.9,time:0,duration:7});
  }
  const bytes = [...score.toArray()];
  const browser = await puppeteer.launch({headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{ if (m.type()==='error') errors.push(m.text()); });
    await page.goto(process.env.TEST_URL || 'http://localhost:5173/',{waitUntil:'networkidle2'});
    await page.waitForFunction(()=>window.app?.midiPlayer.duration>0);
    const load = () => page.evaluate(data=>app.midiPlayer.loadMidiData(new Uint8Array(data).buffer,'Variants.mid'),bytes);
    const snapshot = () => page.evaluate(()=>{
      const {sceneManager:s,uiManager:ui,midiPlayer:p} = app;
      ui._renderTracksTable();
      return [
        p.trackInfos.map(t=>s.allInstruments[t.instanceId].variant || t.instrument),
        p.trackInfos.map(t=>t.programNumber),
        [...ui.dom.tracksTableBody.querySelectorAll('.inst-select')].map(el=>el.value)
      ];
    });
    await load();
    const initial = [row,cases.map(c=>c[1]),row];
    assert.deepEqual(await snapshot(),initial);
    await page.click('#btn-play');
    await page.waitForFunction(()=>app.soundEngine.gmSynthReady && app.sceneManager.allInstruments.banjo.strings.some(s=>s.note));
    const playback = await page.evaluate(async ids=>{
      const {sceneManager:s,midiPlayer:p,soundEngine:audio} = app;
      p.pause();
      p.seek(2);
      await p.play();
      const live = () => ids.map(id=>{
        const m = s.allInstruments[id];
        return !!(m.activeNotes?.length || m.strings?.some(w=>w.note));
      });
      const before = live();
      p.stop();
      return [audio.gmChannelInstances.slice(0,ids.length),before,live()];
    },names);
    assert.deepEqual(playback,[names,names.map(()=>true),names.map(()=>false)]);
    for (const [index,id] of [[3,'acousticGuitar'],[4,'nylonGuitar'],[5,'fiveStringBass'],[6,'fretlessBass'],[7,'bass']]) {
      await page.select('.inst-select[data-track-index="'+index+'"]',id);
      await page.waitForFunction((index,id)=>{
        const t = app.midiPlayer.trackInfos[index];
        return (t.variant || t.instrument)===id;
      },{},index,id);
    }
    const changed = [...row.slice(0,3),'acousticGuitar','nylonGuitar','fiveStringBass','fretlessBass','bass'];
    const manual = [changed,[46,21,105,25,24,33,35,33],changed];
    assert.deepEqual(await snapshot(),manual);
    await load();
    assert.deepEqual(await snapshot(),manual);
    await page.evaluate(()=>app.midiPlayer.resetSongPreset());
    assert.deepEqual(await snapshot(),initial);

    for (const [width,height] of [[1280,720],[390,844]]) {
      await page.setViewport({width,height});
      await page.waitForFunction(()=>Math.abs(app.sceneManager.camera.aspect-innerWidth/innerHeight)<0.01);
      for (const test of cases) {
        const stats = await page.evaluate(async ([kind,program,pitch])=>{
          const {midiPlayer:p,sceneManager:s} = app;
          await p._processTracks({tracks:[{channel:0,instrument:{number:program},
            notes:[{midi:pitch,time:0,duration:4,velocity:0.9}]}]});
          s.setVisibleInstruments([kind]);
          s.cameraController.setPreset('overview',0);
          const m = s.allInstruments[kind];
          m.onNoteOn(pitch,0.9,0,0,4);
          for (let i=0;i<44;i++) m.update(1/60);
          s.renderer.render(s.scene,s.camera);
          const point = m.group.position.clone();
          let x = 0, y = 0;
          m.group.traverseVisible(part=>{
            if (!part.isMesh) return;
            const coords = part.geometry.attributes.position;
            for (let i=0;i<coords.count;i++) {
              point.fromBufferAttribute(coords,i).applyMatrix4(part.matrixWorld).project(s.camera);
              x = Math.max(x,Math.abs(point.x));
              y = Math.max(y,Math.abs(point.y));
            }
          });
          m.reset();
          return [Object.keys(s.allInstruments),x,y,s.renderer.getContext().getError()];
        },test);
        assert.deepEqual(stats[0],[test[0]]);
        assert.ok(stats[1]>0.05 && stats[1]<0.99 && stats[2]>0.05 && stats[2]<0.73,[...test,width,...stats].join(' '));
        assert.equal(stats[3],0);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Verified independent playback, assignment, reloading, reset and all eight desktop and portrait views.');
  } finally {
    await browser.close();
  }
}
