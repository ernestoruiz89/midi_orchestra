import { setTimeout as delay } from 'node:timers/promises';

// MIDIWorld's search includes a block of missing uploads from ID 5100 onward.
// Check only that range and nameless entries, without requesting MIDI bodies.
export async function availableMidiWorldSongs(songs, userAgent) {
  const pending = songs.filter(song =>
    Number(song.url.split('/').pop()) >= 5100 || song.title.startsWith('MIDIWorld #'));
  const missing = new Set();
  let next = 0;
  let checked = 0;
  let stopped = false;
  async function worker(startDelay) {
    await delay(startDelay);
    while (!stopped && next < pending.length) {
      const { url } = pending[next++];
      try {
        const response = await fetch(url, {
          method: 'HEAD', headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(10000)
        });
        if (response.status === 404 || response.status === 410) missing.add(url);
        if (response.status === 429 || response.status === 403) stopped = true;
      } catch {
        // A transient failure is not evidence that the file has disappeared.
      }
      if (++checked % 250 === 0) console.log('MIDIWorld checked', checked, '/', pending.length, 'missing', missing.size);
      await delay(550);
    }
  }
  await Promise.all([0, 350, 700].map(worker));
  if (stopped) throw new Error('MIDIWorld refused download checks. Keeping the previous index.');
  console.log('MIDIWorld omitted', missing.size, 'unavailable links');
  return songs.filter(song => !missing.has(song.url));
}
