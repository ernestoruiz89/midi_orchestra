import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import midi from '@tonejs/midi';
import { crawl, credit, originals, zenpiano } from './zenpiano.mjs';
import { loadCatalog, search } from '../server/midi-search.cjs';

// Synthetic sheets and notes exercise both providers without publishing any fixtures.
const origin = 'https://zenpiano.art';
const page = origin + '/sheet/example';
const known = 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=75';
const score = 'https://musescore.com/user/1/scores/2';
const file = 'https://cdn.musescore.com/example.mid';
const html = (original, url = page) => `
  <link rel="canonical" href="${url}">
  <h1>Sample by Composer</h1><a href="/artist/composer">Composer</a>
  <a href="notes.txt">Download .txt</a>
  <details><a href="${original}">View the original score</a></details>`;
const notes = pitch => {
  const song = new midi.Midi();
  if (pitch) song.addTrack().addNote({ midi: pitch, time: 0, duration: 1 });
  return Buffer.from(song.toArray());
};
const listing = slug => Buffer.from('<h2>Browse 2 Sheets</h2>' +
  '<a href="/sheet/' + slug + '">View</a><a href="/en/sheet/' + slug + '">Play</a>');
const responses = new Map([
  [origin + '/library', listing('example')],
  [origin + '/library?page=2', listing('example2')],
  [page, Buffer.from(html(known))],
  [page + '2', Buffer.from(html(score, page + '2'))],
  [file, notes(64)]
]);
const read = async url => {
  if (url.startsWith('https://www.mutopiaproject.org/ftp/')) return notes(60);
  assert.ok(responses.has(url), 'Unexpected URL ' + url);
  return responses.get(url);
};
const songs = await zenpiano('', read);
assert.equal(songs.length, 2);
assert.equal(songs[0].title, 'Sample');
assert.equal(songs[0].artist, 'Composer');
assert.equal(songs[0].license, 'Public Domain');
assert.equal(songs[0].originalPage, known);
assert.equal(songs[1].score, score);
assert.equal(songs[1].url, undefined);
assert.equal(songs[1].page, page + '2');
assert.throws(() => credit(html(known, 'https://example.org/sheet/fake')), /canonical/);
assert.throws(() => credit('<h1>Example</h1>'), /canonical/);

const denied = async () => { throw Object.assign(new Error('HTTP 429'), { status: 429 }); };
await assert.rejects(zenpiano('', denied), /429/);
await assert.rejects(originals(crawl(url => url.includes('?page=') ? listing('example') : read(url)), read), /Repeated/);
const invalid = ['https://127.0.0.1/a.mid', 'https://user@zenpiano.art/f.mid',
  'https://zenpiano.art/song.txt', 'https://zenpiano.art/song.mid?token=temp',
  'https://musescore.com/user/1/scores/2?other=1', 'https://zenpiano.art.example.org/x.mid'];
assert.deepEqual(await originals(invalid.map(url => credit(html(url))), async () => assert.fail('Unsafe URL')), []);
for (const bytes of [notes(0), Buffer.from('<html>Login</html>'), Buffer.from('MThd'.padEnd(30, 'x'))]) {
  assert.deepEqual(await originals([credit(html(file))], async () => bytes), []);
}
const dup = await originals([credit(html(file)), credit(html(known))], async () => notes(64));
assert.equal(dup.length, 1);
const ambiguous = html('notes.txt') + '<a href="/1.mid">MIDI</a><a href="/2.mid">MIDI</a>';
assert.deepEqual(await originals([credit(ambiguous)], read), []);
assert.equal(credit(html(score) + '<a href="/other.mid">Download MIDI</a>').original.href, score);
assert.equal(credit(html(score) + '<a href="/other.mid">View the original score</a>').original, undefined);
const legacy = credit(html(known.replace('https://www.', 'http://')));
assert.equal((await originals([legacy], read))[0].url, songs[0].url);

const tmp = await mkdtemp(join(tmpdir(), 'zenpiano-'));
try {
  await writeFile(join(tmp, 'example.html'), html(file));
  assert.ok((await zenpiano(tmp, read)).some(song => song.url === file));
  await assert.rejects(zenpiano(tmp, denied), /Catalog unchanged/);
  await writeFile(join(tmp, 'second.html'), html(file.replace('example.mid', 'second.mid'), page + '2'));
  await writeFile(join(tmp, 'third.html'), html(known, page + '3'));
  let blockedRequests = 0;
  const partial = await zenpiano(tmp, url => {
    if (!url.startsWith('https://cdn.musescore.com/')) return read(url);
    blockedRequests++;
    return denied();
  });
  assert.equal(blockedRequests, 1);
  assert.ok(partial.some(song => song.url === songs[0].url));
} finally {
  await rm(tmp, { recursive: true, force: true });
}

const existing = { title: 'Menuet', artist: 'Bach', url: songs[0].url, page: known };
const pdmx = { title: 'Piano version', artist: 'Original', page: score, url: score,
  license: 'CC0-1.0', packed: { sha256: '0'.repeat(64) } };
const named = { ...songs[1], page: page + '3', score: 'https://musescore.com/classicman/scores/2/' };
const missing = { ...songs[1], page: page + '4', score: score + '1' };
const wrongOwner = { ...songs[1], page: page + '5', score: 'https://musescore.com/user/3/scores/2' };
const sheets = [...songs, named, missing, wrongOwner];
const catalog = loadCatalog(source => ({ mutopia: [existing], pdmx: [pdmx], zenpiano: sheets })[source] || []);
const all = search(new URLSearchParams(), catalog);
assert.equal(all.total, 2);
assert.deepEqual(all.availableSources, ['mutopia', 'pdmx', 'zenpiano']);
const filtered = search(new URLSearchParams({ q: 'Sample', source: 'zenpiano' }), catalog);
assert.equal(filtered.total, 1);
const versions = [filtered.items[0], ...filtered.items[0].alternatives];
assert.equal(versions.length, 2);
assert.ok(versions.every(item => item.source === 'zenpiano'));
assert.equal(catalog.playback.get(page), catalog.playback.get(existing.url));
assert.equal(catalog.playback.get(page).song.source, 'mutopia');
assert.equal(catalog.playback.get(page + '2'), catalog.playback.get(score));
assert.equal(catalog.playback.get(named.page), catalog.playback.get(score));
assert.equal(catalog.playback.get(missing.page), undefined);
assert.equal(catalog.playback.get(wrongOwner.page), undefined);
assert.equal(versions[1].url, score);
assert.equal(versions[1].license, 'CC0-1.0');
const linked = search(new URLSearchParams({ q: 'ZenPiano Sample' }), catalog);
assert.equal(linked.total, 1);
assert.equal(linked.items[0].zenPianoPage, page + '2');
assert.equal(linked.items[0].source, 'pdmx');
const absent = loadCatalog(source => source === 'zenpiano' ? [songs[1]] : []);
assert.equal(absent.rows.length, 0);
assert.equal(absent.playback.size, 0);
assert.ok(!loadCatalog(() => []).availableSources.includes('zenpiano'));
console.log('ZenPiano discovery, validation, deduplication and source filtering passed.');
