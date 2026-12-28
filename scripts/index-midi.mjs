import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseHTML } from 'linkedom';
import { availableMidiWorldSongs } from './midiworld-availability.mjs';
import { zenpiano } from './zenpiano.mjs';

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

async function freemidis() {
  const origin = 'https://freemidis.net';
  const { document } = parseHTML(await read(origin + '/'));
  const count = Number(document.title.match(/([\d.,]+) Free MIDIs/i)?.[1].replace(/\D/g, ''));
  const artists = Array.from(document.querySelectorAll('#categorylist a[href]'));
  if (!count || !artists.length) throw new Error('Missing FreeMIDIs directory');
  const cache = new URL('../../node_modules/.cache/midi-index/freemidis/', output);
  await mkdir(cache, { recursive: true });
  const rows = [];
  // Resume interrupted runs without reloading artist pages. Only fetch listings.
  for (let i = 0; i < artists.length; i += 3) {
    const batch = await Promise.all(artists.slice(i, i + 3).map(async (link, index) => {
      const path = link.getAttribute('href');
      if (!/^\/[\w-]+\/$/.test(path)) throw new Error('Unexpected FreeMIDIs artist: ' + path);
      const file = new URL(count + '-' + path.slice(1, -1) + '.json', cache);
      try {
        if (Date.now() - (await stat(file)).mtimeMs < 24 * 60 * 60 * 1000) {
          return JSON.parse(await readFile(file, 'utf8'));
        }
      } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
      }
      await delay(250 * (index + 1));
      const listing = parseHTML(await read(origin + path)).document;
      const artist = clean(link.textContent);
      const songs = Array.from(listing.querySelectorAll('#midilist a[href]'), a => {
        const href = a.getAttribute('href');
        const page = new URL(href, origin);
        if (page.origin !== origin || !page.pathname.startsWith(path) ||
            !/^\/[^/]+\/[^/]+\/$/.test(page.pathname) || page.search || page.hash) {
          throw new Error('Unexpected FreeMIDIs song: ' + href);
        }
        const title = clean(decodeURIComponent(page.pathname.split('/')[2]).replaceAll('_', ' '));
        return { title: title || clean(a.textContent), artist, page: page.href };
      });
      if (!songs.length) throw new Error('Empty FreeMIDIs listing for ' + artist);
      await writeFile(file, JSON.stringify(songs));
      return songs;
    }));
    rows.push(...batch.flat());
    if (i % 150 === 0) console.log('FreeMIDIs artist', i + batch.length, '/', artists.length);
  }
  const unique = new Set(rows.map(song => song.page)).size;
  // The homepage headline lags the individual listings. Keep additional song pages.
  if (unique < count) throw new Error('Expected at least ' + count + ' FreeMIDIs songs, found ' + unique);
  for (const song of rows) {
    // Some artist lists include .kar and .mid versions of the same song.
    song.title = song.title.replace(midiExtension, '').replace(/\.+$/, '').trim();
    if (!song.title || !song.artist || !/^https:\/\/freemidis\.net\/[\w-]+\/[\w-][\w.-]*\/$/.test(song.page)) {
      throw new Error('Invalid FreeMIDIs listing: ' + song.page);
    }
  }
  return rows;
}

async function midiworld() {
  // The public search lists 30 songs per page and links directly to each download ID.
  const origin = 'https://www.midiworld.com';
  const songs = [];
  let page = origin + '/search/?q=%25';
  const visited = new Set();
  while (page) {
    if (visited.has(page)) throw new Error('Repeated MIDIWorld page: ' + page);
    visited.add(page);
    const { document } = parseHTML(await read(page));
    const links = document.querySelectorAll('a[href*="/download/"]');
    if (!links.length) throw new Error('Missing MIDIWorld listings: ' + page);
    for (const link of links) {
      const url = new URL(link.href, page);
      if (url.origin !== origin || !/^\/download\/\d+$/.test(url.pathname)) continue;
      const label = clean(link.previousSibling?.textContent || '').replace(/\s*-$/, '').trim();
      // Only the final group names the artist. Earlier groups often name an arrangement.
      const parts = label.match(/^(?:(.+)\s+)?\(((?:[^()]|\([^()]*\))+)\)$/);
      const title = parts ? (parts[1] || 'MIDIWorld #' + url.pathname.split('/').pop()) : label;
      if (title) songs.push({ title: clean(title), artist: clean(parts?.[2] || ''), url: url.href, page });
    }
    const next = Array.from(document.querySelectorAll('a.nomark')).find(a => /next/i.test(a.textContent));
    if (!next) break;
    const target = new URL(next.getAttribute('href'), page);
    if (target.origin !== origin || !/^\/search\/\d+\/$/.test(target.pathname)) throw new Error('Unexpected MIDIWorld page');
    target.searchParams.set('q', '%');
    page = target.href;
    if (visited.size % 50 === 0) console.log('MIDIWorld pages', visited.size);
    await delay(350);
  }
  return availableMidiWorldSongs(songs, userAgent);
}

async function metalmidi() {
  const origin = 'https://metal-midi.grahamdowney.com';
  const artists = {
    blacksabbath: 'Black Sabbath', carcass: 'Carcass', cob: 'Children of Bodom', cof: 'Cradle of Filth',
    judaspriest: 'Judas Priest', megadeth: 'Megadeth', metallica: 'Metallica', OMC: "Old Man's Child",
    other: 'Overkill', ozzy: 'Ozzy Osbourne', pantera: 'Pantera', sepultura: 'Sepultura',
    slayer: 'Slayer', TON: 'Type O Negative'
  };
  const songs = [];
  for (const path of ['/midi.html', '/isanmusic.webs.com/metallica.html']) {
    const page = origin + path;
    const { document } = parseHTML((await read(page)).replace(/\bHREF=/g, 'href='));
    for (const a of document.querySelectorAll('a[href]')) {
      const url = new URL(a.href.replace(/(?:%20|\s)+$/gi, ''), page);
      const artist = artists[url.pathname.match(/\/midi\/([^/]+)\//)?.[1]];
      if (url.origin !== origin || !artist || !midiExtension.test(url.pathname)) continue;
      songs.push({ title: clean(a.textContent), artist, url: url.href, page });
    }
  }
  return songs;
}

async function bitmidi() {
  // The sitemap only has page URLs. Capture the matching download IDs from
  // BitMidi's paginated metadata so playback never needs to scrape a song page.
  const origin = 'https://bitmidi.com';
  const getPage = async page => JSON.parse(await read(
    origin + '/api/midi/all?orderBy=id&pageSize=50&page=' + page
  )).result;
  const first = await getPage(0);
  const { total, pageTotal } = first;
  if (!Number.isSafeInteger(total) || pageTotal !== Math.ceil(total / 50)) throw new Error('Invalid BitMidi pagination');
  const cache = new URL('../../node_modules/.cache/midi-index/bitmidi/', output);
  await mkdir(cache, { recursive: true });
  const revision = first.results[0].id + '-' + total;
  const rows = [];
  let next = 0;
  let failed;
  async function worker() {
    while (!failed && next < pageTotal) {
      const page = next++;
      const file = new URL(revision + '-' + page + '.json', cache);
      try {
        rows[page] = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        const data = page === 0 ? first : await getPage(page);
        if (data.total !== total || data.query.page !== page || !data.results.length) {
          throw new Error('BitMidi catalog changed at page ' + page);
        }
        rows[page] = data.results.map(({ id, slug, url, downloadUrl, plays }) => {
          if (!Number.isSafeInteger(id) || id < 1 || downloadUrl !== '/uploads/' + id + '.mid' ||
              !slug || url !== '/' + slug || new URL(url, origin).href !== origin + url) {
            throw new Error('Invalid BitMidi metadata for ' + slug);
          }
          return { id, slug, plays };
        });
        await writeFile(file, JSON.stringify(rows[page]));
        await delay(350);
      }
      if (page % 200 === 0) console.log('BitMidi page', page, '/', pageTotal);
    }
  }
  await Promise.all([0, 250, 500].map(async ms => {
    await delay(ms);
    try { await worker(); } catch (error) { failed = error; }
  }));
  if (failed) throw failed;
  const entries = rows.flat();
  if (new Set(entries.map(item => item.slug)).size !== total || new Set(entries.map(item => item.id)).size !== total) {
    throw new Error('Incomplete BitMidi mapping');
  }
  return entries.sort((a, b) => b.plays - a.plays).map(({ id, slug }) => {
    const title = slug.replace(/-mid(?=$|-\d+$)/, '').replace(/[-_]+/g, ' ')
      .trim().replace(/\b[a-z]/g, letter => letter.toUpperCase());
    return { title: title || slug, artist: '', page: origin + '/' + slug, id };
  });
}

async function midis101() {
  const origin = 'https://midis101.com';
  const first = parseHTML(await read(origin + '/search/%20')).document;
  const last = Array.from(first.querySelectorAll('a.page-link')).find(a => clean(a.textContent) === 'Last');
  const pages = Number(last?.href.match(/\/pg-(\d+)$/)?.[1]);
  if (!pages) throw new Error('Missing Midis101 pagination');
  const cache = new URL('../../node_modules/.cache/midi-index/midis101/', output);
  await mkdir(cache, { recursive: true });
  // Checkpoint parsed listings. Repeated runs resume interrupted work without downloading music.
  const version = first.querySelector('a[href^="/free-midi/"]').href.match(/\/free-midi\/(\d+)/)[1];
  const rows = [];
  let next = 1;
  let finished = 0;
  let failed;
  async function worker() {
    while (!failed && next <= pages) {
      const page = next++;
      const file = new URL(version + '-' + page + '.json', cache);
      try {
        rows[page] = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        const doc = page === 1 ? first : parseHTML(await read(new URL(last.href.replace(/\d+$/, page), origin))).document;
        const songs = [];
        for (const a of doc.querySelectorAll('a[href^="/free-midi/"]')) {
          const slug = a.href.slice('/free-midi/'.length);
          if (!/^\d+[-\w%+.]*$/.test(slug)) throw new Error('Unexpected Midis101 slug: ' + slug);
          const title = clean(a.textContent) || slug;
          songs.push({ title, artist: '', page: origin + a.href, url: origin + '/download/' + slug });
        }
        if (!songs.length) throw new Error('Empty Midis101 page ' + page);
        rows[page] = songs;
        await writeFile(file, JSON.stringify(songs));
        await delay(300);
      }
      if (++finished % 100 === 0) console.log('Midis101 pages', finished, '/', pages);
    }
  }
  await Promise.all([0, 230, 460].map(async ms => {
    await delay(ms);
    try { await worker(); } catch (error) { failed = error; }
  }));
  if (failed) throw failed;
  return rows.flat();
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
const sources = { mutopia, wikimedia, midisaya, tanner, vgmusic, midicn, midis101, midiworld, metalmidi, bitmidi, freemidis, zenpiano };
const minimum = {
  mutopia: 1500, wikimedia: 6000, midisaya: 2000, tanner: 40, vgmusic: 27000, midicn: 70000,
  midis101: 90000, midiworld: 5000, metalmidi: 240, bitmidi: 110000, freemidis: 6000, zenpiano: 1
};
const requested = process.argv.slice(2);
// ZenPiano requires individual score checks and may rate-limit automated clients.
const jobs = requested.length ? requested : Object.keys(sources).filter(source => source !== 'zenpiano');
const results = await Promise.allSettled(jobs.map(async source => {
  if (!Object.hasOwn(sources, source)) throw new Error('Unknown source ' + source);
  const songs = await sources[source]();
  const unique = [...new Map(songs.map(song => [song.url || song.page, song])).values()];
  if (unique.length < minimum[source]) throw new Error('Incomplete index for ' + source + ' (' + unique.length + ')');
  const target = new URL(source + '.json', output);
  const temp = new URL(source + '.json.tmp', output);
  await writeFile(temp, '[\n' + unique.map(song => JSON.stringify(song)).join(',\n') + '\n]\n');
  await rename(temp, target);
  console.log(source, unique.length, source === 'zenpiano' ? 'sheet references indexed' : 'MIDI files indexed');
}));
for (const job of results) {
  if (job.status === 'rejected') {
    console.error(job.reason);
    process.exitCode = 1;
  }
}
