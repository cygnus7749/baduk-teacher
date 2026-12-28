// Compares the app's count with a much stronger 9x9 network. That network is
// used only here and is not part of the app.
// node scripts/check-score.mjs --games .cache/games.jsonl --judge .cache/kata9x9.bin.gz
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { open } from '../tests/browser/helpers.mjs';
import { countScore, secondLook } from '../src/score.js';
import { boardAt } from '../src/rules.js';

const { values } = parseArgs({ options: { games: { type: 'string', multiple: true, default: ['.cache/games.jsonl'] }, judge: { type: 'string', default: '.cache/kata9x9.bin.gz' }, workers: { type: 'string', default: '4' } } });
const games = values.games.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse)).filter((g) => g.finished);
const size = statSync(values.judge).size;
const raw = gunzipSync(readFileSync(values.judge)).length;
const download = readFileSync(new URL('../src/download.js', import.meta.url), 'utf8').replace(/export const SMALL = .*/, `export const SMALL = { parts: [at('small.bin.gz')], size: ${size}, raw: ${raw} };`);
const onRequest = (path, res) => {
  if (path === '/src/download.js') res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(download);
  else if (path === '/engine/small.bin.gz') { res.writeHead(200, { 'Content-Length': size }); createReadStream(values.judge).pipe(res); }
  else return false;
  return true;
};
const list = games.map((g) => {
  const moves = g.moves.map((point, i) => ({ color: 'BW'[i % 2], point }));
  return { moves, score: countScore(boardAt(moves), g.looks.at(-1)), lead: g.looks.at(-1).lead };
});
const own = await open('/check/'); // the app's own network, for its second looks
await own.page.evaluate(async () => { window.engine = await (await import('/src/engine.js')).createEngine({ human: false, onProgress() {} }); });
let seconds = 0;
for (const g of list) {
  const again = secondLook(g.moves, g.score, g);
  if (!again) continue;
  seconds++;
  g.score = countScore(boardAt(g.moves), await own.page.evaluate((a) => window.engine.analyze(a.moves, a.options), again));
}
await own.close();
let next = 0;
await Promise.all(Array.from({ length: Number(values.workers) }, async () => {
  const t = await open('/check/', { onRequest });
  await t.page.evaluate(async () => { window.engine = await (await import('/src/engine.js')).createEngine({ human: false, onProgress() {} }); });
  while (next < list.length) {
    const g = list[next++];
    g.judge = (await t.page.evaluate((m) => window.engine.analyze(m, { visits: 30 }), g.moves)).lead;
  }
  await t.close();
}));
const agree = list.filter((g) => Math.abs(g.score.margin - g.judge) <= 1);
const wrong = list.filter((g) => g.score.sure && Math.abs(g.score.margin - g.judge) > 1);
const exact = list.filter((g) => Math.abs(g.score.margin - g.judge) < 0.5);
console.log(`${list.length} games: count within 1 point of the judge ${agree.length} (within half a point ${exact.length}), app was sure ${list.filter((g) => g.score.sure).length}, sure but wrong ${wrong.length}, second looks ${seconds}`);
for (const g of list.filter((g) => !agree.includes(g) || !g.score.sure)) console.log(`  count ${g.score.margin} engine ${g.lead.toFixed(1)} judge ${g.judge.toFixed(1)} sure ${g.score.sure}`);
