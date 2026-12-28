import { PASS } from './engine.js';
import { boardAt, play } from './rules.js';
import { BIG_LOSS } from './teacher.js';

const MIN_CHANCE = 0.01;
const LOOK_AT = 8;
const LOOK = { visits: 60 };

/** Up to three points for Black: the engine's best, and the two mildest that a person would think of.
 * A move that the teacher would question afterwards is never among them. */
export async function pickSpots(engine, moves, { best, humanPolicy }) {
  if (best === PASS) return [];
  const board = boardAt(moves);
  const others = humanPolicy
    .map((chance, point) => ({ chance, point }))
    .filter(({ chance, point }) => point !== PASS && point !== best && chance >= MIN_CHANCE && play(board, { color: 'B', point }).ok)
    .sort((a, b) => b.chance - a.chance).slice(0, LOOK_AT);
  if (!others.length) return [best];
  const leadAt = async (point) => (await engine.analyze([...moves, { color: 'B', point }], LOOK)).lead;
  const top = await leadAt(best);
  for (const o of others) o.loss = top - await leadAt(o.point);
  const mild = others.filter((o) => o.loss < BIG_LOSS).sort((a, b) => a.loss - b.loss).slice(0, 2);
  return [best, ...mild.map((o) => o.point)].sort((a, b) => a - b);
}
