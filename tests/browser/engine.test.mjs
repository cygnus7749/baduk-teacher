import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helpers.mjs';

let t;
before(async () => {
  t = await open('/check/');
  await t.page.evaluate(async () => {
    const { createEngine } = await import('/src/engine.js');
    window.engine = await createEngine({ human: true, onProgress() {} });
  });
});
after(() => t.close());
const analyze = (moves, opts) => t.page.evaluate(([m, o]) => window.engine.analyze(m, o), [moves, opts]);

test('서비스 워커만으로 공유 메모리가 켜진다', async () => {
  assert.equal(await t.page.evaluate(() => crossOriginIsolated), true);
});

test('사람 흉내 확률과 집 차이와 소유 값을 돌려준다', async () => {
  const a = await analyze([{ color: 'B', point: 40 }], { visits: 60, human: true, ownership: true });
  assert.equal(a.policy.length, 82);
  assert.equal(a.humanPolicy.length, 82);
  assert.equal(a.ownership.length, 81);
  assert.ok(Math.abs(a.lead) < 15);
  assert.ok(a.best >= 0 && a.best <= 81);
  assert.equal(a.policy[40], -1, '이미 돌이 있는 자리');
});

test('집 차이는 흑이 앞서면 양수다', async () => {
  const ahead = [40, 81, 42, 81, 38, 81, 22, 81].map((point, i) => ({ color: 'BW'[i % 2], point }));
  assert.ok((await analyze(ahead, { visits: 60 })).lead > 10);
});

test('한꺼번에 물어도 답이 섞이지 않는다', async () => {
  const [a, b] = await t.page.evaluate(() => Promise.all([
    window.engine.analyze([{ color: 'B', point: 40 }], { visits: 30 }),
    window.engine.analyze([{ color: 'B', point: 0 }], { visits: 30 })]));
  assert.equal(a.policy[40], -1);
  assert.equal(b.policy[0], -1);
});
