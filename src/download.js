// Large files arrive in pieces. Every finished piece stays in Cache Storage,
// so a broken download continues where it stopped.
const CACHE = 'engine-v1';
const at = (name) => new URL(`../engine/${name}`, import.meta.url).href;

/** `size` is the download, `raw` the network after decompression. */
export const SMALL = { parts: [at('small.bin.gz')], size: 3827339, raw: 4124446 };
export const HUMAN = { parts: [0, 1, 2, 3].map((n) => at(`human.part${n}`)), size: 99066230, raw: 107185997 };

export async function isDownloaded(file) {
  const cache = await caches.open(CACHE);
  return (await Promise.all(file.parts.map((url) => cache.match(url)))).every(Boolean);
}

export async function downloadParts(file, onProgress) {
  const cache = await caches.open(CACHE);
  let received = 0;
  for (const url of file.parts) {
    const kept = await cache.match(url);
    if (kept) {
      received += Number(kept.headers.get('X-Size'));
      onProgress(received, file.size);
      continue;
    }
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const chunks = [];
    let size = 0;
    for (const reader = response.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      onProgress(received + size, file.size);
    }
    await cache.put(url, new Response(new Blob(chunks), { headers: { 'X-Size': String(size) } }));
    received += size;
  }
}

/** Decompresses straight into one buffer: a phone has no room for copies.
 * Pieces that cannot be read are thrown away, so the next visit fetches them again. */
export async function readParts(file) {
  try { return await decompress(file); } catch (error) {
    const cache = await caches.open(CACHE);
    await Promise.all(file.parts.map((url) => cache.delete(url)));
    throw error;
  }
}

async function decompress(file) {
  const cache = await caches.open(CACHE);
  const urls = [...file.parts];
  let reader = null;
  const joined = new ReadableStream({
    async pull(controller) {
      for (;;) {
        if (!reader) {
          if (!urls.length) { controller.close(); return; }
          const response = await cache.match(urls.shift());
          if (!response) throw new Error('not downloaded');
          reader = response.body.getReader();
        }
        const { done, value } = await reader.read();
        if (!done) { controller.enqueue(value); return; }
        reader = null;
      }
    },
  });
  const out = new Uint8Array(file.raw);
  let offset = 0;
  for (const raw = joined.pipeThrough(new DecompressionStream('gzip')).getReader(); ;) {
    const { done, value } = await raw.read();
    if (done) break;
    out.set(value, offset);
    offset += value.length;
  }
  if (offset !== file.raw) throw new Error('damaged file');
  return out;
}
