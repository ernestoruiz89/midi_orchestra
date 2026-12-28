const fs = require('node:fs');
const path = require('node:path');
const { readPdmx, scoreReference } = require('./pdmx.cjs');

const sources = ['mutopia', 'wikimedia', 'midisaya', 'pdmx', 'midicn', 'tanner', 'vgmusic',
  'metalmidi', 'midiworld', 'midis101', 'bitmidi', 'freemidis', 'zenpiano'];
const pageSize = 20;
let catalog;

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Some catalogs combine artist and song in one field. Keep arrangement numbers,
// performer and instrument credits so distinct versions remain distinguishable.
function identity(song) {
  const text = [song.artist, song.title, song.detail].filter(Boolean).join(' ');
  return normalize(text) || song.url;
}

function readSource(source) {
  if (source === 'pdmx') {
    try {
      return readPdmx();
    } catch (error) {
      console.error('PDMX unavailable:', error.message);
      return [];
    }
  }
  const file = path.join(__dirname, 'catalog', source + '.json');
  if (source === 'zenpiano' && !fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function searchRow(song, text) {
  if (song.source === 'pdmx') text += ' pdmx musescore';
  return { song, title: normalize(song.title), artist: normalize(song.artist), text };
}

function loadCatalog(read = readSource) {
  const playback = new Map();
  const groups = new Map();
  const bySource = new Map();
  const packedByHash = new Map();
  const packedByScore = new Map();
  const lists = sources.map(source => {
    const primary = [];
    const filtered = [];
    const aliases = new Map();
    bySource.set(source, filtered);
    for (const record of read(source)) {
      let song = record;
      if (source === 'zenpiano' && record.score) {
        const ref = scoreReference(record.score);
        const match = ref && packedByScore.get(ref.id);
        if (!match || (ref.owner && ref.owner !== scoreReference(match.song.page).owner)) continue;
        // Every credited sheet can be pasted as a URL. Only list the same
        // arrangement once even if ZenPiano offers multiple difficulty levels.
        playback.set(record.page, match);
        if (match.song.zenPianoPage) continue;
        match.song.zenPianoPage = record.page;
        const row = groups.get(identity(match.song));
        row.text += ' zenpiano ' + identity(record);
        song = { ...record, url: match.song.url, license: match.song.license };
      }
      const packed = song.packed;
      if (packed) delete song.packed;
      song.source = source;
      song.url ??= song.page;
      let remoteUrl = song.url;
      if (source === 'vgmusic') {
        // Shared links identify the HTML entry. Keep file paths out of the search response.
        song.url = song.page;
        remoteUrl = 'https://www.vgmusic.com' + song.file;
        delete song.file;
      } else if (source === 'bitmidi') {
        // Keep existing links and library keys stable, even when a page is unavailable.
        if (!Number.isSafeInteger(song.id) || song.id < 1) continue;
        remoteUrl = 'https://bitmidi.com/uploads/' + song.id + '.mid';
        delete song.id;
      }
      // Commons sometimes supplies a license notice or a guessed uploader as the artist.
      if (/^(No machine-readable author|Public domainPublic domain)/i.test(song.artist)) song.artist = '';
      if (source === 'midicn' || source === 'zenpiano') {
        // midicn URLs contain the SHA-256 of the exact MIDI. Keep older shared
        // URLs and the source filter working, without a second result or copy.
        const hash = source === 'midicn' && song.url.match(/\/([a-f0-9]{64})\.mid$/)?.[1];
        const original = hash ? packedByHash.get(hash) : playback.get(song.url);
        if (original) {
          playback.set(song.url, original);
          if (source === 'zenpiano') playback.set(song.page, original);
          const key = identity(song);
          const alias = aliases.get(key);
          if (alias) {
            (alias.versions ??= [alias.song]).push(song);
          } else {
            const row = searchRow(song, key);
            aliases.set(key, row);
            filtered.push(row);
          }
          continue;
        }
      }
      if (playback.has(song.url)) continue;
      const entry = { song, url: remoteUrl };
      if (packed) {
        entry.packed = packed;
        packedByHash.set(packed.sha256, entry);
        packedByScore.set(scoreReference(song.page).id, entry);
      }
      playback.set(song.url, entry);
      if (source === 'zenpiano') playback.set(song.page, entry);
      if (source === 'bitmidi') playback.set(remoteUrl, entry);
      if (source === 'freemidis') playback.set(song.page.replace(/^https:/, 'http:'), entry);
      const key = identity(song);
      const existing = groups.get(key);
      if (existing) {
        if (source === 'pdmx' && !existing.text.endsWith(' pdmx musescore')) existing.text += ' pdmx musescore';
        const versions = existing.versions ??= [existing.song];
        if (versions.at(-1).source !== source) filtered.push(existing);
        versions.push(song);
        continue;
      }
      const row = searchRow(song, key);
      groups.set(key, row);
      primary.push(row);
      filtered.push(row);
    }
    return primary;
  });
  // Interleave libraries so the first page includes a sample of each.
  const rows = [];
  for (let i = 0; i < Math.max(...lists.map(list => list.length)); i++) {
    for (const list of lists) if (list[i]) rows.push(list[i]);
  }
  const availableSources = sources.filter(source => bySource.get(source).length);
  return { rows, bySource, playback, availableSources };
}

function result(row, source) {
  if (!row.versions) return row.song;
  const versions = source ? row.versions.filter(song => song.source === source) : row.versions;
  const [song, ...alternatives] = versions;
  return alternatives.length ? { ...song, alternatives } : song;
}

function getCatalog() {
  return catalog ??= loadCatalog();
}

function catalogPlayback(url) {
  return getCatalog().playback.get(url);
}

function search(params, index = getCatalog()) {
  const query = normalize((params.get('q') || '').slice(0, 100));
  const terms = query.split(' ');
  const source = params.get('source');
  const offset = Math.max(0, parseInt(params.get('offset'), 10) || 0);
  // Rank once per hit, keeping just enough of each group to fill the requested page.
  const groups = Array.from({ length: 6 }, () => ({ total: 0, items: [] }));
  let total = 0;
  const rows = source ? index.bySource.get(source) || [] : index.rows;
  const availableSources = index.availableSources;
  if (!query) {
    return { total: rows.length, pageSize, availableSources, items: rows.slice(offset, offset + pageSize).map(row => result(row, source)) };
  }
  for (const row of rows) {
    if (!terms.every(term => row.text.includes(term))) continue;
    let rank = 0;
    if (row.title !== query && row.text !== query) {
      if (row.title.startsWith(query)) rank = 1;
      else if (row.artist.startsWith(query)) rank = 2;
      else if (row.artist.includes(' ' + query)) rank = 3;
      else if (row.title.includes(query)) rank = 4;
      else rank = 5;
    }
    const group = groups[rank];
    if (group.total++ < offset + pageSize) group.items.push(row);
    total++;
  }
  const items = [];
  let skip = offset;
  for (const group of groups) {
    if (skip < group.total) items.push(...group.items.slice(skip, skip + pageSize - items.length));
    if (items.length === pageSize) break;
    skip = Math.max(0, skip - group.total);
  }
  return { total, pageSize, availableSources, items: items.map(row => result(row, source)) };
}

module.exports = { search, catalogPlayback, identity, loadCatalog };
