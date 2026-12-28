import test from 'node:test';
import assert from 'node:assert/strict';
import { fromGtp, toGtp } from '../../src/engine.js';
import { createPuzzle } from '../../src/puzzle.js';
import { CATCH2, CATCH3, LIVE, SAVE } from './puzzle-samples.mjs';

const settle = () => new Promise((ok) => setImmediate(ok));
function begin(puzzle, wait = async () => {}) {
  const seen = { changes: 0, misses: 0 };
  const game = createPuzzle({ puzzle, wait, onChange: () => { seen.changes++; }, onMiss: () => { seen.misses++; } });
  const put = async (name) => { game.tap(fromGtp(name)); game.tap(fromGtp(name)); await settle(); };
  return { game, seen, put, at: (name) => game.state.board.stones[fromGtp(name)], state: game.state };
}
const names = (points) => points.map(toGtp).sort();

test('시작: 목표 돌에 표시가 있고 할 일을 말한다', () => {
  const { state } = begin(CATCH2);
  assert.deepEqual(names(state.aim), ['D6', 'E6', 'F6']);
  assert.equal(state.phase, 'solve');
  assert.match(state.message, /흰 돌 세 개를 잡아/);
});

test('두 번 눌러 놓고, 정답이면 흰 돌이 응수한 뒤 이어 두어 잡는다', async () => {
  const { game, put, at, state, seen } = begin(CATCH2);
  game.tap(fromGtp('F7'));
  assert.deepEqual([state.ghost, at('F7')], [fromGtp('F7'), null]);
  game.tap(fromGtp('F7'));
  assert.deepEqual([state.phase, at('F7'), state.ghost], ['replying', 'B', null]);
  await settle();
  assert.deepEqual([state.phase, at('E7'), toGtp(state.last), state.left], ['solve', 'W', 'E7', 1]);
  assert.equal(state.message, '맞습니다. 흰 돌이 숨 쉴 자리는 한 곳입니다. 이어서 두십시오.');
  await put('E8');
  assert.deepEqual([state.phase, state.message, seen.misses], ['solved', '잡았습니다. 흰 돌 네 개를 따냈습니다.', 0]);
  assert.deepEqual(state.aim, []);
});

test('틀리면 흰 돌이 받아치고, 다시 풀면 첫 장면이다', async () => {
  const { game, put, at, state } = begin(CATCH2);
  await put('E7');
  assert.deepEqual([state.phase, at('F7'), state.misses], ['wrong', 'W', 1]);
  assert.equal(state.message, '흰 돌이 이렇게 받으면 숨 쉴 자리가 두 곳입니다. 이제 한 수로는 잡을 수 없습니다.');
  await put('A1');
  assert.equal(at('A1'), null);
  game.retry();
  assert.deepEqual([state.phase, at('E7'), at('F7'), state.left, state.misses], ['solve', null, null, 2, 1]);
});

test('마지막 수를 틀려도 말이 맞는다', async () => {
  const { put, state } = begin(CATCH2);
  await put('F7');
  await put('A1');
  assert.deepEqual([state.phase, state.message], ['wrong', '두 수 안에 잡지 못했습니다.']);
});

test('살리기와 두 집', async () => {
  const save = begin(SAVE);
  await save.put('A1');
  assert.deepEqual([save.state.phase, save.state.misses], ['wrong', 1]);
  assert.match(save.state.message, /잡힙니다|잡았습니다/);
  save.game.retry();
  await save.put('F6');
  assert.deepEqual([save.state.phase, save.state.message], ['solved', '맞습니다. 이제 세 수 안에는 잡히지 않습니다.']);
  const live = begin(LIVE);
  await live.put('B4');
  assert.deepEqual([live.state.phase, live.at('B1')], ['wrong', 'W']);
  live.game.retry();
  await live.put('B1');
  assert.equal(live.state.phase, 'solved');
});

test('onMiss는 한 문제에서 한 번만 불린다', async () => {
  const { game, put, seen, state } = begin(CATCH2);
  await put('E7');
  game.retry();
  game.hint();
  await put('E8');
  game.showAnswer();
  assert.deepEqual([seen.misses, state.misses], [1, 2]);
});

test('정답 보기는 자리만 표시하고, 직접 두어야 끝난다', async () => {
  const { game, put, state, seen } = begin(CATCH3);
  await put('A5');
  game.showAnswer();
  assert.deepEqual([state.phase, names(state.marks), state.board.stones[CATCH3.answer]], ['solve', ['B3'], null]);
  game.tap(fromGtp('B3'));
  assert.deepEqual(names(state.marks), ['B3']); // stays while choosing
  game.tap(fromGtp('B3'));
  await settle();
  assert.deepEqual([state.marks, state.left], [[], 2]);
  game.showAnswer(); // the next move, from here
  assert.equal(state.marks.length, 1);
  assert.equal(state.board.stones[state.marks[0]], null);
  await put(toGtp(state.marks[0]));
  assert.deepEqual([state.phase, state.left, seen.misses], ['solve', 1, 1]);
});

test('힌트는 세 곳이다', () => {
  const { game, state } = begin(LIVE);
  game.hint();
  assert.equal(state.marks.length, 3);
  assert.ok(state.marks.includes(LIVE.answer));
});

test('흰 돌이 응수하는 동안 누르면 아무 일도 없다', async () => {
  let go;
  const { game, state, at, put } = begin(CATCH2, () => new Promise((ok) => { go = ok; }));
  await put('F7');
  await put('E8');
  game.retry();
  game.showAnswer();
  assert.deepEqual([state.phase, at('E8'), at('F7'), state.marks], ['replying', null, 'B', []]);
  go();
  await settle();
  assert.equal(state.phase, 'solve');
});

test('leave 뒤에는 응수가 끝나도 onChange가 불리지 않는다', async () => {
  let go;
  const { game, put, seen } = begin(CATCH2, () => new Promise((ok) => { go = ok; }));
  await put('F7');
  game.leave();
  const before = seen.changes;
  go();
  await settle();
  assert.equal(seen.changes, before);
});

test('둘 수 없는 자리는 이유를 말하고 틀린 것으로 치지 않는다', () => {
  const { game, state, seen } = begin(CATCH2);
  game.tap(fromGtp('E6'));
  assert.deepEqual([state.message, state.ghost, state.misses, seen.misses], ['그곳에는 이미 돌이 있습니다.', null, 0, 0]);
  game.tap(fromGtp('A1'));
  assert.match(state.message, /잡아 보십시오/);
});
