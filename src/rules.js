import { PASS } from './engine.js';

const NEIGHBORS = Array.from({ length: 81 }, (_, p) => {
  const x = p % 9;
  return [x > 0 && p - 1, x < 8 && p + 1, p >= 9 && p - 9, p < 72 && p + 9].filter((n) => n !== false);
});
export const neighbors = (point) => NEIGHBORS[point];
export const other = (color) => (color === 'B' ? 'W' : 'B');

export const emptyBoard = () => ({ stones: Array(81).fill(null), captures: { B: 0, W: 0 }, ko: null });

export function group({ stones }, point) {
  const seen = new Set([point]);
  const liberties = new Set();
  for (const p of seen) { // a Set also visits what is added on the way
    for (const n of neighbors(p)) {
      if (!stones[n]) liberties.add(n);
      else if (stones[n] === stones[point]) seen.add(n);
    }
  }
  return { stones: [...seen], liberties: [...liberties] };
}

/** `captures.B` counts the stones that Black has taken. */
export function play(board, { color, point }) {
  if (point === PASS) return { ok: true, board: { ...board, ko: null }, captured: [] };
  if (board.stones[point]) return { ok: false, reason: 'occupied' };
  if (board.ko === point) return { ok: false, reason: 'ko' };
  const next = { stones: [...board.stones], captures: { ...board.captures }, ko: null };
  next.stones[point] = color;
  const captured = [];
  for (const n of neighbors(point)) {
    if (next.stones[n] !== other(color)) continue;
    const g = group(next, n);
    if (g.liberties.length) continue;
    captured.push(...g.stones);
    for (const p of g.stones) next.stones[p] = null;
  }
  const mine = group(next, point);
  if (!mine.liberties.length) return { ok: false, reason: 'suicide' };
  next.captures[color] += captured.length;
  if (captured.length === 1 && mine.stones.length === 1 && mine.liberties.length === 1) next.ko = captured[0];
  return { ok: true, board: next, captured };
}

export function boardAt(moves) {
  let board = emptyBoard();
  for (const move of moves) {
    const result = play(board, move);
    if (!result.ok) throw new Error(`illegal move: ${move.color} ${move.point} (${result.reason})`);
    board = result.board;
  }
  return board;
}
