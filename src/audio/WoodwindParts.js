// GM has individual reed and flute programs but no woodwind ensemble patch.
// Retain each part's real program even when they occupy one stage.
export function woodwindProgram(name = '') {
  const label = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('_', ' ');
  if (/\b(?:piccolos?|flautin(?:es)?|ottavino)\b/i.test(label)) return 72;
  if (/\b(?:english horn|cor anglais|corno inglese?|englischhorn)\b/i.test(label)) return 69;
  if (/\b(?:oboes?|hautbois)\b/i.test(label)) return 68;
  if (/\b(?:bassoons?|fagot(?:es|to|t)?|fagotti)\b/i.test(label)) return 70;
  if (/\b(?:clarinets?|clarinetes?|clarinette|klarinette|clarinetto)\b/i.test(label)) return 71;
  if (/\b(?:pan|recorder|dulce|bottle|bamboo|shakuhachi|synth|pad|choir)\b/i.test(label)) return null;
  if (/\b(?:flutes?|flautas?|flauto|flote)\b/i.test(label)) return 73;
  return null;
}

export function isWoodwindSection(name = '') {
  return /\b(?:wood[ -]?winds?|vientos?[ -](?:de[ -])?madera|maderas)\b/i.test(name.replaceAll('_', ' '));
}

export function isWoodwindProgram(program) {
  return Number.isInteger(program) && program >= 68 && program <= 73;
}

const SEATS = { 72: [0], 73: [1], 68: [2], 71: [3, 4], 69: [5], 70: [6, 7] };

function programOf(track) {
  if (track.windSection || isWoodwindSection(track.name)) return null;
  if (isWoodwindProgram(track.programNumber)) return track.programNumber;
  return woodwindProgram(track.name);
}

function deskNumber(name = '') {
  const numeral = name.replaceAll('_', ' ').match(/\b(II|I|[12])\b/i)?.[1];
  return numeral ? (/^(II|2)$/i.test(numeral) ? 1 : 0) : null;
}

// Reserve numbered desks first. A single unnumbered part may divide a chord
// between both desks. Two separate parts never release one another's keys.
export function woodwindSeats(name, track, parts) {
  const program = programOf(track);
  const seats = SEATS[program];
  if (!seats || seats.length === 1) return seats;
  const explicit = deskNumber(name);
  if (explicit !== null) return [seats[explicit]];
  const siblings = parts.filter(t => programOf(t) === program);
  if (siblings.length === 1) return seats;
  const reserved = new Set(siblings.map(t => deskNumber(t.name)));
  const free = seats.filter((_, i) => !reserved.has(i));
  const pool = free.length ? free : seats;
  const unnumbered = siblings.filter(t => deskNumber(t.name) === null);
  return [pool[unnumbered.indexOf(track) % pool.length]];
}
