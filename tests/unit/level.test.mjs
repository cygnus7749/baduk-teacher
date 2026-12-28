import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_LEVEL, nextLevel } from '../../src/level.js';

const after = (level, margins) => margins.reduce((l, margin) => nextLevel(l, { margin }), level);
const nine = (wins) => ({ target: 2, margins: [...Array(wins).fill(3), ...Array(9 - wins).fill(-3)] });

test('열 판의 승률이 55%보다 낮으면 1집 올리고, 65%보다 높으면 1집 내린다', () => {
  assert.equal(nextLevel(nine(5), { margin: -3 }).target, 3);
  assert.equal(nextLevel(nine(6), { margin: 3 }).target, 1);
  assert.equal(nextLevel(nine(5), { margin: 3 }).target, 2);
});

test('열 판이 안 되면 그대로다', () => {
  assert.equal(after(FIRST_LEVEL, Array(9).fill(3)).target, FIRST_LEVEL.target);
});

test('10집 넘게 두 번 이어서 지면 바로 3집 올린다', () => {
  assert.equal(after({ target: 2, margins: [] }, [-10.5, -11.5]).target, 5);
  assert.equal(after({ target: 2, margins: [] }, [-10.5, 1, -11.5]).target, 2);
});

test('한 번 올린 뒤에는 새로 두 번을 이어서 져야 또 올린다', () => {
  assert.equal(after({ target: 2, margins: [] }, [-11, -11, -11]).target, 5);
  assert.equal(after({ target: 2, margins: [] }, [-11, -11, -11, -11]).target, 8);
});

test('0집과 10집을 벗어나지 않는다', () => {
  assert.equal(nextLevel({ target: 9, margins: [-20] }, { margin: -20 }).target, 10);
  assert.equal(nextLevel({ target: 0, margins: Array(9).fill(5) }, { margin: 5 }).target, 0);
});
