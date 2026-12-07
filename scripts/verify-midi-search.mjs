import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { downloadFreeMidi } from '../server/freemidis.cjs';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { catalogPlayback, identity } from '../server/midi-search.cjs';

// Exercise the same route as Vite and nginx, without fetching any remote music.
const temp = await mkdtemp(path.join(tmpdir(), 'midi-orchestra-test-'));
process.env.CACHE_DIR = path.join(temp, 'cache');
process.env.MIDI_LIBRARY_DIR = path.join(temp, 'library');
const { handleRequest, prepareCache } = await import('../server/midi-proxy.cjs');
const { libraryPath, storeLibraryMidi } = await import('../server/midi-library.cjs');
const cleanup = await prepareCache();
const server = createServer(handleRequest).listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port + '/midi-search?';
async function search(params = {}) {
  const response = await fetch(base + new URLSearchParams(params));
  assert.equal(response.status, 200);
  return response.json();
}

try {
  const first = await search();
  const second = await search({ offset: first.pageSize });
  assert.equal(first.items.length, first.pageSize);
  assert.equal(second.total, first.total);
  const zen = await search({ source: 'zenpiano' });
  assert.equal(first.availableSources.includes('zenpiano'), zen.total > 0);
  assert.ok(zen.items.every(song => song.source === 'zenpiano' && catalogPlayback(song.page) === catalogPlayback(song.url)));
  const pdmx = await search({ source: 'pdmx' });
  assert.equal(first.availableSources.includes('pdmx'), pdmx.total > 0);
  assert.ok(pdmx.items.every(song => song.source === 'pdmx' && !('packed' in song)));
  assert.equal(new Set([...first.items, ...second.items].map(row => row.url)).size, 2 * first.pageSize);

  let total = zen.total + pdmx.total;
  for (const source of ['mutopia', 'wikimedia', 'midisaya', 'tanner', 'midicn', 'vgmusic',
    'midiworld', 'metalmidi', 'midis101', 'bitmidi', 'freemidis']) {
    const page = await search({ source });
    assert.ok(first.items.some(row => row.source === source));
    assert.ok(page.items.length && page.items.every(row => row.source === source));
    total += page.total;
  }
  // Each library retains its versions, but overlapping results are shown only once.
  assert.ok(first.total < total);
  assert.equal(new Set([...first.items, ...second.items].map(identity)).size, 2 * first.pageSize);
  assert.equal(identity({ artist: 'Beyoncé', title: "Don't Stop" }), identity({ title: 'Beyonce - Dont Stop' }));
  assert.notEqual(identity({ artist: 'Queen', title: 'Love' }), identity({ artist: 'Cher', title: 'Love' }));
  assert.notEqual(identity({ title: 'Yesterday' }), identity({ title: 'Yesterday (2)' }));
  assert.notEqual(identity({ title: 'Yesterday' }), identity({ title: 'Yesterday', detail: 'Piano' }));
  const queen = (await search({ q: 'Queen Bohemian Rhapsody' })).items;
  const versions = queen.filter(song => identity(song) === 'queen bohemian rhapsody');
  assert.equal(versions.length, 1);
  assert.equal(versions[0].source, 'midiworld');
  const bit = versions[0].alternatives.find(song => song.source === 'bitmidi');
  assert.equal(bit.page, 'https://bitmidi.com/queen-bohemian-rhapsody-mid');
  assert.equal(catalogPlayback(bit.url).song.source, 'bitmidi');
  const filtered = await search({ q: 'Queen Bohemian Rhapsody', source: 'bitmidi' });
  assert.ok(filtered.items.some(song => song.url === bit.url));
  assert.ok(filtered.items.every(song => [song, ...(song.alternatives || [])].every(s => s.source === 'bitmidi')));
  const winnerPage = 'https://bitmidi.com/the-winner-takes-it-all-1-mid';
  const winnerFile = 'https://bitmidi.com/uploads/102761.mid';
  const winners = await search({ q: 'the winner takes it all 1', source: 'bitmidi' });
  const winner = winners.items.flatMap(song => [song, ...(song.alternatives || [])])
    .find(song => song.page === winnerPage);
  assert.equal(winner.url, winnerPage);
  assert.equal(catalogPlayback(winner.url).url, winnerFile);
  assert.equal(catalogPlayback(winnerFile), catalogPlayback(winnerPage));
  assert.equal(catalogPlayback(winnerPage + '?id=123'), undefined);
  assert.equal(catalogPlayback('https://bitmidi.com/uploads/102761.mid?url=http://localhost/'), undefined);
  const freePage = 'https://freemidis.net/Abba/Dancing_Queen/';
  const free = await search({ source: 'freemidis', q: 'abba dancing queen' });
  assert.ok(free.items.some(song => song.url === freePage && song.page === freePage));
  assert.equal(catalogPlayback(freePage).song.source, 'freemidis');
  assert.equal(catalogPlayback(freePage.replace('https:', 'http:')), catalogPlayback(freePage));
  assert.equal(catalogPlayback(freePage + '?redirect=1'), undefined);
  const variants = await search({ source: 'freemidis', q: 'Prljavo Kazaliste Bijeli Labude' });
  assert.equal(variants.total, 1);
  const [version] = variants.items;
  assert.deepEqual([version, ...version.alternatives].map(song => song.page).sort(), [
    'https://freemidis.net/Prljavo_Kazaliste/Bijeli_Labude.kar/',
    'https://freemidis.net/Prljavo_Kazaliste/Bijeli_Labude.mid/'
  ]);
  assert.ok((await search({ source: 'midis101', q: 'beatles let it be' })).total);
  assert.equal((await search({ source: 'metalmidi', q: 'hit the lights' })).items[0].artist, 'Metallica');
  assert.ok((await search({ source: 'midiworld', q: 'year of the cat' })).items.some(s => s.artist === 'Al Stewart'));
  assert.deepEqual(await search({ q: 'GYMNOPEDIE' }), await search({ q: 'gymnopédie' }));
  assert.equal((await search({ source: 'mutopia', q: 'gymnopedie' })).items[0].title, 'Gymnopédie No. 1');
  assert.ok((await search({ source: 'midisaya', q: 'witt marcos' })).items.some(row => row.artist === 'Marcos Witt'));
  assert.ok((await search({ source: 'wikimedia', q: 'bach' })).total > 0);
  const vg = (await search({ source: 'vgmusic', q: 'super mario' })).items[0];
  assert.match(vg.page, /^https:\/\/www\.vgmusic\.com\/file\/[a-f0-9]{32}\.html$/);
  assert.equal(vg.url, vg.page);
  assert.ok(!('file' in vg));
  assert.match(catalogPlayback(vg.page).url, /^https:\/\/www\.vgmusic\.com\/music\/.+\.mid$/i);
  assert.equal(catalogPlayback(vg.page + '?url=http://localhost/'), undefined);
  const cn = (await search({ source: 'midicn', q: 'bach' })).items[0];
  assert.match(cn.url, /^https:\/\/(zip|midi|lib)\.midicn\.com\/midi\/[a-f0-9]{2}\/[a-f0-9]{64}\.mid$/);
  const cnPlayback = catalogPlayback(cn.url);
  if (cnPlayback.packed) assert.ok(cn.url.endsWith('/' + cnPlayback.packed.sha256 + '.mid'));
  else assert.equal(cnPlayback.song.title, cn.title);
  assert.equal((await search({ source: 'tanner', q: 'a memory away' })).items[0].artist, 'Tanner Helland');
  assert.equal((await search({ q: 'zzzzz-no-such-midi-12345' })).total, 0);
  assert.deepEqual(await readdir(temp), ['cache']);

  // Seed the two-hour cache to test promotion, cache cleanup and reuse offline.
  const midi = Buffer.from('4d546864000000060000000100604d54726b0000000400ff2f00', 'hex');
  // Synthetic RAR4 fixtures: the empty MIDI above as test.kar, then a header
  // declaring 10,000 uncompressed bytes inside a much smaller archive.
  const rar = Buffer.from('UmFyIRoHAM+QcwAADQAAAAAAAAA5TnQggCgAGgAAABoAAAACQ0yU3wAAAAAUMAgAIAAAAHRlc3Qua2FyTVRoZAAAAAYAAAABAGBNVHJrAAAABAD/LwDEPXsAQAcA', 'base64');
  const oversized = Buffer.from('UmFyIRoHAM+QcwAADQAAAAAAAADLKnQggCgAGgAAABAnAAACQ0yU3wAAAAAUMAgAIAAAAHRlc3QubWlkTVRoZAAAAAYAAAABAGBNVHJrAAAABAD/LwDEPXsAQAcA', 'base64');
  const href = '/midi/Abba/Dancing_Queen.rar';
  const extract = (data, link = href) => downloadFreeMidi(freePage, (url, redirects, referer) => {
    assert.equal(redirects, 0);
    if (!referer) {
      assert.equal(url.href, freePage);
      return Readable.from([Buffer.from("<a href='" + link + "'>Download</a>")]);
    }
    assert.equal(referer, freePage);
    assert.equal(url.href, 'https://freemidis.net' + href);
    return Readable.from([data]);
  }, 512);
  assert.deepEqual(Buffer.from(await extract(rar)), midi);
  await assert.rejects(extract(rar, 'https://example.org/midi/Abba/Dancing_Queen.rar'), /link unavailable/);
  await assert.rejects(extract(rar, '/midi/Abba/Waterloo.rar'), /link unavailable/);
  await assert.rejects(extract(Buffer.from('<html>')), /Expected a RAR/);
  await assert.rejects(extract(Buffer.alloc(513)), /size limit/);
  await assert.rejects(extract(oversized), /extraction limits/);
  const other = 'https://example.org/another.mid';
  for (const url of [other, catalogPlayback(vg.url).url, winnerFile]) {
    const key = createHash('sha256').update(url).digest('hex');
    const file = path.join(process.env.CACHE_DIR, key);
    await writeFile(file + '.mid', midi);
    await writeFile(file + '.json', JSON.stringify({ url, createdAt: Date.now() }));
  }
  const play = url => fetch(new URL('/midi-proxy?url=' + encodeURIComponent(url), base));
  const external = await play(other);
  assert.equal(external.status, 200);
  assert.equal(external.headers.has('X-MIDI-Library'), false);
  await external.arrayBuffer();
  assert.deepEqual(await readdir(temp), ['cache']);
  const bitPlay = await play(winnerPage);
  assert.equal(bitPlay.headers.get('X-MIDI-Library'), 'STORED');
  assert.deepEqual(Buffer.from(await bitPlay.arrayBuffer()), midi);
  assert.deepEqual(await readFile(libraryPath(winner)), midi);
  const firstPlay = await play(vg.url);
  assert.equal(firstPlay.headers.get('X-MIDI-Library'), 'STORED');
  assert.deepEqual(Buffer.from(await firstPlay.arrayBuffer()), midi);
  assert.deepEqual(await readFile(libraryPath(vg)), midi);
  const identical = path.join(temp, 'same-data.part');
  const alias = path.join(temp, 'another-source.mid');
  await writeFile(identical, midi);
  await storeLibraryMidi(identical, alias);
  assert.equal((await stat(alias)).ino, (await stat(libraryPath(vg))).ino);
  assert.deepEqual(await readFile(alias), midi);
  for (const name of await readdir(process.env.CACHE_DIR)) await rm(path.join(process.env.CACHE_DIR, name));
  for (const url of [winnerFile, winnerPage]) {
    const cached = await play(url);
    assert.equal(cached.headers.get('X-MIDI-Library'), 'HIT');
    assert.deepEqual(Buffer.from(await cached.arrayBuffer()), midi);
  }
  const repeat = await play(vg.url);
  assert.equal(repeat.headers.get('X-MIDI-Library'), 'HIT');
  assert.deepEqual(Buffer.from(await repeat.arrayBuffer()), midi);
  assert.notEqual(libraryPath(vg), libraryPath({ ...vg, url: other }));
  const unsafe = libraryPath({ ...vg, title: '../../CON — bad:file', artist: '../' });
  assert.equal(path.dirname(path.dirname(unsafe)), path.join(process.env.MIDI_LIBRARY_DIR, 'vgmusic'));
  console.log('MIDI search verified across', first.total, 'distinct results in', first.availableSources.length, 'catalogs.');
} finally {
  clearInterval(cleanup);
  server.close();
  server.closeIdleConnections?.();
  await rm(temp, { recursive: true, force: true });
}
