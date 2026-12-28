import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { serve } from '../../scripts/serve.mjs';

let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); }
catch { playwright = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }

export async function open(path = '/check/', { onRequest, viewport = { width: 390, height: 844 }, init, isolated = true } = {}) {
  const { server, url } = await serve(0, onRequest);
  const browser = await playwright.chromium.launch();
  const context = await browser.newContext({ viewport });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const close = async () => { await browser.close(); server.closeAllConnections(); server.close(); };
  try {
    await page.goto(url + path);
    if (isolated) await page.waitForFunction(() => window.crossOriginIsolated, null, { timeout: 10000 });
    await page.waitForLoadState('load');
  } catch (e) { await close(); throw e; }
  return { page, context, url, errors, close };
}
