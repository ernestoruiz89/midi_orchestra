const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const root = process.env.MIDI_LIBRARY_DIR || path.join(os.homedir(), '.midi-orchestra', 'library');

function safeName(value, limit) {
  const clean = value.normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim();
  const name = Array.from(clean).slice(0, limit).join('').replace(/^[. ]+|[. ]+$/g, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return '_' + name;
  return name || 'Unknown';
}

// The proxy passes only records from the installed catalog, never caller-supplied path components.
function libraryPath(song) {
  const group = song.source === 'vgmusic' ? song.title.split(' — ')[0] : song.artist;
  const key = crypto.createHash('sha256').update(song.url).digest('hex').slice(0, 16);
  const title = safeName(song.title, 52);
  return path.join(root, safeName(song.source, 20), safeName(group, 36), title + ' [' + key + '].mid');
}

async function validMidi(file, maxBytes) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 22 || stat.size > maxBytes) return false;
    const header = Buffer.alloc(14);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return bytesRead === 14 && header.toString('ascii', 0, 4) === 'MThd' &&
      header.readUInt32BE(4) >= 6 && header.readUInt32BE(4) <= stat.size - 16 &&
      header.readUInt16BE(8) <= 2 && header.readUInt16BE(10) > 0;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  } finally {
    await handle?.close();
  }
}

module.exports = { libraryPath, validMidi };
