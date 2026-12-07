const fs = require('node:fs');
const path = require('node:path');

const sources = ['mutopia', 'wikimedia', 'midisaya', 'midicn', 'tanner', 'vgmusic',
  'metalmidi', 'midiworld', 'midis101', 'bitmidi', 'freemidis'];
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

function loadCatalog() {
  const playback = new Map();
  const groups = new Map();
  const bySource = new Map();
  const lists = sources.map(source => {
    const file = path.join(__dirname, 'catalog', source + '.json');
    const primary = [];
    const filtered = [];
    bySource.set(source, filtered);
    for (const song of JSON.parse(fs.readFileSync(file, 'utf8'))) {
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
      if (playback.has(song.url)) continue;
      const entry = { song, url: remoteUrl };
      playback.set(song.url, entry);
      if (source === 'bitmidi') playback.set(remoteUrl, entry);
      if (source === 'freemidis') playback.set(song.page.replace(/^https:/, 'http:'), entry);
      const key = identity(song);
      const existing = groups.get(key);
      if (existing) {
        const versions = existing.versions ??= [existing.song];
        if (versions.at(-1).source !== source) filtered.push(existing);
        versions.push(song);
        continue;
      }
      const row = {
        song,
        title: normalize(song.title),
        artist: normalize(song.artist),
        text: key
      };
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
  return { rows, bySource, playback };
}

function result(row, source) {
  if (!row.versions) return row.song;
  const versions = source ? row.versions.filter(song => song.source === source) : row.versions;
  const [song, ...alternatives] = versions;
  return alternatives.length ? { ...song, alternatives } : song;
}

function catalogPlayback(url) {
  catalog ??= loadCatalog();
  return catalog.playback.get(url);
}

function search(params) {
  const query = normalize((params.get('q') || '').slice(0, 100));
  const terms = query.split(' ');
  const source = params.get('source');
  const offset = Math.max(0, parseInt(params.get('offset'), 10) || 0);
  catalog ??= loadCatalog();
  // Rank once per hit, keeping just enough of each group to fill the requested page.
  const groups = Array.from({ length: 6 }, () => ({ total: 0, items: [] }));
  let total = 0;
  const rows = source ? catalog.bySource.get(source) || [] : catalog.rows;
  if (!query) {
    return { total: rows.length, pageSize, items: rows.slice(offset, offset + pageSize).map(row => result(row, source)) };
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
  return { total, pageSize, items: items.map(row => result(row, source)) };
}

module.exports = { search, catalogPlayback, identity };
