// Zero-based GM programs. These parts each have a dedicated stage model,
// mixer bus and camera. The matcher is used only for unprogrammed tracks.
export const SOLO_CATALOG = {
  marimba:      { program: 12, match: /\bmarimbas?\b/, spot: 'drum' },
  glockenspiel: { program: 9, match: /\b(?:glock(?:enspiel)?|lira de campanas)\b/, spot: 'drum' },
  celesta:      { program: 8, match: /\bcelest[ae]\b/, spot: 'piano' },
  musicBox:     { program: 10, match: /\b(?:music ?box|caja (?:de musica|musical)|boite a musique)\b/, spot: 'drum' },
  kalimba:      { program: 108, match: /\b(?:kalimbas?|thumb piano|piano de pulgar)\b/, spot: 'drum' },
  steelDrums:   { program: 114, match: /\b(?:steel ?(?:drums?|pans?)|tambores? de acero|tambor de acero)\b/, spot: 'drum' },
  sitar:        { program: 104, match: /\bsitars?\b/, spot: 'guitar' },
  shamisen:     { program: 106, match: /\b(?:shamisen|samisen)\b/, spot: 'guitar' },
  koto:         { program: 107, match: /\bkotos?\b/, spot: 'guitar' },
  bagpipe:      { program: 109, match: /\b(?:bag ?pipes?|gaitas?|cornemuse)\b/, spot: 'flute' },
  ocarina:      { program: 79, match: /\bocarinas?\b/, spot: 'flute' },
  shakuhachi:   { program: 77, match: /\bshaku ?hachi\b/, spot: 'flute' },
  harpsichord:  { program: 6, match: /\b(?:harpsichords?|clavecin|clavicembalo|cembalo|clavicimbalo)\b/, spot: 'piano' }
};

export const CATALOG_IDS = Object.keys(SOLO_CATALOG);
export const CATALOG_PROGRAMS = Object.fromEntries(CATALOG_IDS.map(id => [id, SOLO_CATALOG[id].program]));

export function catalogInstrument(name = '') {
  const label = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_-]/g, ' ').toLowerCase();
  return CATALOG_IDS.find(id => SOLO_CATALOG[id].match.test(label));
}
