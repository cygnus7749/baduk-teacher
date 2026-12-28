import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBoard, boardAt, play, group, neighbors } from '../../src/rules.js';
import { toGtp, fromGtp, PASS } from '../../src/engine.js';
import { line } from './helpers.mjs';

const put = (stones) => { // { B: 'A1 B2', W: '…' }
  const board = emptyBoard();
  for (const color of 'BW') for (const g of (stones[color] ?? '').split(' ').filter(Boolean)) board.stones[fromGtp(g)] = color;
  return board;
};
const at = (color, g) => ({ color, point: fromGtp(g) });
const scene = boardAt(line('E5 D7 F7 D3 F3 E3 E4 D4 D5 C5 E6 D6 C6 B6 C7 B7 D8'));

test('왼쪽 위 검은 돌 두 개의 숨 쉴 자리는 하나', () => {
  const g = group(scene, fromGtp('C7'));
  assert.deepEqual([g.stones.length, g.liberties.map(toGtp)], [2, ['C8']]);
});

test('흰 돌이 오면 두 개가 들려 나가고, 따낸 수가 쌓인다', () => {
  const r = play(scene, at('W', 'C8'));
  assert.deepEqual(r.captured.map(toGtp).sort(), ['C6', 'C7']);
  assert.equal(r.board.stones[fromGtp('C7')], null);
  assert.deepEqual(r.board.captures, { B: 0, W: 2 });
  assert.equal(scene.stones[fromGtp('C7')], 'B', '받은 판은 그대로다');
});

test('놓인 자리와 숨 쉴 곳 없는 자리를 구별한다', () => {
  assert.deepEqual(play(scene, at('W', 'C7')), { ok: false, reason: 'occupied' });
  assert.deepEqual(play(put({ W: 'A2 B1' }), at('B', 'A1')), { ok: false, reason: 'suicide' });
});

test('따내면 숨 쉴 자리가 생기므로 둘 수 있다', () => {
  assert.equal(play(put({ W: 'A2 B1', B: 'A3 B2 C1' }), at('B', 'A1')).ok, true);
});

test('패는 바로 되따낼 수 없고, 다른 곳에 한 번 둔 뒤에는 된다', () => {
  let b = put({ B: 'D5 E6 E4', W: 'E5 F6 F4 G5' });
  b = play(b, at('B', 'F5')).board;
  assert.deepEqual(play(b, at('W', 'E5')), { ok: false, reason: 'ko' });
  b = play(b, at('W', 'A1')).board;
  b = play(b, at('B', 'A9')).board;
  assert.equal(play(b, at('W', 'E5')).ok, true);
});

test('쉬면 판은 그대로이고 패도 풀린다', () => {
  let b = play(put({ B: 'D5 E6 E4', W: 'E5 F6 F4 G5' }), at('B', 'F5')).board;
  const r = play(b, { color: 'W', point: PASS });
  assert.equal(r.ok, true);
  assert.equal(r.board.ko, null);
  assert.deepEqual(r.board.stones, b.stones);
});

test('구석과 가운데의 이웃', () => {
  assert.deepEqual(neighbors(0).sort((a, b) => a - b), [1, 9]);
  assert.equal(neighbors(40).length, 4);
});
