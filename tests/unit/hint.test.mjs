import test from 'node:test';
import assert from 'node:assert/strict';
import { pickSpots } from '../../src/hint.js';
import { PASS } from '../../src/engine.js';

/** options: { point: [human chance, Black's lead after playing there] } */
function setup({ options, best = 40, moves = [] }) {
  const humanPolicy = Array(82).fill(-1);
  for (const [point, [chance]] of Object.entries(options)) humanPolicy[point] = chance;
  const asked = [];
  const engine = { async analyze(m, { visits }) { asked.push([m.at(-1).point, m.at(-1).color, visits]); return { lead: options[m.at(-1).point][1] }; } };
  return { asked, pick: () => pickSpots(engine, moves, { lead: 0, best, humanPolicy }) };
}

test('엔진이 고른 자리는 늘 들어가고, 5집 이상 손해인 자리는 뺀다', async () => {
  assert.deepEqual(await setup({ options: { 40: [0, 2], 10: [0.5, -3], 70: [0.4, -2.9] } }).pick(), [40, 70]);
  assert.deepEqual(await setup({ options: { 40: [0.001, 2], 10: [0.9, -20] } }).pick(), [40]);
});

test('사람이 둘 가능성이 1%보다 작은 자리는 뺀다', async () => {
  assert.deepEqual(await setup({ options: { 40: [0.5, 0], 10: [0.009, 0], 11: [0.01, 0] } }).pick(), [11, 40]);
});

test('나머지는 손해가 작은 순서로 두 곳까지다', async () => {
  assert.deepEqual(await setup({ options: { 40: [0.5, 0], 10: [0.2, -3], 11: [0.1, -1], 60: [0.02, -0.5] } }).pick(), [11, 40, 60]);
});

test('사람이 가장 둘 만한 여덟 곳만 60번씩 본다', async () => {
  const options = { 40: [0.9, 0] };
  for (let i = 0; i < 12; i++) options[i] = [0.05 - i * 0.001, 0];
  const s = setup({ options });
  await s.pick();
  assert.deepEqual(s.asked.map(([point]) => point).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 40]);
  assert.ok(s.asked.every(([, color, visits]) => color === 'B' && visits === 60));
});

test('쉬기와 둘 수 없는 자리는 넣지 않고, 쉬는 것이 최선이면 비어 있다', async () => {
  assert.deepEqual(await setup({ moves: [{ color: 'B', point: 7 }, { color: 'W', point: 9 }], options: { 40: [0.5, 0], 7: [0.3, 0], 81: [0.3, 0] } }).pick(), [40]);
  const s = setup({ best: PASS, options: { 1: [0.9, 0] } });
  assert.deepEqual([await s.pick(), s.asked], [[], []]);
});
