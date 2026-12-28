// Solves every problem again without src/solve.js or src/rules.js: its rules are
// written anew here, so that a mistake there cannot hide.
//   node scripts/check-puzzles.mjs 0 4            one part of four
//   node scripts/check-puzzles.mjs 0 4 --words    also plays every first move and checks the sentences
//   ... --file other.js                           checks another list
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const [part = 0, parts = 1] = args.map(Number).filter(Number.isInteger);
const file = args.includes('--file') ? pathToFileURL(args[args.indexOf('--file') + 1]) : new URL('../src/puzzles.js', import.meta.url);
const { PUZZLES } = await import(file);

// --- the rules once more: an 11 x 11 board with a wall around it ---
const [EMPTY, BLACK, WHITE, WALL] = [0, 1, 2, 3];
const DIRECTIONS = [1, -1, 11, -11];
export const inner = (p) => (Math.floor(p / 9) + 1) * 11 + (p % 9) + 1;
const POINTS = Array.from({ length: 81 }, (_, p) => inner(p));
const outer = (q) => (Math.floor(q / 11) - 1) * 9 + (q % 11) - 1;

export function setUp(stones) {
  const cells = new Uint8Array(121).fill(WALL);
  stones.forEach((c, p) => { cells[inner(p)] = c === 'B' ? BLACK : c === 'W' ? WHITE : EMPTY; });
  return { cells, ban: 0 };
}
export function chain(cells, from) {
  const stones = [from];
  const mark = new Uint8Array(121);
  const air = [];
  mark[from] = 1;
  for (let i = 0; i < stones.length; i++) {
    for (const d of DIRECTIONS) {
      const q = stones[i] + d;
      if (mark[q]) continue;
      if (cells[q] === EMPTY) { mark[q] = 1; air.push(q); }
      else if (cells[q] === cells[from]) { mark[q] = 1; stones.push(q); }
    }
  }
  return { stones, air };
}
/** The position after a move, or null when the move is not allowed. */
export function move(position, color, q) {
  if (position.cells[q] !== EMPTY || position.ban === q) return null;
  const cells = position.cells.slice();
  cells[q] = color;
  const taken = [];
  for (const d of DIRECTIONS) {
    if (cells[q + d] !== 3 - color) continue;
    const enemy = chain(cells, q + d);
    if (enemy.air.length === 0) for (const s of enemy.stones) { cells[s] = EMPTY; taken.push(s); }
  }
  const own = chain(cells, q);
  if (own.air.length === 0) return null;
  const ban = taken.length === 1 && own.stones.length === 1 && own.air.length === 1 ? taken[0] : 0;
  return { cells, ban, taken: taken.length };
}

/** Every point, with the breathing places of the chain and their neighbours first. */
function eager(position, prey) {
  const { air } = chain(position.cells, prey);
  const close = [...new Set([...air, ...air.flatMap((q) => DIRECTIONS.map((d) => q + d))])].filter((q) => position.cells[q] !== WALL);
  return [...close, ...POINTS.filter((q) => !close.includes(q))];
}
/** `hunter` moves first: is the chain at `prey` gone within n of its moves, whatever the other does? */
export function hunt(position, prey, n) {
  const color = position.cells[prey];
  if (color === EMPTY) return true;
  if (n === 0 || chain(position.cells, prey).air.length > n) return false;
  return eager(position, prey).some((q) => { const next = move(position, 3 - color, q); return next !== null && trapped(next, prey, n - 1); });
}
/** The same when the prey's side moves first. */
export function trapped(position, prey, n) {
  const color = position.cells[prey];
  if (color === EMPTY) return true;
  if (n === 0 || chain(position.cells, prey).air.length > n) return false;
  if (!hunt({ cells: position.cells, ban: 0 }, prey, n)) return false;
  return eager(position, prey).every((q) => { const next = move(position, color, q); return next === null || hunt(next, prey, n); });
}

/** Benson's test in its other form: strike out chains and rooms until nothing changes. */
export function secure(cells, prey) {
  const color = cells[prey];
  if (color === EMPTY) return false;
  const label = new Int16Array(121).fill(-1);
  let chains = 0;
  for (const q of POINTS) if (cells[q] === color && label[q] < 0) { for (const s of chain(cells, q).stones) label[s] = chains; chains++; }
  const rooms = [];
  const visited = new Uint8Array(121);
  for (const q of POINTS) {
    if (cells[q] === color || visited[q]) continue;
    const room = [q];
    visited[q] = 1;
    for (let i = 0; i < room.length; i++) for (const d of DIRECTIONS) { const r = room[i] + d; if (cells[r] !== WALL && cells[r] !== color && !visited[r]) { visited[r] = 1; room.push(r); } }
    rooms.push(room);
  }
  const alive = new Array(chains).fill(true);
  const open = rooms.map(() => true);
  const borders = (room, c) => room.some((q) => DIRECTIONS.some((d) => label[q + d] === c));
  const breathes = (room, c) => room.every((q) => cells[q] !== EMPTY || DIRECTIONS.some((d) => label[q + d] === c));
  for (let changed = true; changed;) {
    changed = false;
    for (let c = 0; c < chains; c++) {
      if (alive[c] && rooms.filter((room, i) => open[i] && borders(room, c) && breathes(room, c)).length < 2) { alive[c] = false; changed = true; }
    }
    rooms.forEach((room, i) => { if (open[i] && alive.some((a, c) => !a && borders(room, c))) { open[i] = false; changed = true; } });
  }
  return alive[label[prey]];
}
/** White moves at random, over and over, while Black only passes. */
function survivesStorm(position, prey, times, random) {
  let now = position;
  for (let i = 0; i < times; i++) {
    const next = move({ cells: now.cells, ban: 0 }, WHITE, POINTS[Math.floor(random() * 81)]);
    if (next) now = next;
    if (now.cells[prey] === EMPTY) return false;
  }
  return true;
}
function dice(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }

// --- one problem ---
const RULES = {
  catch: { open: (b, t, n) => !hunt(b, t, n - 1), right: (b, t, n) => trapped(b, t, n - 1), punished: (b, t, n) => !hunt(b, t, n - 1) },
  save: { open: (b, t) => hunt(b, t, 2), right: (b, t) => b.cells[t] !== EMPTY && !hunt(b, t, 3), punished: (b, t) => trapped(b, t, 2) },
  live: { open: (b, t) => !secure(b.cells, t), right: (b, t) => secure(b.cells, t), punished: (b, t) => b.cells[t] === EMPTY || !POINTS.some((q) => { const m = move(b, BLACK, q); return m && secure(m.cells, t); }) },
};
function check({ id, kind, moves, target, answer, stones }) {
  const [board, prey, rule] = [setUp(stones), inner(target), RULES[kind]];
  const faults = [];
  const right = [];
  if (!rule.open(board, prey, moves)) faults.push('이미 끝난 문제');
  let unpunished = 0;
  for (const q of POINTS) {
    const next = move(board, BLACK, q);
    if (!next) continue;
    if (rule.right(next, prey, moves)) right.push(outer(q));
    else if (!(next.cells[prey] === EMPTY ? POINTS : eager(next, prey)).some((r) => { const hit = move(next, WHITE, r); return hit && rule.punished(hit, prey, moves); })) unpunished++;
  }
  if (right.length !== 1 || right[0] !== answer) faults.push(`정답 ${right.join()} (적힌 것 ${answer})`);
  if (kind === 'live' && right.length === 1) for (let seed = 1; seed <= 20; seed++) if (!survivesStorm(move(board, BLACK, inner(answer)), prey, 2000, dice(seed * 7919))) { faults.push('잡히는 모양'); break; }
  return { id, faults, unpunished };
}

// --- the sentences, as a person would meet them ---
const NUMBERS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const number = (word) => (NUMBERS.includes(word) ? NUMBERS.indexOf(word) : Number(word));
const read = (message, pattern) => { const m = message.match(pattern); return m && number(m[1]); };
const count = (cells, color) => POINTS.filter((q) => cells[q] === color).length;

/** Is what the screen says true on this board? `earlier` is the board before the last move. */
function honest(puzzle, state, earlier) {
  const { message, phase, left } = state;
  const board = { ...setUp(state.board.stones), ban: state.board.ko === null ? 0 : inner(state.board.ko) };
  const prey = inner(puzzle.target);
  const air = board.cells[prey] === EMPTY ? 0 : chain(board.cells, prey).air.length;
  const gone = (color) => count(earlier, color) - count(board.cells, color);
  const is = (...parts) => parts.every(Boolean);
  if (puzzle.kind === 'catch') {
    if (phase === 'solved') return is(air === 0, read(message, /흰 돌 (\S+?) ?개를 따냈습니다/) === gone(WHITE));
    if (phase === 'solve') return is(read(message, /숨 쉴 자리는 (\S+?) ?곳입니다/) === air, hunt(board, prey, left));
    if (left === 0) return is(air > 0, read(message, /^(\S+) 수 안에 잡지 못했습니다/) === puzzle.moves);
    const said = read(message, /숨 쉴 자리가 (\S+?) ?곳입니다/);
    return is(said === null || said === air, read(message, /이제 (\S+) 수로는 잡을 수 없습니다/) === left, !hunt(board, prey, left));
  }
  if (phase === 'solved') return puzzle.kind === 'save' ? is(/세 수 안에는 잡히지/.test(message), !hunt(board, prey, 3)) : is(/무엇을 해도 잡히지/.test(message), secure(board.cells, prey));
  if (/잡았습니다/.test(message)) return is(air === 0, read(message, /검은 돌 (\S+?) ?개를/) === gone(BLACK));
  if (puzzle.kind === 'save') return trapped(board, prey, /다음 수에/.test(message) ? 1 : read(message, /어떻게 두어도 (\S+) 수 안에/));
  return is(air > 0, /안전한 모양이 되지 않습니다/.test(message), !POINTS.some((q) => { const m = move(board, BLACK, q); return m && secure(m.cells, prey); }));
}
async function readAloud(puzzle, createPuzzle) {
  const wrong = [];
  let said = 0;
  let line = []; // the right moves so far
  const begin = async (moves) => {
    const game = createPuzzle({ puzzle, wait: async () => {}, onChange() {}, onMiss() {} });
    for (const p of moves) await step(game, p);
    return game;
  };
  const step = async (game, p) => { game.tap(p); game.tap(p); for (let i = 0; i < 4; i++) await null; };
  for (let depth = 0; depth < puzzle.moves; depth++) {
    let onward = null;
    const right = []; // every first move from here that the app calls right; each is checked below
    const asked = await begin(line);
    asked.hint();
    for (let p = 0; p < 81; p++) {
      const game = await begin(line);
      const before = { ...setUp(game.state.board.stones), ban: game.state.board.ko === null ? 0 : inner(game.state.board.ko) };
      const mine = move(before, BLACK, inner(p));
      if (!mine) continue;
      await step(game, p);
      said++;
      const { state } = game;
      const earlier = state.phase === 'wrong' ? mine.cells : before.cells;
      if (state.phase === 'replying' || !honest(puzzle, state, earlier)) wrong.push(`${puzzle.id} ${[...line, p]} ${state.phase} ${state.message}`);
      if (state.phase === 'solve') onward ??= p;
      if (state.phase === 'solve' || state.phase === 'solved') right.push(p);
    }
    said++;
    const { marks, message } = asked.state;
    if (!/세 곳 가운데 하나가 정답/.test(message) || new Set(marks).size !== 3 || marks.filter((p) => right.includes(p)).length !== 1) wrong.push(`${puzzle.id} ${line} hint ${marks} right ${right}`);
    if (onward === null) break;
    line = [...line, onward];
  }
  return { said, wrong };
}

const mine = PUZZLES.filter((_, i) => i % parts === part);
if (args.includes('--words')) {
  const { createPuzzle } = await import('../src/puzzle.js');
  const heard = [];
  for (const puzzle of mine) heard.push(await readAloud(puzzle, createPuzzle));
  const wrong = heard.flatMap((h) => h.wrong);
  wrong.slice(0, 10).forEach((w) => console.log(w));
  console.log(`문장 ${heard.reduce((n, h) => n + h.said, 0)}개, 사실과 다른 문장 ${wrong.length}개`);
  if (wrong.length) process.exitCode = 1;
} else {
  const results = mine.map(check);
  const wrong = results.filter((r) => r.faults.length);
  const unpunished = results.reduce((sum, r) => sum + r.unpunished, 0);
  for (const r of wrong) console.log(r.id, r.faults.join(', '));
  console.log(`문제 ${mine.length}개, 정답이 다른 것 ${wrong.length}개, 벌할 수 없는 틀린 수 ${unpunished}개`);
  if (wrong.length || unpunished) process.exitCode = 1;
}
