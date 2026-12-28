import { closeGame, gameMenu, openGame } from './game-page.js';
import { closePuzzles, openPuzzles, puzzleMenu } from './puzzle-page.js';
import { closeMenu, openMenu } from './screen.js';

const PAGES = {
  puzzles: { open: openPuzzles, close: closePuzzles, menu: puzzleMenu },
  game: { open: openGame, close: closeGame, menu: gameMenu },
};
let page = null;

function route() {
  const next = location.hash === '#game' ? PAGES.game : PAGES.puzzles;
  if (next === page) return;
  page?.close();
  closeMenu();
  page = next;
  page.open();
}

const close = ['닫기', closeMenu, 'main'];
function settings() { openMenu([...page.menu(settings), ['만든 재료', notice], close]); }
async function notice() {
  const text = await fetch(new URL('../../NOTICE.txt', import.meta.url)).then((r) => r.text(), () => '');
  openMenu([Object.assign(document.createElement('pre'), { textContent: text }), ['돌아가기', settings, 'main']]);
}
document.getElementById('settings').onclick = settings;
addEventListener('hashchange', route);
route();
// For use without internet. The game installs it itself, and waits for it. If it fails here, the next visit tries again.
if (page === PAGES.puzzles) navigator.serviceWorker?.register(new URL('../../sw.js', import.meta.url)).catch(() => {});
