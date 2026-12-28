import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseMove } from '../../src/opponent.js';
import { PASS } from '../../src/engine.js';

/** options: { point: [human chance, lead after playing there] } */
function setup({ options = {}, lead = 0, best = 40, target = 2, moves = [{ color: 'B', point: 80 }], rng = Math.random }) {
  const humanPolicy = Array(82).fill(0);
  for (const [point, [chance]] of Object.entries(options)) humanPolicy[point] = chance;
  const asked = [];
  const engine = { async analyze(m, { visits }) { asked.push([m.at(-1), visits]); return { lead: options[m.at(-1).point][1] }; } };
  return { asked, choose: () => chooseMove(engine, moves, { root: { lead, best, humanPolicy }, target, rng }) };
}
async function tally(settings, times = 1000) {
  const counts = {};
  const { choose } = setup(settings);
  for (let i = 0; i < times; i++) { const p = await choose(); counts[p] = (counts[p] ?? 0) + 1; }
  return counts;
}

test('엔진이 쉬는 것이 최선이라 보면 쉰다', async () => {
  assert.equal(await setup({ best: PASS, options: { 1: [0.9, 0] } }).choose(), PASS);
});

test('사람 확률이 1%보다 작은 자리는 고르지 않는다', async () => {
  const counts = await tally({ options: { 1: [0.5, 6], 2: [0.009, 2] }, lead: 5 });
  assert.deepEqual(counts, { 1: 1000 });
});

test('앞서지 않을 때 3집 넘게 양보하지 않는다', async () => {
  const counts = await tally({ lead: 2, target: 5, options: { 1: [0.3, 4.9], 2: [0.6, 5.1] } });
  assert.deepEqual(counts, { 1: 1000 });
});

test('많이 앞서면 크게 양보할 수 있다', async () => {
  const counts = await tally({ lead: -20, target: 2, options: { 1: [0.3, 1.9], 2: [0.3, 3] } });
  assert.ok(counts[1] > 0);
  assert.equal(counts[2], undefined, '한도는 22집');
});

test('목표에 가까운 자리를 더 자주 고른다', async () => {
  const counts = await tally({ lead: -6, target: 2, options: { 1: [0.3, -6], 2: [0.3, 1] } });
  assert.ok(counts[2] > 900);
});

test('한도 안의 후보가 없으면 손해가 가장 작은 자리', async () => {
  const counts = await tally({ lead: 5, target: 2, options: { 1: [0.8, 20], 2: [0.1, 9], 3: [0.1, 12] } });
  assert.deepEqual(counts, { 2: 1000 });
});

test('규칙이 금지한 자리는 확률이 높아도 두지 않는다', async () => {
  const counts = await tally({ moves: [{ color: 'B', point: 7 }], options: { 7: [0.9, 0], 1: [0.05, 0] } }, 50);
  assert.deepEqual(counts, { 1: 50 });
});

test('쉬기는 후보에 넣지 않고, 위 12곳만 12번씩 본다', async () => {
  const options = { 81: [0.9, 0] };
  for (let p = 0; p < 20; p++) options[p] = [0.05 - p * 0.001, 0];
  const s = setup({ options });
  assert.ok(await s.choose() < 12);
  assert.equal(s.asked.length, 12);
  assert.ok(s.asked.every(([move, visits]) => move.color === 'W' && visits === 12));
});
