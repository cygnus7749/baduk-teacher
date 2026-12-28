import { PASS } from './engine.js';
import { boardAt, group, neighbors, play } from './rules.js';

export const BIG_LOSS = 5;
const MAX_ASKS = 3;

/** `quick` and `after` look at the same position, briefly and at length. */
export function grade({ before, quick, after }) {
  return { loss: Math.max(0, before.lead - after.lead), sure: Math.abs(quick.lead - after.lead) <= 2 };
}

/** Remarks say that another move was better. `better` is a look after playing it. */
export const WORTH_SAYING = 3;
export const PROOF = { visits: 400 };
export const isBetter = ({ better, after }) => better.lead - after.lead >= 2;

export function shouldAsk({ loss, sure, leadBefore, asks, askedThisTurn }) {
  return loss >= BIG_LOSS && sure && Math.abs(leadBefore) <= 20 && asks < MAX_ASKS && !askedThisTurn;
}

/** True when the White stone on `point` keeps two Black groups apart, and no
 * single Black move brings all the groups around it together again. */
function separated(board, point) {
  const around = neighbors(point).filter((n) => board.stones[n] === 'B');
  const together = (b) => { const { stones } = group(b, around[0]); return around.every((n) => stones.includes(n)); };
  if (around.length < 2 || together(board)) return false;
  return !board.stones.some((c, p) => { const r = !c && play(board, { color: 'B', point: p }); return r && r.ok && together(r.board); });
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
