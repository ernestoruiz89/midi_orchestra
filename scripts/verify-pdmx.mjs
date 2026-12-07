import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openSync, closeSync, readSync } from 'node:fs';
import { basename } from 'node:path';
import { parseMidi } from 'midi-file';
import midi from '@tonejs/midi';
import { readPdmx } from '../server/pdmx.cjs';

// Decode every event with the player's underlying decoder. Also exercise the
// full Tone.js object model on a sample without retaining millions of objects.
function hasNotes(track) {
  let tick = 0;
  const starts = new Map();
  for (const event of track) {
    tick += event.deltaTime;
    const key = event.channel * 128 + event.noteNumber;
    if (event.type === 'noteOn' && event.velocity) starts.set(key, tick);
    if (event.type === 'noteOff' && starts.get(key) < tick) return true;
  }
  return false;
}

const songs = readPdmx().sort((a, b) => a.packed.offset - b.packed.offset);
assert.ok(songs.length, 'No PDMX library installed');
const tracks = new Set();
const urls = new Set();
const invalid = [];
const digest = createHash('sha256');
const pack = songs[0].packed.pack;
const fd = openSync(pack, 'r');
let position = 0;
try {
  for (const { url, packed: { offset, size, sha256 } } of songs) {
    assert.equal(offset, position);
    const bytes = Buffer.alloc(size);
    assert.equal(readSync(fd, bytes, 0, size, offset), size);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
    digest.update(bytes);
    position += size;
    tracks.add(sha256);
    urls.add(url);
    try {
      const decoded = parseMidi(bytes);
      if (!decoded.header.ticksPerBeat || !decoded.tracks.some(hasNotes)) invalid.push(url);
      else if (tracks.size % 500 === 1 || process.argv.includes('--full')) {
        const song = new midi.Midi(bytes);
        if (!Number.isFinite(song.duration) || song.duration <= 0) invalid.push(url);
      }
    } catch {
      invalid.push(url);
    }
    if (tracks.size % 10000 === 0) console.log('PDMX tracks checked:', tracks.size);
  }
} finally {
  closeSync(fd);
}
assert.equal(digest.digest('hex') + '.bin', basename(pack));
assert.equal(tracks.size, songs.length);
assert.equal(urls.size, songs.length);
if (invalid.length) console.error('Unplayable PDMX files:', invalid.slice(0, 20));
assert.equal(invalid.length, 0);
console.log('Verified', songs.length, 'distinct, playable PDMX MIDI files.');
