// Checks what the teacher would have said in finished self-play games.
// node scripts/check-words.mjs --count 200 --games .cache/games.jsonl
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { open } from '../tests/browser/helpers.mjs';
import { PROOF, findFact, grade, isBetter } from '../src/teacher.js';
import { buildReview } from '../src/review.js';
import { GIFT, question, reason } from '../src/words.js';
import { toGtp } from '../src/engine.js';

const { values } = parseArgs({ options: { count: { type: 'string', default: '200' }, games: { type: 'string', multiple: true, default: ['.cache/games.jsonl'] }, gifts: { type: 'string', default: '40' }, skip: { type: 'string', default: '0' }, workers: { type: 'string', default: '4' } } });
const games = values.games.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse)).slice(Number(values.skip));

const list = [];
const gifts = [];
for (const g of games) {
  const moves = g.moves.map((point, i) => ({ color: 'BW'[i % 2], point }));
  for (let i = 0; i < moves.length - 1; i += 2) {
    if (moves[i].point === 81) continue;
    const [before, after] = [g.looks[i], g.looks[i + 1]];
    const { loss, sure } = grade({ before, quick: { lead: before.quick }, after });
    if (loss < 3 || !sure) continue; // 3 points is the least that the review shows
    const earlier = moves.slice(0, i);
    const fact = findFact({ moves: earlier, point: moves[i].point, before, after, loss });
    list.push({ earlier, move: moves[i], before, after, loss, fact, said: [question(fact), reason(fact, 3)] }); // with the Go terms
  }
}
// The largest losses first would be the easy ones, so take them evenly.
const want = Math.min(Number(values.count), list.length);
const picked = Array.from({ length: want }, (_, i) => list[Math.floor((i * list.length) / want)]);

// A second, deliberately plain set of rules: flood fill on a 9x9 array of characters.
function place(grid, x, y, color) {
  const g = grid.map((row) => [...row]);
  const flood = (sx, sy) => {
    const c = g[sy][sx]; const todo = [[sx, sy]]; const seen = {}; let free = 0;
    while (todo.length) {
      const [a, b] = todo.pop();
      if (a < 0 || b < 0 || a > 8 || b > 8 || seen[`${a},${b}`]) continue;
      if (g[b][a] === '.') { free++; seen[`${a},${b}`] = 'free'; continue; }
      if (g[b][a] !== c) continue;
      seen[`${a},${b}`] = 'stone';
      todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
    return { free, cells: Object.keys(seen).filter((k) => seen[k] === 'stone') };
  };
  if (g[y][x] !== '.') return null;
  g[y][x] = color;
  let taken = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [a, b] = [x + dx, y + dy];
    if (a < 0 || b < 0 || a > 8 || b > 8 || g[b][a] === '.' || g[b][a] === color) continue;
    const f = flood(a, b);
    if (!f.free) for (const cell of f.cells) { const [cx, cy] = cell.split(',').map(Number); g[cy][cx] = '.'; taken++; }
  }
  return { grid: g, taken, flood };
}
const step = (grid, { color, point }) => (point === 81 ? { grid, taken: 0 } : place(grid, point % 9, Math.floor(point / 9), color));
const setUp = (moves) => moves.reduce((g, m) => step(g, m).grid, Array.from({ length: 9 }, () => Array(9).fill('.')));

function checkBoard({ earlier, move, fact }) {
  const at = fact.marks[0];
  const start = setUp(earlier);
  if (fact.kind === 'danger') {
    const mine = step(start, move);
    const reply = step(mine.grid, { color: 'W', point: at });
    // the question says these stones have one free point left: every taken group must
    const free = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [(at % 9) + dx, Math.floor(at / 9) + dy];
      if (mine.grid[b]?.[a] === 'B') free.push(mine.flood(a, b).free);
    }
    return reply && reply.taken === fact.count && free.includes(1);
  }
  if (fact.kind === 'missed') return step(start, { color: 'B', point: at })?.taken === fact.count;
  if (fact.kind === 'cut') {
    const reply = step(step(start, move).grid, { color: 'W', point: at });
    const groups = new Set();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [a, b] = [(at % 9) + dx, Math.floor(at / 9) + dy];
      if (reply.grid[b]?.[a] === 'B') groups.add(reply.flood(a, b).cells.sort().join(' '));
    }
    if (groups.size < 2) return false;
    // no single Black move may join them again
    for (let p = 0; p < 81; p++) {
      const next = p !== at && step(reply.grid, { color: 'B', point: p });
      if (!next) continue;
      const left = new Set([...groups].map((g) => { const [a, b] = g.split(' ')[0].split(',').map(Number); return next.flood(a, b).cells.sort().join(' '); }));
      if (left.size === 1) return false;
    }
    return true;
  }
  return true;
}

// "더 컸습니다" and "더 유리했습니다" compare two moves: play both and look much longer.
for (const g of games) {
  const moves = g.moves.map((point, i) => ({ color: 'BW'[i % 2], point }));
  const log = moves.map(({ color, point }, index) => ({ index, color, point, best: g.looks[index].best, leadBefore: g.looks[index].lead, leadAfter: g.looks[index + 1]?.lead ?? null }));
  for (const e of buildReview(log).gifts) gifts.push({ kind: 'gift', earlier: moves.slice(0, e.index), move: moves[e.index], better: e.best, said: GIFT });
}
let next = 0;
let compared = 0;
let silent = 0;
const wrong = [];
const all = [...picked.map((c) => ({ ...c, kind: c.fact.kind, better: c.before.best, said: c.said.join(' ') })), ...gifts.slice(0, Number(values.gifts))];
await Promise.all(Array.from({ length: Number(values.workers) }, async () => {
  const t = await open('/check/');
  await t.page.evaluate(async () => { window.engine = await (await import('/src/engine.js')).createEngine({ human: false, onProgress() {} }); });
  while (next < all.length) {
    const c = all[next++];
    if (c.fact) { // the app stays silent unless the better move proves better
      const better = await t.page.evaluate(([m, o]) => window.engine.analyze(m, o), [[...c.earlier, { color: 'B', point: c.better }], PROOF]);
      if (!isBetter({ better, after: c.after })) { silent++; continue; }
    }
    if (c.fact && !checkBoard(c)) { wrong.push({ c, why: 'board' }); continue; }
    if (!/더 컸습니다|더 유리했습니다/.test(c.said)) continue;
    compared++;
    const [a, b] = await t.page.evaluate(async (list) => { const out = []; for (const m of list) out.push((await window.engine.analyze(m, { visits: 1000 })).lead); return out; },
      [[...c.earlier, { color: c.move.color, point: c.better }], [...c.earlier, c.move]]);
    const gain = c.move.color === 'B' ? a - b : b - a;
    if (gain <= 0) wrong.push({ c, why: `the other move is worse by ${(-gain).toFixed(1)}` });
  }
  await t.close();
}));
const kinds = {};
for (const c of all) kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
console.log(`${all.length} remarks checked ${JSON.stringify(kinds)}, kept silent ${silent}, moves compared ${compared}, wrong ${wrong.length}`);
for (const { c, why } of wrong) console.log(`  ${c.kind} move ${c.earlier.length + 1} ${toGtp(c.move.point)}: ${why} | ${c.said}`);
