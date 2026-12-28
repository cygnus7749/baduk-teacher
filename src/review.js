import { PASS } from './engine.js';

const BIG = 3;
const change = (e) => e.leadAfter - e.leadBefore;

/** What to show after the game. A move that the engine itself liked best is
 * neither a gift nor a regret, whatever happened to the score afterwards. */
export function buildReview(log) {
  const known = log.filter((e) => e.leadAfter !== null && e.best !== e.point && e.point !== PASS);
  const gifts = known.filter((e) => e.color === 'W');
  const big = gifts.filter((e) => change(e) >= BIG).sort((a, b) => change(b) - change(a));
  const regrets = known.filter((e) => e.color === 'B' && -change(e) >= BIG).sort((a, b) => change(a) - change(b));
  return {
    gifts: big.slice(0, 2),
    moreGifts: Math.max(0, big.length - 2),
    giftTotal: Math.max(0, gifts.reduce((sum, e) => sum + change(e), 0)),
    regret: regrets[0] ?? null,
    filledOwn: log.filter((e) => e.filledOwn).length,
  };
}
