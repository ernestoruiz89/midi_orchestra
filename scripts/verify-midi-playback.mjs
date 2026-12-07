// Run with node scripts/verify-midi-playback.mjs. Render the actual bundled
// worklet offline, with deterministic audio blocks and a simulated UI thread.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { WorkletSynthesizer } from 'spessasynth_lib';
import { MidiPlayer } from '../src/audio/MidiPlayer.js';
import { SoundEngine } from '../src/audio/SoundEngine.js';

let Processor;
globalThis.AudioWorkletProcessor = class { port = { postMessage() {} }; };
globalThis.registerProcessor = (_, ctor) => { Processor = ctor; };
globalThis.sampleRate = 44100;
globalThis.currentTime = 0;
globalThis.localStorage = { getItem() { return null; } };
globalThis.window = { localStorage, matchMedia: () => ({ matches: false }) };

// GM routing must work without allocating any of the Tone fallback buses.
const startup = new SoundEngine();
startup.initialized = true;
startup._routeGmSynthChannels([
  { channel: 1, instrument: 'guitar_2', instanceId: 'guitar_2' },
  { channel: 2, instrument: 'bass' },
  { channel: 3, instrument: 'unknown' }
]);
assert.deepEqual(startup.gmChannelBuses.slice(1, 4), ['guitar', 'bass', 'piano']);
assert.equal(startup.gmChannelInstances[1], 'guitar_2');
assert.equal(startup.gmChannelBuses[9], 'drums');
let fallbackBuilds = 0;
startup._initializeFallback = async () => { fallbackBuilds++; };
startup._loadUnifiedGmSynth = async () => true;
await startup.prepareTrackInstruments([]);
assert.equal(fallbackBuilds, 0);
startup._loadUnifiedGmSynth = async () => false;
await Promise.all([startup.prepareTrackInstruments([]), startup.prepareTrackInstruments([])]);
await startup.prepareTrackInstruments([]);
assert.equal(fallbackBuilds, 1);

await import('../public/audio/spessasynth_processor.min.js');
const processor = new Processor({ processorOptions: { oneOutput: false } });
const synth = processor.core.synthesizer;
await synth.processorInitialized;
const post = message => processor.port.onmessage({ data: message });
const bank = readFileSync('public/soundfonts/general_user-2.0.2.sf2');
post({
  type: 'soundBankManager', channelNumber: -1,
  data: { type: 'addSoundBank', data: { id: 'test', bankOffset: 0, soundBankBuffer: bank.buffer } }
});

// Keep the SDK's actual MIDI encoding, replacing just the browser message port.
const clock = { get currentTime() { return synth.currentTime; } };
const engine = new SoundEngine();
engine.gmSynth = Object.create(WorkletSynthesizer.prototype, {
  post: { value: post },
  context: { value: clock },
  worklet: { value: { port: { postMessage: post } } },
  midiChannels: { value: synth.midiChannels },
  _systemParameters: { value: {} }
});
engine.initialized = engine.gmSynthReady = true;
engine.prepareTrackInstruments = async tracks => engine._routeGmSynthChannels(tracks);
const player = new MidiPlayer(engine);
const frames = new Set();
const timers = new Set();
globalThis.requestAnimationFrame = fn => { frames.add(fn); return fn; };
globalThis.cancelAnimationFrame = fn => frames.delete(fn);
globalThis.setInterval = fn => { timers.add(fn); return fn; };
globalThis.clearInterval = fn => timers.delete(fn);
const outputs = Array.from({ length: 17 }, () => [new Float32Array(128), new Float32Array(128)]);

function render(seconds, runTimers = true) {
  const start = clock.currentTime;
  const hash = createHash('sha256');
  let energy = 0;
  let firstSound = null;
  for (let block = 0; clock.currentTime - start < seconds; block++) {
    if (runTimers && block % 8 === 0) for (const tick of timers) tick();
    for (const [left, right] of outputs) {
      left.fill(0);
      right.fill(0);
    }
    processor.process([], outputs);
    for (const [left, right] of outputs) {
      hash.update(left);
      hash.update(right);
      for (let i = 0; i < left.length; i++) energy += left[i] ** 2 + right[i] ** 2;
    }
    if (firstSound === null && energy > 1e-6) firstSound = clock.currentTime - start;
  }
  return { firstSound, energy, hash: hash.digest('hex') };
}

function assertStopped() {
  assert.equal(timers.size, 0);
  assert.equal(frames.size, 0);
  assert.equal(synth.synthCore.eventQueue.length, 0);
  assert.equal(render(0.01, false).energy, 0);
  assert.equal(synth.voiceCount, 0);
}

// Withhold ALL UI ticks across a note attack and release. Audio should play
// on the worklet clock, while the UI must not animate a note in advance.
const note = { instrument: 'piano', midi: 60, velocity: 0.8, programNumber: 0, channel: 0 };
player.duration = 1;
player.events = [
  { ...note, type: 'on', time: 0.08 },
  { ...note, type: 'off', time: 0.13 }
];
let visualNotes = 0;
player.onNoteOn = () => { visualNotes++; };
await player.play();
const attack = render(0.14, false).firstSound;
assert.ok(attack >= 0.08 && attack < 0.09);
assert.equal(visualNotes, 0);
player.stop();
await player.play();
player.setPlaybackRate(2);
const faster = render(0.07, false).firstSound;
assert.ok(faster >= 0.04 && faster < 0.05);
player.seek(0);
await Promise.resolve();
player.pause();
assertStopped();
assert.equal(render(0.2, false).energy, 0);
player.setPlaybackRate(1);

// A late Play from a replaced song must not start another timer.
const prepare = engine.prepareTrackInstruments;
let resolveReady;
engine.prepareTrackInstruments = () => new Promise(resolve => { resolveReady = resolve; });
const stalePlay = player.play();
player.stop();
resolveReady();
await stalePlay;
assertStopped();
engine.prepareTrackInstruments = prepare;

// Switch directly during playback, including a KAR and a piano-only song.
const demos = readdirSync('public/midi').filter(name => /\.(mid|kar)$/i.test(name));
assert.ok(demos.length > 1);
const reference = new Map();
for (let round = 0; round < 3; round++) {
  for (const name of demos) {
    await player.loadMidiData(readFileSync('public/midi/' + name), name);
    assertStopped();
    const onset = player.events.find(ev => ev.type === 'on' && ev.time > player.duration * 0.3);
    player.seek(onset.time - 0.025);
    await player.play();
    assert.equal(timers.size, 1);
    assert.equal(frames.size, 1);
    const sample = render(0.33);
    assert.ok(sample.energy > 0, 'Silent output in ' + name);
    if (round === 0) reference.set(name, sample.hash);
    else assert.equal(sample.hash, reference.get(name), 'PCM changed in ' + name);
  }
}
player.stop();
assertStopped();

// Guard against scanning the entire score again on every frame. Count reads,
// not elapsed time, so the check is independent of CPU and GPU speed.
let reads = 0;
const events = player.events;
player.events = new Proxy(events, {
  get(target, key) {
    if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
    return target[key];
  }
});
player.getVisibleInstruments(player.duration);
player._processEventsWindow(player.duration, player.duration + 1 / 60, { audio: false, visual: true });
assert.ok(reads <= Math.ceil(Math.log2(events.length)) + 1);
player.events = events;

// A previous search result may finish downloading even after being aborted.
const { UIManager } = await import('../src/ui/UIManager.js');
const ui = Object.create(UIManager.prototype);
const loads = [];
let finishOld;
Object.assign(ui, {
  midiPlayer: {
    trackInfos: [], duration: 1, bpm: 120,
    loadMidiData(_, name) { loads.push(name); this.songName = name; }
  },
  dom: { songTitle: {}, songBpm: {}, timeTotal: {} },
  showToast() {}, _setSongTitleShareable() {}, _applySharedCameraPreset() {}, _syncShareUrl() {},
  _fetchRemoteMidi(url) {
    return url.pathname === '/old.mid'
      ? new Promise(resolve => { finishOld = resolve; })
      : new Response('new');
  }
});
const old = ui.loadMidiFromUrl('https://example.org/old.mid', { autoplay: false });
await ui.loadMidiFromUrl('https://example.org/new.mid', { autoplay: false });
finishOld(new Response('old'));
assert.equal(await old, null);
assert.deepEqual(loads, ['new.mid']);
console.log(`Verified lookahead, rate, seek, stop and identical PCM across ${demos.length * 3} song loads.`);
