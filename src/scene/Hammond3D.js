import { organMaterials } from './OrganMaterials.js';
import { OrganConsole, expressionShoe, manualBed, manual, pedalboard } from './OrganConsole.js';
import { buildHammondCase } from './HammondCase.js';

function division(name) {
  const words = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(pedals?|pedalier|pedalera|ped|bass|basso|bajo|basses?)\b/.test(words)) return 'pedal';
  if (/\b(upper|swell|superior|right|rh|derecha|manual\s*(ii|2))\b/.test(words)) return 'upper';
  if (/\b(lower|great|inferior|left|lh|izquierda|manual\s*(i|1))\b/.test(words)) return 'lower';
}

export class Hammond3D extends OrganConsole {
  constructor(scene) {
    super(scene, 'hammond', ['lower', 'upper'], division, ['upper', 'lower']);
    const m = organMaterials();
    m.walnut.color.setHex(0x80492e);
    m.oak.color.setHex(0xd8a36a);
    m.ivory.color.setHex(0xfff3de);
    m.ivory.envMap = m.tin.envMap;
    m.ivory.envMapIntensity = 0.24;
    buildHammondCase(this.group, m);
    const bed = manualBed(this.group, m.ivory, 2 * (61 + 12), true);
    this.manuals = [];
    this.presets = [];
    for (const [y, front] of [[0.765, 0.352], [0.838, 0.224]]) {
      this.manuals.push(manual(bed, -0.346, y, front));
      this.presets.push(manual(bed, -0.518, y, front, true));
    }
    this.pedals = pedalboard(this.group, m, {
      count: 25, span: 0.82, arc: 0.018, spread: 0.082, length: 0.7, heel: 0.783
    });
    const rubber = m.shadow.clone();
    rubber.color.setHex(0x302d2a);
    rubber.roughness = 0.87;
    const tread = rubber.clone();
    tread.color.setHex(0x141418);
    this.shoe = expressionShoe(this.group, {
      brass: m.lip, gold: m.lip, ebony: tread, shadow: rubber
    }, 0.166, 0.357, 0.18);
    this.initMechanism();
    // The inverted octave selects registrations. Each bank latches one
    // key (B here, selecting the second drawbar set) outside the MIDI range.
    for (const bank of this.presets) {
      bank[11].depth = 1;
      for (const key of bank) this._position(key, false);
    }
  }

  setTracks(tracks) {
    // Track order is arbitrary. Give the highest unlabelled part the
    // upper manual, after reserving any explicitly named divisions.
    super.setTracks([...tracks].sort((a, b) => (b.meanPitch ?? 60) - (a.meanPitch ?? 60)));
  }

  manualForPitch(pitch) {
    return pitch < 60 ? 0 : 1;
  }
}
