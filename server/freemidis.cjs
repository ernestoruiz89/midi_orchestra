const { Worker } = require('node:worker_threads');
const { once } = require('node:events');

async function readLimited(response, limit) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response) {
    bytes += chunk.length;
    if (bytes > limit) throw new Error('FreeMIDIs response exceeds its size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, bytes);
}

// Only installed catalog entries use this path. Follow the actual download link
// with its source page as referrer. Neither request may redirect off the site.
async function downloadFreeMidi(page, request, maxBytes) {
  if (!/^https:\/\/freemidis\.net\/[\w-]+\/[\w-][\w.-]*\/$/.test(page)) throw new Error('Invalid FreeMIDIs page.');
  const url = new URL(page);
  const html = await readLimited(await request(url, 0), 256 * 1024);
  const href = html.toString('utf8').match(/<a\b[^>]*\shref\s*=\s*["'](\/midi\/[\w-]+\/[\w.-]+\.rar)["']/i)?.[1];
  if (!href || href !== '/midi' + url.pathname.slice(0, -1) + '.rar') {
    throw new Error('FreeMIDIs download link unavailable.');
  }
  const archive = await readLimited(await request(new URL(href, url), 0, page), maxBytes);
  if (!archive.subarray(0, 6).equals(Buffer.from('Rar!\x1a\x07'))) throw new Error('Expected a RAR archive.');

  // Decode away from the proxy event loop. Never use archive paths on disk.
  const worker = new Worker(require.resolve('./unrar-midi.cjs'), {
    workerData: { archive, maxBytes },
    resourceLimits: { maxOldGenerationSizeMb: 64 }
  });
  const timeout = setTimeout(() => worker.terminate(), 5000);
  try {
    const [midi] = await Promise.race([
      once(worker, 'message'),
      once(worker, 'exit').then(() => { throw new Error('FreeMIDIs extraction stopped.'); })
    ]);
    return midi;
  } finally {
    clearTimeout(timeout);
    await worker.terminate();
  }
}

module.exports = { downloadFreeMidi };
