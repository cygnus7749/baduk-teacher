import { LEVELS, chooseLevel, dayOf, finish, loadProgress, miss, more, openDay, refill, saveProgress } from '../progress.js';
import { createPuzzle } from '../puzzle.js';
import { PUZZLES } from '../puzzles.js';
import { start } from '../solve.js';
import { puzzleWords as words } from '../words.js';
import { click, closeMenu, draw, openMenu } from './screen.js';

let progress = null;
let puzzle = null; // the problem on the screen
let visible = false;

const toGame = ['한 판 둔다', () => { location.hash = '#game'; }];
const current = () => PUZZLES.find((p) => p.id === progress.list[progress.at]);

function keep(next) {
  progress = next;
  saveProgress(progress); // where nothing can be saved, it lasts until the app is closed
}
function drop() {
  puzzle?.leave();
  puzzle = null;
}

function home() {
  drop();
  keep(openDay(progress ?? loadProgress(), new Date(), PUZZLES));
  const { list, at, missed, reviews } = progress;
  if (at === list.length) return end();
  const begun = at > 0 || missed;
  draw({
    title: '오늘의 다섯 문제', dots: { total: list.length, at },
    sub: begun ? words.where(at, list.length) : words.mix(list.length, list.filter((id) => reviews[id]).length),
    board: { stones: start(current()).stones }, text: words.kind(current()),
    buttons: [[begun ? '이어서 푼다' : '시작한다', next, 'main'], toGame],
  });
}

function next() {
  drop();
  const { list, at } = progress;
  if (at === list.length) return end();
  const first = progress.seen.length === 0;
  let last = null;
  const show = (state) => {
    const { phase, board, ghost, marks, aim, message, misses } = state;
    if (progress.sound && state.last !== null && state.last !== last) click();
    last = state.last;
    const answer = ['정답 보기', () => puzzle.showAnswer()];
    // White answers within a moment. The buttons stay, so that the board does not jump.
    const choices = {
      wrong: [['다시 푼다', () => puzzle.retry(), 'main'], answer],
      solved: [['다음 문제', next, 'main']],
    }[phase] ?? [...(misses > 1 && !marks.length && phase === 'solve' ? [['힌트 보기', () => puzzle.hint(), 'main']] : []), answer];
    draw({
      title: '오늘의 문제', sub: words.where(at, list.length), dots: { total: list.length, at: phase === 'solved' ? at + 1 : at },
      board: { stones: board.stones, ghost, last: state.last, marks, aim, onTap: puzzle.tap }, text: message,
      note: first && phase !== 'solved' ? words.HOW : '', buttons: choices,
    });
  };
  puzzle = createPuzzle({
    puzzle: current(), onMiss: () => keep(miss(progress)),
    onChange(state) {
      if (state.phase === 'solved') {
        const { stage } = progress;
        const after = finish(progress, new Date());
        keep(after.stage === stage ? after : refill(after, PUZZLES));
      }
      show(state);
    },
  });
  show(puzzle.state);
}

function end() {
  drop();
  const { results } = progress;
  const right = results.filter(Boolean).length;
  draw({
    title: '오늘은 끝났습니다', sub: words.all(results.length), text: words.end(right),
    rows: results.map((good, i) => [`${i + 1}번 문제`, good ? words.RIGHT : words.AGAIN]),
    buttons: [['다섯 문제 더 푼다', () => { keep(more(progress, new Date(), PUZZLES)); next(); }], toGame],
  });
}

export function openPuzzles() {
  visible = true;
  home();
}
export function closePuzzles() {
  visible = false;
  drop();
}
/** A phone keeps an app open for days. */
document.addEventListener('visibilitychange', () => {
  if (visible && !document.hidden && dayOf(new Date()) !== progress.day) home();
});

function levelMenu(settings) {
  const choose = (level) => () => {
    if (level !== progress.level) {
      keep(chooseLevel(progress, level, PUZZLES));
      home();
    }
    closeMenu();
  };
  openMenu([
    words.CHOOSE_LEVEL,
    ...LEVELS.map((level) => [`${words.LEVELS[level]}: ${words.LEVEL_ABOUT[level]}`, choose(level), level === progress.level ? 'main' : '']),
    ['돌아가기', settings],
  ]);
}
export const puzzleMenu = (settings) => [
  [`난이도: ${words.LEVELS[progress.level]}`, () => levelMenu(settings)],
  [progress.sound ? '소리 끄기' : '소리 켜기', () => { keep({ ...progress, sound: !progress.sound }); if (progress.sound) click(); settings(); }],
  toGame,
];
