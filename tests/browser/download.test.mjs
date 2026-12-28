import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helpers.mjs';

test('받다가 끊기면 나머지 조각만 다시 받는다', async () => {
  const seen = [];
  let broken = true;
  const t = await open('/check/', { onRequest(path, res) {
    if (!path.startsWith('/engine/human.part')) return false;
    seen.push(path.slice(8));
    if (broken && path.endsWith('part2')) { res.socket.destroy(); return true; }
    res.writeHead(200, { 'Content-Length': 4 }).end('abcd');
    return true;
  } });
  const run = () => t.page.evaluate(async () => {
    const { downloadParts, HUMAN } = await import('/src/download.js');
    const progress = [];
    try { await downloadParts(HUMAN, (got, total) => progress.push([got, total])); return progress.at(-1); }
    catch { return 'failed'; }
  });
  assert.equal(await run(), 'failed');
  seen.length = 0; broken = false;
  assert.deepEqual(await run(), [16, 99066230]);
  assert.deepEqual(seen, ['human.part2', 'human.part3']);
  await t.close();
});

test('망가진 채로 받은 파일은 버리고 다시 받게 한다', async () => {
  const t = await open('/check/', { onRequest(path, res) {
    if (!path.startsWith('/engine/small')) return false;
    res.writeHead(200, { 'Content-Length': 4 }).end('abcd');
    return true;
  } });
  try {
    assert.deepEqual(await t.page.evaluate(async () => {
      const { downloadParts, readParts, isDownloaded, SMALL } = await import('/src/download.js');
      await downloadParts(SMALL, () => {});
      const before = await isDownloaded(SMALL);
      const read = await readParts(SMALL).then(() => 'read', () => 'failed');
      return [before, read, await isDownloaded(SMALL)];
    }), [true, 'failed', false]);
  } finally { await t.close(); }
});
