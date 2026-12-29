import { TrumpetModel } from './TrumpetModel.js';
import { TromboneModel } from './TromboneModel.js';
import { FrenchHornModel } from './FrenchHornModel.js';
import { TubaModel } from './TubaModel.js';
import { buildSectionStage } from './SectionStage.js';
import { BrassGroup } from './BrassGroup.js';

// High to low. Slide travel clears the tuba and the two horn bells.
const TYPES = { trumpet: TrumpetModel, trombone: TromboneModel, horn: FrenchHornModel, tuba: TubaModel };

const PLACES = [
  // kind, finish, x, y, z, scale, yaw, pitch, roll
  ['trumpet', 'gold',   -1.04, 2.00, -0.32, 1.52, 0.76, 0.07, -0.15],
  ['trumpet', 'nickel',  0.00, 2.04, -0.46, 1.55, 0.57, 0.03, -0.14],
  ['trumpet', 'gold',    1.04, 2.00, -0.32, 1.52, Math.PI - 0.76, 0.07, -0.15],
  ['horn',    'copper', -0.91, 0.77,  0.08, 1.42, -0.43, -0.20, -0.08],
  ['horn',    'gold',    0.91, 0.77,  0.08, 1.42, 0.43, -0.20, -0.08],
  ['trombone','gold',   -0.90, 1.39, -0.27, 1.04, 0.82, 0.03, 0.045],
  ['trombone','copper',  0.90, 1.39, -0.27, 1.04, Math.PI - 0.82, 0.03, 0.045],
  ['tuba',    'gold',   -0.11, 0.77,  0.19, 1.22, 0.09, 0.43, 0.08]
];

function section(name) {
  const label = name.replaceAll('_', ' ');
  let seats;
  if (/\b(?:trumpets?|trompetas?|cornets?)\b/i.test(label)) seats = [0, 1, 2];
  else if (/\b(?:horns?|trompas?|cornos?)\b/i.test(label)) seats = [3, 4];
  else if (/\b(?:tromb[oó]n(?:es?)?|tbones?|posaunen?)\b/i.test(label)) seats = [5, 6];
  else if (/\btubas?\b/i.test(label)) return [7];
  else return null;
  const number = label.match(/\b(III|II|I|[123])\b/i)?.[1].toUpperCase();
  const index = ({ I: 1, II: 2, III: 3 }[number] ?? Number(number)) - 1;
  return seats[index] !== undefined ? [seats[index]] : seats;
}

export class BrassSection3D extends BrassGroup {
  constructor(scene) {
    super(scene, 'brass', PLACES, TYPES, section);
    buildSectionStage(this.group, 'brass');
  }
}
