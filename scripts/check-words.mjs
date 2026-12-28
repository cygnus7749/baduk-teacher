// Checks what the teacher would have said in finished self-play games.
// node scripts/check-words.mjs --count 200 --games .cache/games.jsonl
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { open } from '../tests/browser/helpers.mjs';
import { findFact, grade } from '../src/teacher.js';
import { question, reason } from '../src/words.js';
import { toGtp } from '../src/engine.js';

const { values } = parseArgs({ options: { count: { type: 'string', default: '200' }, games: { type: 'string', multiple: true, default: ['.cache/games.jsonl'] }, workers: { type: 'string', default: '4' } } });
const games = values.games.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse));

const list = [];
for (const g of games) {
  const moves = g.moves.map((point, i) => ({ color: 'BW'[i % 2], point }));
  for (let i = 0; i < moves.length - 1; i += 2) {
    if (moves[i].point === 81) continue;
    const [before, after] = [g.looks[i], g.looks[i + 1]];
    const { loss, sure } = grade({ before, quick: { lead: before.quick }, after });
    if (loss < 3 || !sure) continue; // 3 points is the least that the review shows
    const earlier = moves.slice(0, i);
    const fact = findFact({ moves: earlier, point: moves[i].point, before, after, loss });
    list.push({ earlier, move: moves[i], before, after, loss, fact, said: [question(fact), reason(fact, 1)] });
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
    return groups.size >= 2;
  }
  return true;
}

let next = 0;
const wrong = [];
let numbers = 0;
await Promise.all(Array.from({ length: Number(values.workers) }, async () => {
  const t = await open('/check/');
  await t.page.evaluate(async () => { window.engine = await (await import('/src/engine.js')).createEngine({ human: false, onProgress() {} }); });
  while (next < picked.length) {
    const c = picked[next++];
    if (!checkBoard(c)) { wrong.push({ c, why: 'board' }); continue; }
    if (!/약 \d+집/.test(c.said.join())) continue;
    numbers++;
    const [a, b] = await t.page.evaluate(async ([x, y]) => [(await window.engine.analyze(x, { visits: 1000 })).lead, (await window.engine.analyze(y, { visits: 1000 })).lead], [c.earlier, [...c.earlier, c.move]]);
    const long = a - b;
    if (Math.abs(long - c.loss) > 2) wrong.push({ c, why: `said ${c.loss.toFixed(1)}, longer look ${long.toFixed(1)}` });
  }
  await t.close();
}));
const kinds = {};
for (const c of picked) kinds[c.fact.kind] = (kinds[c.fact.kind] ?? 0) + 1;
console.log(`${picked.length} of ${list.length} remarks checked ${JSON.stringify(kinds)}, with a number ${numbers}, wrong ${wrong.length}`);
for (const { c, why } of wrong) console.log(`  ${c.fact.kind} move ${c.earlier.length + 1} ${toGtp(c.move.point)}: ${why} | ${c.said[1]}`);
