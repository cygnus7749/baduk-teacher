/** Turns on shared memory: installs the service worker and reloads once.
 * Resolves to false where the browser cannot do it. Throws when the app could
 * not be downloaded. */
export async function isolate() {
  if (globalThis.crossOriginIsolated) { sessionStorage.removeItem('isolating'); return true; }
  if (!('serviceWorker' in navigator)) return false;
  if (sessionStorage.getItem('isolating')) { sessionStorage.removeItem('isolating'); return false; }
  const registration = await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url));
  const worker = registration.installing;
  if (worker) {
    await new Promise((ok, no) => {
      const look = () => {
        if (worker.state === 'activated') ok();
        if (worker.state === 'redundant') no(new Error('the app was not downloaded'));
      };
      worker.addEventListener('statechange', look);
      look();
    });
  }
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
