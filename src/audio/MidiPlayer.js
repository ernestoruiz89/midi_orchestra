import { STRING_VARIANTS, stringVariant } from './StringVariants.js';
import { SAXES, SAX_PROGRAMS, namedSax, legacySaxIds } from './SaxParts.js';
import { CATALOG_IDS, CATALOG_PROGRAMS, catalogInstrument } from './SoloCatalog.js';
import * as toneMidi from '@tonejs/midi';
import { readSongPreset, writeSongPreset, deleteSongPreset } from './SongPresets.js';
import { WOODWIND_LABEL, WOODWIND_PROGRAMS, WOODWINDS, woodwindFamily, woodwindProgram } from './WoodwindParts.js';
import { BOWED_SOLOS, BRASS_SOLOS, FRETTED_SOLOS, soloFamily } from './SoloParts.js';
import { KaraokeParser } from './KaraokeParser.js';
const Midi = toneMidi.Midi || toneMidi.default?.Midi || toneMidi.default || toneMidi;

// Kept separate from audio scheduling: drumstick motion should prepare the
// visual hit before the note, but the sound must remain sample-accurate.
const DRUM_STICK_ANTICIPATION_SECONDS = 0.22;

// MIDIs2Jam2 visibility rules: reveal shortly before the next performance,
// keep an instrument on stage through brief musical rests, and remove it once
// it has genuinely become inactive.
const INSTRUMENT_SHOW_BEFORE_SECONDS = 1;
const INSTRUMENT_SHOW_BETWEEN_SECONDS = 7;
const INSTRUMENT_SHOW_AFTER_SECONDS = 2;

// requestAnimationFrame is intentionally paused by browsers for hidden tabs.
// MIDI audio must use its own timer or every event accumulated in the hidden
// interval will fire in one noisy burst when the tab becomes visible again.
const AUDIO_TIMER_INTERVAL_MS = 25;
// Leave enough buffered music for several expensive WebGL frames, including
// the first appearance of a model. Transport changes flush this queue.
const AUDIO_LOOKAHEAD_SECONDS = 0.4;
const MAX_AUDIO_CATCH_UP_SECONDS = 0.2;
const MAX_VISUAL_CATCH_UP_SECONDS = 0.2;
// Modulation, volume, pan, expression, pedals and effects sends are absolute
// values. Bank selection, RPN/NRPN and relative commands must stay in order.
const ABSOLUTE_CONTROLLERS = new Set([1, 7, 10, 11, 64, 67, 91, 93]);
const ORGANS = new Set(['pipeOrgan', 'hammond']);
const SUSTAINED = new Set([...ORGANS, 'choir', 'strings', 'brass', ...WOODWINDS]);
const ORCHESTRAL_SOLOS = new Set([...BOWED_SOLOS, ...BRASS_SOLOS, ...SAXES]);
const NAMED_PROGRAMS = new Set([...CATALOG_IDS, 'acousticGuitar', 'bass', 'banjo', 'harp', 'accordion', 'hammond', 'choir', 'strings', 'brass', ...WOODWINDS, ...ORCHESTRAL_SOLOS, 'vibraphone']);
const isBrassSection = name => /\b(?:brass|metales)\b/i.test(name) && !/\b(?:synth\w*|pad|mute\w*)\b/i.test(name);
const STRINGS_NAME = /\b(?:strings|str(?:ing)?[ .-]*(?:ens(?:emble)?|section)|cuerdas|violines|violins|archi)\b/i;
const CHOIR_NAME = /\b(?:choir|choral|chorale|chorus voices|voice oohs|voices|vocals?|coro|coros|voz|voces|sopranos?|contraltos?|bar[ií]tonos?|tenores|satb)\b/i;
const HAMMOND_NAME = /\b(?:hammond|b-3|b3\s+(?:organ|upper|lower|pedals?)|tonewheel|(?:drawbar|percussive|rock)[ -]?organ)\b/i;
const PIANO_LAYOUTS = new Set(['auto', 'single', 'tracks']);

function instanceName(instrument, index) {
  return index === 0 ? instrument : `${instrument}_${index + 1}`;
}

// These notes have their own handheld models. Their sound still belongs
// to the original kit. GeneralUser uses different samples in the SFX kits.
function handPercussionModel(kit, pitch) {
  if (kit === 56 || kit === 119) return null;
  if (pitch === 54) return 'tambourine';
  if (pitch === 83 && kit !== 127) return 'jingleBells';
  return null;
}

function percussionAccessory(pitch) {
  if (pitch === 39) return 'clap';
  if (pitch === 56) return 'cowbell';
  if (pitch >= 60 && pitch <= 64) return 'congas';
  if (pitch >= 65 && pitch <= 68) return 'timbales';
  if (pitch === 69) return 'cabasa';
  if (pitch === 70) return 'maracas';
  if (pitch === 71 || pitch === 72) return 'whistle';
  if (pitch === 73 || pitch === 74) return 'guiro';
  if (pitch === 80 || pitch === 81) return 'triangle';
}

// A score can put each hand or voice on its own track and MIDI channel.
// Keep the original fader numbering even when those tracks share the keys.
function assignTrackInstances(tracks, pianoLayout) {
  const counts = new Map();
  const pianoPrograms = new Map();
  const soloChannels = new Map();
  const byIndex = new Map();
  for (const track of tracks) {
    const { instrument, programNumber } = track;
    let mixerIndex = counts.get(instrument) ?? 0;
    // Splitting a part into several tracks on the same MIDI channel should
    // not create extra instruments. Distinct channels can play independently.
    // Fretted tracks keep their existing individual mixer IDs, even on a shared channel.
    if (soloFamily(instrument) && !FRETTED_SOLOS.includes(instrument)) {
      const key = instrument + ':' + track.channel;
      if (!soloChannels.has(key)) {
        soloChannels.set(key, mixerIndex);
        counts.set(instrument, mixerIndex + 1);
      }
      mixerIndex = soloChannels.get(key);
    } else if (instrument !== 'drums' && instrument !== 'vibraphone' && !SUSTAINED.has(instrument)) {
      counts.set(instrument, mixerIndex + 1);
    }
    track.mixerId = instanceName(instrument, mixerIndex);

    let index = instrument === 'tambourine' ? 0 : mixerIndex;
    if (instrument === 'piano' && pianoLayout !== 'tracks') {
      const key = pianoLayout === 'single' ? 0 : programNumber;
      if (!pianoPrograms.has(key)) pianoPrograms.set(key, pianoPrograms.size);
      index = pianoPrograms.get(key);
    }
    track.instanceIndex = index;
    track.instanceId = instanceName(instrument, index);
    byIndex.set(track.index, track);
  }
  return byIndex;
}

export const DEFAULT_GM_PROGRAMS = {
  piano: 0,
  choir: 52,
  strings: 48,
  brass: 61,
  ...WOODWIND_PROGRAMS,
  ...CATALOG_PROGRAMS,
  hammond: 16,
  pipeOrgan: 19,
  drums: 0,
  guitar: 27,
  acousticGuitar: 25,
  bass: 33,
  doubleBass: 32,
  trumpet: 56,
  trombone: 57,
  tuba: 58,
  frenchHorn: 60,
  ...SAX_PROGRAMS,
  violin: 40,
  viola: 41,
  cello: 42,
  vibraphone: 11,
  xylophone: 13,
  tubularBells: 14,
  synth: 80,
  cabasa: 69,
  congas: 63,
  timbales: 65,
  tambourine: 54,
  maracas: 70,
  whistle: 71,
  guiro: 73,
  triangle: 81,
  harp: 46,
  harmonica: 22,
  accordion: 21,
  banjo: 105,
  timpani: 47,
  recorder: 74,
  clap: 39
};

/**
 * Authoritative General MIDI Level 1 (GM1) Program Map (0-127).
 * Replicates MIDIsJam's instrument visualizer routing for standard GM sound banks.
 */
export const GM_PROGRAM_TO_INSTRUMENT = {
  // 0-7: Piano
  0: 'piano', 1: 'piano', 2: 'piano', 3: 'piano', 4: 'piano', 5: 'piano', 6: 'harpsichord', 7: 'piano',
  // 8-15: Chromatic Percussion
  8: 'celesta', 9: 'glockenspiel', 10: 'musicBox', 11: 'vibraphone', 12: 'marimba', 13: 'xylophone', 14: 'tubularBells', 15: 'xylophone',
  // 16-23: Organ, Accordion & Harmonica
  16: 'hammond', 17: 'hammond', 18: 'hammond', 19: 'pipeOrgan', 20: 'piano', 21: 'accordion', 22: 'harmonica', 23: 'accordion',
  // 24-31: Guitar
  24: 'acousticGuitar', 25: 'acousticGuitar', 26: 'guitar', 27: 'guitar', 28: 'guitar', 29: 'guitar', 30: 'guitar', 31: 'guitar',
  // 32-39: Bass
  32: 'doubleBass', 33: 'bass', 34: 'bass', 35: 'bass', 36: 'bass', 37: 'bass', 38: 'synth', 39: 'synth',
  // 40-47: Strings & Orchestral Harp & Timpani
  40: 'violin', 41: 'viola', 42: 'cello', 43: 'doubleBass', 44: 'violin', 45: 'violin', 46: 'harp', 47: 'timpani',
  // 48-55: Ensemble
  48: 'strings', 49: 'strings', 50: 'synth', 51: 'synth', 52: 'choir', 53: 'choir', 54: 'choir', 55: 'drums',
  // 56-63: Brass
  56: 'trumpet', 57: 'trombone', 58: 'tuba', 59: 'trumpet', 60: 'frenchHorn', 61: 'brass', 62: 'trumpet', 63: 'trumpet',
  // 64-71: Reed
  64: 'sopranoSax', 65: 'altoSax', 66: 'tenorSax', 67: 'baritoneSax',
  // 68-71: Pipes / Reeds
  68: 'oboe', 69: 'englishHorn', 70: 'bassoon', 71: 'clarinet',
  // 72-79: Pipes / Woodwinds (74 = Recorder / Flauta Dulce)
  72: 'piccolo', 73: 'flute', 74: 'recorder', 75: 'panFlute', 76: 'flute', 77: 'shakuhachi', 78: 'flute', 79: 'ocarina',
  // 80-87: Synth Lead
  80: 'synth', 81: 'synth', 82: 'synth', 83: 'synth', 84: 'synth', 85: 'synth', 86: 'synth', 87: 'synth',
  // 88-95: Synth Pad
  88: 'synth', 89: 'synth', 90: 'synth', 91: 'synth', 92: 'synth', 93: 'synth', 94: 'synth', 95: 'synth',
  // 96-103: Synth Effects
  96: 'synth', 97: 'synth', 98: 'synth', 99: 'synth', 100: 'synth', 101: 'synth', 102: 'synth', 103: 'synth',
  // 104-111: Ethnic
  104: 'sitar', 105: 'banjo', 106: 'shamisen', 107: 'koto', 108: 'kalimba', 109: 'bagpipe', 110: 'violin', 111: 'flute',
  // 112-119: Percussive & Drums (113 = Agogo -> timbales set, 119 = Reverse Cymbal -> played on drum kit cymbal)
  112: 'xylophone', 113: 'timbales', 114: 'steelDrums', 115: 'xylophone', 116: 'drums', 117: 'drums', 118: 'drums', 119: 'drums',
  // 120-127: Sound Effects
  120: 'guitar', 121: 'flute', 122: 'synth', 123: 'synth', 124: 'synth', 125: 'synth', 126: 'synth', 127: 'drums'
};

const VALID_3D_INSTRUMENTS = new Set([
  ...CATALOG_IDS,
  'piano', 'hammond', 'pipeOrgan', 'choir', 'strings', 'brass', ...WOODWINDS, 'drums', 'bass', 'doubleBass', 'guitar', 'acousticGuitar',
  'trumpet', 'trombone', 'tuba', 'frenchHorn', ...SAXES, 'violin', 'viola', 'cello', 'vibraphone', 'xylophone', 'tubularBells', 'synth', 'cabasa', 'congas', 'timbales',
  'tambourine', 'maracas', 'whistle', 'guiro', 'triangle', 'harp', 'harmonica', 'accordion', 'banjo', 'timpani', 'recorder', 'clap'
]);

/**
 * MidiPlayer parses and schedules MIDI events, coordinates sound synthesis
 * and 3D visual animations in real-time.
 */
export class MidiPlayer {
  constructor(soundEngine) {
    this.soundEngine = soundEngine;
    this.midiData = null;
    this.songName = 'No song loaded';
    this.duration = 0;
    this.bpm = 120;

    // Playback state
    this.isPlaying = false;
    this.isPaused = false;
    this.currentTime = 0;
    this.playbackRate = 1.0;
    this.isLooping = false;
    this.alwaysShowInstruments = false;
    this.pianoLayout = 'auto';

    // Animation frame / timing
    this.lastFrameTime = 0;
    this.rafId = null;
    this.audioTimerId = null;
    this.audioProcessedTime = 0;
    this.visualProcessedTime = 0;
    this.playbackAnchorTime = 0;
    this.playbackAnchorSongTime = 0;

    // Pre-processed unified note event list
    this.events = [];
    this._activeInstruments = [];
    this._controllerEvents = [];
    this._playRequest = 0;
    this._songRevision = 0;
    this._trackRequests = new Map();
    this.onPrepareInstruments = null;
    this.onModelLoadError = null;
    this.onResetVisuals = null;
    this.trackInfos = [];
    this.totalNoteCount = 0;
    this.instrumentVisibilityWindows = new Map();
    this.lastVisibleInstrumentSignature = null;

    // Callbacks
    this.onNotePrepare = null;  // (instrument, noteNumber, noteName, velocity, duration) => {}
    this.onNoteOn = null;       // (instrument, noteNumber, noteName, velocity, duration) => {}
    this.onNoteOff = null;      // (instrument, noteNumber, noteName) => {}
    this.onControlChange = null; // (channel, controller, value, instrument) => {}
    this.onProgress = null;     // (currentTime, duration, percent) => {}
    this.onSongLoaded = null;   // (songInfo) => {}
    this.onStateChange = null;  // (isPlaying, isPaused) => {}
    this.onTrackUpdate = null;  // (trackInfos) => {}
    this.onActivityUpdate = null; // (activityMap) => {}
    this.onActiveInstrumentsChanged = null; // (activeInstrumentsList) => {}
    this.onVisibleInstrumentsChanged = null; // (currentlyVisibleInstanceIds) => {}
    this.karaokeData = { hasLyrics: false, lines: [], fullText: '', isKaraoke: false };
    this.onKaraokeLoaded = null; // (karaokeData) => {}
    this.karaokeFrame = null;
    this.onKaraokeUpdate = null; // (frame) => {}

    // Real-time instrument activity (0.0 to 1.0) for MIDIJam HUD meters and Director Cam
    this.instrumentActivity = {
      piano: 0,
      choir: 0,
      strings: 0,
      brass: 0,
      oboe: 0, englishHorn: 0, bassoon: 0, piccolo: 0, panFlute: 0,
      hammond: 0,
      pipeOrgan: 0,
      drums: 0,
      guitar: 0,
      acousticGuitar: 0,
      bass: 0,
      doubleBass: 0,
      trumpet: 0,
      trombone: 0,
      tuba: 0,
      violin: 0,
      viola: 0,
      cello: 0,
      flute: 0,
      vibraphone: 0,
      xylophone: 0,
      tubularBells: 0,
      synth: 0,
      frenchHorn: 0,
      clarinet: 0,
      cabasa: 0,
      congas: 0,
      timbales: 0,
      tambourine: 0,
      jingleBells: 0,
      maracas: 0,
      whistle: 0,
      guiro: 0,
      triangle: 0,
      harp: 0,
      harmonica: 0,
      accordion: 0,
      banjo: 0,
      timpani: 0,
      recorder: 0,
      clap: 0
    };
  }

  /**
   * Load MIDI from ArrayBuffer or raw binary string
   */
  async loadMidiData(arrayBuffer, name = 'Imported Song', signal) {
    if (signal?.aborted) return false;
    this.stop();

    try {
      const midi = new Midi(arrayBuffer);
      if (!await this._processTracks(midi, { fileName: name, signal })) return false;

      try {
        this.karaokeData = KaraokeParser.parse(arrayBuffer);
      } catch (kErr) {
        console.warn('[MidiPlayer] Failed to parse karaoke lyrics:', kErr);
        this.karaokeData = { hasLyrics: false, lines: [], fullText: '', isKaraoke: false };
      }

      if (this.onKaraokeLoaded) {
        this.onKaraokeLoaded(this.karaokeData);
      }

      if (this.onSongLoaded) {
        this.onSongLoaded({
          name: this.songName,
          duration: this.duration,
          bpm: this.bpm,
          trackCount: this.trackInfos.length,
          totalNotes: this.totalNoteCount,
          tracks: this.trackInfos,
          hasLyrics: this.karaokeData.hasLyrics,
          karaoke: this.karaokeData
        });
      }

      return true;
    } catch (err) {
      console.error('Failed to parse MIDI file:', err);
      throw err;
    }
  }

  // Build the new routing off-stage. An import may take longer than a second
  // song selection, so keep the current song, mixer and models together until
  // all the constructors for the winning request are available.
  async _processTracks(midi, { fileName, signal, reset = false } = {}) {
    if (signal?.aborted) return false;
    const revision = ++this._songRevision;
    this._trackRequests.clear();
    const preset = reset ? {} : fileName ? readSongPreset(fileName) : null;
    const pianoLayout = preset ? (PIANO_LAYOUTS.has(preset.pianoLayout) ? preset.pianoLayout : 'auto') : this.pianoLayout;
    const overrides = preset ? Object.fromEntries(
      Object.entries(preset.instruments || {}).filter(([index, instrument]) =>
        /^\d+$/.test(index) && (VALID_3D_INSTRUMENTS.has(instrument) || Object.hasOwn(STRING_VARIANTS, instrument) || instrument === 'woodwinds' || instrument === 'sax'))
    ) : { ...this.trackInstrumentOverrides };
    const events = [];
    const trackInfos = [];
    const legacyMixer = preset?.mixer?.volumes?.woodwinds != null ? preset.mixer : null;
    const legacyWinds = [];

    let totalNoteCount = 0;
    // Some choral scores omit all Program Changes. Infer ambiguous part
    // names such as "Bass" only when a matching SATB score is present.
    const vocalLabels = midi.tracks.filter(t => t.notes.length && t.channel !== 9 &&
      !(t.programNumber || t.instrument?.number)).map(t => (t.name || '').trim().toLowerCase());
    const satb = vocalLabels.some(name => /^(s|sopranos?)$/.test(name)) &&
      vocalLabels.some(name => /^(a|altos?|contraltos?)$/.test(name)) &&
      vocalLabels.some(name => /^(t|tenors?|tenores)$/.test(name));

    midi.tracks.forEach((track, index) => {
      let channel = track.channel !== undefined ? track.channel : 0;
      const program = Number.isInteger(track.programNumber) ? track.programNumber : track.instrument?.number;
      let override = overrides?.[index];
      // The former manual "sax" option selected the GM tenor sound.
      if (override === 'sax') overrides[index] = override = 'tenorSax';
      if (Object.hasOwn(STRING_VARIANTS, override)) override = STRING_VARIANTS[override].family;
      const wasSection = override === 'woodwinds';
      if (wasSection) {
        // Migrate saved assignments without changing a known wind timbre.
        const inferred = woodwindProgram(track.name || track.instrument?.name);
        override = program >= 68 && program <= 73
          ? GM_PROGRAM_TO_INSTRUMENT[program] : GM_PROGRAM_TO_INSTRUMENT[inferred] ?? 'flute';
        overrides[index] = override;
      }
      if (override) channel = override === 'drums' ? 9 : (channel === 9 ? 0 : channel);

      // Control changes are part of the MIDI performance, not UI metadata.
      // A CC 7 (channel volume) or CC 11 (expression) may live in a track
      // without notes, so capture it before skipping empty visual tracks.
      Object.entries(track.controlChanges || {}).forEach(([controller, changes]) => {
        if (!Array.isArray(changes)) return;
        changes.forEach(change => {
          events.push({
            type: 'cc',
            trackIndex: index,
            time: change.time,
            controller: Number(controller),
            value: change.value,
            channel
          });
        });
      });

      (track.pitchBends || []).forEach(change => {
        events.push({
          type: 'pitchBend',
          trackIndex: index,
          time: change.time,
          value: change.value,
          channel
        });
      });

      if (track.notes.length === 0) return;

      const detectedInstrument = override || this._classifyTrackInstrument(track, index, satb);
      const variant = stringVariant(detectedInstrument, program, track, overrides[index]);
      const variantProgram = STRING_VARIANTS[variant]?.program;
      const trackInfo = {
        variant,
        index: index,
        name: track.name || `Pista ${index + 1}`,
        channel,
        instrument: detectedInstrument,
        noteCount: track.notes.length,
        programNumber: override || !Number.isInteger(program) || (program === 0 && NAMED_PROGRAMS.has(detectedInstrument))
          ? (variantProgram ?? DEFAULT_GM_PROGRAMS[detectedInstrument] ?? 0)
          : program
      };
      trackInfos.push(trackInfo);
      if (legacyMixer && (wasSection || (!override && woodwindFamily(detectedInstrument)
          && trackInfo.programNumber >= 68 && trackInfo.programNumber <= 73))) {
        legacyWinds.push(trackInfo);
      }

      let pitchSum = 0;
      track.notes.forEach(note => {
        pitchSum += note.midi;
        totalNoteCount++;
        const eventDetails = {
          duration: note.duration,
          midi: note.midi,
          name: note.name,
          velocity: note.velocity,
          trackIndex: index
        };

        // Percussion needs a readable physical preparation. This event is
        // visual-only, so it never reaches the synthesizer before the note.
        if (detectedInstrument === 'drums' || detectedInstrument === 'timbales' || detectedInstrument === 'congas') {
          events.push({
            type: 'prepare',
            time: Math.max(0, note.time - DRUM_STICK_ANTICIPATION_SECONDS),
            noteTime: note.time,
            ...eventDetails
          });
        }

        // Note ON event
        events.push({
          type: 'on',
          time: note.time,
          ...eventDetails
        });

        // Note OFF event
        events.push({
          type: 'off',
          time: note.time + note.duration,
          ...eventDetails,
          velocity: 0
        });
      });
      trackInfo.meanPitch = pitchSum / trackInfo.noteCount;
    });

    // Sort all events by time for fast sequential cursor processing. A
    // controller event at the same instant as a note must reach the synth
    // first, just as it does in a standard MIDI sequencer.
    const eventPriority = { cc: 0, pitchBend: 1, prepare: 2, off: 3, on: 4 };
    events.sort((a, b) => a.time - b.time || eventPriority[a.type] - eventPriority[b.type]);

    const routing = this._routeTracks(trackInfos, events, pianoLayout);
    const current = () => revision === this._songRevision && !signal?.aborted;
    try {
      const pending = this.onPrepareInstruments?.(routing._activeInstruments);
      if (pending) await pending;
    } catch (error) {
      if (current()) this.onModelLoadError?.(error);
      return false;
    }
    if (!current()) return false;

    if (fileName) {
      if (this.isPlaying) this.stop();
      this.presetFileName = fileName;
      this.midiData = midi;
      this.songName = midi.name || fileName;
      this.duration = midi.duration || 0;
      this.bpm = Math.round(midi.header?.tempos?.[0]?.bpm ?? 120);
      this.karaokeFrame = null;
    }
    if (!this.duration && events.length) this.duration = events.at(-1).time;
    this.events = events;
    this.trackInfos = trackInfos;
    this.totalNoteCount = totalNoteCount;
    this.pianoLayout = pianoLayout;
    this.trackInstrumentOverrides = overrides;
    this._applyRouting(routing);

    if (legacyMixer) {
      // Single flutes and clarinets already had their own controls. Other
      // parts shared one fader, including numbered voices on separate channels.
      for (const part of legacyWinds) {
        if (legacyWinds.length === 1 && ['flute', 'clarinet'].includes(part.instrument)
            && !overrides[part.index] && !WOODWIND_LABEL.test(part.name.replaceAll('_', ' '))) continue;
        for (const key of ['volumes', 'muted', 'solo']) {
          const values = legacyMixer[key];
          if (values && Object.hasOwn(values, 'woodwinds')) values[part.mixerId] = values.woodwinds;
        }
      }
    }
    if (preset?.mixer?.volumes?.sax != null) {
      for (const [id, oldId] of legacySaxIds(trackInfos)) {
        for (const values of [preset.mixer.volumes, preset.mixer.muted, preset.mixer.solo]) {
          if (values && Object.hasOwn(values, oldId) && !Object.hasOwn(values, id)) values[id] = values[oldId];
        }
      }
    }
    if (preset) this.soundEngine.applyMixerSettings(preset.mixer);

    // Pre-load accurate General MIDI soundfonts for this song
    if (this.soundEngine && typeof this.soundEngine.prepareTrackInstruments === 'function') {
      this.soundEngine.prepareTrackInstruments(this.trackInfos);
    }

    // Notify listeners of the instruments active in this song
    if (this.onActiveInstrumentsChanged) {
      this.onActiveInstrumentsChanged(this.getActiveInstruments());
    }
    return true;
  }

  _classifyTrackInstrument(track, index, satb = false) {
    // 1. Dedicated GM Percussion / Drum Kit: Channel 10 (zero-indexed 9)
    if (track.channel === 9) {
      return 'drums';
    }

    // A studio track can supply its GM program separately from the keyboard family.
    const model = GM_PROGRAM_TO_INSTRUMENT[track.programNumber];
    if (CATALOG_IDS.includes(model) || SUSTAINED.has(model) || model === 'vibraphone' || ORCHESTRAL_SOLOS.has(model)) return model;

    // 2. Direct valid string instrument (e.g. from studio DemoSongs)
    if (typeof track.instrument === 'string' && VALID_3D_INSTRUMENTS.has(track.instrument)) {
      return track.instrument;
    }

    const trackName = (track.name || '').toLowerCase();
    const prog = track.instrument && typeof track.instrument.number === 'number' ? track.instrument.number : -1;

    // 3. Authoritative MIDI Program Code Assignment (GM 1-127)
    // When a track contains an explicit non-zero program code, it reflects the composer's
    // deliberate GM instrument choice (e.g. 32 Acoustic Bass -> doubleBass, 35 Fretless Bass -> bass).
    if (prog > 0 && prog <= 127 && GM_PROGRAM_TO_INSTRUMENT[prog]) {
      return GM_PROGRAM_TO_INSTRUMENT[prog];
    }

    // 4. High-Precision Track Name Inspection (Arranger Intent for Program 0 or unassigned tracks)
    const label = trackName.replaceAll('_', ' ');
    const sax = namedSax(label) ?? namedSax(track.instrument?.name);
    if (sax) return sax;
    const catalog = catalogInstrument(label) ?? catalogInstrument(track.instrument?.name);
    if (catalog) return catalog;
    if (/\b(?:vibra(?:phones?)?|vibr[aá]fonos?|vibrafon[oi]?|vibes?)\b/i.test(label)) return 'vibraphone';
    const wind = woodwindProgram(label) ?? woodwindProgram(track.instrument?.name);
    if (wind !== null) return GM_PROGRAM_TO_INSTRUMENT[wind];
    if (satb && /^(?:s|a|t|b|altos?|tenors?|bass(?:es)?|bajos?)$/.test(label.trim())) return 'choir';
    if (CHOIR_NAME.test(label) && !/\b(sax(?:ophone)?|recorder|clarinet|organ|flute|pad|lead)\b/i.test(label)) return 'choir';
    // A. Double Bass / Contrabajo:
    if (/\b(?:contrabajos?|contrabass|double\s*bass|upright\s*bass|acoustic\s*bass|bajo\s*ac[uú]stico|standup\s*bass)\b/i.test(label)) {
      return 'doubleBass';
    }

    // B. Cello / Violonchelo:
    if (/\b(?:cellos?|violoncell?os?|violonchelos?|chelos?|vc)\b/i.test(label)) {
      return 'cello';
    }

    // Harmonica / Armónica:
    if (/\b(harmonica|arm[oó]nica|mouth\s*organ|blues\s*harp|french\s*harp)\b/i.test(trackName)) {
      return 'harmonica';
    }

    // Accordion / Acordeón / Bandoneón:
    if (/\b(accordion|acorde[oó]n|bandone[oó]n|concertina)\b/i.test(trackName)) {
      return 'accordion';
    }

    // Nonzero GM programs take priority over the name.
    if (HAMMOND_NAME.test(trackName.replaceAll('_', ' '))) return 'hammond';
    const normalized = trackName.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/\b(?:(?:pipe|church|cathedral)\s*organ|organo (?:de )?(?:tubos|iglesia)|orgue|hauptwerk|schwellwerk|pedalwerk)\b/.test(normalized)) {
      return 'pipeOrgan';
    }

    // C. Piano / Keyboard / Organ:
    if (/\b(piano|pno|grand\s*piano|keyboard|teclado|rhodes|wurlitzer|clavinet|clavi|organ[oó]?)\b/i.test(trackName)) {
      return 'piano';
    }

    // D. Drums / Percussion:
    if (/\b(cabasa|afuche)\b/i.test(trackName)) {
      return 'cabasa';
    }
    if (/\b(tambourine|pandereta)\b/i.test(trackName)) {
      return 'tambourine';
    }
    if (/\b(maracas?)\b/i.test(trackName)) {
      return 'maracas';
    }
    if (/\b(whistle|silbato|apito)\b/i.test(trackName)) {
      return 'whistle';
    }
    if (/\b(guiro|güiro)\b/i.test(trackName)) {
      return 'guiro';
    }
    if (/\b(triangle|triangulo)\b/i.test(trackName)) {
      return 'triangle';
    }
    if (/\b(clap|handclap|aplauso|palmas?)\b/i.test(trackName)) {
      return 'clap';
    }
    if (/\b(bongo|bongos|bong[oó]s?|conga|congas|tumbadora|tumbadoras|quinto|tumba|latin\s*perc(ussion)?)\b/i.test(trackName)) {
      return 'congas';
    }
    if (/\b(timpani|timbal\s*sinf[oó]nico|timbales\s*sinf[oó]nicos|kettle\s*drums?|pauken)\b/i.test(trackName)) {
      return 'timpani';
    }
    if (/\b(cowbell|cencerro|mambo\s*bell)\b/i.test(trackName)) {
      return 'drums';
    }
    if (/\b(timbal|timbale|timbales|pailas?|agogo)\b/i.test(trackName)) {
      return 'timbales';
    }
    if (/\b(reverse\s*cymbal|rev\s*cymbal|platillo\s*invertido|cymbal\s*reverse)\b/i.test(trackName)) {
      return 'drums';
    }
    if (/\b(drums?|drumkit|bater[ií]a|percussion|perc|caja|bombo|hi-?hat)\b/i.test(trackName) && !/steel\s*drum/i.test(trackName)) {
      return 'drums';
    }

    // E. Bass (Electric / Generic):
    if (/\b(bass|bajo|fretless)\b/i.test(trackName) && !/\b(brass|bassoon)\b/i.test(trackName)) {
      return 'bass';
    }

    // Banjo:
    if (/\b(banjo)\b/i.test(trackName)) {
      return 'banjo';
    }

    // F. Acoustic Guitar (requires explicit acoustic indicator alongside guitar, never standalone 'acoustic'):
    if (
      /\b(acoustic\s*guitar|guitarra\s*ac[uú]stica|nylon\s*guitar|steel\s*guitar|spanish\s*guitar|classical\s*guitar|ac[uú]stic[ao]\s*gtr|ac\.?\s*gtr|guitarra\s*espa[ñn]ola)\b/i.test(trackName) ||
      (/\b(guitar|guitarra|gtr)\b/i.test(trackName) && /\b(acoustic|ac[uú]stic[ao]|nylon|nailon|steel|acero|cl[aá]sic[ao]|folk|spanish|espa[ñn]ol[ao]?)\b/i.test(trackName))
    ) {
      return 'acousticGuitar';
    }

    // G. Electric Guitar:
    if (/\b(guitar|guitarra|gtr|strat|les\s*paul|telecaster|overdrive|distortion|riff)\b/i.test(trackName)) {
      return 'guitar';
    }

    // French Horn / Corno:
    if (/\b(?:french\s*horns?|horn|trompas?|cornos?|cor\s*fran[cç]ais|cor\s*d['\s]harmonie|waldhorn)\b/i.test(label)) {
      return 'frenchHorn';
    }

    // Trombone / Trombón de Varas:
    if (/\b(?:trombones?|tromb[oó]n|tbone|posaune)\b/i.test(label)) {
      return 'trombone';
    }

    // Tuba / Sousaphone:
    if (/\b(?:tubas?|sousaphone|bombardino|euphonium|sousaf[oó]n)\b/i.test(label)) {
      return 'tuba';
    }

    // I. Trumpet / Brass:
    if (isBrassSection(label)) return 'brass';
    if (/\b(?:trumpets?|trompetas?|horns|cornet)\b/i.test(label)) {
      return 'trumpet';
    }

    // Harp / Arpa:
    if (/\b(harp|arpa|celtic\s*harp|harpe)\b/i.test(trackName)) {
      return 'harp';
    }

    // J. Keep solo instruments separate from orchestral sections.
    if (STRINGS_NAME.test(label) && !/\b(synth|pad|pizzicato|tremolo)\b/i.test(label)) return 'strings';
    if (/\b(?:violas?|vla|bratsche)\b/i.test(label)) return 'viola';
    if (/\b(viol[ií]n|vln|strings?|cuerdas?|fiddle|orchestra|orquesta)\b/i.test(label)) {
      return 'violin';
    }

    // Clarinet / Clarinete:
    if (/\b(clarinet|clarinete|clarinette|klarinette)\b/i.test(trackName)) {
      return 'clarinet';
    }

    // Recorder / Flauta Dulce:
    if (/\b(recorder|flauta\s*dulce|blockfl[oö]te|fl[uû]te\s*([aà]\s*bec|douce))\b/i.test(trackName)) {
      return 'recorder';
    }

    // K. Flute / Woodwinds:
    if (/\b(flutes?|flautas?|whistle)\b/i.test(trackName)) {
      return 'flute';
    }

    // L0. Tubular Bells / Orchestral Chimes:
    if (/\b(tubular\s*bells?|campanas?\s*tubulares?|orchestral\s*chimes?|campanas?\s*de\s*concierto)\b/i.test(trackName)) {
      return 'tubularBells';
    }

    // L. Xylophone / Chromatic Mallets:
    if (/\b(xylo(phone)?|xil[oó]fono|bells?|campanas?|dulcimer|chimes?)\b/i.test(trackName)) {
      return 'xylophone';
    }

    // M. Synthesizer:
    if (/\b(synth|sintetizador|synthesizer|lead|pad|saw|square|techno|moog|sequencer)\b/i.test(trackName)) {
      return 'synth';
    }

    // 5. If program code is explicitly 0 (Acoustic Grand Piano):
    if (prog === 0) {
      return 'piano';
    }

    // 6. Tone.js Instrument Family & Name Fallback
    const instFamily = (track.instrument?.family || '').toLowerCase();
    const instName = (track.instrument?.name || '').toLowerCase();

    if (isBrassSection(instName)) return 'brass';
    if (/\b(?:violas?|vla|bratsche)\b/i.test(instName)) return 'viola';
    if (STRINGS_NAME.test(instName) && !/\b(synth|pad|pizzicato|tremolo)\b/i.test(instName)) return 'strings';
    if (CHOIR_NAME.test(instName)) return 'choir';
    if (HAMMOND_NAME.test(instName)) return 'hammond';
    if (/\b(?:church|pipe) organ\b/.test(instName)) return 'pipeOrgan';
    if (instFamily.includes('piano') || instFamily.includes('organ')) {
      return 'piano';
    }
    if (instFamily.includes('guitar')) {
      if (instName.includes('banjo')) {
        return 'banjo';
      }
      if (instName.includes('nylon') || instName.includes('steel') || (instName.includes('acoustic') && instName.includes('guitar'))) {
        return 'acousticGuitar';
      }
      return 'guitar';
    }
    if (instFamily.includes('bass')) {
      if (instName.includes('acoustic') || instName.includes('upright') || instName.includes('contrabass')) {
        return 'doubleBass';
      }
      return 'bass';
    }
    if (instFamily.includes('brass')) {
      if (instName.includes('tuba') || instName.includes('sousaphone') || instName.includes('euphonium')) return 'tuba';
      if (instName.includes('horn')) return 'frenchHorn';
      if (instName.includes('trombone')) return 'trombone';
      if (instName.includes('trumpet') || instName.includes('cornet')) return 'trumpet';
      return 'trumpet';
    }
    if (instFamily.includes('reed')) {
      if (instName.includes('clarinet')) return 'clarinet';
      return 'tenorSax';
    }
    if (instFamily.includes('string')) {
      if (instName.includes('harp')) return 'harp';
      if (instName.includes('cello')) return 'cello';
      if (instName.includes('contrabass') || instName.includes('double bass')) return 'doubleBass';
      return 'violin';
    }
    if (instFamily.includes('flute')) {
      if (instName.includes('recorder')) return 'recorder';
      return 'flute';
    }
    if (instFamily.includes('pipe') || instFamily.includes('woodwind')) {
      if (instName.includes('recorder')) return 'recorder';
      return 'flute';
    }
    if (instFamily.includes('synth')) {
      return 'synth';
    }
    if (instFamily.includes('chromatic') || instFamily.includes('mallet')) {
      if (instName.includes('vibraphone')) return 'vibraphone';
      if (instName.includes('tubular') || instName.includes('chime')) return 'tubularBells';
      return 'xylophone';
    }
    if (instFamily.includes('percuss') || instFamily.includes('drum')) {
      return 'drums';
    }

    // 7. Default Fallback: General MIDI specification defaults unassigned tracks to Program 0 (Acoustic Grand Piano)
    return 'piano';
  }

  getActiveInstruments() {
    return this._activeInstruments.slice();
  }

  hasCowbell() {
    return this._activeInstruments.includes('cowbell');
  }

  /**
   * Route each event and merge activity windows for each 3D model. Sustained
   * notes remain visible until their Note Off, while short rests of up to the
   * MIDIs2Jam2 seven-second threshold do not make the model flicker.
   */
  _routeTracks(trackInfos, events, pianoLayout) {
    const byIndex = assignTrackInstances(trackInfos, pianoLayout);
    const notesByInstance = new Map();
    const controllers = [];
    const organChannels = new Map(trackInfos.filter(t => ORGANS.has(t.instrument)).map(t => [t.channel, t.instrument]));

    events.forEach(event => {
      const track = byIndex.get(event.trackIndex);
      // Controller-only tracks keep their source channel.
      if (track) {
        event.instrument = track.instrument;
        const handheld = track.instrument === 'drums' && handPercussionModel(track.programNumber, event.midi);
        event.instanceId = handheld || track.instanceId;
        event.instanceIndex = track.instanceIndex;
        event.mixerId = track.mixerId;
        event.programNumber = track.programNumber;
        event.channel = track.channel;
      }
      // Expression can live in a separate track containing only controllers.
      if (!track && event.type === 'cc') event.instanceId = organChannels.get(event.channel);
      if (event.type === 'cc' || event.type === 'pitchBend') controllers.push(event);
      if (event.type !== 'on') return;
      const instanceId = event.instanceId || event.instrument;
      if (!instanceId) return;
      if (!notesByInstance.has(instanceId)) notesByInstance.set(instanceId, []);
      notesByInstance.get(instanceId).push({
        start: event.time,
        end: event.time + Math.max(0, event.duration || 0)
      });
      const extra = event.instrument === 'drums' && percussionAccessory(event.midi);
      if (extra) {
        if (!notesByInstance.has(extra)) notesByInstance.set(extra, []);
        notesByInstance.get(extra).push({ start: event.time, end: event.time + Math.max(0, event.duration || 0.1) });
      }
    });

    // Track assignments and extra percussion only change when rebuilding a song.
    const active = new Set(trackInfos.map(track => track.instanceId).filter(id => notesByInstance.has(id)));
    for (const id of ['cabasa', 'congas', 'timbales', 'cowbell', 'tambourine', 'jingleBells',
      'maracas', 'whistle', 'guiro', 'triangle', 'clap']) {
      if (notesByInstance.has(id)) active.add(id);
    }
    const instrumentVisibilityWindows = new Map();
    notesByInstance.forEach((notes, instanceId) => {
      notes.sort((a, b) => a.start - b.start || a.end - b.end);
      const windows = [];

      notes.forEach(note => {
        const previous = windows[windows.length - 1];
        const windowStart = Math.max(0, note.start - INSTRUMENT_SHOW_BEFORE_SECONDS);
        const windowEnd = note.end + INSTRUMENT_SHOW_AFTER_SECONDS;

        if (previous && note.start - previous.lastActivityEnd <= INSTRUMENT_SHOW_BETWEEN_SECONDS) {
          previous.end = Math.max(previous.end, windowEnd);
          previous.lastActivityEnd = Math.max(previous.lastActivityEnd, note.end);
        } else {
          windows.push({
            start: windowStart,
            end: windowEnd,
            lastActivityEnd: note.end
          });
        }
      });

      instrumentVisibilityWindows.set(
        instanceId,
        windows.map(({ start, end }) => ({ start, end }))
      );
    });

    return { _activeInstruments: Array.from(active), _controllerEvents: controllers, instrumentVisibilityWindows };
  }

  _applyRouting(routing) {
    Object.assign(this, routing);
    this.lastVisibleInstrumentSignature = null;
    for (const track of this.trackInfos) {
      if (soloFamily(track.instrument)) this.instrumentActivity[track.instanceId] = 0;
    }
  }

  _rebuildTrackRouting() {
    this._applyRouting(this._routeTracks(this.trackInfos, this.events, this.pianoLayout));
  }

  getVisibleInstruments(time = this.currentTime) {
    if (this.alwaysShowInstruments) return this.getActiveInstruments();

    return this._activeInstruments.filter(instanceId => {
      const windows = this.instrumentVisibilityWindows.get(instanceId) || [];
      return windows.some(window => time >= window.start && time <= window.end);
    });
  }

  setAlwaysShowInstruments(alwaysShow) {
    this.alwaysShowInstruments = Boolean(alwaysShow);
    this._emitVisibleInstruments(this.currentTime, true);
  }

  _emitVisibleInstruments(time = this.currentTime, force = false) {
    if (!force && this.alwaysShowInstruments && this.lastVisibleInstrumentSignature !== null) return;
    const visible = this.getVisibleInstruments(time);
    const signature = visible.join('|');
    if (!force && signature === this.lastVisibleInstrumentSignature) return;

    this.lastVisibleInstrumentSignature = signature;
    if (this.onVisibleInstrumentsChanged) {
      this.onVisibleInstrumentsChanged(visible);
    }
  }

  setPianoLayout(layout) {
    if (!PIANO_LAYOUTS.has(layout) || layout === this.pianoLayout) return;
    // Transfer held keys to their new models without replaying any audio.
    const time = this.visualProcessedTime;
    const held = this.isPlaying ? this.events.filter(event =>
      event.type === 'on' && event.instrument === 'piano' &&
      event.time <= time && event.time + event.duration > time
    ) : [];
    for (const note of held) {
      this.onNoteOff?.('piano', note.midi, note.name, true, note.instanceId, note.instanceIndex);
    }
    this.pianoLayout = layout;
    this._rebuildTrackRouting();
    this._notifyTrackUpdate();
    for (const note of held) {
      this.onNoteOn?.('piano', note.midi, note.name, note.velocity, note.duration,
        note.instanceId, note.instanceIndex, note.time, note.trackIndex);
    }
  }

  _notifyTrackUpdate() {
    this.onActiveInstrumentsChanged?.(this.getActiveInstruments());
    this.onTrackUpdate?.(this.trackInfos);
    this.saveSongPreset();
  }

  async setTrackInstrument(trackIndex, newInstrument) {
    if (newInstrument === 'sax') newInstrument = 'tenorSax';
    const selection = newInstrument;
    const variant = Object.hasOwn(STRING_VARIANTS, selection) ? selection : undefined;
    if (variant) newInstrument = STRING_VARIANTS[variant].family;
    if (!VALID_3D_INSTRUMENTS.has(newInstrument)) return;
    const trackInfo = this.trackInfos.find(t => t.index === trackIndex);
    if (trackInfo) {
      // Keep playing the old part until its replacement is ready. Independent
      // selections on other tracks may finish in any order.
      const request = {};
      this._trackRequests.set(trackIndex, request);
      const needed = new Set();
      if (newInstrument === 'drums') {
        for (const event of this.events) {
          if (event.trackIndex !== trackIndex || event.type !== 'on') continue;
          needed.add(handPercussionModel(DEFAULT_GM_PROGRAMS.drums, event.midi) || 'drums');
          const extra = percussionAccessory(event.midi);
          if (extra) needed.add(extra);
        }
      } else {
        needed.add(newInstrument);
      }
      const current = () => this._trackRequests.get(trackIndex) === request && this.trackInfos.includes(trackInfo);
      try {
        const pending = this.onPrepareInstruments?.(needed);
        if (pending) await pending;
      } catch (error) {
        if (current()) {
          this._trackRequests.delete(trackIndex);
          this.onModelLoadError?.(error);
          this.onTrackUpdate?.(this.trackInfos);
        }
        return false;
      }
      if (!current()) return false;
      this._trackRequests.delete(trackIndex);
      const oldChannel = trackInfo.channel;
      this.trackInstrumentOverrides ??= {};
      this.trackInstrumentOverrides[trackIndex] = selection;
      trackInfo.variant = variant;
      trackInfo.instrument = newInstrument;
      if (DEFAULT_GM_PROGRAMS[newInstrument] !== undefined) {
        trackInfo.programNumber = STRING_VARIANTS[variant]?.program ?? DEFAULT_GM_PROGRAMS[newInstrument];
        trackInfo.channel = newInstrument === 'drums' ? 9 : (trackInfo.channel === 9 ? 0 : trackInfo.channel);
      }

      this._rebuildTrackRouting();

      // Refill pending notes with the new instrument. Only a channel move
      // needs a stop, because its old notes would never receive Note Off.
      const moved = this.isPlaying && oldChannel !== trackInfo.channel;
      if (moved) this.pause();
      else if (this.isPlaying && this._audioClock) {
        this.soundEngine.cancelScheduledMidi();
        this.audioProcessedTime = Math.min(this.audioProcessedTime, this._getPlaybackTime());
      }
      if (this.soundEngine && typeof this.soundEngine.prepareTrackInstruments === 'function') {
        this.soundEngine.prepareTrackInstruments(this.trackInfos);
      }
      if (this.isPlaying && this._audioClock) this._pumpAudio();

      // A pending note-off can now target a different model.
      if (this.isPlaying) this._releaseAllVisuals();
      this._notifyTrackUpdate();
      if (this.isPlaying) this._restoreSustainedParts(this.visualProcessedTime, false);
      if (moved) this.play();
      return true;
    }
  }

  saveSongPreset() {
    const saved = writeSongPreset(this.presetFileName, {
      pianoLayout: this.pianoLayout,
      instruments: this.trackInstrumentOverrides || {},
      mixer: {
        volumes: this.soundEngine.volumes,
        muted: this.soundEngine.muted,
        solo: this.soundEngine.solo
      }
    });
    if (!saved) this.onPresetStorageError?.();
    return saved;
  }

  async resetSongPreset() {
    if (!this.midiData) return;
    const wasPlaying = this.isPlaying;
    const time = this.currentTime;
    this.pause();
    this.soundEngine.stopAll();
    if (!await this._processTracks(this.midiData, { reset: true })) return;
    const removed = deleteSongPreset(this.presetFileName);
    this.seek(time);
    this.onTrackUpdate?.(this.trackInfos);
    if (!removed) this.onPresetStorageError?.();
    if (wasPlaying) await this.play();
  }

  async play(signal) {
    if (this.isPlaying || this.events.length === 0 || signal?.aborted) return;
    const request = ++this._playRequest;

    if (!this.soundEngine.initialized) {
      await this.soundEngine.init();
      if (request !== this._playRequest || signal?.aborted) return;
    }

    // Wait for the actual GM programs used by this song. Playing immediately
    // used to fall back to simple oscillators while soundfonts loaded, so the
    // opening of a song could have a noticeably different quality.
    if (typeof this.soundEngine.prepareTrackInstruments === 'function') {
      await this.soundEngine.prepareTrackInstruments(this.trackInfos);
    }
    if (request !== this._playRequest || signal?.aborted) return;

    if (this.currentTime >= this.duration) {
      this.currentTime = 0;
    }

    // A pause also cancels queued CC/program changes. Restore the state at
    // the actual playhead, never the end of the lookahead window.
    this._syncMidiControllersAt(this.currentTime, false);

    this.isPlaying = true;
    this.isPaused = false;
    this._anchorPlayback(this.currentTime);
    this.audioProcessedTime = this.currentTime - 0.000001;
    this.visualProcessedTime = this.currentTime - 0.000001;

    if (this.onStateChange) this.onStateChange(true, false);

    this._emitVisibleInstruments(this.currentTime, true);
    // Restore sustained organ, string and choir voices across a pause
    // or seek, leaving notes at the boundary to the normal scheduler.
    if (this.currentTime > 0) this._restoreSustainedParts(this.currentTime, true);

    this._startLoop();
  }

  pause() {
    this._playRequest++;
    if (!this.isPlaying) return;
    this.currentTime = this._getPlaybackTime();
    this.isPlaying = false;
    this.isPaused = true;
    this._cancelLoop();
    this.soundEngine.stopAll();
    this._releaseAllVisuals();

    this._emitVisibleInstruments(this.currentTime, true);

    if (this.onStateChange) this.onStateChange(false, true);
  }

  stop() {
    this._playRequest++;
    this.isPlaying = false;
    this.isPaused = false;
    this.currentTime = 0;
    this._cancelLoop();
    this.soundEngine.stopAll();
    if (typeof this.soundEngine.resetMidiChannelState === 'function') {
      this.soundEngine.resetMidiChannelState();
    }
    this._releaseAllVisuals();

    this._emitVisibleInstruments(0, true);
    this._updateKaraoke(0);

    if (this.onProgress) this.onProgress(0, this.duration, 0);
    if (this.onStateChange) this.onStateChange(false, false);
  }

  seek(targetTime) {
    const clampedTime = Math.max(0, Math.min(this.duration, targetTime));
    const wasPlaying = this.isPlaying;

    if (wasPlaying) {
      this.pause();
    } else {
      this.soundEngine.stopAll();
      this._releaseAllVisuals();
    }

    this.currentTime = clampedTime;
    if (!wasPlaying) this._syncMidiControllersAt(clampedTime);
    this._emitVisibleInstruments(clampedTime, true);
    this._updateKaraoke(clampedTime);

    const percent = this.duration > 0 ? (this.currentTime / this.duration) * 100 : 0;
    if (this.onProgress) this.onProgress(this.currentTime, this.duration, percent);

    if (wasPlaying) {
      this.play();
    }
  }

  setPlaybackRate(rate) {
    const songTime = this._getPlaybackTime();
    this.playbackRate = Math.max(0.25, Math.min(3.0, rate));
    if (!this.isPlaying) return;
    if (this._audioClock) this.soundEngine.cancelScheduledMidi();
    this.audioProcessedTime = Math.min(songTime, this.audioProcessedTime);
    this._anchorPlayback(songTime);
    this._pumpAudio();
  }

  setLooping(isLooping) {
    this.isLooping = isLooping;
  }

  _startLoop() {
    this._cancelLoop();
    this._startAudioTimer();
    if (!this.isPlaying) return;

    const loop = (now) => {
      if (!this.isPlaying) return;

      const previousVisualTime = this.visualProcessedTime;
      const nextTime = this._getPlaybackTime(now);
      const visualDelta = nextTime - previousVisualTime;
      this.lastFrameTime = now;
      this.currentTime = nextTime;
      this.visualProcessedTime = nextTime;

      // Visual callbacks stay on animation frames. If the browser suspended
      // rendering, discard stale animations instead of replaying them at once.
      if (visualDelta >= 0 && visualDelta <= MAX_VISUAL_CATCH_UP_SECONDS) {
        this._processEventsWindow(previousVisualTime, this.currentTime, {
          audio: false,
          visual: true
        });
      } else if (visualDelta > MAX_VISUAL_CATCH_UP_SECONDS) {
        this._releaseAllVisuals();
        this._restoreSustainedParts(this.currentTime, false);
      }
      this._emitVisibleInstruments(this.currentTime);

      // Smooth decay of instrument activity meters for VU meters and Director Camera
      for (const inst in this.instrumentActivity) {
        this.instrumentActivity[inst] *= 0.91;
        if (this.instrumentActivity[inst] < 0.01) this.instrumentActivity[inst] = 0;
      }
      if (this.onActivityUpdate) {
        this.onActivityUpdate(this.instrumentActivity);
      }

      this._updateKaraoke(this.currentTime);

      const percent = this.duration > 0 ? (this.currentTime / this.duration) * 100 : 0;
      if (this.onProgress) {
        this.onProgress(this.currentTime, this.duration, percent);
      }

      // Check for song completion
      if (this.currentTime >= this.duration) {
        if (this.isLooping) {
          this.seek(0);
          return;
        } else {
          this.stop();
          return;
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(loop);
  }

  _cancelLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.audioTimerId !== null) {
      clearInterval(this.audioTimerId);
      this.audioTimerId = null;
    }
  }

  _anchorPlayback(songTime) {
    this._audioClock = this.soundEngine.getMidiClock?.() ?? null;
    this.playbackAnchorTime = this._audioClock?.currentTime ?? performance.now() / 1000;
    this.playbackAnchorSongTime = songTime;
  }

  _getPlaybackTime(now = performance.now()) {
    if (!this.isPlaying) return this.currentTime;
    const elapsed = Math.max(0, (this._audioClock?.currentTime ?? now / 1000) - this.playbackAnchorTime);
    return Math.min(this.duration, this.playbackAnchorSongTime + elapsed * this.playbackRate);
  }

  _startAudioTimer() {
    this._pumpAudio();
    if (this.isPlaying) {
      this.audioTimerId = setInterval(() => this._pumpAudio(), AUDIO_TIMER_INTERVAL_MS);
    }
  }

  _pumpAudio() {
    if (!this.isPlaying) return;
    const songTime = this._getPlaybackTime();
    this.currentTime = songTime;
    if ((this.soundEngine.getMidiClock?.() ?? null) !== this._audioClock) {
      // The output was switched between Web MIDI and the internal synth.
      this._anchorPlayback(songTime);
      this.audioProcessedTime = songTime;
      this._syncMidiControllersAt(songTime);
    }
    if (songTime - this.audioProcessedTime > MAX_AUDIO_CATCH_UP_SECONDS * this.playbackRate) {
      // Don't play a burst of stale notes after a long browser suspension.
      this.soundEngine.stopAll();
      this._syncMidiControllersAt(songTime);
      this.audioProcessedTime = songTime;
    }
    // Only the worklet accepts timestamps and can cancel future notes. Keep
    // hardware MIDI and fallback instruments on their immediate path.
    const end = this._audioClock
      ? Math.min(this.duration, songTime + AUDIO_LOOKAHEAD_SECONDS * this.playbackRate)
      : songTime;
    if (end > this.audioProcessedTime) {
      this._processEventsWindow(this.audioProcessedTime, end, {
        audio: true, visual: false, scheduled: Boolean(this._audioClock)
      });
      this.audioProcessedTime = end;
    }
    if (songTime >= this.duration) {
      if (this.isLooping) this.seek(0);
      else this.stop();
    }
  }

  _restoreSustainedParts(time, resumeAudio) {
    const active = new Set(this._activeInstruments.filter(id => SUSTAINED.has(id) || soloFamily(id)));
    if (!active.size) return;
    const expression = new Map([...active].filter(id => ORGANS.has(id)).map(id => [id, 1]));
    for (const event of this.events) {
      if (event.time > time || (resumeAudio && event.time >= time - 0.000001)) break;
      if (!active.has(event.instanceId)) continue;
      if (event.type === 'cc' && event.controller === 11 && expression.has(event.instanceId)) expression.set(event.instanceId, event.value);
      if (event.type !== 'on' || event.time + event.duration <= time) continue;
      if (resumeAudio) {
        this.soundEngine.triggerNoteOn(event.instanceId, this._audioClock ? event.midi : event.name, event.velocity, undefined,
          event.programNumber, event.channel, event.mixerId);
      }
      this.onNoteOn?.(event.instanceId, event.midi, event.name, event.velocity, event.duration,
        event.instanceId, event.instanceIndex, event.time, event.trackIndex);
    }
    if (!resumeAudio) {
      for (const [id, value] of expression) this.onControlChange?.(null, 11, value, id);
    }
  }

  _processEventsWindow(startTime, endTime, { audio = true, visual = true, scheduled = false } = {}) {
    // Find the first event in (startTime, endTime], including ties only once.
    let first = 0;
    let last = this.events.length;
    while (first < last) {
      const mid = (first + last) >>> 1;
      if (this.events[mid].time <= startTime) first = mid + 1;
      else last = mid;
    }
    for (let i = first; i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.time > endTime) break;
      // A hand percussion hit must not also lift or strike a snare stick.
      const visualInstrument = ev.instrument === 'drums' ? (ev.instanceId || 'drums') : ev.instrument;
      const when = scheduled
        ? this.playbackAnchorTime + (ev.time - this.playbackAnchorSongTime) / this.playbackRate
        : undefined;

      if (ev.type === 'cc') {
        if (audio) this.soundEngine.applyMidiControlChange(ev.channel, ev.controller, ev.value, when);
        if (visual && this.onControlChange) {
          this.onControlChange(ev.channel, ev.controller, ev.value, ev.instanceId);
        }
      } else if (ev.type === 'pitchBend') {
        if (audio) this.soundEngine.applyMidiPitchBend(ev.channel, ev.value, when);
      } else if (ev.type === 'prepare') {
        // A preparatory drumstick motion is deliberately visual-only.
        if (visualInstrument !== ev.instrument) continue;
        if (visual && this.onNotePrepare) {
          this.onNotePrepare(
            ev.instrument,
            ev.midi,
            ev.name,
            ev.velocity,
            ev.duration,
            ev.instanceId,
            ev.instanceIndex,
            ev.noteTime ?? ev.time,
            ev.trackIndex
          );
          if (ev.instrument === 'drums' && ev.midi >= 60 && ev.midi <= 64) {
            this.onNotePrepare(
              'congas',
              ev.midi,
              ev.name || 'Congas',
              ev.velocity,
              ev.duration,
              'congas',
              0,
              ev.noteTime ?? ev.time,
              ev.trackIndex
            );
          }
        }
      } else if (ev.type === 'on') {
        // Register real-time activity for MIDIJam Director and HUD VU meters
        const activityId = soloFamily(visualInstrument) ? ev.instanceId : visualInstrument;
        if (visual && this.instrumentActivity[activityId] !== undefined) {
          this.instrumentActivity[activityId] = Math.max(this.instrumentActivity[activityId], ev.velocity);
        }

        // Trigger Audio with exact General MIDI Program and Channel routing
        const noteParam = scheduled || ev.instrument === 'drums' ? ev.midi : ev.name;
        if (audio) {
          this.soundEngine.triggerNoteOn(
            ev.instrument,
            noteParam,
            ev.velocity,
            when,
            ev.programNumber,
            ev.channel,
            ev.mixerId ?? ev.instanceId
          );
        }
        // Trigger 3D Visuals
        if (visual && this.onNoteOn) {
          const visualPitch = (ev.instrument === 'drums' && (ev.programNumber === 119 || ev.midi === 119))
            ? 'reverseCymbal'
            : ev.midi;
          this.onNoteOn(
            visualInstrument,
            visualPitch,
            ev.name,
            ev.velocity,
            ev.duration,
            ev.instanceId,
            ev.instanceIndex,
            ev.time,
            ev.trackIndex
          );
          if (ev.instrument === 'drums' && ev.midi === 69) {
            if (this.instrumentActivity['cabasa'] !== undefined) {
              this.instrumentActivity['cabasa'] = Math.max(this.instrumentActivity['cabasa'], ev.velocity);
            }
            this.onNoteOn('cabasa', 69, 'Cabasa', ev.velocity, ev.duration, 'cabasa', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && ev.midi >= 60 && ev.midi <= 64) {
            if (this.instrumentActivity['congas'] !== undefined) {
              this.instrumentActivity['congas'] = Math.max(this.instrumentActivity['congas'], ev.velocity);
            }
            this.onNoteOn('congas', ev.midi, ev.name || 'Congas', ev.velocity, ev.duration, 'congas', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && (ev.midi >= 65 && ev.midi <= 68)) {
            if (this.instrumentActivity['timbales'] !== undefined) {
              this.instrumentActivity['timbales'] = Math.max(this.instrumentActivity['timbales'], ev.velocity);
            }
            this.onNoteOn('timbales', ev.midi, ev.name || 'Timbales', ev.velocity, ev.duration, 'timbales', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && ev.midi === 70) {
            if (this.instrumentActivity['maracas'] !== undefined) {
              this.instrumentActivity['maracas'] = Math.max(this.instrumentActivity['maracas'], ev.velocity);
            }
            this.onNoteOn('maracas', 70, 'Maracas', ev.velocity, ev.duration, 'maracas', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && (ev.midi === 71 || ev.midi === 72)) {
            if (this.instrumentActivity['whistle'] !== undefined) {
              this.instrumentActivity['whistle'] = Math.max(this.instrumentActivity['whistle'], ev.velocity);
            }
            this.onNoteOn('whistle', ev.midi, 'Whistle', ev.velocity, ev.duration, 'whistle', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && (ev.midi === 73 || ev.midi === 74)) {
            if (this.instrumentActivity['guiro'] !== undefined) {
              this.instrumentActivity['guiro'] = Math.max(this.instrumentActivity['guiro'], ev.velocity);
            }
            this.onNoteOn('guiro', ev.midi, 'Guiro', ev.velocity, ev.duration, 'guiro', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && (ev.midi === 80 || ev.midi === 81)) {
            if (this.instrumentActivity['triangle'] !== undefined) {
              this.instrumentActivity['triangle'] = Math.max(this.instrumentActivity['triangle'], ev.velocity);
            }
            this.onNoteOn('triangle', ev.midi, 'Triangle', ev.velocity, ev.duration, 'triangle', 0, ev.time, ev.trackIndex);
          }
          if (ev.instrument === 'drums' && ev.midi === 39) {
            if (this.instrumentActivity['clap'] !== undefined) {
              this.instrumentActivity['clap'] = Math.max(this.instrumentActivity['clap'], ev.velocity);
            }
            this.onNoteOn('clap', 39, 'Clap', ev.velocity, ev.duration, 'clap', 0, ev.time, ev.trackIndex);
          }
        }
      } else if (ev.type === 'off') {
        // Release Audio
        const noteParamOff = scheduled || ev.instrument === 'drums' ? ev.midi : ev.name;
        if (audio) {
          this.soundEngine.triggerNoteOff(
            ev.instrument,
            noteParamOff,
            when,
            ev.programNumber,
            ev.channel,
            ev.mixerId ?? ev.instanceId
          );
        }
        // Release 3D Visuals
        if (visual && this.onNoteOff) {
          const visualPitchOff = (ev.instrument === 'drums' && (ev.programNumber === 119 || ev.midi === 119))
            ? 'reverseCymbal'
            : ev.midi;
          this.onNoteOff(visualInstrument, visualPitchOff, ev.name, false, ev.instanceId, ev.instanceIndex, ev.trackIndex);
          if (ev.instrument === 'drums' && ev.midi === 69) {
            this.onNoteOff('cabasa', 69, 'Cabasa', false, 'cabasa', 0);
          }
          if (ev.instrument === 'drums' && ev.midi >= 60 && ev.midi <= 64) {
            this.onNoteOff('congas', ev.midi, ev.name || 'Congas', false, 'congas', 0);
          }
          if (ev.instrument === 'drums' && (ev.midi >= 65 && ev.midi <= 68)) {
            this.onNoteOff('timbales', ev.midi, ev.name || 'Timbales', false, 'timbales', 0);
          }
          if (ev.instrument === 'drums' && ev.midi === 70) {
            this.onNoteOff('maracas', 70, 'Maracas', false, 'maracas', 0);
          }
          if (ev.instrument === 'drums' && (ev.midi === 71 || ev.midi === 72)) {
            this.onNoteOff('whistle', ev.midi, 'Whistle', false, 'whistle', 0);
          }
          if (ev.instrument === 'drums' && (ev.midi === 73 || ev.midi === 74)) {
            this.onNoteOff('guiro', ev.midi, 'Guiro', false, 'guiro', 0);
          }
          if (ev.instrument === 'drums' && (ev.midi === 80 || ev.midi === 81)) {
            this.onNoteOff('triangle', ev.midi, 'Triangle', false, 'triangle', 0);
          }
          if (ev.instrument === 'drums' && ev.midi === 39) {
            this.onNoteOff('clap', 39, 'Clap', false, 'clap', 0);
          }
        }
      }
    }
  }

  /**
   * Reconstructs the stateful MIDI controllers when starting from the middle
   * of a song. Without this, seeking past a CC 7/11 event made the next notes
   * ignore the mix embedded in the MIDI file.
   */
  _syncMidiControllersAt(time, includeBoundary = true) {
    if (!this.soundEngine || typeof this.soundEngine.resetMidiChannelState !== 'function') return;

    this.soundEngine.resetMidiChannelState();

    // Re-prime the GM program assignments for each track so channels are immediately on the correct preset
    this.trackInfos.forEach(t => {
      if (t.channel !== undefined && t.programNumber !== undefined && t.programNumber >= 0) {
        if (this.soundEngine.gmSynthReady && this.soundEngine.gmSynth) {
          try {
            this.soundEngine.gmSynth.programChange(t.channel & 0x0F, t.programNumber & 0x7F);
            this.soundEngine.currentPrograms[t.channel & 0x0F] = t.programNumber;
          } catch (e) {}
        }
      }
    });

    // Replaying thousands of intermediate pitch bends on resume can stall
    // the audio thread. Retain the last absolute value at its original place
    // relative to other commands (including Reset All Controllers).
    const pending = new Map();
    for (const event of this._controllerEvents) {
      if (event.time > time || (!includeBoundary && event.time === time)) break;
      const key = event.type === 'pitchBend' ? event.channel * 129 + 128
        : ABSOLUTE_CONTROLLERS.has(event.controller) ? event.channel * 129 + event.controller
        : event;
      pending.delete(key);
      pending.set(key, event);
    }
    for (const event of pending.values()) {
      if (event.type === 'cc') {
        this.soundEngine.applyMidiControlChange(event.channel, event.controller, event.value);
        if (ORGANS.has(event.instanceId) && event.controller === 11) {
          this.onControlChange?.(event.channel, event.controller, event.value, event.instanceId);
        }
      } else if (event.type === 'pitchBend') {
        this.soundEngine.applyMidiPitchBend(event.channel, event.value);
      }
    }
  }

  _releaseAllVisuals() {
    for (const id in this.instrumentActivity) this.instrumentActivity[id] = 0;
    this.onActivityUpdate?.(this.instrumentActivity);
    this.onResetVisuals?.();
  }

  _updateKaraoke(time = this.currentTime) {
    if (this.karaokeData?.hasLyrics) {
      this.karaokeFrame = KaraokeParser.getFrame(this.karaokeData.lines, time);
      this.onKaraokeUpdate?.(this.karaokeFrame);
    }
  }

  clearKaraoke() {
    this.karaokeFrame = null;
    this.karaokeData = { hasLyrics: false, lines: [], fullText: '', isKaraoke: false };
    if (this.onKaraokeLoaded) {
      this.onKaraokeLoaded(this.karaokeData);
    }
    if (this.onKaraokeUpdate) {
      this.onKaraokeUpdate(KaraokeParser.getFrame([], 0));
    }
  }
}
