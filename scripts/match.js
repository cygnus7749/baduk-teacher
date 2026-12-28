// Runs inside the browser: one game between the app and a pretend beginner.
import { chooseMove } from '../src/opponent.js';
import { boardAt, play } from '../src/rules.js';
import { PASS } from '../src/engine.js';

export function random(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 'steady' plays like 20 kyu. 'clumsy' flattens the odds once in four moves. */
export function beginnerMove(kind, moves, { humanPolicy }, rng) {
  const board = boardAt(moves);
  const power = kind === 'clumsy' && rng() < 0.25 ? 0.3 : 1;
  const options = humanPolicy.map((p, point) => ({ point, w: p > 0 ? p ** power : 0 }))
    .filter((o) => o.point !== PASS && o.w > 0 && play(board, { color: 'BW'[moves.length % 2], point: o.point }).ok);
  if (!options.length) return PASS;
  let left = rng() * options.reduce((sum, o) => sum + o.w, 0);
  return (options.find((o) => (left -= o.w) < 0) ?? options.at(-1)).point;
}

/** Keeps every look the app takes, so the other checks can use the same games. */
export async function playMatch(engine, { kind, target, seed }) {
  const rng = random(seed);
  const moves = [];
  const looks = [];
  while (moves.length < 120) {
    const look = await engine.analyze(moves, { visits: 200, human: true, ownership: true });
    looks.push({ lead: look.lead, best: look.best, ownership: look.ownership.map((v) => Math.round(v * 1000) / 1000) });
    const n = moves.length;
    if (n > 1 && moves[n - 1].point === PASS && moves[n - 2].point === PASS) break;
    const black = n % 2 === 0;
    const point = look.best === PASS ? PASS
      : black ? beginnerMove(kind, moves, look, rng) : await chooseMove(engine, moves, { root: look, target, rng });
    moves.push({ color: black ? 'B' : 'W', point });
    if (black) looks.at(-1).quick = (await engine.analyze(moves, { visits: 60 })).lead;
  }
  return { kind, target, seed, moves: moves.map((m) => m.point), looks, margin: looks.at(-1).lead, finished: moves.length < 120 };
}
