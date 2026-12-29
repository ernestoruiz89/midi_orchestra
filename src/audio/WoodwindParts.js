// Each woodwind has its own model, channel routing and camera.
export const WOODWIND_PROGRAMS = Object.freeze({
  oboe: 68, englishHorn: 69, bassoon: 70, clarinet: 71, piccolo: 72, flute: 73, panFlute: 75
});
export const WOODWINDS = Object.keys(WOODWIND_PROGRAMS);
export const WOODWIND_LABEL = /\b(?:wood[ -]?winds?|vientos?[ -](?:de[ -])?madera|maderas)\b/i;

export function woodwindFamily(id) {
  const family = id?.split('_')[0];
  return Object.hasOwn(WOODWIND_PROGRAMS, family) ? family : null;
}

export function woodwindProgram(name = '') {
  const label = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(?:pan[ -]?(?:flutes?|pipes?)|flautas? (?:de )?pan|flute de pan|zamponas?|samponas?|sikus?|antara)\b/i.test(label)) return 75;
  if (/\b(?:piccolos?|flautin(?:es)?|ottavino)\b/i.test(label)) return 72;
  if (/\b(?:english horn|cor anglais|corno inglese?|englischhorn)\b/i.test(label)) return 69;
  if (/\b(?:oboes?|hautbois)\b/i.test(label)) return 68;
  if (/\b(?:bassoons?|fagot(?:es|to|t)?|fagotti)\b/i.test(label)) return 70;
  if (/\b(?:clarinets?|clarinetes?|clarinette|klarinette|clarinetto)\b/i.test(label)) return 71;
  if (/\b(?:pan|recorder|dulce|bottle|bamboo|shakuhachi|synth|pad|choir)\b/i.test(label)) return null;
  if (/\b(?:flutes?|flautas?|flauto|flote)\b/i.test(label)) return 73;
  // Generic names and old section assignments used a flute by default.
  if (WOODWIND_LABEL.test(label)) return 73;
  return null;
}
