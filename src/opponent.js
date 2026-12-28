import { PASS } from './engine.js';
import { boardAt, play } from './rules.js';

const MIN_CHANCE = 0.01;
const MAX_CANDIDATES = 12;
const FREE_GIFT = 3; // points the app may give away in one move while it is not ahead

/** Picks a move a 20-kyu person would consider, close to the wanted score.
 * `target` is how far ahead the person (Black) should be. The app is White. */
export async function chooseMove(engine, moves, { root, target, rng }) {
  if (root.best === PASS) return PASS;
  const color = 'BW'[moves.length % 2];
  const board = boardAt(moves);
  const legal = root.humanPolicy
    .map((chance, point) => ({ chance, point }))
    .filter((c) => c.point !== PASS && c.chance > 0 && play(board, { color, point: c.point }).ok)
    .sort((a, b) => b.chance - a.chance);
  if (!legal.length) return root.best;
  const likely = legal.filter((c) => c.chance >= MIN_CHANCE).slice(0, MAX_CANDIDATES);
  const candidates = likely.length ? likely : legal.slice(0, 1);
  for (const c of candidates) c.lead = (await engine.analyze([...moves, { color, point: c.point }], { visits: 12 })).lead;

  const limit = Math.max(FREE_GIFT, target - root.lead);
  const allowed = candidates.filter((c) => c.lead - root.lead <= limit);
  if (!allowed.length) return candidates.reduce((a, b) => (b.lead < a.lead ? b : a)).point;
  const closest = Math.min(...allowed.map((c) => Math.abs(c.lead - target))); // keeps the weights above zero
  const weights = allowed.map((c) => Math.sqrt(c.chance) * Math.exp((closest - Math.abs(c.lead - target)) / 1.5));
  let left = rng() * weights.reduce((a, b) => a + b);
  return (allowed.find((_, i) => (left -= weights[i]) < 0) ?? allowed.at(-1)).point;
}
