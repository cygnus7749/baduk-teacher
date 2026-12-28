// Finds problems in the self-play games and keeps only the ones it can prove.
//   node scripts/find-puzzles.mjs 0 4    one part of four, into .cache/puzzles.0.json
//   node scripts/find-puzzles.mjs --write    puts the parts together as src/puzzles.js
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { PASS } from '../src/engine.js';
import { emptyBoard, group, play } from '../src/rules.js';
import { caughtIn, isSafe, judge, reply, start } from '../src/solve.js';

const cache = new URL('../.cache/', import.meta.url);
const ALL = Array.from({ length: 81 }, (_, p) => p);
const text = (stones) => stones.map((c) => c ?? '.').join('');
const KINDS = [
  { stage: 1, kind: 'catch', moves: 2, color: 'W', least: 1 },
  { stage: 2, kind: 'catch', moves: 3, color: 'W', least: 1 },
  { stage: 3, kind: 'save', moves: 1, color: 'B', least: 2 },
  { stage: 4, kind: 'live', moves: 1, color: 'B', least: 4 },
];

/** Is there something to do here? */
function open({ kind, moves, target }, board) {
  if (kind === 'catch') return caughtIn(board, target, moves) === moves;
  if (kind === 'save') return caughtIn(board, target, 2) > 0;
  return !isSafe(board, target);
}
const tries = (board) => ALL.flatMap((point) => {
  const result = !board.stones[point] && play(board, { color: 'B', point });
  return result.ok ? [{ point, board: result.board }] : [];
});
/** The only right first move, or null when there is none or more than one. */
function onlyAnswer(puzzle) {
  const board = start(puzzle);
  if (!open(puzzle, board)) return null;
  if (puzzle.answer !== undefined) { // most tries fail here, before the long search
    const first = play(board, { color: 'B', point: puzzle.answer });
    if (!first.ok || judge(puzzle, first.board, puzzle.moves - 1) === 'bad') return null;
  }
  let found = null;
  for (const t of tries(board)) {
    if (judge(puzzle, t.board, puzzle.moves - 1) === 'bad') continue;
    if (found !== null) return null;
    found = t.point;
  }
  return found;
}
/** Takes away what the problem does not need: whole groups first, then single stones. */
function strip(puzzle) {
  let now = puzzle;
  const without = (gone) => {
    const less = { ...now, stones: now.stones.map((c, q) => (gone.includes(q) ? null : c)) };
    if (onlyAnswer(less) === puzzle.answer) now = less;
  };
  const target = group(now, now.target).stones;
  for (const p of ALL) if (now.stones[p] && !target.includes(p)) without(group(now, p).stones);
  for (const p of ALL) if (now.stones[p] && !target.includes(p)) without([p]);
  return now;
}
const punishable = (puzzle) => tries(start(puzzle)).every((t) => t.point === puzzle.answer || reply(puzzle, t.board, puzzle.moves - 1, 'bad') !== null);

/** A stone that may not be taken back at once would need another lesson. */
const koFree = (puzzle) => tries(start(puzzle)).every((t) => {
  if (t.board.ko !== null) return false;
  const verdict = judge(puzzle, t.board, puzzle.moves - 1);
  const answer = verdict === 'done' ? null : reply(puzzle, t.board, puzzle.moves - 1, verdict);
  return answer === null || play(t.board, { color: 'W', point: answer }).board.ko === null;
});
const SLOW = ['2352e756']; // takes ten times as long to judge as any other

const TURNS = Array.from({ length: 8 }, (_, turn) => (p) => {
  let [x, y] = [p % 9, Math.floor(p / 9)];
  if (turn & 1) x = 8 - x;
  if (turn & 2) y = 8 - y;
  if (turn & 4) [x, y] = [y, x];
  return y * 9 + x;
});
/** The same for all eight ways to turn and flip the board. */
export function shape({ stones, target }) {
  const members = group({ stones }, target).stones;
  return TURNS.map((turn) => {
    const turned = Array(81).fill('.');
    stones.forEach((c, p) => { if (c) turned[turn(p)] = members.includes(p) ? 'x' : c; });
    return turned.join('');
  }).sort()[0];
}

function find(part, parts) {
  const games = readdirSync(cache).filter((f) => /^games\d*\.jsonl$/.test(f)).sort()
    .flatMap((f) => readFileSync(new URL(f, cache), 'utf8').trim().split('\n').map((line) => JSON.parse(line).moves));
  const found = [];
  games.forEach((moves, index) => {
    if (index % parts !== part) return;
    const seen = new Set();
    let board = emptyBoard();
    moves.forEach((point, i) => {
      board = play(board, { color: 'BW'[i % 2], point }).board;
      if (point === PASS) return;
      const { stones } = board;
      const looked = new Set();
      for (const p of ALL) {
        if (!stones[p] || looked.has(p)) continue;
        const members = group(board, p).stones;
        members.forEach((s) => looked.add(s));
        for (const { stage, kind, moves: count, color, least } of KINDS) {
          if (stones[p] !== color || members.length < least) continue;
          const puzzle = { stage, kind, moves: count, target: p, stones: [...stones] };
          const answer = onlyAnswer(puzzle);
          if (answer === null || seen.has(`${stage} ${p} ${answer}`)) continue;
          seen.add(`${stage} ${p} ${answer}`);
          const clean = strip({ ...puzzle, answer });
          if (punishable(clean)) found.push({ stage, target: p, answer, stones: text(clean.stones) });
        }
      }
    });
  });
  writeFileSync(new URL(`puzzles.${part}.json`, cache), JSON.stringify(found));
  console.log(`${part}: ${found.length}`);
}

function write() {
  const all = readdirSync(cache).filter((f) => /^puzzles\.\d+\.json$/.test(f)).sort().flatMap((f) => JSON.parse(readFileSync(new URL(f, cache), 'utf8')));
  const count = (p) => p.stones.replaceAll('.', '').length;
  const kept = new Map();
  for (const p of all) {
    const id = createHash('sha256').update(`${p.stage} ${p.target} ${p.stones}`).digest('hex').slice(0, 8);
    const key = `${p.stage} ${shape({ stones: start({ stones: [...p.stones].map((c) => (c === '.' ? null : c)) }).stones, target: p.target })}`;
    if (kept.has(key) || SLOW.includes(id)) continue;
    const { kind, moves } = KINDS[p.stage - 1];
    if (koFree({ ...p, kind, moves, stones: [...p.stones].map((c) => (c === '.' ? null : c)) })) kept.set(key, { ...p, id });
  }
  const list = [...kept.values()].sort((a, b) => a.stage - b.stage || count(a) - count(b) || (a.id < b.id ? -1 : 1));
  writeFileSync(new URL('../src/puzzles.js', import.meta.url), `// Made by scripts/find-puzzles.mjs and checked by scripts/check-puzzles.mjs. Do not edit.
// id, stage, target, answer, stones from the top left
const LIST = \`
${list.map((p) => [p.id, p.stage, p.target, p.answer, p.stones].join(' ')).join('\n')}
\`;
const KIND = [null, ['catch', 2], ['catch', 3], ['save', 1], ['live', 1]];
export const PUZZLES = LIST.trim().split('\\n').map((line) => {
  const [id, stage, target, answer, stones] = line.split(' ');
  const [kind, moves] = KIND[stage];
  return { id, stage: Number(stage), kind, moves, target: Number(target), answer: Number(answer), stones: [...stones].map((c) => (c === '.' ? null : c)) };
});
`);
  console.log([1, 2, 3, 4].map((s) => `${s}: ${list.filter((p) => p.stage === s).length}`).join('  '));
}

if (process.argv[2] === '--write') write();
else if (process.argv[2]) find(Number(process.argv[2]), Number(process.argv[3]));
