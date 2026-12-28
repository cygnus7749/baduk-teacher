import { readFileSync } from 'node:fs';
import { open } from './helpers.mjs';
import { fromGtp } from '../../src/engine.js';

const fakeEngine = readFileSync(new URL('fake-engine.js', import.meta.url));
const steady = readFileSync(new URL('../../src/steady.js', import.meta.url), 'utf8');
const fakeDownload = 'export const SMALL = {}, HUMAN = {}; export const isDownloaded = async () => true; export const downloadParts = async () => {}; export const readParts = async () => {};';
const js = (res, text) => { res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }).end(text); return true; };

/** Opens the app with a pretend engine. `init` runs in the page before the app. */
export async function openApp({ init, viewport, saved, tick = 1000, path: start = '/#game', puzzles, watch } = {}) {
  const t = await open(start, {
    viewport, isolated: start !== '/',
    init: `${saved ? `if (!localStorage.getItem('baduk-teacher/v1')) localStorage.setItem('baduk-teacher/v1', ${JSON.stringify(JSON.stringify(saved))});` : ''}${init ? `(${init})()` : ''}`,
    onRequest: (path, res) => (watch?.(path), puzzles && path === '/src/puzzles.js' ? js(res, puzzles) : path === '/src/engine.js' ? js(res, fakeEngine) : path === '/src/download.js' ? js(res, fakeDownload)
      : path === '/src/steady.js' ? js(res, steady.replace('tick = 1000', `tick = ${tick}`)) : false),
  });
  const board = t.page.locator('#board');
  let pressed = 0; // the app ignores a second press within 400 ms
  const app = {
    ...t,
    async tap(name) {
      const point = fromGtp(name);
      const box = await board.boundingBox();
      await t.page.mouse.click(box.x + (box.width * (20 + 40 * (point % 9))) / 360, box.y + (box.height * (20 + 40 * Math.floor(point / 9))) / 360);
    },
    async put(name) { await app.tap(name); await app.tap(name); },
    stones: () => t.page.locator('#board .stone').count(),
    ghosts: () => t.page.locator('#board .ghost').count(),
    async press(name) {
      await t.page.waitForTimeout(Math.max(0, pressed + 420 - Date.now()));
      await t.page.getByRole('button', { name, exact: true }).click();
      pressed = Date.now();
    },
    sees: (text) => t.page.getByText(text).first().waitFor({ timeout: 5000 }),
    wait: (n) => t.page.waitForFunction((c) => document.querySelectorAll('#board .stone').length === c, n, { timeout: 5000 }),
  };
  await t.page.locator('#board').waitFor({ timeout: 5000 });
  return app;
}
