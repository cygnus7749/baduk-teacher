/** Turns on shared memory: installs the service worker and reloads once.
 * Resolves to false where the browser cannot do it. */
export async function isolate() {
  if (globalThis.crossOriginIsolated) { sessionStorage.removeItem('isolating'); return true; }
  if (!('serviceWorker' in navigator) || sessionStorage.getItem('isolating')) return false;
  await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((ok) => {
      navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true });
      setTimeout(ok, 3000);
    });
  }
  sessionStorage.setItem('isolating', '1');
  location.reload();
  return new Promise(() => {}); // the page is going away
}
