const { parentPort, workerData } = require('node:worker_threads');
const { createExtractorFromData } = require('node-unrar-js');

async function extractMidi({ archive, maxBytes }) {
  const extractor = await createExtractorFromData({ data: archive });
  const { arcHeader, fileHeaders } = extractor.getFileList();
  if (arcHeader.flags.volume || arcHeader.flags.headerEncrypted) throw new Error('Unsupported RAR archive.');
  let track;
  let entries = 0;
  let total = 0;
  for (const header of fileHeaders) {
    const { name, flags, unpSize } = header;
    if (++entries > 32 || !Number.isSafeInteger(unpSize) || unpSize < 0 || (total += unpSize) > maxBytes) {
      throw new Error('RAR contents exceed extraction limits.');
    }
    if (!track && !flags.directory && !flags.encrypted && /\.(?:midi?|kar)$/i.test(name)) track = header;
  }
  if (!track || track.unpSize < 22) throw new Error('No playable MIDI in FreeMIDIs archive.');
  const [file] = Array.from(extractor.extract({ files: [track.name] }).files);
  if (file?.extraction?.length !== track.unpSize) throw new Error('Incomplete FreeMIDIs file.');
  return file.extraction;
}

extractMidi(workerData).then(midi => parentPort.postMessage(midi, [midi.buffer]));
