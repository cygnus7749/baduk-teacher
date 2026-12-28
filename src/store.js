import { boardAt } from './rules.js';

const KEY = 'baduk-teacher/v1';

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function clear() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was stored either */ }
}

/** Returns null for anything that cannot be a saved game. */
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s.moves.every((m, i) => m.color === 'BW'[i % 2])) return null;
    boardAt(s.moves); // throws when a move is impossible
    if (!Number.isFinite(s.level.target) || !s.level.margins.every(Number.isFinite) || !Array.isArray(s.log)) return null;
    return s;
  } catch { return null; }
}
