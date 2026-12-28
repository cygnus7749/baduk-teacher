// Judges the problems without the engine, by looking at every move of both
// sides. What it says is proved for the number of moves it names, no further.
import { group, neighbors, other, play } from './rules.js';

const ALL = Array.from({ length: 81 }, (_, p) => p);
const SAVED_FOR = 3; // a saved group cannot be captured within this many moves

export const start = ({ stones }) => ({ stones: [...stones], captures: { B: 0, W: 0 }, ko: null });

const near = (points) => [...new Set([...points, ...points.flatMap(neighbors)])];
/** Every legal move, with the ones next to the group first. */
function* moves(board, color, first) {
  const early = new Set(first);
  for (const point of [...early, ...ALL.filter((p) => !early.has(p))]) {
    if (board.stones[point]) continue;
    const result = play(board, { color, point });
    if (result.ok) yield { point, board: result.board };
  }
}

let known = new Map(); // answers already worked out, by position
const KEEP = 50000;
function remember(name, board, target, n, work) {
  const key = `${name}${n} ${target} ${board.ko} ${board.stones.map((c) => c ?? '.').join('')}`;
  let answer = known.get(key);
  if (answer === undefined) {
    answer = work();
    if (known.size >= KEEP) known = new Map();
    known.set(key, answer);
  }
  return answer;
}

/** Can the other side, moving first, capture the group in at most n moves? */
function falls(board, target, n) {
  const { liberties } = group(board, target);
  if (liberties.length > n) return false; // the group's side may pass, and each move fills one
  const color = other(board.stones[target]);
  if (liberties.length === 1 && play(board, { color, point: liberties[0] }).ok) return true;
  if (n <= 1) return false;
  return remember('falls', board, target, n, () => {
    if (falls(board, target, n - 1)) return true;
    // With no move to spare, every move has to fill a breathing place.
    const list = liberties.length === n ? tight(board, color, liberties) : moves(board, color, near(liberties));
    for (const move of list) if (doomed(move.board, target, n - 1)) return true;
    return false;
  });
}
function* tight(board, color, points) {
  for (const point of points) {
    const result = play(board, { color, point });
    if (result.ok) yield { point, board: result.board };
  }
}
/** The same after that side has moved: does the group fall within n more moves, whatever it does? */
function doomed(board, target, n) {
  if (!board.stones[target]) return true;
  const { liberties } = group(board, target);
  if (liberties.length > n) return false;
  return remember('doomed', board, target, n, () => {
    if (!falls({ ...board, ko: null }, target, n)) return false;
    for (const move of moves(board, board.stones[target], near(liberties))) if (!falls(move.board, target, n)) return false;
    return true;
  });
}

/** The fewest moves in which the group is captured when the other side moves first. 0: not within the limit. */
export function caughtIn(board, target, limit) {
  for (let n = 1; n <= limit; n++) if (falls(board, target, n)) return n;
  return 0;
}

/** The same when the group's side moves first: whatever it does, it is captured within so many moves. */
export function doomedIn(board, target, limit) {
  for (let n = 1; n <= limit; n++) if (doomed(board, target, n)) return n;
  return 0;
}

/** Benson (1976): can the group never be captured, even if its side always passes? */
export function isSafe({ stones }, target) {
  const color = stones[target];
  if (!color) return false;
  const chainOf = new Map();
  let chains = [];
  let regions = [];
  const seen = new Set();
  for (const p of ALL) {
    if (stones[p] === color) {
      if (chainOf.has(p)) continue;
      const chain = chains.push(p) - 1;
      for (const s of group({ stones }, p).stones) chainOf.set(s, chain);
    } else if (!seen.has(p)) {
      const region = new Set([p]);
      for (const q of region) for (const n of neighbors(q)) if (stones[n] !== color) region.add(n);
      region.forEach((q) => seen.add(q));
      regions.push([...region]);
    }
  }
  const touching = (q) => neighbors(q).filter((n) => stones[n] === color).map((n) => chainOf.get(n));
  regions = regions.map((region) => {
    const empty = region.filter((q) => !stones[q]).map(touching);
    const around = [...new Set(region.flatMap(touching))];
    return { around, vital: around.filter((chain) => empty.every((t) => t.includes(chain))) };
  });
  chains = chains.map((_, i) => i);
  for (;;) {
    const strong = chains.filter((chain) => regions.filter((r) => r.vital.includes(chain)).length >= 2);
    const closed = regions.filter((r) => r.around.every((chain) => strong.includes(chain)));
    if (strong.length === chains.length && closed.length === regions.length) return strong.includes(chainOf.get(target));
    chains = strong;
    regions = closed;
  }
}

/** The board after Black's move. `left` is how many moves Black has after this one. */
export function judge({ kind, target }, board, left) {
  if (kind === 'catch') return !board.stones[target] ? 'done' : left > 0 && doomed(board, target, left) ? 'good' : 'bad';
  if (!board.stones[target]) return 'bad';
  return (kind === 'save' ? !caughtIn(board, target, SAVED_FOR) : isSafe(board, target)) ? 'done' : 'bad';
}

/** Black's next right move, with `left` moves to go. */
export function nextAnswer(puzzle, board, left) {
  const { liberties } = group(board, puzzle.target);
  for (const move of moves(board, 'B', [puzzle.answer, ...near(liberties)])) if (judge(puzzle, move.board, left - 1) !== 'bad') return move.point;
  return null;
}

function best(list, score) {
  let top = null;
  for (const move of list) {
    const value = score(move);
    if (value !== null && (!top || value > top.value)) top = { value, point: move.point };
  }
  return top?.point ?? null;
}

/** White's answer. After a wrong move it is one that proves the move wrong; null when there is none. */
export function reply({ kind, target, answer }, board, left, verdict) {
  const { liberties } = group(board, target);
  const answers = [...moves(board, 'W', near(liberties))];
  const room = (b) => group(b, target).liberties.length;
  if (kind === 'catch') {
    return best(answers, (m) => {
      const n = caughtIn(m.board, target, left);
      if (verdict === 'bad') return n ? null : room(m.board);
      return n * 100 + room(m.board);
    });
  }
  if (kind === 'save') {
    for (let n = 0; n < SAVED_FOR; n++) {
      const hit = answers.find(({ board: b }) => doomed(b, target, n)); // the quickest capture
      if (hit) return hit.point;
    }
    return null;
  }
  const rescued = (b) => { for (const m of moves(b, 'B', [answer, ...near(liberties)])) if (isSafe(m.board, target)) return true; return false; };
  for (const m of moves(board, 'W', [answer, ...near(liberties)])) if (!m.board.stones[target] || !rescued(m.board)) return m.point;
  return null;
}

const distance = (a, b) => Math.abs((a % 9) - (b % 9)) + Math.abs(Math.floor(a / 9) - Math.floor(b / 9));

/** One right move and two likely wrong ones, in board order so that the order gives nothing away. */
export function spots(puzzle, board, left) {
  const right = nextAnswer(puzzle, board, left);
  const { liberties } = group(board, puzzle.target);
  const close = new Set(near(liberties));
  const others = [...moves(board, 'B', [])].filter((m) => m.point !== right)
    .sort(({ point: a }, { point: b }) => close.has(b) - close.has(a) || distance(a, right) - distance(b, right) || a - b);
  const wrong = [];
  for (const m of others) if (wrong.length < 2 && judge(puzzle, m.board, left - 1) === 'bad') wrong.push(m.point);
  return [right, ...wrong].sort((a, b) => a - b);
}
