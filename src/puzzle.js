import { group, play } from './rules.js';
import { doomedIn, judge, nextAnswer, reply, spots, start } from './solve.js';
import { illegal, puzzleWords as words } from './words.js';

const PAUSE = 500; // so that the eye can follow White's stone
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** One problem. `state` is all that the screen needs.
 * onMiss is called once, at the first wrong move, hint or look at the answer. */
export function createPuzzle({ puzzle, onChange, onMiss, wait = sleep }) {
  const { target } = puzzle;
  const members = (board) => (board.stones[target] ? group(board, target).stones : []);
  const first = () => {
    const board = start(puzzle);
    return { phase: 'solve', board, ghost: null, last: null, marks: [], aim: members(board), left: puzzle.moves, message: words.task(puzzle, members(board).length) };
  };
  const state = { ...first(), misses: 0 };
  let said = state.message; // comes back after a word about a place that cannot be played
  let missed = false;
  let gone = false;

  function change(patch) {
    if (gone) return;
    Object.assign(state, patch);
    if (patch.message) said = patch.message;
    onChange(state);
  }
  function miss() {
    if (missed) return;
    missed = true;
    onMiss();
  }

  async function place(point) {
    const { board, captured } = play(state.board, { color: 'B', point });
    const left = state.left - 1;
    const verdict = judge(puzzle, board, left);
    const now = { board, left, ghost: null, last: point, marks: [], aim: members(board) };
    if (verdict === 'done') return change({ ...now, phase: 'solved', message: words.done(puzzle, captured.length) });
    if (verdict === 'bad') { state.misses++; miss(); }
    change({ ...now, phase: 'replying' });
    await wait(PAUSE);
    if (gone) return;
    const answer = reply(puzzle, board, left, verdict);
    const next = answer === null ? { board, captured: [] } : play(board, { color: 'W', point: answer });
    const air = next.board.stones[target] ? group(next.board, target).liberties.length : 0;
    const after = { board: next.board, last: answer ?? point, aim: members(next.board) };
    if (verdict === 'good') return change({ ...after, phase: 'solve', message: words.good(air) });
    const within = puzzle.kind === 'save' && air ? doomedIn(next.board, target, 2) : 0;
    const taken = air ? 0 : next.captured.length;
    change({ ...after, phase: 'wrong', message: words.wrong({ puzzle, replied: answer !== null, air, taken, left, within }) });
  }

  return {
    state,
    tap(point) {
      if (state.phase !== 'solve') return;
      const result = play(state.board, { color: 'B', point });
      if (!result.ok) {
        const back = said;
        change({ ghost: null, message: illegal(result.reason) });
        said = back;
      } else if (state.ghost !== point) change({ ghost: point, message: said });
      else place(point);
    },
    retry() { if (state.phase === 'wrong') change(first()); },
    hint() {
      if (state.phase !== 'solve') return;
      miss();
      change({ ghost: null, marks: spots(puzzle, state.board, state.left), message: words.hint });
    },
    showAnswer() {
      if (state.phase !== 'solve' && state.phase !== 'wrong') return;
      miss();
      const from = state.phase === 'wrong' ? first() : { ...state, ghost: null };
      change({ ...from, marks: [nextAnswer(puzzle, from.board, from.left)], message: words.answer });
    },
    /** The screen has gone elsewhere. */
    leave() { gone = true; },
  };
}
