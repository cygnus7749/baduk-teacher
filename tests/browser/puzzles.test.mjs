import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './app.mjs';
import { SAMPLES } from '../unit/puzzle-samples.mjs';

const KEY = 'baduk-puzzles/v1';
// Twelve problems of the first step: capture in 2, capture in 3, save, live, and round again.
// They are given out from the middle of the list on, and then back to its start.
const PUZZLES = [11, 10, 9, 8, 7, 6, 0, 1, 2, 3, 4, 5].map((i) => ({ ...SAMPLES[i % 4], id: `t${i}`, stage: 1 }))
  .concat([1, 2, 3].flatMap((i) => Array.from({ length: 6 }, (_, k) => ({ ...SAMPLES[i], id: `u${i}${k}` }))));
const puzzleFile = `export const PUZZLES = ${JSON.stringify(PUZZLES)};`;

async function withApp(options, work) {
  const app = await openApp({ path: '/', puzzles: puzzleFile, ...options });
  try { await work(app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}
const title = (app, text) => app.page.waitForFunction((t) => document.getElementById('title').textContent === t, text, { timeout: 5000 });
const has = (app, name) => app.page.getByRole('button', { name, exact: true }).count();
const stored = (app) => app.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);

async function solve(app, i, press = app.press) {
  if (i % 4 === 0) { await app.put('F7'); await app.sees('이어서 두십시오'); await app.put('E8'); }
  if (i % 4 === 1) for (let left = 3; left > 0; left--) { // follow the marked answer
    await app.press('정답 보기');
    const mark = await app.page.locator('#board .mark').boundingBox();
    for (let n = 0; n < 2; n++) await app.page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2);
    await app.sees(left > 1 ? '이어서 두십시오' : '잡았습니다');
  }
  if (i % 4 === 2) await app.put('F6');
  if (i % 4 === 3) await app.put('B1');
  await press('다음 문제');
}

test('처음 열면 오늘의 다섯 문제가 나오고 엔진 신경망을 받지 않는다', async () => {
  const asked = [];
  await withApp({ watch: (path) => asked.push(path) }, async (app) => {
    await title(app, '오늘의 다섯 문제');
    await app.sees('새 문제 다섯 개');
    assert.equal(await app.stones(), 11);
    await app.press('시작한다');
    await app.sees('흰 돌 세 개를 잡아 보십시오');
    assert.equal(await app.page.locator('#board .aim').count(), 3);
    await app.put('F7');
    await app.sees('이어서 두십시오');
    assert.deepEqual(asked.filter((p) => /\.gz|human\.part/.test(p)), []);
    assert.equal(await app.page.evaluate(() => window.starts), undefined);
  });
});

test('다섯 문제를 풀면 오늘은 끝났습니다가 나온다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  for (let i = 0; i < 5; i++) await solve(app, i);
  await title(app, '오늘은 끝났습니다');
  assert.equal(await app.page.getByText('한 번에 풀었습니다', { exact: true }).count(), 4);
  assert.equal(await app.page.getByText('사흘 뒤부터 다시 나옵니다', { exact: true }).count(), 1);
  await app.sees('네 문제를 한 번에 풀었습니다.');
  await app.page.reload();
  await title(app, '오늘은 끝났습니다');
  await app.press('다섯 문제 더 푼다');
  await app.sees('다섯 문제 가운데 첫 번째');
  assert.deepEqual((await stored(app)).list, ['t5', 't6', 't7', 't8', 't9']);
}));

test('틀리면 흰 돌이 놓이고, 두 번 틀리면 힌트 보기가 나온다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await app.put('E7');
  await app.sees('이제 한 수로는 잡을 수 없습니다');
  assert.equal(await app.stones(), 13);
  assert.equal(await has(app, '힌트 보기'), 0);
  await app.press('다시 푼다');
  assert.equal(await app.stones(), 11);
  assert.equal(await has(app, '힌트 보기'), 0);
  await app.put('E8');
  await app.press('다시 푼다');
  await app.press('힌트 보기');
  assert.equal(await app.page.locator('#board .mark').count(), 3);
  assert.equal(await has(app, '힌트 보기'), 0);
}));

test('틀린 뒤 새로 고쳐도 끝난 화면에 사흘 뒤부터 다시 나옵니다로 적힌다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await app.put('E7');
  await app.press('다시 푼다');
  await app.page.reload();
  await app.press('이어서 푼다');
  assert.equal(await app.stones(), 11);
  await solve(app, 0);
  await app.sees('두 번째');
  assert.deepEqual((await stored(app)).results, [false]);
}));

test('한 판 둔다를 누르면 두던 판이 그대로 있고, 문제로 돌아올 수 있다', () => {
  const moves = [{ color: 'B', point: 40 }, { color: 'W', point: 20 }];
  const saved = { moves, log: moves.map((m, index) => ({ index, ...m, leadBefore: 0, leadAfter: 0, best: 40, sure: true, filledOwn: false, fact: null })), asks: 0, level: { target: 2, margins: [] }, seen: {} };
  return withApp({ saved }, async (app) => {
    await title(app, '오늘의 다섯 문제');
    await app.press('한 판 둔다');
    await title(app, '둘 차례입니다');
    await app.wait(2);
    await app.press('문제로');
    await title(app, '오늘의 다섯 문제');
    assert.equal(await app.stones(), 11);
    await app.page.goBack();
    await title(app, '둘 차례입니다');
    assert.equal(await app.stones(), 2);
  });
});

test('흰 돌이 응수하는 사이 대국으로 가도 대국 화면이 그대로다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await app.put('F7');
  await app.page.evaluate(() => { location.hash = '#game'; });
  await title(app, '둘 차례입니다');
  await app.page.waitForTimeout(800);
  assert.equal(await app.page.textContent('#title'), '둘 차례입니다');
  assert.equal(await app.stones(), 0);
}));

test('엔진이 생각하는 사이 문제로 돌아와도 문제 화면이 그대로다', () => withApp({ init: () => { window.delay = 300; } }, async (app) => {
  await app.press('한 판 둔다');
  await title(app, '둘 차례입니다');
  await app.put('E5');
  await title(app, '생각하는 중입니다');
  await app.page.evaluate(() => { location.hash = ''; });
  await title(app, '오늘의 다섯 문제');
  await app.page.waitForTimeout(1500);
  assert.equal(await app.page.textContent('#title'), '오늘의 다섯 문제');
  await app.press('한 판 둔다');
  await app.wait(2);
}));

test('localStorage가 막혀도 문제를 풀 수 있다', () => withApp({ init: () => {
  Storage.prototype.getItem = () => { throw new Error('blocked'); };
  Storage.prototype.setItem = () => { throw new Error('blocked'); };
} }, async (app) => {
  await app.press('시작한다');
  await solve(app, 0);
  await app.sees('두 번째');
}));

test('밤을 넘겨 켜 둔 앱을 다시 보면 새 다섯 문제가 나온다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await solve(app, 0);
  await app.sees('두 번째');
  await app.page.evaluate(() => {
    const real = Date;
    window.Date = class extends real { constructor(...a) { super(...(a.length ? a : [real.now() + 864e5 * 2])); } };
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await title(app, '오늘의 다섯 문제');
  assert.deepEqual((await stored(app)).at, 0);
}));

test('소리는 꺼져 있고 설정에서 켠다', () => withApp({}, async (app) => {
  await app.press('설정');
  await app.press('소리 켜기');
  await app.press('닫기');
  assert.equal((await stored(app)).sound, true);
  assert.equal((await app.page.evaluate(() => localStorage.getItem('baduk-teacher/v1'))), null);
}));

for (const [width, height] of [[320, 568], [360, 640], [390, 844]]) {
  test(`판과 버튼이 겹치지 않고 다 보이며, 돌을 고를 때 판이 움직이지 않는다 (${width}×${height})`, () => withApp({ viewport: { width, height } }, async (app) => {
    const fits = async () => {
      const boxes = await app.page.locator('header, #frame:not([hidden]), #said, #buttons button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom, r.left, r.right, r.height]));
      for (const [top, bottom, left, right] of boxes) assert.ok(top >= 0 && bottom <= height + 0.5 && left >= 0 && right <= width, JSON.stringify(boxes));
      for (let i = 1; i < boxes.length; i++) assert.ok(boxes[i][0] >= boxes[i - 1][1] - 0.5, JSON.stringify(boxes));
      for (const b of await app.page.locator('#buttons button').all()) assert.ok((await b.boundingBox()).height >= 52);
    };
    await fits();
    await app.press('시작한다');
    await fits();
    const before = await app.page.locator('#board').boundingBox();
    await app.tap('E7');
    assert.deepEqual(await app.page.locator('#board').boundingBox(), before);
    await app.tap('E7');
    await app.sees('이제 한 수로는');
    await fits();
    await app.press('다시 푼다');
    await app.put('E7');
    await app.press('다시 푼다');
    await fits();
    await app.press('힌트 보기');
    await fits();
    for (let i = 0; i < 5; i++) await solve(app, i);
    await title(app, '오늘은 끝났습니다');
    await fits();
  }));
}

test('다음 문제를 빠르게 두 번 눌러도 새 화면의 버튼은 눌리지 않는다', () => withApp({}, async (app) => {
  const twice = async (name) => {
    await app.page.waitForTimeout(420); // no person is this quick after the last button
    const box = await app.page.getByRole('button', { name, exact: true }).boundingBox();
    for (let i = 0; i < 2; i++) { await app.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await app.page.waitForTimeout(120); }
  };
  await app.press('시작한다');
  for (let i = 0; i < 5; i++) {
    await solve(app, i, twice);
    assert.equal(await app.page.locator('#board .mark').count(), 0);
    await app.page.waitForTimeout(420);
  }
  await title(app, '오늘은 끝났습니다');
  assert.equal(await app.page.evaluate(() => location.hash), '');
}));

test('문제를 풀다가 설정에서 대국으로 갈 수 있다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await app.press('설정');
  await app.press('한 판 둔다');
  await title(app, '둘 차례입니다');
  assert.equal(await app.page.locator('dialog[open]').count(), 0);
}));

test('난이도를 고르면 남은 오늘 문제가 바뀌고, 다시 열어도 남는다', () => withApp({}, async (app) => {
  await app.press('시작한다');
  await solve(app, 0);
  await app.sees('두 번째');
  await app.press('설정');
  await app.press('난이도: 자동');
  await app.press('보통: 세 수 만에 돌 잡기');
  await title(app, '오늘의 다섯 문제');
  assert.equal(await app.page.locator('dialog[open]').count(), 0);
  await app.press('이어서 푼다');
  await app.sees('세 수면 잡을 수 있습니다');
  await app.page.reload();
  await app.press('설정');
  await app.press('난이도: 보통');
  await app.press('돌아가기');
  await app.press('닫기');
  const p = await stored(app);
  assert.deepEqual([p.level, p.at, p.list.map((id) => id.slice(0, 2))], ['normal', 1, ['t0', 'u1', 'u1', 'u1', 'u1']]);
}));
