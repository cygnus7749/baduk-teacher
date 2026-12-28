import { PASS } from './engine.js';
import { neighbors, other } from './rules.js';

const KOMI = 6.5;
const SETTLED = 0.8;
// The small network's lead is off by up to 2 points even on finished boards.
const LEAD_WOBBLE = 3;

export function isFinished({ root, passed }) {
  return root.best === PASS || root.lead - passed.lead <= 0.5;
}

/** Empty points with no sure owner, and those that change hands when Black passes. */
export function openPoints(board, ownership, afterPass = ownership) {
  return ownership.flatMap((v, p) => (!board.stones[p] && (Math.abs(v) < SETTLED || Math.abs(v - afterPass[p]) >= SETTLED) ? [p] : []));
}

/** The position to look at again when the count and the engine disagree: with
 * the closing passes taken off, a deeper look still finds stones that can be captured. */
export function secondLook(moves, score, look) {
  if (Math.abs(score.margin - look.lead) <= 1) return null;
  return { moves: moves.slice(0, moves.findLastIndex((m) => m.point !== PASS) + 1), options: { visits: 800, ownership: true } };
}

/** `doubtful`: someone may still own, live or die differently. The engine says which stones are dead; the counting itself follows the rules. */
export function countScore(board, { lead, ownership }) {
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

  // The engine must see the same owner at every point: stones, territory and neutral points.
  const seenAs = (p) => (ownership[p] >= SETTLED ? 'B' : ownership[p] <= -SETTLED ? 'W' : null);
  const doubtful = left.some((c, p) => (c ?? owner[p]) !== seenAs(p));

  const side = (color, komi) => {
    const empty = owner.filter((c, p) => c === color && !dead.includes(p)).length;
    const taken = dead.filter((p) => board.stones[p] === other(color)).length;
    const stones = taken * 2 + board.captures[color];
    return { empty, stones, total: empty + stones + komi };
  };
  const black = side('B', 0);
  const white = side('W', KOMI);
  const margin = black.total - white.total;
  return { sure: !doubtful && Math.abs(margin - lead) <= LEAD_WOBBLE, doubtful, owner, dead, black, white, margin };
}
