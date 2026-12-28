import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp } from './app.mjs';
import { fromGtp } from '../../src/engine.js';

const { moves: text, ownership } = JSON.parse(readFileSync(new URL('../unit/fixtures/finished.json', import.meta.url)));
const line = text.split(' ');
const moves = line.map((g, i) => ({ color: 'BW'[i % 2], point: fromGtp(g) }));
const score = { sure: true, margin: 2.5 };
const entry = (index, change, extra = {}) => ({ index, color: 'BW'[index % 2], point: moves[index].point, leadBefore: 0, leadAfter: change, best: fromGtp('A9'), sure: true, filledOwn: false, fact: null, ...extra });
const log = moves.map((_, i) => entry(i, 0));
log[13] = entry(13, 4.5, { best: fromGtp('G4') });
log[9] = entry(9, 6, { best: fromGtp('H5') });
log[16] = entry(16, -14, { best: fromGtp('A9'), fact: { kind: 'bigger', marks: [fromGtp('A9')], count: 0, loss: 14 } });
const saved = { phase: 'count', moves, log, asks: 0, score: null, level: { target: 2, margins: [] }, seen: {} };
const init = `() => { window.fake = ({ moves }) => ({ best: 'pass', lead: window.lead ? window.lead(moves) : 2.5, ownership: ${JSON.stringify(ownership)} }); }`;

async function withApp(options, work) {
  const app = await openApp({ saved, init, ...options });
  try { await work(app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

test('집 세기 → 양보한 곳 → 아쉬웠던 한 수 → 새 판', () => withApp({}, async (app) => {
  await app.sees('2집 반 이겼습니다');
  for (const t of ['내 빈 땅', '21집', '내 집 합계', '31집', '28집 반']) await app.sees(t);
  assert.equal(await app.page.locator('#board .dead').count(), 5);
  await app.press('제가 양보한 곳 보기');
  await app.sees('10번째 수');
  await app.sees('점선 자리에 두었다면 제가 더 유리했습니다.');
  assert.equal(await app.page.locator('#board .mark').count(), 1);
  await app.press('다음');
  await app.sees('14번째 수');
  assert.doesNotMatch(await app.page.locator('body').innerText(), /약 \d/);
  await app.press('아쉬웠던 한 수 보기');
  await app.sees('제 계산으로는 다른 곳에 더 큰 자리가 있었습니다. 어디일까요?');
  assert.equal(await app.page.locator('#board .mark').count(), 0);
  await app.press('이유를 듣는다');
  await app.sees('제 계산으로는 표시한 자리가 더 컸습니다.');
  await app.press('새 판 두기');
  await app.wait(0);
  const { level } = await app.page.evaluate(() => JSON.parse(localStorage.getItem('baduk-teacher/v1')));
  assert.deepEqual(level.margins, [2.5]);
}));

test('더 두어 확인하기를 누르면 판이 이어진다', () => withApp({}, async (app) => {
  await app.press('더 두어 확인하기');
  await app.page.getByRole('button', { name: '한 수 쉬기' }).waitFor();
  const s = await app.page.evaluate(() => JSON.parse(localStorage.getItem('baduk-teacher/v1')));
  assert.equal(s.moves.length % 2, 0);
}));

test('다시 둔 수가 원래보다 나은지 말한다', () => withApp({ init: `() => { (${init})(); window.lead = (moves) => (moves.length === 17 ? { A9: 0, B9: -14.5, C9: -20 }[moves.at(-1)] ?? 0 : 2.5); }` }, async (app) => {
  await app.press('제가 양보한 곳 보기'); await app.press('다음'); await app.press('아쉬웠던 한 수 보기');
  await app.press('여기서 다시 두어 본다');
  for (const [point, said] of [['A9', '원래 둔 수보다 나은 자리입니다.'], ['B9', '원래 둔 수와 비슷합니다.'], ['C9', '원래 둔 수보다 아쉬운 자리입니다.']]) {
    await app.put(point);
    await app.sees(said);
    await app.press('다른 자리에 두어 본다');
  }
}));

test('확실히 세지 못한 판은 그렇게 말하고 승패를 보이지 않는다', () => withApp({ init: `() => { (${init})(); window.lead = () => 9; }` }, async (app) => {
  await app.sees('이 판은 제가 정확히 세지 못했습니다');
  await app.sees('엔진의 계산과 제가 센 결과가 다릅니다.');
  assert.doesNotMatch(await app.page.locator('body').innerText(), /이겼|졌습|합계|살았는지/);
}));

test('양보도 아쉬운 수도 없는 판', () => withApp({ saved: { ...saved, log: moves.map((_, i) => entry(i, 0)) } }, async (app) => {
  await app.press('제가 양보한 곳 보기');
  await app.sees('이번 판은 양보하지 않았습니다.');
  await app.press('아쉬웠던 한 수 보기');
  await app.sees('크게 아쉬운 수가 없었습니다.');
  await app.press('새 판 두기');
  await app.wait(0);
}));

test('작은 화면에서도 끝난 뒤의 버튼이 모두 보인다', () => withApp({ viewport: { width: 360, height: 640 } }, async (app) => {
  await app.sees('2집 반 이겼습니다');
  const box = await app.page.getByRole('button', { name: '제가 양보한 곳 보기' }).boundingBox();
  assert.ok(box.y + box.height <= 640.5);
}));
