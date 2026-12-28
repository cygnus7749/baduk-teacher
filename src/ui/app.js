import { HUMAN, SMALL, downloadParts, isDownloaded } from '../download.js';
import { PASS, createEngine } from '../engine.js';
import { createGame } from '../game.js';
import { isolate } from '../isolate.js';
import { buildReview } from '../review.js';
import { boardAt, play as tryMove } from '../rules.js';
import { steadyEngine } from '../steady.js';
import { load } from '../store.js';
import * as words from '../words.js';
import { drawBoard } from './board.js';

const $ = (id) => document.getElementById(id);
const ORDER = ['첫 번째', '두 번째'];
let game = null;
let page = { name: 'score' }; // where we are after the game: score, gift, regret
let leaving = false; // the person pressed "stop" and has not confirmed yet

/** A screen is plain data: words, a board and at most three buttons. */
function show({ title, sub = '', board = null, text = '', rows = [], note = '', buttons = [] }) {
  $('title').textContent = title;
  $('sub').textContent = sub;
  $('text').textContent = text;
  $('note').textContent = note;
  $('rows').replaceChildren(...rows.map(([name, value, total]) => {
    const row = document.createElement('div');
    if (total) row.className = 'total';
    row.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: value }));
    return row;
  }));
  $('buttons').replaceChildren(...buttons.map(button));
  $('board').toggleAttribute('hidden', !board);
  $('frame').hidden = !board;
  if (board) drawBoard($('board'), board);
}
function button([label, onclick, kind = '']) {
  return Object.assign(document.createElement('button'), { type: 'button', textContent: label, className: kind, onclick });
}

/** The board after `moves`, with a dot on the newest stone. */
const boardOf = (moves, extra = {}) => ({ stones: boardAt(moves).stones, last: moves.at(-1)?.point ?? null, ...extra });

function render() {
  const { state } = game;
  if (state.phase === 'count') return afterGame(state);
  page = { name: 'score' };
  play(state);
}

function play({ phase, moves, ghost, message, marks }) {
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
    buttons: [['한 수 쉬기', game.pass, 'half'], ['그만두기', () => { leaving = true; render(); }, 'half']],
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
  const fresh = ['새 판 두기', game.newGame];
  const entry = review.regret;
  if (!entry) return show({ title: '아쉬웠던 한 수', board: boardOf(state.moves), text: words.NO_REGRET, note, buttons: [[...fresh, 'main']] });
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
      board: boardOf(played.slice(0, -1), { ghost, onTap }), buttons: [['처음 장면으로', () => go({ name: 'regret' })], fresh],
    });
  }
  if (page.step === 'tried') {
    return show({ title, sub, board: boardOf(page.moves), text: page.message, buttons: page.done ? [['다른 자리에 두어 본다', again, 'main'], fresh] : [] });
  }
  const why = words.regretReason(entry, state.seen[entry.fact?.kind]);
  const told = page.step === 'why';
  show({
    title, sub, note, board: boardOf(played, { marks: told ? entry.fact.marks : [] }), text: told ? why : words.regret(entry),
    buttons: [['여기서 다시 두어 본다', again, 'main'], ...(why && !told ? [['이유를 듣는다', () => go({ name: 'regret', step: 'why' })]] : []), fresh],
  });
}

async function tryAgain(entry, moves) {
  const mine = { name: 'regret', step: 'tried', moves, message: '생각하는 중입니다.' };
  go(mine);
  const answer = await game.retry(entry, moves.at(-1).point);
  if (page === mine) go({ ...mine, done: true, message: answer ? words.RETRY[answer] : words.NOT_SURE });
}

// --- settings ---

function menu(items) {
  $('choices').replaceChildren(...items.map((item) => (typeof item === 'string' ? Object.assign(document.createElement('p'), { textContent: item }) : Array.isArray(item) ? button(item) : item)));
  if (!$('menu').open) $('menu').showModal();
}
const close = () => $('menu').close();
function settings() {
  menu([
    ...(game ? [
      [game.state.sound ? '소리 끄기' : '소리 켜기', () => { game.setSound(!game.state.sound); if (game.state.sound) click(); settings(); }],
      ['이 판을 처음부터 다시', () => menu(['두던 판을 지우고 새로 시작합니다. 이긴 판과 진 판에는 넣지 않습니다.', ['새로 시작한다', () => { close(); leaving = false; game.restart(); }], ['돌아가기', settings, 'main']])],
    ] : []),
    ['만든 재료', notice],
    ['닫기', close, 'main'],
  ]);
}
async function notice() {
  const text = await fetch(new URL('../../NOTICE.txt', import.meta.url)).then((r) => r.text(), () => '');
  menu([Object.assign(document.createElement('pre'), { textContent: text }), ['돌아가기', settings, 'main']]);
}

let audio = null;
function click() {
  audio ??= new AudioContext();
  audio.resume(); // phones start and leave it suspended
  const [tone, volume] = [audio.createOscillator(), audio.createGain()];
  tone.frequency.setValueAtTime(900, audio.currentTime);
  tone.frequency.exponentialRampToValueAtTime(180, audio.currentTime + 0.05);
  volume.gain.setValueAtTime(0.25, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.09);
}

// --- start ---

function begin() {
  let stones = null;
  game = createGame({
    engine: steadyEngine((signal) => createEngine({ human: true, onProgress() {}, signal })),
    saved: load(),
    onChange(state) {
      if (stones !== null && state.sound && state.moves.length > stones && state.moves.at(-1).point !== PASS) click();
      stones = state.moves.length;
      if (game) render();
    },
  });
  render();
}

function offerDownload(text = '', note = '') {
  show({
    title: '바둑 선생님', text: text || '처음 한 번만 바둑 엔진을 받습니다. 약 100MB이므로 와이파이에서 눌러 주십시오.',
    note: note || '받은 것은 이 휴대폰에만 저장합니다. 둔 판도 밖으로 보내지 않습니다.', buttons: [['받기', download, 'main']],
  });
}
async function download() {
  const total = SMALL.size + HUMAN.size;
  const progress = (got) => { $('bar').value = got / total; $('note').textContent = `${Math.round(got / 1e6)}MB / ${Math.round(total / 1e6)}MB`; };
  show({ title: '받는 중입니다', text: '끝날 때까지 이 화면을 켜 두십시오.' });
  $('bar').hidden = false;
  try {
    navigator.storage?.persist?.(); // asks the browser not to clear it on its own
    await downloadParts(SMALL, progress);
    await downloadParts(HUMAN, (got) => progress(SMALL.size + got));
    $('bar').hidden = true;
    begin();
  } catch (error) {
    console.error(error);
    $('bar').hidden = true;
    offerDownload('받다가 끊겼습니다. 다시 누르면 남은 것만 받습니다.', '계속 끊기면 휴대폰의 저장 공간을 확인해 주십시오.');
  }
}

$('settings').onclick = settings;
show({ title: '바둑 선생님', text: '준비하는 중입니다.' });
const supported = await isolate().catch((error) => { console.error(error); return null; });
if (supported === null) show({ title: '바둑 선생님', text: '앱을 받다가 끊겼습니다. 인터넷 연결을 확인하고 다시 눌러 주십시오.', buttons: [['다시 시도', () => location.reload(), 'main']] });
else if (!supported) show({ title: '바둑 선생님', text: '이 브라우저에서는 엔진을 켤 수 없습니다. 사파리나 크롬에서 열어 주십시오.' });
else if (await isDownloaded(SMALL) && await isDownloaded(HUMAN)) begin();
else offerDownload();
