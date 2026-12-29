import { SAXES } from './SaxParts.js';
import { CATALOG_IDS } from './SoloCatalog.js';
import { WOODWINDS } from './WoodwindParts.js';

export const BOWED_SOLOS = ['violin', 'viola', 'cello', 'doubleBass'];
export const BRASS_SOLOS = ['trumpet', 'trombone', 'tuba', 'frenchHorn'];
export const FRETTED_SOLOS = ['guitar', 'acousticGuitar', 'bass', 'banjo'];
const SOLO_PARTS = new Set([...CATALOG_IDS, ...FRETTED_SOLOS, ...WOODWINDS, ...BOWED_SOLOS, ...BRASS_SOLOS, ...SAXES, 'recorder', 'harmonica', 'accordion', 'harp']);

// These instruments can have separate models, cameras and faders per channel.
export function soloFamily(id) {
  const base = id?.split('_')[0];
  return SOLO_PARTS.has(base) ? base : null;
}
