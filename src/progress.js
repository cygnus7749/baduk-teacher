// What to solve today. Everything here is plain data in, plain data out.
const KEY = 'baduk-puzzles/v1';
const A_DAY = 5;
const MOST_REVIEWS = 2;
const WAIT = [3, 7]; // days until a missed problem comes back, and once more
const RECENT = 10;
const UP = 8;
const DOWN = 4;

/** `at` is the place in today's `list`; `missed` belongs to the problem there. */
export const fresh = () => ({ v: 1, day: '', list: [], at: 0, results: [], missed: false, seen: [], reviews: {}, stage: 1, recent: [], sound: false });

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

/** `kept` problems come first; a list that already has some gets no more reviews. */
function pick(progress, day, puzzles, kept = []) {
  const { reviews, seen, stage } = progress;
  const known = new Set(puzzles.map((p) => p.id));
  const due = Object.keys(reviews).filter((id) => known.has(id) && reviews[id].due <= day)
    .sort((a, b) => (reviews[a].due < reviews[b].due ? -1 : reviews[a].due > reviews[b].due ? 1 : 0)).slice(0, MOST_REVIEWS);
  const old = new Set(seen);
  const unseen = puzzles.filter((p) => !old.has(p.id) && !reviews[p.id]);
  const chosen = kept.length ? [...kept] : [...due];
  const add = (ids, limit = Infinity) => { for (const id of ids.slice(0, limit)) if (chosen.length < A_DAY && !chosen.includes(id)) chosen.push(id); };
  const at = (s) => unseen.filter((p) => p.stage === s).map((p) => p.id);
  if (at(stage).length) add(at(stage - 1), 1); // one easier problem to warm up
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
  if (!review) recent = [...recent, right].slice(-RECENT);
  if (recent.length === RECENT) {
    const good = recent.filter(Boolean).length;
    const next = good >= UP ? Math.min(4, stage + 1) : good <= DOWN ? Math.max(1, stage - 1) : stage;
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
      && Number.isInteger(p.at) && p.at >= 0 && p.at <= p.list.length && p.results.length === p.at && [1, 2, 3, 4].includes(p.stage)
      && Object.values(p.reviews).every((r) => [0, 1].includes(r.step) && /^\d{4}-\d\d-\d\d$/.test(r.due));
    return whole ? p : fresh();
  } catch { return fresh(); }
}
