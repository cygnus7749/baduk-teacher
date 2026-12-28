import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open } from './helpers.mjs';

const read = (name) => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
async function putE5(page) {
  const box = await page.locator('#board').boundingBox();
  for (let i = 0; i < 2; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
const stones = (page, n) => page.waitForFunction((c) => document.querySelectorAll('#board .stone').length === c, n, { timeout: 40000 });

test('받은 뒤에는 인터넷을 끊어도 열리고 둘 수 있으며, 새 앱이 나와도 엔진을 다시 받지 않는다', async () => {
  const asked = [];
  let updated = false;
  let down = false; // the browser's own offline switch may not reach the service worker
  const t = await open('/#game', { onRequest(path, res) {
    asked.push(path);
    if (down) { res.destroy(); return true; }
    if (!updated) return false;
    const text = path === '/sw.js' ? read('sw.js').replace(/const VERSION = '.*'/, "const VERSION = 'next'") : path === '/index.html' ? read('index.html').replace('<title>바둑 선생님', '<title>새 바둑 선생님') : null;
    if (text) res.writeHead(200, { 'Content-Type': path === '/sw.js' ? 'text/javascript' : 'text/html; charset=utf-8' }).end(text);
    return Boolean(text);
  } });
  try {
    const { page, context } = t;
    await page.getByRole('button', { name: '받기' }).click();
    await page.locator('#board').waitFor({ timeout: 40000 });
    down = true;
    await context.setOffline(true);
    await page.reload();
    await page.locator('#board').waitFor();
    if (await page.locator('#board .stone').count() === 0) await putE5(page);
    await stones(page, 2);

    await context.setOffline(false);
    down = false;
    updated = true;
    asked.length = 0;
    await page.reload();
    await page.evaluate(async () => { // the new worker drops the old copy when it takes over
      const names = async () => (await caches.keys()).filter((n) => n.startsWith('app-')).join();
      for (let i = 0; i < 100 && await names() !== 'app-next'; i++) await new Promise((ok) => setTimeout(ok, 100));
    });
    await page.reload();
    await page.waitForFunction(() => document.title === '새 바둑 선생님', null, { timeout: 5000 });
    await stones(page, 2);
    assert.deepEqual(asked.filter((p) => p.startsWith('/engine/')), []);
    assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), ['app-next', 'engine-v1']);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});

test('만든 재료 화면에 허가문이 있다', async () => {
  const t = await open('/#game');
  try {
    await t.page.getByRole('button', { name: '설정' }).click();
    await t.page.getByRole('button', { name: '만든 재료' }).click();
    const text = t.page.locator('#choices pre');
    for (const name of ['KataGo', 'Eigen', 'web-katrain', 'neural net']) await text.filter({ hasText: new RegExp(name, 'i') }).waitFor({ timeout: 3000 });
  } finally { await t.close(); }
});

test('처음 열다가 끊기면 안내하고, 다시 누르면 열린다', async () => {
  let broken = true;
  const t = await open('/#game', { isolated: false, onRequest(path, res) {
    if (!broken || path !== '/engine/katago.wasm') return false;
    res.destroy();
    return true;
  } });
  try {
    const again = t.page.getByRole('button', { name: '다시 시도' });
    await again.waitFor({ timeout: 8000 });
    broken = false;
    await again.click();
    await t.page.getByRole('button', { name: '받기' }).waitFor({ timeout: 8000 });
  } finally { await t.close(); }
});

test('엔진을 받지 않아도, 한 번 연 뒤에는 인터넷 없이 다섯 문제를 푼다', async () => {
  let down = false;
  const t = await open('/', { isolated: false, onRequest(path, res) { if (down) res.destroy(); return down; } });
  try {
    const { page, context } = t;
    await page.getByRole('button', { name: '시작한다' }).waitFor();
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
    down = true;
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: '시작한다' }).click();
    for (let i = 0; i < 5; i++) {
      while (!await page.getByRole('button', { name: '다음 문제' }).count()) {
        await page.waitForTimeout(420); // the app ignores a second press within 400 ms
        if (await page.getByRole('button', { name: '정답 보기' }).count()) await page.getByRole('button', { name: '정답 보기' }).click();
        const mark = await page.locator('#board .mark').boundingBox({ timeout: 3000 });
        for (let n = 0; n < 2; n++) await page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2);
        await page.waitForFunction(() => !document.querySelector('#board .mark') && /이어서 두십시오|잡았습니다|이제 /.test(document.getElementById('text').textContent), null, { timeout: 5000 });
      }
      await page.waitForTimeout(420);
      await page.getByRole('button', { name: '다음 문제' }).click();
    }
    await page.getByText('오늘은 끝났습니다').waitFor({ timeout: 3000 });
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
