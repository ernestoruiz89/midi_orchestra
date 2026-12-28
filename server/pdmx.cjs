const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// MuseScore links use either a numeric owner or a public profile name.
// The score ID stays the same across both forms.
function scoreReference(href) {
  if (typeof href !== 'string') return null;
  const match = href.match(/^https:\/\/(?:www\.)?musescore\.com\/(?:user\/([1-9]\d*)|[\w.-]+)\/scores\/([1-9]\d*)\/?$/);
  return match && { owner: match[1], id: match[2] };
}

function pdmxDirectory() {
  const library = process.env.MIDI_LIBRARY_DIR || path.join(os.homedir(), '.midi-orchestra', 'library');
  return process.env.PDMX_DIR || path.join(path.dirname(library), 'pdmx');
}

// Only the installed manifest selects a file and byte range. Never use a
// caller-supplied path, range, or score ID to access the pack.
function readPdmx(directory = pdmxDirectory()) {
  const file = path.join(directory, 'index.json');
  if (!fs.existsSync(file)) return [];
  const index = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (index.record !== '15571083' || !/^[a-f0-9]{64}\.bin$/.test(index.pack)) {
    throw new Error('Invalid PDMX manifest');
  }
  const pack = path.join(directory, index.pack);
  const stat = fs.statSync(pack);
  if (!stat.isFile() || stat.size !== index.bytes) throw new Error('Incomplete PDMX pack');
  return index.songs.map(({ id, owner, title, artist, license, offset, size, sha256 }) => {
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(owner) || owner <= 0 ||
        !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(size) || size < 22 ||
        size > 10 * 1024 * 1024 || offset + size > stat.size || !/^[a-f0-9]{64}$/.test(sha256) ||
        typeof title !== 'string' || !title || typeof artist !== 'string' ||
        !['Public Domain', 'CC0-1.0'].includes(license)) throw new Error('Invalid PDMX track');
    const page = 'https://musescore.com/user/' + owner + '/scores/' + id;
    return { title, artist, license, page, url: page, packed: { pack, offset, size, sha256 } };
  });
}

module.exports = { readPdmx, scoreReference };
