import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './app.mjs';

async function withApp(options, work) {
  const app = await openApp(options);
  try { await work(app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}
const blunder = () => { window.fake = ({ moves }) => ({ lead: moves.includes('A1') ? -8 : 0, best: 'E5' }); };

test('한 번 누르면 흐린 돌, 다른 자리를 누르면 옮겨 가고, 한 번 더 누르면 놓인다', () => withApp({}, async (app) => {
  await app.tap('E5');
  assert.deepEqual([await app.ghosts(), await app.stones()], [1, 0]);
  await app.tap('C3');
  assert.deepEqual([await app.ghosts(), await app.stones()], [1, 0]);
  await app.tap('C3');
  await app.wait(2);
  assert.equal(await app.ghosts(), 0);
}));

test('앱이 생각하는 중에 다섯 번 눌러도 돌이 더 놓이지 않는다', () => withApp({ init: () => { window.delay = 150; } }, async (app) => {
  await app.put('E5');
  await app.sees('생각하는 중입니다');
  for (let i = 0; i < 5; i++) await app.tap('C3');
  assert.deepEqual([await app.ghosts(), await app.stones()], [0, 1]);
  await app.wait(2);
}));

test('둘 수 없는 자리를 누르면 이유가 보인다', () => {
  const at = (g) => (9 - Number(g[1])) * 9 + 'ABCDEFGHJ'.indexOf(g[0]);
  const moves = 'E5 A2 E6 B1'.split(' ').map((g, i) => ({ color: 'BW'[i % 2], point: at(g) }));
  return withApp({ saved: { moves, log: [], asks: 0, level: { target: 2, margins: [] }, seen: {} } }, async (app) => {
    await app.tap('A1');
    await app.sees('그곳은 숨 쉴 자리가 없어 둘 수 없습니다.');
    assert.equal(await app.ghosts(), 0);
  });
});

test('되묻기: 이유를 들으면 표시가 나오고, 물러서면 돌이 돌아온다', () => withApp({ init: blunder }, async (app) => {
  await app.put('A1');
  await app.sees('잠깐, 한 번 더 볼까요?');
  assert.equal(await app.page.locator('#board .mark').count(), 0);
  await app.press('이유를 듣는다');
  await app.sees('제 계산으로는 표시한 자리가 더 컸습니다.');
  assert.equal(await app.page.locator('#board .mark').count(), 1);
  await app.press('물러서 다시 둔다');
  await app.wait(0);
}));

test('되묻기: 계속 두면 상대가 둔다', () => withApp({ init: blunder }, async (app) => {
  await app.put('A1');
  await app.press('계속 둔다');
  await app.wait(2);
}));

test('그만두기는 한 번 더 묻는다', () => withApp({}, async (app) => {
  await app.put('E5'); await app.wait(2);
  await app.press('그만두기');
  await app.press('계속 두기');
  assert.equal(await app.stones(), 2);
  await app.press('그만두기');
  await app.press('이 판을 그만둔다');
  await app.sees('이 판은 여기서 마쳤습니다');
}));

test('엔진이 답이 없으면 한 번 다시 켜고 이어 둔다', () => withApp({ tick: 20, init: () => {
  window.fake = ({ life }) => (life === 1 ? 'silent' : {});
} }, async (app) => {
  await app.put('E5');
  await app.wait(2);
  assert.equal(await app.page.evaluate(() => window.starts), 2);
}));

test('다시 켜도 답이 없으면 안내하고, 다시 열면 판이 남아 있다', () => withApp({ tick: 20, init: () => { window.fake = () => 'silent'; } }, async (app) => {
  await app.put('E5');
  await app.sees('엔진이 멈췄습니다. 판은 저장되어 있습니다.');
  await app.page.reload();
  await app.wait(1);
}));

test('생각하는 중에 닫았다가 열면 상대가 이어서 둔다', () => withApp({ init: () => { window.delay = 300; } }, async (app) => {
  await app.put('E5');
  await app.page.reload();
  await app.wait(2);
}));

test('설정에는 소리와 처음부터 다시가 있고, 소리는 꺼져 있다', () => withApp({}, async (app) => {
  await app.put('E5'); await app.wait(2);
  await app.press('설정');
  await app.press('소리 켜기');
  await app.press('소리 끄기');
  await app.press('이 판을 처음부터 다시');
  await app.press('새로 시작한다');
  await app.wait(0);
}));

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
  test(`버튼은 높이 52px 이상이고 화면을 벗어나지 않는다 (${viewport.width}×${viewport.height})`, () => withApp({ viewport, init: blunder }, async (app) => {
    const check = async () => {
      const sizes = await app.page.evaluate(() => ({
        wide: document.documentElement.scrollWidth, buttons: [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { name: b.textContent, height: r.height, right: r.right, bottom: r.bottom }; }),
      }));
      assert.ok(sizes.wide <= viewport.width, `width ${sizes.wide}`);
      for (const b of sizes.buttons) assert.ok(b.height >= 52 && b.right <= viewport.width && b.bottom <= viewport.height + 0.5, JSON.stringify(b));
    };
    await check();
    await app.put('A1');
    await app.sees('잠깐, 한 번 더 볼까요?');
    await check();
    await app.press('이유를 듣는다');
    await check();
  }));
}

test('어디를 볼까요?를 누르면 둘 만한 곳이 표시되고, 흐린 돌을 놓아도 남는다', () => withApp({ init: () => {
  window.fake = () => { const humanPolicy = Array(82).fill(0); for (const q of [30, 40, 50]) humanPolicy[q] = 0.3; return { humanPolicy }; };
} }, async (app) => {
  await app.press('어디를 볼까요?');
  await app.sees('둘 만한 곳입니다');
  assert.equal(await app.page.locator('#board .mark').count(), 3);
  await app.tap('E5');
  assert.deepEqual([await app.page.locator('#board .mark').count(), await app.ghosts()], [3, 1]);
}));
