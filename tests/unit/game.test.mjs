import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../../src/game.js';
import { load } from '../../src/store.js';
import { boardAt, play } from '../../src/rules.js';
import { PASS, fromGtp as p } from '../../src/engine.js';
import { line } from './helpers.mjs';

beforeEach(() => {
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
});

/** look(moves, options) may return any part of an analysis. */
function engineWith(look = () => ({})) {
  const engine = { calls: 0, async analyze(moves, options) {
    engine.calls++;
    const board = boardAt(moves);
    const humanPolicy = Array(82).fill(-1);
    const free = board.stones.findIndex((c, q) => !c && play(board, { color: 'BW'[moves.length % 2], point: q }).ok);
    humanPolicy[free] = 1;
    return { lead: 0, best: p('E5'), policy: humanPolicy, humanPolicy, ownership: Array(81).fill(0), ...look(moves, options) };
  } };
  return engine;
}
async function until(check) { for (let i = 0; i < 500; i++) { if (check()) return; await new Promise((ok) => setImmediate(ok)); } assert.fail('waited too long'); }
const start = (look, options = {}) => createGame({ engine: engineWith(look), rng: () => 0.5, saved: load(), onChange() {}, ...options });
const myTurn = (g) => until(() => g.state.phase === 'you');
async function put(g, name) { await myTurn(g); g.tap(p(name)); g.tap(p(name)); }
const names = (g) => g.state.moves.map((m) => m.point);
/** A1 is a terrible move, everything else is fine. */
const blunderA1 = (moves) => ({ lead: moves.some((m) => m.point === p('A1')) ? -8 : 0 });

test('한 번 누르면 흐린 돌, 다른 자리는 옮기고, 같은 자리는 놓는다', async () => {
  const g = start();
  await myTurn(g);
  g.tap(40); assert.deepEqual([g.state.ghost, g.state.moves.length], [40, 0]);
  g.tap(41); assert.deepEqual([g.state.ghost, g.state.moves.length], [41, 0]);
  g.tap(41); assert.deepEqual([g.state.ghost, g.state.moves[0].point], [null, 41]);
  await myTurn(g);
  assert.equal(g.state.moves.length, 2);
});

test('둘 수 없는 자리는 까닭을 말하고 흐린 돌을 남기지 않는다', async () => {
  const g = start();
  await put(g, 'E5'); await myTurn(g);
  g.tap(p('E5'));
  assert.deepEqual([g.state.ghost, g.state.message], [null, '그곳에는 이미 돌이 있습니다.']);
});

test('앱이 생각하는 중에는 눌러도 아무 일이 없다', async () => {
  const g = start();
  await put(g, 'E5');
  assert.equal(g.state.phase, 'checking');
  for (let i = 0; i < 5; i++) g.tap(p('C3'));
  assert.deepEqual([g.state.moves.length, g.state.ghost], [1, null]);
  await myTurn(g); // or this game would save into the next test's storage
  assert.equal(g.state.moves.length, 2);
});

test('큰 실수는 앱이 두기 전에 되묻고, 물러서면 그 전의 판이 된다', async () => {
  const g = start(blunderA1);
  await put(g, 'A1');
  await until(() => g.state.phase === 'asking');
  assert.deepEqual([names(g), g.state.asks, g.state.marks], [[p('A1')], 1, []]);
  g.answer('undo');
  assert.deepEqual([names(g), g.state.phase, g.state.log.length], [[], 'you', 0]);
  await put(g, 'A1'); // the same turn: no second question
  await myTurn(g);
  assert.deepEqual([g.state.moves.length, g.state.asks], [2, 1]);
  assert.equal(g.state.log[0].leadBefore - g.state.log[0].leadAfter, 8);
});

test('이유를 들으면 표시가 나오고, 계속 두면 앱이 둔다', async () => {
  const g = start((moves) => ({ ...blunderA1(moves), best: p('E5') }));
  await put(g, 'A1');
  await until(() => g.state.phase === 'asking');
  g.answer('why');
  assert.equal(g.state.phase, 'why');
  assert.deepEqual(g.state.marks, [p('E5')]);
  assert.match(g.state.message, /더 컸습니다/);
  g.answer('go');
  await myTurn(g);
  assert.deepEqual([g.state.moves.length, g.state.marks], [2, []]);
});

test('확실하지 않은 실수는 되묻지 않고 확실하지 않다고 적어 둔다', async () => {
  const g = start((moves, { visits }) => ({ lead: moves.length === 1 ? (visits === 60 ? 0 : -8) : 0 }));
  await put(g, 'A1');
  await myTurn(g);
  assert.deepEqual([g.state.asks, g.state.log[0].sure], [0, false]);
});

test('앱의 수에도 앞뒤의 집 차이가 남는다', async () => {
  const g = start((moves) => ({ lead: moves.length === 1 ? -3 : moves.length === 2 ? 2 : 0 }));
  await put(g, 'E5'); await myTurn(g);
  await until(() => g.state.log[1]?.leadAfter === 2);
  assert.deepEqual([g.state.log[1].color, g.state.log[1].leadBefore], ['W', -3]);
});

test('이미 끝난 내 집 안에 둔 수를 적어 둔다', async () => {
  const g = start((moves) => ({ lead: moves.length ? -1 : 0, ownership: Array(81).fill(0.95) }));
  await put(g, 'A1'); await myTurn(g);
  assert.equal(g.state.log[0].filledOwn, true);
});

test('앱이 생각하던 중에 닫혔다가 열면 앱이 이어서 둔다', async () => {
  const g = start(() => ({}), {});
  await put(g, 'E5');
  assert.equal(load().moves.length, 1);
  const again = start();
  await myTurn(again);
  assert.equal(again.state.moves.length, 2);
  assert.equal(again.state.log[0].point, p('E5'));
});

test('되묻는 중에 닫혔다가 열면 다시 그 물음이 나온다', async () => {
  const g = start(blunderA1);
  await put(g, 'A1');
  await until(() => g.state.phase === 'asking');
  const again = start(blunderA1);
  await until(() => again.state.phase === 'asking');
  assert.deepEqual([again.state.message, again.state.asks], [g.state.message, 1]);
  again.answer('undo');
  assert.equal(again.state.moves.length, 0);
});

test('끝나지 않았는데 쉬려 하면 한 번 알리고, 다시 누르면 쉰다', async () => {
  const g = start((moves) => ({ lead: moves.at(-1)?.point === PASS && moves.length % 2 ? -9 : 0 }));
  await put(g, 'E5'); await myTurn(g);
  g.pass();
  await until(() => g.state.message.includes('정해지지 않은'));
  assert.equal(g.state.phase, 'you');
  assert.equal(g.state.moves.length, 2);
  assert.ok(g.state.marks.length > 0);
  g.pass();
  await until(() => g.state.moves.length >= 3);
  assert.equal(g.state.moves[2].point, PASS);
});

const finished = line('E5 D6 F3 G6 E6 C3 D3 D5 D4 C4 D7 F7 E7 G5 C6 C5 B6 F4 C2 G3 D2 E8 D8 E9 D9 F8 E3 G2 F2 E4 B2 F1 F5 G4 E1 G1 pass F6 A5 pass');
const { ownership } = JSON.parse(readFileSync(new URL('fixtures/finished.json', import.meta.url)));
const over = () => ({ best: PASS, lead: 2.5, ownership });
const savedAt = (moves, extra = {}) => ({ moves, asks: 0, askedAt: -1, log: [], level: { target: 2, margins: [] }, seen: {}, sound: false, ...extra });

test('둘 다 쉬면 집을 세고, 다음 판에 결과가 들어간다', async () => {
  const g = start(over, { saved: savedAt(finished) });
  await myTurn(g);
  await until(() => g.state.message.includes('더 둘 곳이 거의 없습니다'));
  g.pass();
  await until(() => g.state.phase === 'count' && g.state.score);
  assert.deepEqual([g.state.score.sure, g.state.score.margin], [true, 2.5]);
  assert.deepEqual(g.state.level.margins, []);
  const again = start(over); // closing the page keeps the result
  assert.equal(again.state.score.margin, 2.5);
  again.newGame();
  assert.deepEqual([again.state.level.margins, again.state.moves, again.state.phase], [[2.5], [], 'you']);
});

test('더 두어 확인하기: 내가 쉬기 전으로 돌아가고, 앱은 봐주지 않는다', async () => {
  const g = start(over, { saved: savedAt(finished) });
  await myTurn(g); g.pass();
  await until(() => g.state.score);
  g.keepPlaying();
  assert.equal(g.state.phase, 'you');
  assert.equal(g.state.moves.length, 40);
  assert.equal(g.state.score, null);
  assert.equal(g.state.strict, true);
});

test('봐주지 않을 때는 엔진의 가장 좋은 수를 둔다', async () => {
  const g = start(() => ({ best: p('H8') }), { saved: savedAt([], { strict: true }) });
  await put(g, 'E5'); await myTurn(g);
  assert.equal(g.state.moves[1].point, p('H8'));
});

test('확실히 세지 못한 판은 결과에 넣지 않는다', async () => {
  const g = start(() => ({ ...over(), lead: 9 }), { saved: savedAt(finished) });
  await myTurn(g); g.pass();
  await until(() => g.state.score);
  assert.equal(g.state.score.sure, false);
  g.newGame();
  assert.deepEqual(g.state.level.margins, []);
});

test('그만두기는 진 판으로 넣는다', async () => {
  const g = start(() => ({ lead: 3 }));
  await put(g, 'E5'); await myTurn(g);
  g.resign();
  assert.deepEqual([g.state.phase, g.state.score.resigned, g.state.score.margin], ['count', true, -0.5]);
  g.newGame();
  assert.deepEqual(g.state.level.margins, [-0.5]);
});

test('아쉬운 수를 다시 두면 원래보다 나은지 말한다', async () => {
  const g = start((moves) => ({ lead: { [p('A1')]: -8, [p('C3')]: 0, [p('A2')]: -7.5, [p('A3')]: -12 }[moves.at(-1)?.point] ?? 0 }));
  const entry = { index: 0, color: 'B', point: p('A1'), leadBefore: 0, leadAfter: -8 };
  assert.equal(await g.retry(entry, p('C3')), 'better');
  assert.equal(await g.retry(entry, p('A2')), 'same');
  assert.equal(await g.retry(entry, p('A3')), 'worse');
});

test('엔진이 멈추면 안내하고 판은 남는다', async () => {
  const g = start((moves) => { if (moves.length === 1) throw new Error('gone'); return {}; });
  await put(g, 'E5');
  await until(() => g.state.phase === 'broken');
  assert.equal(g.state.message, '엔진이 멈췄습니다. 판은 저장되어 있습니다. 페이지를 다시 열어 주십시오.');
  assert.equal(load().moves.length, 1);
});

test('새 판을 시작하면 늦게 온 답은 버린다', async () => {
  const g = start();
  await put(g, 'E5');
  g.newGame();
  await myTurn(g);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual([g.state.moves, g.state.log], [[], []]);
});

test('처음부터 다시는 승패에 넣지 않고 소리 설정은 남긴다', async () => {
  const g = start(over, { saved: savedAt(finished) });
  g.setSound(true);
  await myTurn(g); g.pass();
  await until(() => g.state.score);
  g.restart();
  assert.deepEqual([g.state.moves, g.state.level.margins, g.state.sound, g.state.score], [[], [], true, null]);
});

test('쉬면 주인이 바뀌는 곳을 표시한다', async () => {
  const passing = (moves) => moves.at(-1)?.point === PASS;
  const g = start((moves) => ({ lead: passing(moves) ? -9 : 0, ownership: Array(81).fill(1).map((v, q) => (passing(moves) && q === p('B2') ? -1 : v)) }));
  await put(g, 'E5'); await myTurn(g);
  g.pass();
  await until(() => g.state.marks.length);
  assert.deepEqual(g.state.marks, [p('B2')]);
  assert.match(g.state.message, /표시한 곳/);
});

test('표시할 곳이 없으면 표시했다고 말하지 않는다', async () => {
  const g = start((moves) => ({ lead: moves.at(-1)?.point === PASS ? -9 : 0, ownership: Array(81).fill(1) }));
  await put(g, 'E5'); await myTurn(g);
  g.pass();
  await until(() => g.state.message.includes('아직'));
  assert.deepEqual(g.state.marks, []);
  assert.equal(g.state.message, '아직 끝나지 않았습니다. 지금 쉬면 집을 잃을 수 있습니다. 그래도 쉬려면 한 번 더 누르십시오.');
});

test('쉬기 안내 뒤에 닫았다가 열면 표시가 남지 않고 다시 안내한다', async () => {
  const look = (moves) => ({ lead: moves.at(-1)?.point === PASS ? -9 : 0 });
  const g = start(look);
  await put(g, 'E5'); await myTurn(g);
  g.pass();
  await until(() => g.state.marks.length);
  const again = start(look);
  await myTurn(again);
  assert.deepEqual(again.state.marks, []);
  again.pass();
  await until(() => again.state.marks.length);
  assert.equal(again.state.moves.length, 2);
});

test('엔진이 가장 좋다고 본 수는 내 집 안에 두었어도 헛수라고 적지 않는다', async () => {
  const g = start((moves) => ({ lead: moves.length ? -1 : 0, best: p('A1'), ownership: Array(81).fill(0.95) }));
  await put(g, 'A1'); await myTurn(g);
  assert.equal(g.state.log[0].filledOwn, false);
});

test('센 값이 엔진과 1집 넘게 다르면 쉬기 전의 판을 더 깊이 다시 본다', async () => {
  for (const [deeper, sure] of [[4, true], [30, false]]) {
    const looks = [];
    const g = start((moves, { visits }) => {
      if (visits > 200) looks.push(moves.at(-1).point === PASS);
      return { best: PASS, lead: visits > 200 ? deeper : 4, ownership };
    }, { saved: savedAt(finished) });
    await myTurn(g); g.pass();
    await until(() => g.state.score);
    assert.deepEqual([g.state.score.sure, looks], [sure, [false]]);
    g.restart(); await myTurn(g);
  }
});

test('더 낫다는 자리에 두어 보아도 낫지 않으면 되묻지 않고 확실하지 않다고 적는다', async () => {
  const lead = (moves) => (moves.length === 1 ? (moves[0].point === p('A1') ? -8 : -7) : 0); // the best move E5 is hardly better
  const g = start((moves) => ({ lead: lead(moves), best: p('E5') }));
  await put(g, 'A1'); await myTurn(g);
  assert.deepEqual([g.state.asks, g.state.log[0].sure, g.state.log[0].fact], [0, false, null]);
});

/** People like D4 and F6 as well as E5. */
const threeSpots = () => { const humanPolicy = Array(82).fill(0); for (const n of ['D4', 'E5', 'F6']) humanPolicy[p(n)] = 0.3; return { humanPolicy }; };
const spots = ['D4', 'E5', 'F6'].map(p).sort((a, b) => a - b);

test('힌트를 본 뒤 흐린 돌을 옮겨도 표시가 남고, 돌을 놓으면 사라진다', async () => {
  const g = start(threeSpots);
  await myTurn(g);
  g.tap(p('C3'));
  g.hint();
  await myTurn(g);
  assert.deepEqual([g.state.marks, g.state.ghost], [spots, null]);
  assert.equal(g.state.message, '둘 만한 곳입니다. 제 계산으로는 이 가운데 하나가 가장 큽니다.');
  g.tap(p('E5')); g.tap(p('D4'));
  assert.deepEqual(g.state.marks, spots);
  g.tap(p('D4'));
  assert.deepEqual(g.state.marks, []);
  await myTurn(g);
  g.tap(p('C3'));
  assert.deepEqual(g.state.marks, []);
});

test('한 곳뿐이면 그 자리가 가장 크다고만 말한다', async () => {
  const g = start();
  await myTurn(g);
  g.hint();
  await until(() => g.state.phase === 'you');
  assert.deepEqual([g.state.marks.includes(p('E5')), g.state.marks.length], [true, 2]); // the only free point people like, and the best
  const alone = start(() => ({ humanPolicy: Array(82).fill(0) }));
  await myTurn(alone);
  alone.hint();
  await myTurn(alone);
  assert.deepEqual([alone.state.marks, alone.state.message], [[p('E5')], '제 계산으로는 지금 이 자리가 가장 큽니다.']);
});

test('엔진이 계산하는 동안 두 번 눌러도 한 번만 계산한다', async () => {
  const count = async (times) => {
    const engine = engineWith(threeSpots);
    const g = createGame({ engine, rng: () => 0.5, saved: null, onChange() {} });
    await myTurn(g);
    for (let i = 0; i < 5; i++) await new Promise((ok) => setImmediate(ok));
    const before = engine.calls;
    for (let i = 0; i < times; i++) g.hint();
    assert.equal(g.state.phase, 'checking');
    await myTurn(g);
    return engine.calls - before;
  };
  assert.equal(await count(2), await count(1));
});

test('더 둘 곳이 없으면 이제 더 둘 곳이 거의 없습니다라고 말한다', async () => {
  const g = start(() => ({ best: PASS }));
  await myTurn(g);
  g.hint();
  await myTurn(g);
  assert.deepEqual([g.state.marks, g.state.message], [[], '이제 더 둘 곳이 거의 없습니다. 한 수 쉬면 집을 셉니다.']);
});

test('힌트를 보느라 상대 수의 결과를 놓치지 않는다', async () => {
  const g = start((moves) => ({ lead: moves.length, best: p('C3') })); // E5 is taken
  await put(g, 'E5');
  await myTurn(g);
  g.hint(); // before the look that would have written it down
  await myTurn(g);
  assert.equal(g.state.log.at(-1).leadAfter, 2);
});

test('판이 거의 끝났으면 힌트도 더 둘 곳이 거의 없다고 말한다', async () => {
  const moves = Array.from({ length: 30 }, (_, i) => ({ color: 'BW'[i % 2], point: i % 2 ? PASS : i })); // White only passes
  const saved = { moves, log: [], level: { target: 2, margins: [] } };
  const g = start(() => ({ lead: 3, best: p('E5'), ...threeSpots() }), { saved });
  await until(() => /거의 없습니다/.test(g.state.message));
  g.hint();
  await myTurn(g);
  assert.deepEqual([g.state.marks, g.state.message], [[], '이제 더 둘 곳이 거의 없습니다. 한 수 쉬면 집을 셉니다.']);
});
