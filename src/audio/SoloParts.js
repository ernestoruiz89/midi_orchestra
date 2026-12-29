import { WOODWINDS } from './WoodwindParts.js';

export const BOWED_SOLOS = ['violin', 'viola', 'cello', 'doubleBass'];
export const BRASS_SOLOS = ['trumpet', 'trombone', 'tuba', 'frenchHorn'];
const SOLO_PARTS = new Set([...WOODWINDS, ...BOWED_SOLOS, ...BRASS_SOLOS, 'sax']);

// These instruments can have separate models, cameras and faders per channel.
export function soloFamily(id) {
  const base = id?.split('_')[0];
  return SOLO_PARTS.has(base) ? base : null;
}
