import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helpers.mjs';

test('시험 페이지가 끝까지 돌고 통과를 알린다', async () => {
  const t = await open('/check/?turns=3');
  await t.page.click('#go:enabled');
  await t.page.waitForSelector('#go:has-text("다시 시험")', { timeout: 60000 });
  assert.equal(await t.page.textContent('#result'), '통과');
  assert.match(await t.page.textContent('#detail'), /한 수 평균 \d/);
  assert.deepEqual(t.errors, []);
  await t.close();
});

test('중간에 꺼졌다 켜지면 몇 번째 수였는지 말한다', async () => {
  const t = await open('/check/?turns=30');
  await t.page.click('#go:enabled');
  await t.page.waitForFunction(() => document.querySelector('#result').textContent.startsWith('2 /'), null, { timeout: 60000 });
  await t.page.reload();
  await t.page.waitForSelector('#go:enabled');
  assert.match(await t.page.textContent('#detail'), /[23]번째 수에서 꺼졌습니다/);
  await t.close();
});
