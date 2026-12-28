import { closeGame, gameMenu, openGame } from './game-page.js';
import { closeMenu, openMenu } from './screen.js';

const close = ['닫기', closeMenu, 'main'];
function settings() { openMenu([...gameMenu(settings), ['만든 재료', notice], close]); }
async function notice() {
  const text = await fetch(new URL('../../NOTICE.txt', import.meta.url)).then((r) => r.text(), () => '');
  openMenu([Object.assign(document.createElement('pre'), { textContent: text }), ['돌아가기', settings, 'main']]);
}
document.getElementById('settings').onclick = settings;
openGame();
