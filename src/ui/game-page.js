import { HUMAN, SMALL, downloadParts, isDownloaded } from '../download.js';
import { PASS, createEngine } from '../engine.js';
import { createGame } from '../game.js';
import { isolate } from '../isolate.js';
import { buildReview } from '../review.js';
import { boardAt, play as tryMove } from '../rules.js';
import { steadyEngine } from '../steady.js';
import { load } from '../store.js';
import * as words from '../words.js';
import { boardOf, click, closeMenu, draw, openMenu } from './screen.js';

const ORDER = ['첫 번째', '두 번째'];
let game = null;
let page = { name: 'score' }; // where we are after the game: score, gift, regret
let leaving = false; // the person pressed "stop" and has not confirmed yet
let visible = false;
let latest = null; // the newest screen, also while the problems are in front

function show(screen) {
  latest = screen;
  if (visible) draw(screen);
}
const toPuzzles = (label, kind = '') => [label, () => { location.hash = ''; }, kind];

function render() {
  const { state } = game;
  if (state.phase === 'count') return afterGame(state);
  page = { name: 'score' };
  turn(state);
}

function turn({ phase, moves, ghost, message, marks }) {
  const sub = moves.length ? `9줄 · 검은 돌이 나 · ${moves.length}번째 수` : '9줄 · 검은 돌이 나';
  const board = boardOf(moves, { ghost, marks });
  if (phase === 'broken') return show({ title: '잠시 멈췄습니다', sub, board, text: message, buttons: [['페이지 다시 열기', () => location.reload(), 'main']] });
  if (phase === 'asking' || phase === 'why') {
    return show({
      title: '잠깐, 한 번 더 볼까요?', sub, board, text: message,
      buttons: [
        ['물러서 다시 둔다', () => game.answer('undo'), 'main'],
        ...(phase === 'asking' ? [['이유를 듣는다', () => game.answer('why')]] : []),
        ['계속 둔다', () => game.answer('go')],
      ],
    });
  }
  if (phase !== 'you') return show({ title: '생각하는 중입니다', sub, board });
  if (leaving) {
    const choose = (then) => () => { leaving = false; then(); };
    return show({
      title: '그만두시겠습니까?', sub, board, text: '이 판은 진 것으로 적습니다.',
      buttons: [['계속 두기', choose(render), 'main'], ['이 판을 그만둔다', choose(game.resign)]],
    });
  }
  const hint = ghost !== null ? '같은 자리를 한 번 더 누르면 놓입니다.' : moves.length ? '' : '줄이 만나는 곳을 눌러 검은 돌을 놓아 보십시오.';
  show({
    title: '둘 차례입니다', sub, text: message || hint, board: { ...board, onTap: game.tap },
    buttons: [['어디를 볼까요?', game.hint, 'half'], toPuzzles('문제로', 'half'), ['한 수 쉬기', game.pass, 'half'], ['그만두기', () => { leaving = true; render(); }, 'half']],
  });
}

function go(next) { page = next; render(); }
const toRegret = ['아쉬웠던 한 수 보기', () => go({ name: 'regret' }), 'main'];

function afterGame(state) {
  if (!state.score) return show({ title: '집을 세는 중입니다', board: boardOf(state.moves) });
  const review = buildReview(state.log);
  if (page.name === 'gift') return giftPage(state, review);
  if (page.name === 'regret') return regretPage(state, review);
  scorePage(state);
}

function scorePage({ moves, score }) {
  const toGifts = ['제가 양보한 곳 보기', () => go({ name: 'gift', index: 0 }), 'main'];
  const title = words.result(score);
  if (score.resigned) return show({ title, board: boardOf(moves), buttons: [toGifts] });
  const board = boardOf(moves, { last: null, owner: score.owner, dead: score.dead });
  const buttons = [['더 두어 확인하기', game.keepPlaying], toGifts];
  if (!score.sure) return show({ title, sub: '이 판의 결과는 적지 않습니다.', board, buttons, text: score.doubtful ? words.CANNOT_COUNT.doubtful : words.CANNOT_COUNT.differs });
  const { stones, captures } = boardAt(moves);
  const dead = score.dead.filter((p) => stones[p] === 'W').length;
  show({
    title, sub: '네모는 집입니다. 흐린 돌은 잡힌 돌입니다.', board, buttons,
    rows: [
      ['내 빈 땅', words.area(score.black.empty)],
      ...(captures.B ? [[`따낸 흰 돌 ${captures.B}개 (한 개에 1집)`, words.area(captures.B)]] : []),
      ...(dead ? [[`잡힌 흰 돌 ${dead}개 (한 개에 2집)`, words.area(dead * 2)]] : []),
      ['내 집 합계', words.area(score.black.total), true],
      [`상대 땅 ${score.white.empty}집${score.white.stones ? ` + 잡은 돌 ${score.white.stones}집` : ''} + 덤 6집 반`, words.area(score.white.total), true],
    ],
  });
}

function giftPage({ moves }, review) {
  const entry = review.gifts[page.index];
  if (!entry) return show({ title: '제가 양보한 곳', board: boardOf(moves), text: words.giftSentence(review), buttons: [toRegret] });
  const more = page.index + 1 < review.gifts.length;
  show({
    title: review.gifts.length > 1 ? '제가 양보한 두 곳' : '제가 양보한 곳',
    sub: `${review.gifts.length > 1 ? `${ORDER[page.index]} · ` : ''}${entry.index + 1}번째 수`,
    board: boardOf(moves.slice(0, entry.index + 1), { marks: entry.best === PASS ? [] : [entry.best] }),
    text: words.GIFT, note: more ? '' : words.giftSentence(review),
    buttons: [more ? ['다음', () => go({ name: 'gift', index: page.index + 1 }), 'main'] : toRegret],
  });
}

function regretPage(state, review) {
  const note = [words.filledOwn(review.filledOwn), state.tip || matchMedia('(display-mode: standalone)').matches ? '' : words.HOME_SCREEN].filter(Boolean).join(' ');
  const fresh = ['새 판 두기', game.newGame, 'half'];
  const back = toPuzzles('문제로', 'half');
  const entry = review.regret;
  if (!entry) return show({ title: '아쉬웠던 한 수', board: boardOf(state.moves), text: words.NO_REGRET, note, buttons: [['새 판 두기', game.newGame, 'main'], toPuzzles('문제로')] });
  const title = '가장 아쉬웠던 한 수';
  const sub = `${entry.index + 1}번째 수를 다시 봅니다`;
  const played = state.moves.slice(0, entry.index + 1);
  const again = () => go({ name: 'regret', step: 'retry', ghost: null });
  if (page.step === 'retry') {
    const { ghost, message } = page;
    const onTap = (point) => {
      const earlier = played.slice(0, -1);
      const result = tryMove(boardAt(earlier), { color: 'B', point });
      if (!result.ok) return go({ ...page, ghost: null, message: words.illegal(result.reason) });
      if (ghost !== point) return go({ ...page, ghost: point, message: '' });
      tryAgain(entry, [...earlier, { color: 'B', point }]);
    };
    return show({
      title, sub, text: message || (ghost === null ? '그때로 돌아왔습니다. 더 나은 자리를 찾아 보십시오.' : '같은 자리를 한 번 더 누르면 놓입니다.'),
      board: boardOf(played.slice(0, -1), { ghost, onTap }), buttons: [['처음 장면으로', () => go({ name: 'regret' })], fresh, back],
    });
  }
  if (page.step === 'tried') {
    return show({ title, sub, board: boardOf(page.moves), text: page.message, buttons: page.done ? [['다른 자리에 두어 본다', again, 'main'], fresh, back] : [] });
  }
  const why = words.regretReason(entry, state.seen[entry.fact?.kind]);
  const told = page.step === 'why';
  show({
    title, sub, note, board: boardOf(played, { marks: told ? entry.fact.marks : [] }), text: told ? why : words.regret(entry),
    buttons: [['여기서 다시 두어 본다', again, 'main'], ...(why && !told ? [['이유를 듣는다', () => go({ name: 'regret', step: 'why' })]] : []), fresh, back],
  });
}

async function tryAgain(entry, moves) {
  const mine = { name: 'regret', step: 'tried', moves, message: '생각하는 중입니다.' };
  go(mine);
  const answer = await game.retry(entry, moves.at(-1).point);
  if (page === mine) go({ ...mine, done: true, message: answer ? words.RETRY[answer] : words.NOT_SURE });
}

// --- start ---

function play() {
  let stones = null;
  game = createGame({
    engine: steadyEngine((signal) => createEngine({ human: true, onProgress() {}, signal })),
    saved: load(),
    onChange(state) {
      if (visible && stones !== null && state.sound && state.moves.length > stones && state.moves.at(-1).point !== PASS) click();
      stones = state.moves.length;
      if (game) render();
    },
  });
  render();
}

function offerDownload(text = '', note = '') {
  show({
    title: '바둑 선생님', text: text || '처음 한 번만 바둑 엔진을 받습니다. 약 100MB이므로 와이파이에서 눌러 주십시오.',
    note: note || '받은 것은 이 휴대폰에만 저장합니다. 둔 판도 밖으로 보내지 않습니다.', buttons: [['받기', download, 'main'], toPuzzles('문제로 돌아간다')],
  });
}
async function download() {
  const total = SMALL.size + HUMAN.size;
  const progress = (got) => show({
    title: '받는 중입니다', text: '끝날 때까지 이 앱을 켜 두십시오.', progress: got / total,
    note: `${Math.round(got / 1e6)}MB / ${Math.round(total / 1e6)}MB`,
  });
  progress(0);
  try {
    navigator.storage?.persist?.(); // asks the browser not to clear it on its own
    await downloadParts(SMALL, progress);
    await downloadParts(HUMAN, (got) => progress(SMALL.size + got));
    play();
  } catch (error) {
    console.error(error);
    offerDownload('받다가 끊겼습니다. 다시 누르면 남은 것만 받습니다.', '계속 끊기면 휴대폰의 저장 공간을 확인해 주십시오.');
  }
}

async function begin() {
  show({ title: '바둑 선생님', text: '준비하는 중입니다.' });
  const supported = await isolate().catch((error) => { console.error(error); return null; });
  const back = toPuzzles('문제로 돌아간다');
  if (supported === null) show({ title: '바둑 선생님', text: '앱을 받다가 끊겼습니다. 인터넷 연결을 확인하고 다시 눌러 주십시오.', buttons: [['다시 시도', () => location.reload(), 'main'], back] });
  else if (!supported) show({ title: '바둑 선생님', text: '이 브라우저에서는 엔진을 켤 수 없습니다. 사파리나 크롬에서 열어 주십시오.', buttons: [back] });
  else if (await isDownloaded(SMALL) && await isDownloaded(HUMAN)) play();
  else offerDownload();
}

export function openGame() {
  visible = true;
  if (latest) draw(latest);
  else begin();
}
export function closeGame() {
  if (leaving) { leaving = false; render(); }
  visible = false;
}
export function gameMenu(settings) {
  return [
    ...(game ? [
      [game.state.sound ? '소리 끄기' : '소리 켜기', () => { game.setSound(!game.state.sound); if (game.state.sound) click(); settings(); }],
      ['이 판을 처음부터 다시', () => openMenu(['두던 판을 지우고 새로 시작합니다. 이긴 판과 진 판에는 넣지 않습니다.', ['새로 시작한다', () => { closeMenu(); leaving = false; game.restart(); }], ['돌아가기', settings, 'main']])],
    ] : []),
    toPuzzles('문제로 돌아간다'),
  ];
}
