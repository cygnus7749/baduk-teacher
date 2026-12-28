// Stands in for src/engine.js in browser tests. window.fake decides the answers.
import { boardAt, play } from './rules.js';

export const PASS = 81;
const COLUMNS = 'ABCDEFGHJ';
export const toGtp = (point) => (point === PASS ? 'pass' : COLUMNS[point % 9] + (9 - Math.floor(point / 9)));
export const fromGtp = (name) => (name.toLowerCase() === 'pass' ? PASS : (9 - Number(name[1])) * 9 + COLUMNS.indexOf(name[0]));

export async function createEngine() {
  window.starts = (window.starts ?? 0) + 1;
  const life = window.starts;
  return {
    stop() {},
    async analyze(moves, options) {
      const look = window.fake?.({ moves: moves.map((m) => toGtp(m.point)), options, life }) ?? {};
      await new Promise((ok) => setTimeout(ok, window.delay ?? 5));
      if (look === 'silent') return new Promise(() => {});
      const board = boardAt(moves);
      const humanPolicy = Array(82).fill(-1);
      const free = board.stones.findIndex((c, q) => !c && play(board, { color: 'BW'[moves.length % 2], point: q }).ok);
      humanPolicy[free] = 1;
      return { lead: 0, policy: humanPolicy, humanPolicy, ownership: Array(81).fill(0), ...look, best: fromGtp(look.best ?? 'E5') };
    },
  };
}
