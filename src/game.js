import { PASS } from './engine.js';
import { pickSpots } from './hint.js';
import { FIRST_LEVEL, nextLevel } from './level.js';
import { chooseMove } from './opponent.js';
import { boardAt, play } from './rules.js';
import { countScore, isFinished, openPoints, secondLook } from './score.js';
import { save } from './store.js';
import { PROOF, WORTH_SAYING, findFact, grade, isBetter, shouldAsk } from './teacher.js';
import * as words from './words.js';

const VISITS = 200;
const QUICK = 60;
const ENDING = 30; // before this many moves nobody needs to hear that the game is over

const blank = ({ level = FIRST_LEVEL, seen = {}, sound = false, tip = false } = {}) => ({
  phase: 'you', moves: [], ghost: null, message: '', marks: [], asks: 0, askedAt: -1, warnedAt: -1,
  log: [], pending: null, score: null, strict: false, level, seen, sound, tip,
});
const isPass = (move) => move?.point === PASS;

/** One game. `state` is all that the screen needs; it is saved after every change.
 * `log` holds one entry per move, in the same order as `moves`. */
export function createGame({ engine, saved, rng = Math.random, onChange }) {
  const state = saved ? { ...blank(saved), ...saved } : blank();
  let run = 0; // answers that belong to an earlier run are dropped
  let before = null; // { length, look: Promise<Analysis> } for the position Black faces

  let hintedAt = -1; // the move for which the marks on the board are a hint

  function change(patch) {
    Object.assign(state, patch);
    save(state);
    onChange(state);
  }

  /** Runs one stretch of thinking. It gets `ask`, which never returns once a newer run has begun. */
  async function think(work) {
    const mine = ++run;
    const ask = async (promise) => {
      const answer = await promise;
      if (mine !== run) throw 'stale';
      return answer;
    };
    try {
      await work(ask);
    } catch (error) {
      if (mine !== run || error === 'stale') return;
      console.error(error);
      before = null;
      change({ phase: 'broken', message: words.ENGINE_STOPPED });
    }
  }

  function lookBefore(moves) {
    if (before?.length !== moves.length) {
      before = { length: moves.length, look: engine.analyze(moves, { visits: VISITS, ownership: true }) };
      before.look.catch(() => {}); // whoever awaits it reports the failure
    }
    return before.look;
  }
  const lookPassed = (moves, color) => engine.analyze([...moves, { color, point: PASS }], { visits: VISITS, ownership: true });

  /** The result of the app's move is only known at the next look. */
  function completeLog(lead) {
    const last = state.log.at(-1);
    if (last && last.leadAfter === null) last.leadAfter = lead;
  }

  async function yourTurn(ask) {
    const { moves } = state;
    change({ phase: 'you', message: isPass(moves.at(-1)) ? words.APP_PASSED : '', marks: [] });
    const root = await ask(lookBefore(moves));
    completeLog(root.lead);
    save(state);
    if (moves.length < ENDING) return;
    const passed = root.best === PASS ? root : await ask(lookPassed(moves, 'B'));
    if (isFinished({ root, passed }) && state.ghost === null) change({ message: words.HARDLY_ANY_LEFT });
  }

  async function judge(ask) {
    const { moves } = state;
    const index = moves.length - 1;
    const { point } = moves[index];
    const earlier = moves.slice(0, -1);
    change({ phase: 'checking', ghost: null, message: '', marks: [] });
    const root = await ask(lookBefore(earlier));
    completeLog(root.lead);
    const quick = await ask(engine.analyze(moves, { visits: QUICK }));
    const after = await ask(engine.analyze(moves, { visits: VISITS, human: true, ownership: true }));
    let { loss, sure } = grade({ before: root, quick, after });
    if (sure && loss >= WORTH_SAYING) sure = isBetter({ better: await ask(engine.analyze([...earlier, { color: 'B', point: root.best }], PROOF)), after });
    const captured = point === PASS ? 0 : play(boardAt(earlier), moves[index]).captured.length;
    const entry = {
      index, color: 'B', point, leadBefore: root.lead, leadAfter: after.lead, best: root.best, sure,
      filledOwn: point !== PASS && root.best !== point && root.ownership[point] >= 0.9 && !captured && loss >= 0.5 && loss < 3,
      fact: sure ? findFact({ moves: earlier, point, before: root, after, loss }) : null,
    };
    const askedThisTurn = state.askedAt === index || state.warnedAt === index;
    if (shouldAsk({ loss, sure, leadBefore: root.lead, asks: state.asks, askedThisTurn })) {
      const { kind } = entry.fact;
      change({
        phase: 'asking', pending: entry, message: words.question(entry.fact), asks: state.asks + 1, askedAt: index,
        seen: { ...state.seen, [kind]: (state.seen[kind] ?? 0) + 1 },
      });
      return;
    }
    state.log.push(entry);
    await appTurn(ask, after);
  }

  async function appTurn(ask, known) {
    const { moves } = state;
    if (isPass(moves.at(-1)) && isPass(moves.at(-2))) return count(ask, known);
    change({ phase: 'app', message: '', marks: [], pending: null });
    const root = known ?? await ask(engine.analyze(moves, { visits: VISITS, human: true, ownership: true }));
    let point = root.best;
    if (isPass(moves.at(-1)) && point !== PASS) {
      const passed = await ask(lookPassed(moves, 'W'));
      if (passed.lead - root.lead <= 0.5) point = PASS;
    }
    if (point !== PASS && !state.strict) point = await ask(chooseMove(engine, moves, { root, target: state.level.target, rng }));
    state.log.push({ index: moves.length, color: 'W', point, leadBefore: root.lead, leadAfter: null, best: root.best, sure: true, filledOwn: false, fact: null });
    state.moves = [...moves, { color: 'W', point }];
    if (point === PASS && isPass(moves.at(-1))) return count(ask);
    await yourTurn(ask);
  }

  async function count(ask, known) {
    change({ phase: 'count', message: '', marks: [], ghost: null, score: null });
    const look = known ?? await ask(engine.analyze(state.moves, { visits: VISITS, ownership: true }));
    completeLog(look.lead);
    const board = boardAt(state.moves);
    let score = countScore(board, look);
    const again = secondLook(state.moves, score, look);
    if (again) score = countScore(board, await ask(engine.analyze(again.moves, again.options)));
    change({ score });
  }

  /** Picks up wherever the saved game stopped. */
  function resume(ask) {
    const { moves, log } = state;
    if (isPass(moves.at(-1)) && isPass(moves.at(-2)) && log.length === moves.length) return count(ask);
    if (moves.length % 2 === 0) return yourTurn(ask);
    return log.length === moves.length ? appTurn(ask) : judge(ask);
  }

  function place(point) {
    state.moves = [...state.moves, { color: 'B', point }];
    think(judge);
  }

  function takeBack() {
    state.moves = state.moves.slice(0, -1);
    hintedAt = -1;
    change({ pending: null, marks: [] });
    think(yourTurn);
  }

  const game = {
    state,

    tap(point) {
      if (state.phase !== 'you') return;
      const result = play(boardAt(state.moves), { color: 'B', point });
      if (!result.ok) return change({ ghost: null, message: words.illegal(result.reason) });
      if (state.ghost !== point) return change({ ghost: point, message: '', marks: hintedAt === state.moves.length ? state.marks : [] });
      place(point);
    },

    pass() {
      if (state.phase !== 'you') return;
      const { moves } = state;
      if (state.warnedAt === moves.length) return place(PASS);
      hintedAt = -1;
      think(async (ask) => {
        change({ phase: 'checking', ghost: null, message: '', marks: [] });
        const root = await ask(lookBefore(moves));
        completeLog(root.lead);
        const passed = root.best === PASS ? root : await ask(lookPassed(moves, 'B'));
        if (isFinished({ root, passed })) return place(PASS);
        const marks = openPoints(boardAt(moves), root.ownership, passed.ownership);
        change({ phase: 'you', warnedAt: moves.length, message: marks.length ? words.NOT_SETTLED : words.NOT_OVER, marks });
      });
    },

    /** Marks a few places worth a look. */
    hint() {
      if (state.phase !== 'you') return;
      const { moves } = state;
      think(async (ask) => {
        change({ phase: 'checking', ghost: null, message: '', marks: [] });
        before = { length: moves.length, look: engine.analyze(moves, { visits: VISITS, human: true, ownership: true }) };
        const root = await ask(before.look);
        completeLog(root.lead);
        const passed = root.best === PASS || moves.length < ENDING ? null : await ask(lookPassed(moves, 'B'));
        const marks = passed && isFinished({ root, passed }) ? [] : await ask(pickSpots(engine, moves, root));
        hintedAt = moves.length;
        change({ phase: 'you', marks, message: marks.length > 1 ? words.SPOTS : marks.length ? words.ONE_SPOT : words.HARDLY_ANY_LEFT });
      });
    },

    answer(choice) {
      if (state.phase !== 'asking' && state.phase !== 'why') return;
      const { pending } = state;
      if (choice === 'undo') return takeBack();
      if (choice === 'why') return change({ phase: 'why', message: words.reason(pending.fact, state.seen[pending.fact.kind]), marks: pending.fact.marks });
      state.log.push(pending);
      think((ask) => appTurn(ask));
    },

    resign() {
      run++;
      const lead = state.log.findLast((e) => e.leadAfter !== null)?.leadAfter ?? 0;
      change({ phase: 'count', ghost: null, message: '', marks: [], pending: null, score: { resigned: true, margin: Math.min(lead, -0.5) } });
    },

    /** Back to just before Black's last pass. From here the app plays its best. */
    keepPlaying() {
      if (state.phase !== 'count' || state.score?.resigned) return;
      const last = state.moves.findLastIndex((m) => m.color === 'B');
      state.moves = state.moves.slice(0, last);
      state.log = state.log.slice(0, last);
      change({ score: null, strict: true, warnedAt: -1 });
      think(yourTurn);
    },

    newGame() {
      const { score } = state;
      const level = score && (score.resigned || score.sure) ? nextLevel(state.level, score) : state.level;
      game.restart({ ...state, level, tip: true });
    },

    /** Drops this game without counting it. */
    restart(keep = state) {
      before = null;
      hintedAt = -1;
      change(blank(keep));
      think(yourTurn);
    },

    setSound(sound) { change({ sound }); },

    /** Compares another move with the one that was played. Null when the engine failed. */
    async retry(entry, point) {
      try {
        const moves = [...state.moves.slice(0, entry.index), { color: 'B', point }];
        const gain = (await engine.analyze(moves, { visits: VISITS })).lead - entry.leadAfter;
        return gain > 1 ? 'better' : gain < -1 ? 'worse' : 'same';
      } catch { return null; }
    },
  };

  const settled = ['asking', 'why'].includes(state.phase) || (state.phase === 'count' && state.score);
  if (settled) onChange(state);
  else {
    Object.assign(state, { ghost: null, warnedAt: -1 });
    think(resume);
  }
  return game;
}
