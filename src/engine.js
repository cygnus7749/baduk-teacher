import { SMALL, HUMAN, downloadParts } from './download.js';

export const PASS = 81;
const COLUMNS = 'ABCDEFGHJ';
export const toGtp = (point) => (point === PASS ? 'pass' : COLUMNS[point % 9] + (9 - Math.floor(point / 9)));
export const fromGtp = (name) => (name.toLowerCase() === 'pass' ? PASS : (9 - Number(name[1])) * 9 + COLUMNS.indexOf(name[0]));

/** Every `lead` is in points, and positive when Black is ahead. */
export async function createEngine({ human, onProgress, signal }) {
  const total = SMALL.size + (human ? HUMAN.size : 0);
  await downloadParts(SMALL, (got) => onProgress(got, total));
  if (human) await downloadParts(HUMAN, (got) => onProgress(SMALL.size + got, total));

  signal?.throwIfAborted();
  const worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
  const waiting = new Map();
  let count = 0;
  let dead = null;
  let started;
  const ready = new Promise((ok, no) => { started = { ok, no }; });
  const die = (message) => {
    dead ??= new Error(message);
    started.no(dead);
    for (const { no } of waiting.values()) no(dead);
    waiting.clear();
    worker.terminate();
  };
  signal?.addEventListener('abort', () => die('stopped'));
  worker.onerror = (event) => die(event.message || 'engine worker failed');
  worker.onmessage = ({ data }) => {
    if (data.fatal) return die(data.fatal);
    if (data.started) return started.ok();
    const answer = JSON.parse(data.line);
    const asked = waiting.get(answer.id);
    if (!asked) return;
    waiting.delete(answer.id);
    if (answer.error) asked.no(new Error(answer.error));
    else asked.ok(answer);
  };
  worker.postMessage({ start: { human } });
  await ready;

  const engine = {
    human,
    async analyze(moves, { visits, human: wantHuman = false, ownership = false }) {
      if (dead) throw dead;
      const id = String(++count);
      const question = {
        id, moves: moves.map(({ color, point }) => [color, toGtp(point)]),
        initialPlayer: 'B', rules: 'japanese', komi: 6.5, boardXSize: 9, boardYSize: 9, maxVisits: visits,
        includePolicy: true, includeOwnership: ownership,
        overrideSettings: { ignorePreRootHistory: false, ...(wantHuman && human ? { humanSLProfile: 'rank_20k' } : {}) },
      };
      const answer = await new Promise((ok, no) => {
        waiting.set(id, { ok, no });
        worker.postMessage({ line: JSON.stringify(question) });
      });
      return {
        lead: answer.rootInfo.scoreLead,
        best: answer.moveInfos.length ? fromGtp(answer.moveInfos[0].move) : PASS,
        policy: answer.policy,
        humanPolicy: answer.humanPolicy ?? null,
        ownership: answer.ownership ?? null,
      };
    },
    stop: () => die('stopped'),
  };
  await engine.analyze([], { visits: 1, human }); // the first answer proves both networks loaded
  return engine;
}
