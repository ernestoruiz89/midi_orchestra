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
  let group = song.source === 'vgmusic' ? song.title.split(' — ')[0] : song.artist;
  // These two indexes often publish only a combined filename, without reliable artist metadata.
  if (!group && ['bitmidi', 'midis101'].includes(song.source)) {
    group = song.title.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || 'Unknown';
  }
  const key = crypto.createHash('sha256').update(song.url).digest('hex').slice(0, 16);
  const title = safeName(song.title, 52);
  return path.join(root, safeName(song.source, 20), safeName(group, 36), title + ' [' + key + '].mid');
}

// Preserve a human-readable path for each version while storing identical bytes
// only once. The hash links are outside the repository and have no .mid extension.
async function storeLibraryMidi(temp, destination) {
  const data = await fs.readFile(temp);
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  const folder = path.join(root, '.sha256', hash.slice(0, 2));
  const object = path.join(folder, hash);
  await fs.mkdir(folder, { recursive: true, mode: 0o750 });
  try {
    await fs.link(temp, object);
  } catch (error) {
    if (error.code === 'EEXIST') {
      // A locally modified or truncated link must never replace a good download.
      if (data.equals(await fs.readFile(object))) {
        await fs.unlink(temp);
        await fs.link(object, temp);
      } else {
        await fs.unlink(object);
        await fs.link(temp, object);
      }
    } else if (!['ENOTSUP', 'EPERM', 'EXDEV'].includes(error.code)) {
      throw error;
    }
  }
  await fs.rename(temp, destination);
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

module.exports = { libraryPath, validMidi, storeLibraryMidi };
