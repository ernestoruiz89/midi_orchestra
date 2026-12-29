// The mixer ID stays with the track when its construction or tuning changes.
// GM distinguishes string materials and fretless bass, but has no five-string patch.
export const STRING_VARIANTS = {
  nylonGuitar: { family: 'acousticGuitar', program: 24 },
  fretlessBass: { family: 'bass', program: 35 },
  fiveStringBass: { family: 'bass', program: 33 }
};

export function stringVariant(family, program, track, override) {
  if (override) return Object.hasOwn(STRING_VARIANTS, override) ? override : undefined;
  const label = (track.name || '').replace(/[_-]/g, ' ');
  if (family === 'acousticGuitar') {
    if (program === 24 || (!program && /nylon|nailon|cl[aá]sic|spanish|espa[ñn]ola/i.test(label))) return 'nylonGuitar';
  }
  if (family === 'bass') {
    if (program === 35 || (!program && /fretless|sin trastes/i.test(label))) return 'fretlessBass';
    if (/\b(?:4|four|cuatro)\s*(?:strings?|cuerdas?)\b/i.test(label)) return;
    if (/\b(?:5|five|cinco)\s*(?:strings?|cuerdas?)\b/i.test(label) ||
        track.notes.some(n => n.midi >= 23 && n.midi < 28)) return 'fiveStringBass';
  }
}
