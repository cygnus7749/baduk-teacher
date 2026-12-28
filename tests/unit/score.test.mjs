import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isFinished, openPoints, countScore } from '../../src/score.js';
import { boardAt, emptyBoard } from '../../src/rules.js';
import { PASS, fromGtp, toGtp } from '../../src/engine.js';
import { line } from './helpers.mjs';

const { moves, lead, ownership } = JSON.parse(readFileSync(new URL('fixtures/finished.json', import.meta.url)));
const board = boardAt(line(moves));

test('시안의 판은 31집 대 28집 반', () => {
  const s = countScore(board, { lead, ownership });
  assert.deepEqual([s.black.empty, s.dead.length, s.black.stones, s.black.total, s.white.empty, s.white.total, s.margin, s.sure], [21, 5, 10, 31, 22, 28.5, 2.5, true]);
  assert.equal(s.owner[fromGtp('A9')], 'B');
  assert.equal(s.owner[fromGtp('J9')], 'W');
  assert.equal(s.owner[fromGtp('C5')], 'B', '잡힌 흰 돌이 있던 자리');
});

test('자리마다 주인이 맞으면 엔진의 집 차이가 3집까지 흔들려도 확실하다', () => {
  assert.equal(countScore(board, { lead: 5.4, ownership }).sure, true);
  assert.equal(countScore(board, { lead: 5.6, ownership }).sure, false);
});

test('내 집으로 센 자리를 엔진이 내 집으로 보지 않으면 확실하지 않다', () => {
  const own = [...ownership];
  own[fromGtp('A9')] = 0.1; // as in a seki, where an eye is no territory
  const s = countScore(board, { lead, ownership: own });
  assert.deepEqual([s.sure, s.doubtful], [false, true]);
  assert.equal(countScore(board, { lead: 9, ownership }).doubtful, false);
});

test('아무의 집도 아니라고 센 자리를 엔진이 한쪽 집으로 보면 확실하지 않다', () => {
  const b = emptyBoard();
  b.stones[0] = 'B';
  b.stones[80] = 'W';
  assert.equal(countScore(b, { lead: -6.5, ownership: Array(81).fill(1) }).sure, false);
});

test('살았는지 모르는 돌이 있으면 확실하지 않다', () => {
  const doubtful = [...ownership];
  doubtful[fromGtp('C5')] = 0.5;
  assert.equal(countScore(board, { lead, ownership: doubtful }).sure, false);
});

test('두는 동안 따낸 돌은 한 개에 한 집이다', () => {
  const s = countScore({ ...board, captures: { B: 3, W: 1 } }, { lead: 4.5, ownership });
  assert.deepEqual([s.black.stones, s.black.total, s.white.stones, s.white.total], [13, 34, 1, 29.5]);
});

test('양쪽에 닿은 빈자리는 누구의 집도 아니다', () => {
  // Black fills column D, White column F: column E touches both
  const b = emptyBoard();
  const own = Array(81).fill(0);
  for (let p = 0; p < 81; p++) {
    const x = p % 9;
    if (x === 3) b.stones[p] = 'B';
    if (x === 5) b.stones[p] = 'W';
    own[p] = x < 4 ? 1 : x > 4 ? -1 : 0;
  }
  const s = countScore(b, { lead: -6.5, ownership: own });
  assert.deepEqual([s.owner[4], s.black.empty, s.white.empty, s.margin, s.sure], [null, 27, 27, -6.5, true]);
});

test('끝났는지: 엔진도 쉬라 하거나, 쉬어도 반 집 넘게 잃지 않을 때', () => {
  assert.equal(isFinished({ root: { best: PASS, lead: 3 }, passed: { lead: 0 } }), true);
  assert.equal(isFinished({ root: { best: 5, lead: 3 }, passed: { lead: 2.5 } }), true);
  assert.equal(isFinished({ root: { best: 5, lead: 3 }, passed: { lead: 2.4 } }), false);
});

test('아직 정해지지 않은 빈자리만 표시한다', () => {
  const own = [...ownership];
  own[fromGtp('A9')] = 0.2;
  own[fromGtp('D9')] = 0.2; // a stone, not an empty point
  assert.deepEqual(openPoints(board, own).map(toGtp), ['A9']);
});
