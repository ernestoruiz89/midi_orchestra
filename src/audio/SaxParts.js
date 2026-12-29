export const SAX_PROGRAMS = Object.freeze({
  sopranoSax: 64, altoSax: 65, tenorSax: 66, baritoneSax: 67
});
export const SAXES = Object.keys(SAX_PROGRAMS);

export function namedSax(name = '') {
  const label = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_-]/g, ' ');
  if (!/\b(?:soprano|alto|tenor|bari(?:tone|tono)?)?sax/.test(label)) return null;
  if (label.includes('sopran')) return 'sopranoSax';
  if (label.includes('bari')) return 'baritoneSax';
  if (label.includes('alto')) return 'altoSax';
  return 'tenorSax';
}

// Before the four models, the mixer and camera numbered saxes by MIDI
// channel in order of first appearance, regardless of the GM program.
export function legacySaxIds(tracks) {
  const channels = new Map();
  const ids = new Map();
  for (const part of tracks) {
    if (!SAXES.includes(part.instrument)) continue;
    if (!channels.has(part.channel)) channels.set(part.channel, channels.size + 1);
    const number = channels.get(part.channel);
    ids.set(part.instanceId, number === 1 ? 'sax' : 'sax_' + number);
  }
  return ids;
}
