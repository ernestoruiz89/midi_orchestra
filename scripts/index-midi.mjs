import { mkdir, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseHTML } from 'linkedom';

const output = new URL('../server/catalog/', import.meta.url);
const userAgent = 'MIDIOrchestra/1.0 (https://github.com/ernestoruiz89/midi_orchestra)';
const midiExtension = /\.(?:midi?|kar)$/i;
const clean = value => value.replace(/\s+/g, ' ').trim();

async function read(url) {
  for (let attempt = 0; ; attempt++) {
    let retryAfter = 0;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(25000) });
      if (res.ok) return await res.text();
      retryAfter = Number(res.headers.get('retry-after')) || 0;
      await res.body?.cancel();
      throw new Error(url + ' HTTP ' + res.status);
    } catch (error) {
      if (attempt >= 3) throw error;
      await delay(1000 * Math.max(retryAfter, 2 ** (attempt + 1)));
    }
  }
}

async function mutopia() {
  const origin = 'https://www.mutopiaproject.org';
  const songs = [];
  for (let start = 0; ; start += 10) {
    const page = origin + '/cgibin/make-table.cgi?startat=' + start + '&preview=0';
    const { document } = parseHTML(await read(page));
    const tables = document.querySelectorAll('table.result-table');
    if (!tables.length) throw new Error('Missing Mutopia listings at ' + page);
    for (const table of tables) {
      const midi = Array.from(table.querySelectorAll('a')).find(a => midiExtension.test(a.href));
      const info = table.querySelector('a[href*="piece-info.cgi?id="]');
      if (!midi || !info) continue; // Some works are distributed only as ZIP archives.
      const url = new URL(midi.href, page);
      if (url.origin !== origin || !url.pathname.startsWith('/ftp/')) continue;
      const cells = Array.from(table.querySelectorAll('td'), cell => clean(cell.textContent));
      songs.push({
        title: cells[0], artist: cells[1].replace(/^by /, ''), detail: cells[4].replace(/^for /, ''),
        license: cells[9].replace('Creative Commons Attribution-ShareAlike', 'CC BY-SA').replace('Creative Commons Attribution', 'CC BY'),
        url: url.href, page: new URL(info.href, page).href
      });
    }
    if (!document.querySelector('a[href*="startat=' + (start + 10) + '&"]')) break;
    if (start % 250 === 0) console.log('Mutopia offset', start);
    await delay(650);
  }
  return songs;
}

async function wikimedia() {
  const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
  endpoint.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search',
    gsrnamespace: '6', gsrsearch: 'filemime:midi', gsrsort: 'create_timestamp_asc',
    gsrlimit: '50', prop: 'imageinfo', iiprop: 'url|mime|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName'
  });
  const songs = [];
  for (;;) {
    const data = JSON.parse(await read(endpoint));
    if (!data.query?.pages) throw new Error(data.error?.info || 'Missing Commons results');
    for (const file of data.query.pages) {
      const info = file.imageinfo?.[0];
      if (!info || !midiExtension.test(file.title)) continue;
      const url = new URL(info.url);
      if (url.origin !== 'https://upload.wikimedia.org') continue;
      const metadata = info.extmetadata || {};
      const { document } = parseHTML('<div>' + (metadata.Artist?.value || '') + '</div>');
      document.querySelectorAll('style, script, .noprint, .metadata').forEach(node => node.remove());
      songs.push({
        title: file.title.replace(/^File:/, '').replace(midiExtension, ''),
        artist: clean(document.firstElementChild.textContent),
        license: metadata.LicenseShortName?.value || '',
        url: url.origin + url.pathname, page: 'https://commons.wikimedia.org/?curid=' + file.pageid
      });
    }
    if (!data.continue) break;
    for (const [key, value] of Object.entries(data.continue)) endpoint.searchParams.set(key, value);
    if (data.continue.gsroffset % 500 === 0) console.log('Commons offset', data.continue.gsroffset);
    await delay(900);
  }
  return songs;
}

async function midisaya() {
  const repo = 'wachin/midisaya-backup';
  const tree = JSON.parse(await read('https://api.github.com/repos/' + repo + '/git/trees/main?recursive=1'));
  if (tree.truncated) throw new Error('Incomplete Midisaya tree');
  const base = 'https://raw.githubusercontent.com/' + repo + '/' + tree.sha + '/';
  const table = await read(base + 'midisaya.com/midisaya-tabla.md');
  const entries = new Map();
  for (const row of table.split('\n')) {
    const [, id, title, artist, sequencer, style] = row.split('|').map(clean);
    if (/^\d+$/.test(id)) entries.set(id, { title, artist, sequencer, style });
  }
  // GitHub lists Autores first. Prefer these descriptive paths over the numeric copies.
  const songs = new Map();
  for (const file of tree.tree) {
    if (file.type !== 'blob' || !midiExtension.test(file.path) || songs.has(file.sha)) continue;
    const path = file.path.split('/').map(encodeURIComponent).join('/');
    const name = file.path.split('/').pop().replace(midiExtension, '');
    const [, id, variant] = name.match(/^(\d+)(M?)\b/i) || [];
    const metadata = entries.get(id);
    const parts = name.replace(/^\d+M?\s+/i, '').split(/\s*\(MIDI/i)[0].split(' - ');
    const artistFirst = file.path.startsWith('Varios/Otros/') || file.path.startsWith('Varios/karaoplay.com/');
    const artist = parts.length > 1 ? (artistFirst ? parts.shift() : parts.pop()) : '';
    const title = parts.join(' - ');
    const detail = [id && '#' + id + variant, metadata?.style, metadata?.sequencer].filter(Boolean);
    const numberOnly = /^\d+M?$/i.test(title) && !metadata;
    songs.set(file.sha, {
      title: numberOnly ? 'Midisaya #' + title : metadata?.title || title || name,
      artist: metadata?.artist || artist || (file.path.startsWith('Autores/') ? file.path.split('/')[1] : ''),
      detail: numberOnly ? '' : detail.join(' · '),
      url: base + path, page: 'https://github.com/' + repo + '/blob/' + tree.sha + '/' + path
    });
  }
  return [...songs.values()];
}

async function tanner() {
  const repo = 'tannerhelland/free-music';
  const tree = JSON.parse(await read('https://api.github.com/repos/' + repo + '/git/trees/HEAD?recursive=1'));
  if (tree.truncated) throw new Error('Incomplete Tanner Helland tree');
  return tree.tree.filter(file => file.type === 'blob' && midiExtension.test(file.path)).map(file => ({
    title: file.path.split('/').pop().replace(midiExtension, ''),
    artist: 'Tanner Helland',
    license: 'CC BY 4.0',
    url: 'https://raw.githubusercontent.com/' + repo + '/' + tree.sha + '/' + file.path.split('/').map(encodeURIComponent).join('/'),
    page: 'https://github.com/' + repo
  }));
}

async function vgmusic() {
  const origin = 'https://www.vgmusic.com';
  const { document } = parseHTML(await read(origin));
  const systems = new Map(Array.from(document.querySelectorAll('a[href^="/music/"]'),
    a => [new URL(a.href, origin).href, clean(a.textContent)]));
  const songs = [];
  for (const [page, system] of systems) {
    const listing = parseHTML(await read(page)).document;
    let game = '';
    for (const row of listing.querySelectorAll('tr')) {
      if (row.classList.contains('gameheader')) {
        game = clean(row.textContent);
        continue;
      }
      const link = row.querySelector('td a[href]');
      const info = row.querySelector('.comments a[href^="/file/"]');
      if (!link || !info || !midiExtension.test(link.href)) continue;
      const file = new URL(link.href, page);
      const entry = new URL(info.href, page);
      if (file.origin !== origin || !file.pathname.startsWith('/music/') ||
          entry.origin !== origin || !/^\/file\/[0-9a-f]{32}\.html$/.test(entry.pathname)) continue;
      // Use the individual HTML entry for sharing and attribution. Only the server needs the path.
      songs.push({
        title: [game, clean(link.textContent)].filter(Boolean).join(' — '),
        artist: clean(row.querySelectorAll('td')[2]?.textContent || ''),
        detail: system,
        page: origin + entry.pathname,
        file: file.pathname
      });
    }
    console.log('VGMusic', system, songs.length);
    await delay(850);
  }
  return songs;
}

const datasets = {
  abcmisc: 'ABC Misc', atepp: 'ATEPP', cyberhymnal: 'The Cyber Hymnal', essen: 'Essen Folk Songs',
  giantmidi: 'GiantMIDI-Piano', groove: 'Groove MIDI Dataset', m21: 'music21 CoreCorpus',
  musicnet: 'MusicNet', mutopia: 'Mutopia Project', norbeck: 'Norbeck', nottingham: 'Nottingham',
  oga: 'OpenGameArt.org', openscore: 'OpenScore Lieder', pdmx: 'PDMX',
  thesession: 'TheSession.org', wikifonia: 'Wikifonia'
};

async function midicn() {
  const library = 'https://lib.midicn.com/';
  const catalog = JSON.parse(await read('https://raw.githubusercontent.com/midicn/midi-library/main/meta/catalog.json'));
  const locator = JSON.parse(await read(library + 'data/midi-locator.json'));
  if (locator.schema !== 1 || Object.keys(locator.buckets).length !== 256) throw new Error('Unknown midicn locator');
  const origins = new Set(['https://zip.midicn.com', 'https://midi.midicn.com', 'https://lib.midicn.com']);
  // Join the publisher's content-addressed files to the open (C1) catalog by path.
  const media = new Map();
  for (const { origin, index } of Object.values(locator.buckets)) {
    if (!origins.has(origin) || !origins.has(new URL(index).origin)) throw new Error('Unknown midicn origin');
    const bucket = JSON.parse(await read(index));
    for (const [file, [hash, size]] of Object.entries(bucket)) {
      if (!file.startsWith('main/') || !/^[0-9a-f]{64}$/.test(hash) || size > 10 * 1024 * 1024) continue;
      media.set(file, origin + '/midi/' + hash.slice(0, 2) + '/' + hash + '.mid');
    }
    await delay(230);
  }
  const songs = [];
  for (const track of catalog.tracks) {
    if (track.z !== 'main') continue;
    const url = media.get(track.f);
    if (!url) throw new Error('Missing midicn file for ' + track.id);
    const dataset = datasets[track.id.split('-')[0]];
    if (!dataset) throw new Error('Unknown midicn dataset for ' + track.id);
    songs.push({
      title: clean(track.t),
      artist: clean(track.cn || '').replace('传统曲调 Traditional', 'Traditional'),
      detail: [dataset, track.i?.replaceAll('_', ' '), track.perf].filter(Boolean).join(' · '),
      license: track.l, url, page: library + '?play=' + encodeURIComponent(track.id)
    });
  }
  return songs;
}

await mkdir(output, { recursive: true });
const sources = { mutopia, wikimedia, midisaya, tanner, vgmusic, midicn };
const minimum = { mutopia: 1500, wikimedia: 6000, midisaya: 2000, tanner: 40, vgmusic: 27000, midicn: 70000 };
const requested = process.argv.slice(2);
const jobs = requested.length ? requested : Object.keys(sources);
const results = await Promise.allSettled(jobs.map(async source => {
  if (!Object.hasOwn(sources, source)) throw new Error('Unknown source ' + source);
  const songs = await sources[source]();
  const unique = [...new Map(songs.map(song => [song.url || song.page, song])).values()];
  if (unique.length < minimum[source]) throw new Error('Incomplete index for ' + source + ' (' + unique.length + ')');
  const target = new URL(source + '.json', output);
  const temp = new URL(source + '.json.tmp', output);
  await writeFile(temp, '[\n' + unique.map(song => JSON.stringify(song)).join(',\n') + '\n]\n');
  await rename(temp, target);
  console.log(source, unique.length, 'MIDI files indexed');
}));
for (const job of results) {
  if (job.status === 'rejected') {
    console.error(job.reason);
    process.exitCode = 1;
  }
}
