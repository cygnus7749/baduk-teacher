// Two jobs. GitHub Pages cannot send the two headers that shared memory needs,
// so this worker adds them. It also keeps the app for use without internet.
// `node scripts/stamp.mjs` renews VERSION whenever an app file changes.
const VERSION = '1f1fc0dd9eb7';
const APP = `app-${VERSION}`;
const ENGINE = 'engine-v1'; // also holds the networks that src/download.js saves
const APP_FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png', 'NOTICE.txt',
  'src/download.js', 'src/engine.js', 'src/engine-worker.js', 'src/game.js', 'src/hint.js', 'src/isolate.js', 'src/level.js', 'src/opponent.js',
  'src/progress.js', 'src/puzzle.js', 'src/puzzles.js', 'src/review.js', 'src/rules.js', 'src/score.js', 'src/solve.js', 'src/steady.js', 'src/store.js', 'src/teacher.js', 'src/words.js',
  'src/ui/app.js', 'src/ui/board.js', 'src/ui/game-page.js', 'src/ui/puzzle-page.js', 'src/ui/screen.js',
];
const ENGINE_FILES = ['engine/katago.mjs', 'engine/katago.wasm'];
const full = (name) => new URL(name, self.registration.scope).href;

async function keep(cacheName, names) {
  const cache = await caches.open(cacheName);
  await Promise.all(names.map(async (name) => {
    if (await cache.match(full(name))) return;
    const response = await fetch(full(name), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    await cache.put(full(name), response);
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([keep(APP, APP_FILES), keep(ENGINE, ENGINE_FILES)]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('app-') && name !== APP) await caches.delete(name);
    await self.clients.claim();
  })());
});

function isolated(response) {
  if (response.status === 0 || response.type === 'opaqueredirect') return response;
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

const APP_URLS = new Set(APP_FILES.map(full));
const ENGINE_URLS = new Set(ENGINE_FILES.map(full));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = url.hash = '';
  const name = url.href.replace(/\/index\.html$/, '/');
  const cacheName = APP_URLS.has(name) ? APP : ENGINE_URLS.has(name) ? ENGINE : null;
  event.respondWith((async () => {
    const kept = cacheName && await (await caches.open(cacheName)).match(name);
    return isolated(kept || await fetch(event.request));
  })());
});
