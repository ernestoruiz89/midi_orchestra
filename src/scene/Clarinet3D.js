import { buildClarinet } from './ClarinetModel.js';
import { Woodwind3D } from './Woodwind3D.js';

// Boehm system, written E3 through G6. Bits 0–5 follow the two hands
// from top to bottom. The upper register repeats the low one a twelfth up.
const register = 1 << 6;
const throatA = 1 << 7;
const throatGs = 1 << 8;
const sideEb = 1 << 9;
const sideCs = 1 << 10;
const lowGs = 1 << 11;
const lowFs = 1 << 12;
const lowF = 1 << 13;
const lowE = 1 << 14;
const thumb = 1 << 15;

const chalumeau = [
  // E3, F3, F#3, G3 and G#3 use both stacks with different little-finger keys.
  63 | lowE, 63 | lowF, 63 | lowFs, 63, 63 | lowGs,
  31, 15, 23, 7, 7 | sideCs, 3, 3 | sideEb, 1, 0
];
const throat = [1, 0, throatGs, throatA, throatA | register];
const altissimo = [30, 14 | lowGs, 38 | lowGs, 6 | lowGs, 6 | sideCs | lowGs, 2 | lowGs, 26 | lowGs];

function clarinetFingering(pitch) {
  // Only the visual fingering is transposed for a B-flat clarinet.
  let written = pitch + 2;
  while (written < 52) written += 12;
  while (written > 91) written -= 12;
  if (written <= 65) return thumb | chalumeau[written - 52];
  if (written <= 70) return throat[written - 66];
  if (written <= 84) return register | thumb | chalumeau[written - 71];
  return register | thumb | altissimo[written - 85];
}

export class Clarinet3D extends Woodwind3D {
  constructor(scene) {
    super(scene, 'clarinet', {
      chart: clarinetFingering, build: buildClarinet,
      intake: { distance: 0.108 },
      wave: { radius: 0.040, thickness: 0.0028, tubular: true, color: 0xffdf79, duration: 0.55, travel: -0.19, growth: 2.3 }
    });
  }
}
