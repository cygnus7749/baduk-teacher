// node scripts/selfplay.mjs --games 40 --target 2 --seed 1 --workers 4 --out .cache/games.jsonl
import { appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { open } from '../tests/browser/helpers.mjs';

const { values } = parseArgs({ options: { games: { type: 'string', default: '40' }, target: { type: 'string', default: '2' },
  seed: { type: 'string', default: '1' }, workers: { type: 'string', default: '4' }, out: { type: 'string', default: '.cache/games.jsonl' } } });
const total = Number(values.games);
mkdirSync(dirname(values.out), { recursive: true });
rmSync(values.out, { force: true });
let next = 0;
const results = [];
await Promise.all(Array.from({ length: Number(values.workers) }, async () => {
  const t = await open('/check/');
  await t.page.evaluate(async () => {
    const { createEngine } = await import('/src/engine.js');
    window.engine = await createEngine({ human: true, onProgress() {} });
    window.playMatch = (await import('/scripts/match.js')).playMatch;
  });
  while (next < total) {
    const i = next++;
    const game = await t.page.evaluate((o) => window.playMatch(window.engine, o), { kind: i % 2 ? 'clumsy' : 'steady', target: Number(values.target), seed: Number(values.seed) * 1000 + i });
    appendFileSync(values.out, JSON.stringify(game) + '\n');
    results.push(game);
    console.log(`${results.length}/${total} ${game.kind} ${game.margin.toFixed(1)} (${game.moves.length})`);
  }
  await t.close();
}));
const line = (name, list) => {
  const wins = list.filter((g) => g.margin > 0).length;
  const close = list.filter((g) => Math.abs(g.margin) <= 10).length;
  console.log(`${name}: ${list.length} games, beginner won ${wins} (${Math.round((100 * wins) / list.length)}%), within 10 points ${close}, unfinished ${list.filter((g) => !g.finished).length}`);
};
line('steady', results.filter((g) => g.kind === 'steady'));
line('clumsy', results.filter((g) => g.kind === 'clumsy'));
line('all', results);
