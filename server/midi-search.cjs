const fs = require('node:fs');
const path = require('node:path');

const sources = ['mutopia', 'wikimedia', 'midisaya', 'midicn', 'tanner', 'vgmusic'];
const pageSize = 20;
let catalog;

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function loadCatalog() {
  const playback = new Map();
  const lists = sources.map(source => {
    const file = path.join(__dirname, 'catalog', source + '.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')).map(song => {
      song.source = source;
      let remoteUrl = song.url;
      if (source === 'vgmusic') {
        // Shared links identify the HTML entry. Keep file paths out of the search response.
        song.url = song.page;
        remoteUrl = 'https://www.vgmusic.com' + song.file;
        delete song.file;
      }
      // Commons sometimes supplies a license notice or a guessed uploader as the artist.
      if (/^(No machine-readable author|Public domainPublic domain)/i.test(song.artist)) song.artist = '';
      playback.set(song.url, { song, url: remoteUrl });
      return {
        song,
        title: normalize(song.title),
        artist: normalize(song.artist),
        text: normalize([song.title, song.artist, song.detail].join(' '))
      };
    });
  });
  // Interleave libraries so the first page includes a sample of each.
  const rows = [];
  for (let i = 0; i < Math.max(...lists.map(list => list.length)); i++) {
    for (const list of lists) if (list[i]) rows.push(list[i]);
  }
  return { rows, playback };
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
  for (const row of catalog.rows) {
    if (source && row.song.source !== source) continue;
    if (query && !terms.every(term => row.text.includes(term))) continue;
    let rank = 0;
    if (query && row.title !== query) {
      if (row.title.startsWith(query)) rank = 1;
      else if (row.artist.startsWith(query)) rank = 2;
      else if (row.artist.includes(' ' + query)) rank = 3;
      else if (row.title.includes(query)) rank = 4;
      else rank = 5;
    }
    const group = groups[rank];
    if (group.total++ < offset + pageSize) group.items.push(row.song);
    total++;
  }
  const items = [];
  let skip = offset;
  for (const group of groups) {
    if (skip < group.total) items.push(...group.items.slice(skip, skip + pageSize - items.length));
    if (items.length === pageSize) break;
    skip = Math.max(0, skip - group.total);
  }
  return { total, pageSize, items };
}

module.exports = { search, catalogPlayback };
