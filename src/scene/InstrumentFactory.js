import { soloFamily } from '../audio/SoloParts.js';

// Each literal import is a Vite split point. Resolve the constructor before
// committing a song so layout, camera bounds and note dispatch stay synchronous.
function variants(load, name, constructors) {
  let Type;
  let pending;
  function prepare() {
    if (Type) return;
    pending ??= load().then(module => {
      Type = module[name];
      if (!Type) throw new Error('Missing 3D model ' + name);
    }).finally(() => { pending = null; });
    return pending;
  }
  return Object.fromEntries(Object.entries(constructors).map(([id, create]) => {
    const factory = scene => create(Type, scene);
    factory.prepare = prepare;
    return [id, factory];
  }));
}

function model(load, name, ...args) {
  return variants(load, name, { base: (Type, scene) => new Type(scene, ...args) }).base;
}

function saxophone(load, name, id) {
  return variants(load, name, {
    [id]: (Type, scene) => new Type(scene),
    [id + '_2']: (Type, scene) => new Type(scene, 'nickel'),
  });
}

function keyboard(Type, scene, tier, synth = false) {
  const instrument = new Type(scene, { tier, hasStand: tier === 1 });
  if (tier > 1) instrument.group.visible = false;
  if (synth) instrument.group.rotation.y = Math.PI * 0.14;
  return instrument;
}

export const instrumentFactories = {
  marimba: model(() => import('./Marimba3D.js'), 'Marimba3D', 'marimba'),
  glockenspiel: model(() => import('./Glockenspiel3D.js'), 'Glockenspiel3D', 'glockenspiel'),
  steelDrums: model(() => import('./SteelDrums3D.js'), 'SteelDrums3D', 'steelDrums'),
  kalimba: model(() => import('./Kalimba3D.js'), 'Kalimba3D', 'kalimba'),
  musicBox: model(() => import('./MusicBox3D.js'), 'MusicBox3D', 'musicBox'),
  harpsichord: model(() => import('./Harpsichord3D.js'), 'Harpsichord3D', 'harpsichord'),
  celesta: model(() => import('./Celesta3D.js'), 'Celesta3D', 'celesta'),
  sitar: model(() => import('./Sitar3D.js'), 'Sitar3D', 'sitar'),
  shamisen: model(() => import('./Shamisen3D.js'), 'Shamisen3D', 'shamisen'),
  koto: model(() => import('./Koto3D.js'), 'Koto3D', 'koto'),
  ocarina: model(() => import('./Ocarina3D.js'), 'Ocarina3D', 'ocarina'),
  shakuhachi: model(() => import('./Shakuhachi3D.js'), 'Shakuhachi3D', 'shakuhachi'),
  bagpipe: model(() => import('./Bagpipe3D.js'), 'Bagpipe3D', 'bagpipe'),
  choir: model(() => import('./Choir3D.js'), 'Choir3D'),
  strings: model(() => import('./StringSection3D.js'), 'StringSection3D'),
  brass: model(() => import('./BrassSection3D.js'), 'BrassSection3D'),
  oboe: model(() => import('./Oboe3D.js'), 'Oboe3D'),
  englishHorn: model(() => import('./EnglishHorn3D.js'), 'EnglishHorn3D'),
  bassoon: model(() => import('./Bassoon3D.js'), 'Bassoon3D'),
  piccolo: model(() => import('./Piccolo3D.js'), 'Piccolo3D'),
  panFlute: model(() => import('./PanFlute3D.js'), 'PanFlute3D'),
  hammond: model(() => import('./Hammond3D.js'), 'Hammond3D'),
  pipeOrgan: model(() => import('./PipeOrgan3D.js'), 'PipeOrgan3D'),
  ...variants(() => import('./Piano3D.js'), 'Piano3D', {
    piano: (Piano3D, scene) => keyboard(Piano3D, scene, 1),
    piano_2: (Piano3D, scene) => keyboard(Piano3D, scene, 2),
    piano_3: (Piano3D, scene) => keyboard(Piano3D, scene, 3),
    piano_4: (Piano3D, scene) => keyboard(Piano3D, scene, 4),
  }),
  drums: model(() => import('./DrumKit3D.js'), 'DrumKit3D'),
  ...variants(() => import('./Guitar3D.js'), 'Guitar3D', {
    guitar: (Guitar3D, scene) => new Guitar3D(scene),
    guitar_2: (Guitar3D, scene) => new Guitar3D(scene, { index: 2 }),
    guitar_3: (Guitar3D, scene) => new Guitar3D(scene, { index: 3 }),
    guitar_4: (Guitar3D, scene) => new Guitar3D(scene, { index: 4 }),
  }),
  ...variants(() => import('./AcousticGuitar3D.js'), 'AcousticGuitar3D', {
    acousticGuitar: (AcousticGuitar3D, scene) => new AcousticGuitar3D(scene),
    acousticGuitar_2: (AcousticGuitar3D, scene) => new AcousticGuitar3D(scene, { index: 2 }),
    acousticGuitar_3: (AcousticGuitar3D, scene) => new AcousticGuitar3D(scene, { index: 3 }),
    acousticGuitar_4: (AcousticGuitar3D, scene) => new AcousticGuitar3D(scene, { index: 4 }),
  }),
  ...variants(() => import('./Bass3D.js'), 'Bass3D', {
    bass: (Bass3D, scene) => new Bass3D(scene),
    bass_2: (Bass3D, scene) => new Bass3D(scene, { index: 2 }),
  }),
  ...variants(() => import('./DoubleBass3D.js'), 'DoubleBass3D', {
    doubleBass: (DoubleBass3D, scene) => new DoubleBass3D(scene),
    doubleBass_2: (DoubleBass3D, scene) => new DoubleBass3D(scene, true),
  }),
  ...variants(() => import('./Trumpet3D.js'), 'Trumpet3D', {
    trumpet: (Trumpet3D, scene) => new Trumpet3D(scene),
    trumpet_2: (Trumpet3D, scene) => new Trumpet3D(scene, 'nickel'),
  }),
  frenchHorn: model(() => import('./FrenchHorn3D.js'), 'FrenchHorn3D'),
  ...saxophone(() => import('./SopranoSax3D.js'), 'SopranoSax3D', 'sopranoSax'),
  ...saxophone(() => import('./AltoSax3D.js'), 'AltoSax3D', 'altoSax'),
  ...saxophone(() => import('./TenorSax3D.js'), 'TenorSax3D', 'tenorSax'),
  ...saxophone(() => import('./BaritoneSax3D.js'), 'BaritoneSax3D', 'baritoneSax'),
  clarinet: model(() => import('./Clarinet3D.js'), 'Clarinet3D'),
  ...variants(() => import('./Violin3D.js'), 'Violin3D', {
    violin: (Violin3D, scene) => new Violin3D(scene),
    violin_2: (Violin3D, scene) => new Violin3D(scene, true),
  }),
  viola: model(() => import('./Viola3D.js'), 'Viola3D'),
  ...variants(() => import('./Cello3D.js'), 'Cello3D', {
    cello: (Cello3D, scene) => new Cello3D(scene),
    cello_2: (Cello3D, scene) => new Cello3D(scene, true),
  }),
  ...variants(() => import('./Flute3D.js'), 'Flute3D', {
    flute: (Flute3D, scene) => new Flute3D(scene),
    flute_2: (Flute3D, scene) => new Flute3D(scene, 0xe8b898),
  }),
  vibraphone: model(() => import('./Vibraphone3D.js'), 'Vibraphone3D'),
  ...variants(() => import('./Xylophone3D.js'), 'Xylophone3D', {
    xylophone: (Xylophone3D, scene) => {
      const instrument = new Xylophone3D(scene);
      instrument.group.rotation.y = Math.PI * 0.14;
      return instrument;
    },
    xylophone_2: (Xylophone3D, scene) => {
      const instrument = new Xylophone3D(scene);
      instrument.group.position.set(0.9, 0.7485, 2.6);
      instrument.group.visible = false;
      instrument.group.rotation.y = Math.PI * 0.14;
      return instrument;
    },
  }),
  cabasa: model(() => import('./Cabasa3D.js'), 'Cabasa3D'),
  tambourine: model(() => import('./Tambourine3D.js'), 'Tambourine3D'),
  jingleBells: model(() => import('./JingleBells3D.js'), 'JingleBells3D'),
  maracas: model(() => import('./Maracas3D.js'), 'Maracas3D'),
  guiro: model(() => import('./Guiro3D.js'), 'Guiro3D'),
  whistle: model(() => import('./Whistle3D.js'), 'Whistle3D'),
  triangle: model(() => import('./Triangle3D.js'), 'Triangle3D'),
  congas: model(() => import('./BongoCongas3D.js'), 'BongoCongas3D'),
  timbales: model(() => import('./Timbales3D.js'), 'Timbales3D'),
  ...variants(() => import('./Synth3D.js'), 'Synth3D', {
    synth: (Synth3D, scene) => keyboard(Synth3D, scene, 1, true),
    synth_2: (Synth3D, scene) => keyboard(Synth3D, scene, 2, true),
    synth_3: (Synth3D, scene) => keyboard(Synth3D, scene, 3, true),
    synth_4: (Synth3D, scene) => keyboard(Synth3D, scene, 4, true),
  }),
  harp: model(() => import('./Harp3D.js'), 'Harp3D'),
  harmonica: model(() => import('./Harmonica3D.js'), 'Harmonica3D'),
  accordion: model(() => import('./Accordion3D.js'), 'Accordion3D'),
  ...variants(() => import('./Banjo3D.js'), 'Banjo3D', {
    banjo: (Banjo3D, scene) => {
      const instrument = new Banjo3D(scene);
      instrument.group.position.set(2.05, 1.15, 1.25);
      return instrument;
    },
  }),
  timpani: model(() => import('./Timpani3D.js'), 'Timpani3D'),
  recorder: model(() => import('./Recorder3D.js'), 'Recorder3D'),
  clap: model(() => import('./Clap3D.js'), 'Clap3D'),
  tubularBells: model(() => import('./TubularBells3D.js'), 'TubularBells3D'),
  trombone: model(() => import('./Trombone3D.js'), 'Trombone3D'),
  tuba: model(() => import('./Tuba3D.js'), 'Tuba3D'),
};

export function instrumentFactory(id) {
  // Numbered solo parts beyond the dedicated finishes reuse the base model.
  const key = Object.hasOwn(instrumentFactories, id) ? id : soloFamily(id);
  return key ? instrumentFactories[key] : undefined;
}

export function prepareInstrumentModels(ids) {
  const pending = new Set();
  for (const id of ids) {
    // The cowbell is mounted on the drum kit and has no standalone model.
    const request = instrumentFactory(id)?.prepare();
    if (request) pending.add(request);
  }
  if (pending.size) return Promise.all(pending);
}
