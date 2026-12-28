// What to solve today. Everything here is plain data in, plain data out.
const KEY = 'baduk-puzzles/v1';
const A_DAY = 5;
const MOST_REVIEWS = 2;
const WAIT = [3, 7]; // days until a missed problem comes back, and once more
const RECENT = 10;
const UP = 8;
const DOWN = 4;
const STREAK = 5; // this many in a row are enough to go up
const STAGE = { easy: 1, normal: 2, hard: 3 };
export const LEVELS = ['auto', ...Object.keys(STAGE)];

/** `at` is the place in today's `list`; `missed` belongs to the problem there.
 * `stage` moves by itself while `level` is 'auto'. */
export const fresh = () => ({ v: 1, day: '', list: [], at: 0, results: [], missed: false, seen: [], reviews: {}, level: 'auto', stage: 1, recent: [], sound: false });

const written = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The day changes at four in the morning, local time. */
export function dayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12); // noon: safe when clocks change
  if (date.getHours() < 4) d.setDate(d.getDate() - 1);
  return written(d);
}
function later(day, days) {
  const [y, m, d] = day.split('-').map(Number);
  return written(new Date(y, m - 1, d + days, 12));
}

/** One from each list in turn. */
const mix = (lists) => Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();

/** Five problems. `kept` ones come first, and get no more reviews beside them.
 * In `puzzles` each stage runs from few stones to many. */
function pick({ reviews, seen, stage, level }, day, puzzles, kept = null) {
  const known = new Set(puzzles.map((p) => p.id));
  const due = Object.keys(reviews).filter((id) => known.has(id) && reviews[id].due <= day)
    .sort((a, b) => (reviews[a].due < reviews[b].due ? -1 : reviews[a].due > reviews[b].due ? 1 : 0)).slice(0, MOST_REVIEWS);
  const old = new Set(seen);
  const chosen = [...(kept ?? due)];
  const add = (ids, limit = Infinity) => { for (const id of ids.slice(0, limit)) if (chosen.length < A_DAY && !chosen.includes(id)) chosen.push(id); };
  /** New ones, from `share` of the way on, then backwards, so that the easiest come last. */
  const at = (s, share = 0.5) => {
    const ids = puzzles.filter((p) => p.stage === s).map((p) => p.id);
    const from = Math.floor(ids.length * share);
    return [...ids.slice(from), ...ids.slice(0, from).reverse()].filter((id) => !old.has(id) && !reviews[id]);
  };
  if (level === 'hard') add(mix([at(2, 0.75), at(3), at(4)]));
  if (level === 'auto' && at(stage).length) add(at(stage - 1), 1); // one easier problem to warm up
  for (const s of [stage, stage + 1, stage + 2, stage + 3, stage - 1, stage - 2, stage - 3]) add(at(s));
  add(seen.filter((id) => known.has(id) && !reviews[id]));
  return chosen;
}

const deal = (progress, day, puzzles) => ({ ...progress, day, list: pick(progress, day, puzzles), at: 0, results: [], missed: false });

/** Any other day, even an earlier one, is a new day: a phone clock may have been put right. */
export function openDay(progress, date, puzzles) {
  const day = dayOf(date);
  if (progress.day !== day) return deal(progress, day, puzzles);
  const known = new Set(puzzles.map((p) => p.id));
  if (progress.list.every((id) => known.has(id))) return progress;
  const stays = (id) => known.has(id);
  const { list, at, results } = progress;
  const left = list.filter(stays);
  if (!left.length) return deal(progress, day, puzzles);
  return {
    ...progress, list: at === list.length ? left : pick(progress, day, puzzles, left), at: list.slice(0, at).filter(stays).length,
    results: results.filter((_, i) => stays(list[i])), missed: progress.missed && stays(list[at]),
  };
}
export const more = (progress, date, puzzles) => deal(progress, dayOf(date), puzzles);
/** Chooses today's untouched problems again. Finished, missed and returning ones stay. */
export function refill(progress, puzzles) {
  const { list, at, missed, reviews, day } = progress;
  if (at === list.length) return progress;
  const kept = list.filter((id, i) => i < at || (i === at && missed) || reviews[id]);
  return { ...progress, list: pick(progress, day, puzzles, kept) };
}
/** The person chooses how hard it is. Back on 'auto', it goes on from there. */
export const chooseLevel = (progress, level, puzzles) => refill({ ...progress, level, stage: STAGE[level] ?? progress.stage, recent: [] }, puzzles);
export const miss = (progress) => ({ ...progress, missed: true });

/** Closes the problem at `at` and moves on. */
export function finish(progress, date) {
  const { list, at, missed, seen, reviews: { [list[at]]: review, ...reviews } } = progress;
  const id = list[at];
  const day = dayOf(date);
  const right = !missed;
  if (!right) reviews[id] = { step: 0, due: later(day, WAIT[0]) };
  else if (review?.step === 0) reviews[id] = { step: 1, due: later(day, WAIT[1]) };
  let { stage, recent } = progress;
  if (!review && progress.level === 'auto') recent = [...recent, right].slice(-RECENT);
  const streak = recent.length >= STREAK && recent.slice(-STREAK).every(Boolean);
  if (streak || recent.length === RECENT) {
    const good = recent.filter(Boolean).length;
    const next = streak || good >= UP ? Math.min(4, stage + 1) : good <= DOWN ? Math.max(1, stage - 1) : stage;
    if (next !== stage) [stage, recent] = [next, []];
  }
  return { ...progress, at: at + 1, results: [...progress.results, right], missed: false, seen: [...seen.filter((s) => s !== id), id], reviews, stage, recent };
}

export function saveProgress(progress) {
  try { localStorage.setItem(KEY, JSON.stringify(progress)); return true; } catch { return false; }
}

const texts = (list) => Array.isArray(list) && list.every((x) => typeof x === 'string');
const answers = (list) => Array.isArray(list) && list.every((x) => typeof x === 'boolean');
/** Starts anew when nothing usable was saved. */
export function loadProgress() {
  try {
    const p = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) };
    const whole = p.v === 1 && typeof p.day === 'string' && texts(p.list) && texts(p.seen) && answers(p.results) && answers(p.recent)
      && Number.isInteger(p.at) && p.at >= 0 && p.at <= p.list.length && p.results.length === p.at && [1, 2, 3, 4].includes(p.stage) && LEVELS.includes(p.level)
      && Object.values(p.reviews).every((r) => [0, 1].includes(r.step) && /^\d{4}-\d\d-\d\d$/.test(r.due));
    return whole ? p : fresh();
  } catch { return fresh(); }
}
