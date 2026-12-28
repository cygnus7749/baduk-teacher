import { PASS } from './engine.js';
import { neighbors, other } from './rules.js';

const KOMI = 6.5;
const SETTLED = 0.8;

export function isFinished({ root, passed }) {
  return root.best === PASS || root.lead - passed.lead <= 0.5;
}

export function openPoints(board, ownership) {
  return ownership.flatMap((v, p) => (!board.stones[p] && Math.abs(v) < SETTLED ? [p] : []));
}

/** The engine says which stones are dead; the counting itself follows the rules. */
export function countScore(board, { lead, ownership }) {
  const doubtful = board.stones.some((c, p) => c && Math.abs(ownership[p]) < SETTLED);
  const dead = board.stones.flatMap((c, p) => (c && (c === 'B' ? -1 : 1) * ownership[p] >= SETTLED ? [p] : []));
  const left = board.stones.map((c, p) => (dead.includes(p) ? null : c));

  const owner = Array(81).fill(null);
  const seen = new Set();
  for (let start = 0; start < 81; start++) {
    if (left[start] || seen.has(start)) continue;
    const region = new Set([start]);
    const touched = new Set();
    for (const p of region) for (const n of neighbors(p)) left[n] ? touched.add(left[n]) : region.add(n);
    for (const p of region) {
      seen.add(p);
      if (touched.size === 1) owner[p] = [...touched][0];
    }
  }

  const side = (color, komi) => {
    const empty = owner.filter((c, p) => c === color && !dead.includes(p)).length;
    const taken = dead.filter((p) => board.stones[p] === other(color)).length;
    const stones = taken * 2 + board.captures[color];
    return { empty, stones, total: empty + stones + komi };
  };
  const black = side('B', 0);
  const white = side('W', KOMI);
  const margin = black.total - white.total;
  return { sure: !doubtful && Math.abs(margin - lead) <= 1, owner, dead, black, white, margin };
}
