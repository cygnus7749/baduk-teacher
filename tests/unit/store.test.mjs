import test from 'node:test';
import assert from 'node:assert/strict';
import { save, load, clear } from '../../src/store.js';
import { FIRST_LEVEL } from '../../src/level.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const blank = { moves: [], asks: 0, askedAt: -1, log: [], level: FIRST_LEVEL, seen: {}, sound: false, tip: false };

test('넣은 것이 그대로 나온다', () => {
  globalThis.localStorage = memory();
  const state = { ...blank, moves: [{ color: 'B', point: 40 }], sound: true };
  assert.equal(save(state), true);
  assert.deepEqual(load(), state);
  clear();
  assert.equal(load(), null);
});

test('망가진 저장 내용은 버린다', () => {
  for (const text of ['{oops', '5', 'null', JSON.stringify({ ...blank, moves: [{ color: 'B', point: 40 }, { color: 'W', point: 40 }] }),
    JSON.stringify({ ...blank, moves: [{ color: 'W', point: 40 }] }), JSON.stringify({ ...blank, level: { target: 'x', margins: [] } })]) {
    globalThis.localStorage = memory();
    localStorage.setItem('baduk-teacher/v1', text);
    assert.equal(load(), null, text);
  }
});

test('저장이 막혀 있어도 오류가 나지 않는다', () => {
  const blocked = () => { throw new Error('blocked'); };
  globalThis.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  assert.equal(save(blank), false);
  assert.equal(load(), null);
  clear();
});
