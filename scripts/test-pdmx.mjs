import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import midi from '@tonejs/midi';
import { loadCatalog, search } from '../server/midi-search.cjs';
import { readPdmx } from '../server/pdmx.cjs';

const temp = await mkdtemp(path.join(tmpdir(), 'midi-pdmx-'));
process.env.PDMX_DIR = temp;
process.env.MIDI_LIBRARY_DIR = path.join(temp, 'library');
process.env.CACHE_DIR = path.join(temp, 'cache');
const { handleRequest } = await import('../server/midi-proxy.cjs');
const server = createServer(handleRequest).listen(0, '127.0.0.1');
await once(server, 'listening');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const index = path.join(temp, 'index.json');
try {
  assert.deepEqual(readPdmx(), []);
  const files = [60, 72].map(pitch => {
    const song = new midi.Midi();
    song.addTrack().addNote({ midi: pitch, time: 0, duration: 1 });
    return Buffer.from(song.toArray());
  });
  const pack = Buffer.concat(files);
  const manifest = {
    record: '15571083', bytes: pack.length, pack: hash(pack) + '.bin',
    songs: files.map((data, i) => ({
      id: 123 + i, owner: 1234, title: 'Étude ' + (i + 1), artist: 'Piano',
      license: 'CC0-1.0', offset: i ? files[0].length : 0, size: data.length, sha256: hash(data)
    }))
  };
  await writeFile(path.join(temp, manifest.pack), pack);
  await writeFile(index, JSON.stringify({ ...manifest, pack: '../data.bin' }));
  assert.throws(() => readPdmx(), /Invalid PDMX manifest/);
  await writeFile(index, JSON.stringify({ ...manifest, bytes: 0 }));
  assert.throws(() => readPdmx(), /Incomplete/);
  await writeFile(index, JSON.stringify({ ...manifest, songs: [{ ...manifest.songs[0], offset: pack.length }] }));
  assert.throws(() => readPdmx(), /Invalid PDMX track/);
  await writeFile(index, JSON.stringify(manifest));
  const [track] = readPdmx();
  const hash1 = hash(files[0]);
  const alias = 'https://midi.midicn.com/midi/' + hash1.slice(0, 2) + '/' + hash1 + '.mid';
  const sources = { pdmx: readPdmx(), midicn: [{ title: 'Legacy', artist: 'Piano', url: alias }] };
  const catalog = loadCatalog(source => sources[source] || []);
  assert.equal(catalog.rows.length, 2);
  assert.equal(catalog.playback.get(alias), catalog.playback.get(track.page));
  assert.equal(search(new URLSearchParams('source=midicn'), catalog).total, 1);
  const base = 'http://127.0.0.1:' + server.address().port;
  const results = await (await fetch(base + '/midi-search?source=pdmx&q=etude')).json();
  assert.equal(results.total, 2);
  assert.ok(results.availableSources.includes('pdmx'));
  for (const [i, song] of results.items.entries()) {
    assert.equal(song.page, 'https://musescore.com/user/1234/scores/' + (123 + i));
    assert.equal(song.url, song.page);
    assert.ok(!('packed' in song));
    const response = await fetch(base + '/midi-proxy?url=' + encodeURIComponent(song.url));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-MIDI-Library'), 'HIT');
    assert.equal(decodeURIComponent(response.headers.get('X-MIDI-Title')), song.title);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), files[i]);
  }
  console.log('PDMX range validation, deduplication, filtered search and local playback passed.');
} finally {
  server.close();
  server.closeIdleConnections?.();
  await rm(temp, { recursive: true, force: true });
}
