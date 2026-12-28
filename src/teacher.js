import { PASS } from './engine.js';
import { boardAt, group, neighbors, play } from './rules.js';

export const BIG_LOSS = 5;
const MAX_ASKS = 3;

/** `quick` and `after` look at the same position, briefly and at length. */
export function grade({ before, quick, after }) {
  return { loss: Math.max(0, before.lead - after.lead), sure: Math.abs(quick.lead - after.lead) <= 2 };
}

export function shouldAsk({ loss, sure, leadBefore, asks, askedThisTurn }) {
  return loss >= BIG_LOSS && sure && Math.abs(leadBefore) <= 20 && asks < MAX_ASKS && !askedThisTurn;
}

/** The two Black groups that a White stone on `point` keeps apart there, if any. */
function separated(board, point) {
  const black = neighbors(point).filter((n) => board.stones[n] === 'B').map((n) => group(board, n).stones);
  return black.some((g) => !g.includes(black[0][0]));
}

/** Finds something true to say about Black's move. Everything but the size of
 * the loss is checked by putting the stones on the board. */
export function findFact({ moves, point, before, after, loss }) {
  const board = boardAt(moves);
  const played = play(board, { color: 'B', point }).board;
  const reply = after.best === PASS ? null : play(played, { color: 'W', point: after.best });
  if (reply?.ok && reply.captured.length) return { kind: 'danger', marks: [after.best], count: reply.captured.length, loss };
  if (before.best !== PASS) {
    const better = play(board, { color: 'B', point: before.best });
    if (better.ok && better.captured.length) return { kind: 'missed', marks: [before.best], count: better.captured.length, loss };
  }
  if (reply?.ok && separated(reply.board, after.best)) return { kind: 'cut', marks: [after.best], count: 2, loss };
  if (before.best !== PASS && point !== PASS) {
    const steps = Math.abs((before.best % 9) - (point % 9)) + Math.abs(Math.floor(before.best / 9) - Math.floor(point / 9));
    if (steps >= 4) return { kind: 'bigger', marks: [before.best], count: 0, loss };
  }
  return { kind: 'unknown', marks: [], count: 0, loss };
}
