import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import midi from '@tonejs/midi';
import { parseHTML } from 'linkedom';

const origin = 'https://zenpiano.art';
const mutopia = 'https://www.mutopiaproject.org';
const midiHosts = new Set([origin, 'https://media.zenpiano.art', mutopia,
  'https://musescore.com', 'https://cdn.musescore.com']);
const limit = 10 * 1024 * 1024;
const clean = text => (text || '').replace(/\s+/g, ' ').trim();

function sheetUrl(url) {
  const path = url.pathname.replace(/^\/en\//, '/');
  if (url.origin === origin && /^\/sheet\/[\w-]+$/.test(path)) return origin + path;
}

function links(document, base) {
  const result = [];
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (!URL.canParse(href, base)) continue;
    const url = new URL(href, base);
    if (url.username || url.password || url.hash) continue;
    result.push({ url, label: clean(a.textContent) });
  }
  return result;
}

export function listing(html) {
  const { document } = parseHTML(html);
  const heading = [...document.querySelectorAll('h2')].map(h => clean(h.textContent))
    .find(text => /^Browse [\d,]+ Sheets?$/i.test(text));
  const total = Number(heading?.replace(/\D/g, ''));
  const sheets = new Set(links(document, origin).map(({ url }) => sheetUrl(url)).filter(Boolean));
  if (!total || !sheets.size) throw new Error('Missing ZenPiano listings');
  return { total, sheets };
}

function isMidi(url) {
  return midiHosts.has(url.origin) && !url.search && /\.midi?$/i.test(url.pathname) &&
    (url.origin !== mutopia || url.pathname.startsWith('/ftp/'));
}

function downloadLink(anchors) {
  const downloads = anchors.filter(({ url, label }) => isMidi(url) && /^(?:download |original )?midi(?: file)?$/i.test(label));
  const files = new Set(downloads.map(link => link.url.href));
  if (files.size === 1) return downloads[0].url;
}

function isScore(url) {
  return url.origin === 'https://musescore.com' && !url.search && /^\/user\/\d+\/scores\/\d+\/?$/.test(url.pathname);
}

export function credit(html, page) {
  const { document } = parseHTML(html);
  if (!page) {
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') ||
      document.querySelector('meta[property="og:url"]')?.getAttribute('content');
    if (canonical) page = sheetUrl(new URL(canonical, origin));
    if (!page) throw new Error('Missing canonical ZenPiano sheet URL');
  }
  const anchors = links(document, page);
  const artist = anchors.find(({ url }) => url.origin === origin && /^\/(?:en\/)?artist\//.test(url.pathname))?.label || '';
  let title = clean(document.querySelector('h1')?.textContent);
  if (artist && title.endsWith(' by ' + artist)) title = title.slice(0, -4 - artist.length);
  if (!title) throw new Error('Missing ZenPiano sheet title at ' + page);
  const credits = anchors.filter(({ label }) => /^view the original (score|midi)$/i.test(label));
  const sources = new Set(credits.map(({ url }) => url.href));
  const original = sources.size === 1 ? credits[0].url : undefined;
  return { title, artist, page, original: credits.length ? original : downloadLink(anchors) };
}

async function download(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'MIDIOrchestra/1.0 (https://github.com/ernestoruiz89/midi_orchestra)' },
    signal: AbortSignal.timeout(20000), redirect: 'manual'
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return null;
    throw Object.assign(new Error(url + ' HTTP ' + response.status), { status: response.status });
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Oversized response from ' + url);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function validMidi(bytes) {
  if (!bytes || bytes.length < 22 || bytes.length > limit || bytes.toString('ascii', 0, 4) !== 'MThd' ||
      bytes.readUInt32BE(4) < 6 || bytes.readUInt32BE(4) > bytes.length - 16 ||
      bytes.readUInt16BE(8) > 2 || !bytes.readUInt16BE(10)) return false;
  try {
    return new midi.Midi(bytes).tracks.some(track => track.notes.some(note => note.duration > 0));
  } catch {
    return false;
  }
}

// Use the exact credited score, never a similarly named arrangement.
export async function originals(credits, fetchBytes = download) {
  const catalog = JSON.parse(await readFile(new URL('../server/catalog/mutopia.json', import.meta.url), 'utf8'));
  const known = new Map(catalog.flatMap(song => [[song.page, song], [song.url, song]]));
  const seen = new Set();
  const hashes = new Set();
  const songs = [];
  const scores = new Map();
  for await (const { title, artist, page, original } of credits) {
    if (!original) continue;
    // Older Mutopia credits also use HTTP or omit the www subdomain.
    const match = known.get(original.href.replace(/^https?:\/\/(?:www\.)?mutopiaproject\.org\//, mutopia + '/'));
    let url = match?.url;
    if (!url && isMidi(original)) url = original.href;
    if (!url && isScore(original)) {
      if (!scores.has(original.href)) {
        const score = await fetchBytes(original.href);
        const document = score && parseHTML(score.toString()).document;
        scores.set(original.href, document && downloadLink(links(document, original))?.href);
      }
      url = scores.get(original.href);
    }
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const bytes = await fetchBytes(url);
    if (!validMidi(bytes)) continue;
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (hashes.has(hash)) continue;
    hashes.add(hash);
    songs.push({ title, artist, page, url, originalPage: match?.page || original.href, license: match?.license });
  }
  return songs;
}

export async function* crawl(read) {
  const visited = new Set();
  let total;
  for (let page = 1; ; page++) {
    const url = origin + '/library' + (page === 1 ? '' : '?page=' + page);
    const data = listing((await read(url))?.toString() || '');
    total ??= data.total;
    if (data.total !== total) throw new Error('ZenPiano catalog changed during indexing');
    const before = visited.size;
    for (const sheet of data.sheets) {
      if (visited.has(sheet)) continue;
      visited.add(sheet);
      const html = await read(sheet);
      if (html) yield credit(html.toString(), sheet);
    }
    console.log('ZenPiano sheets checked', visited.size, '/', total);
    if (visited.size >= total) return;
    if (visited.size === before) throw new Error('Repeated ZenPiano listings at ' + url);
  }
}

async function* savedSheets(folder) {
  for (const name of (await readdir(folder)).sort()) {
    if (/\.html?$/i.test(name)) yield credit(await readFile(join(folder, name), 'utf8'));
  }
}

export async function zenpiano(folder = process.env.ZENPIANO_SHEETS, request = download) {
  const blocked = new Set();
  const read = async url => {
    const host = new URL(url).origin;
    if (blocked.has(host)) return null;
    if (request === download) await delay(800);
    try {
      return await request(url);
    } catch (error) {
      if (host === origin || ![403, 429].includes(error.status)) throw error;
      console.warn(error.message, '— skipping this provider for the rest of the run');
      blocked.add(host);
      return null;
    }
  };
  const songs = await originals(folder ? savedSheets(folder) : crawl(read), read);
  if (!songs.length) throw new Error('No playable ZenPiano originals found. Catalog unchanged.');
  // Saved pages and rate-limited providers only cover part of the library.
  if (folder || blocked.size) {
    const file = new URL('../server/catalog/zenpiano.json', import.meta.url);
    const prior = await readFile(file, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return '[]';
      throw error;
    });
    const updated = new Set(songs.map(song => song.page));
    return [...JSON.parse(prior).filter(song => !updated.has(song.page)), ...songs];
  }
  return songs;
}
