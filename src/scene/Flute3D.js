import * as THREE from 'three';
import { WoodwindWithAir3D } from './Woodwind3D.js';

// C-foot concert flute. Bits 0–5 are the six finger keys, from the headjoint
// to the foot. The next four levers open normally closed vents.
const gSharp = 1 << 6;
const eFlat = 1 << 7;
const trillD = 1 << 8;
const trillDs = 1 << 9;
const lowCs = 1 << 12;
const lowC = 1 << 13;
const thumb = 1 << 14;
const bFlatPad = 1 << 15;
const fSharpPad = 1 << 16;

const firstOctave = [
  // C4 through E-flat4
  63 | lowCs | lowC, 63 | lowCs, 63, 63 | eFlat,
  // E4 through B4, with the right index for B-flat.
  31 | eFlat, 15 | eFlat, 39 | eFlat, 7 | eFlat,
  7 | gSharp | eFlat, 3 | eFlat, 9 | eFlat, 1 | eFlat
];
const upper = [
  // D6 through C7 use cross fingerings and the two trill keys.
  thumb | 6 | eFlat, thumb | 63 | gSharp | eFlat, thumb | 27 | eFlat,
  thumb | 13 | eFlat, thumb | 37 | eFlat, 7 | eFlat, 6 | gSharp | eFlat,
  thumb | 10 | eFlat, thumb | 8 | trillD, thumb | 5 | trillDs, 15 | gSharp
];

function fluteFingering(pitch) {
  // Fold out-of-range MIDI into the playable register for display only.
  while (pitch < 60) pitch += 12;
  while (pitch > 96) pitch -= 12;
  let mask;
  if (pitch >= 86) mask = upper[pitch - 86];
  else if (pitch === 72 || pitch === 84) mask = 1 | eFlat;
  else if (pitch === 73 || pitch === 85) mask = eFlat;
  else {
    mask = thumb | firstOctave[pitch % 12];
    if (pitch === 74 || pitch === 75) mask &= ~1; // Vent the left index on D5 and E-flat5.
  }
  // The B-flat pad closes with left middle or right index. Any right-hand
  // finger key drives the common F-sharp pad via the bridge.
  if (mask & 0b001010) mask |= bFlatPad;
  if (mask & 0b111000) mask |= fSharpPad;
  return mask;
}

export class Flute3D extends WoodwindWithAir3D {
  constructor(scene, finish) {
    super(scene, 'flute', fluteFingering, {
      finish,
      // Blow across the lip plate, perpendicular to the length of the tube.
      intake: { outwardDirection: new THREE.Vector3(0.65, 0, 0.76), distance: 0.11 },
      wave: { radius: 0.012, thickness: 0.0014, tubular: true, color: 0xffdf79, duration: 0.48, travel: -0.105, growth: 4.1 }
    });
  }
}
