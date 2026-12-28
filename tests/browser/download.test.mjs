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
