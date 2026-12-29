import { buildSectionStage } from './SectionStage.js';
import { BowedStringGroup } from './BowedStringGroup.js';

// Four violins behind the two inner violas. Cellos frame the front pair.
// Kind, x, y, z, yaw, roll and tint. The depth stagger leaves room at full bow.
const PLACES = [
  ['violin', -1.115, 1.79, -0.76, 0.30, -0.37, 0xffd396],
  ['violin', -0.395, 1.80, -0.425, 0.14, -0.30, 0xfff1db],
  ['violin', 0.395, 1.78, -0.065, -0.14, 0.30, 0xfdb383],
  ['violin', 1.115, 1.76, -0.49, -0.30, 0.37, 0xffe5c2],
  ['viola', -0.46, 1.04, 0.20, 0.15, -0.32, 0xffcb9b],
  ['viola', 0.46, 1.05, 0.645, -0.15, 0.32, 0xffedc8],
  ['cello', -1.305, 0.968, 0.25, 0.32, -0.055, 0xffc893],
  ['cello', 1.305, 0.968, 0.25, -0.32, 0.055, 0xffdfad]
];

function section(name) {
  const label = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(?:violoncellos?|violonchelos?|chelos?|cellos?|vc)\b/.test(label)) return [6, 7];
  if (/\b(?:violas?|vla)\b/.test(label)) return [4, 5];
  if (/\b(?:violin(?:es|s)?|vln|vl)\s*(?:ii|2|second|segundos?)\b|\b(?:second|2nd|segundos?)\s+violin/.test(label)) return [2, 3];
  if (/\b(?:violin(?:es|s)?|vln|vl)\s*(?:i|1|first|primeros?)\b|\b(?:first|1st|primeros?)\s+violin/.test(label)) return [0, 1];
  if (/\b(?:violin(?:es|s)?|vln)\b/.test(label)) return [0, 1, 2, 3];
}

export class StringSection3D extends BowedStringGroup {
  constructor(scene) {
    super(scene, 'strings', PLACES, section);
    buildSectionStage(this.group, 'strings');
  }
}
