/** `target`: how many points ahead the app lets the person be.
 * `fresh`: results since the last quick raise. */
export const FIRST_LEVEL = { target: 2, margins: [] };
const clamp = (n) => Math.min(10, Math.max(0, n));

export function nextLevel({ target, margins, fresh = margins.length }, { margin }) {
  const all = [...margins, margin].slice(-10);
  const since = fresh + 1;
  if (since >= 2 && all.slice(-2).every((m) => m < -10)) return { target: clamp(target + 3), margins: all, fresh: 0 };
  let step = 0;
  if (all.length === 10) {
    const rate = all.filter((m) => m > 0).length / 10;
    step = rate < 0.55 ? 1 : rate > 0.65 ? -1 : 0;
  }
  return { target: clamp(target + step), margins: all, fresh: since };
}
