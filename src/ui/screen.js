import { boardAt } from '../rules.js';
import { drawBoard } from './board.js';

const $ = (id) => document.getElementById(id);

/** A screen is plain data: words, a board and a few buttons.
 * `progress` is a share of 1; `dots` is { total, at }. */
export function draw({ title, sub = '', dots = null, board = null, text = '', rows = [], note = '', progress = null, buttons = [] }) {
  $('title').textContent = title;
  $('sub').textContent = sub;
  $('dots').replaceChildren(...Array.from({ length: dots?.total ?? 0 }, (_, i) => Object.assign(document.createElement('i'), { className: i < dots.at ? 'done' : i === dots.at ? 'now' : '' })));
  $('text').textContent = text;
  $('note').textContent = note;
  $('rows').replaceChildren(...rows.map(([name, value, total]) => {
    const row = document.createElement('div');
    if (total) row.className = 'total';
    row.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: value }));
    return row;
  }));
  $('bar').hidden = progress === null;
  $('bar').value = progress ?? 0;
  $('buttons').replaceChildren(...buttons.map(button));
  $('board').toggleAttribute('hidden', !board);
  $('frame').hidden = !board;
  if (board) drawBoard($('board'), board);
}
const SETTLE = 400; // ms
let pressed = -SETTLE;
/** Stones are placed with two quick taps, and people tap buttons that way too.
 * The second tap must not press whatever button has just appeared there. */
export function button([label, action, kind = '']) {
  const onclick = () => {
    const now = performance.now();
    if (now - pressed < SETTLE) return;
    pressed = now;
    action();
  };
  return Object.assign(document.createElement('button'), { type: 'button', textContent: label, className: kind, onclick });
}

/** The board after `moves`, with a dot on the newest stone. */
export const boardOf = (moves, extra = {}) => ({ stones: boardAt(moves).stones, last: moves.at(-1)?.point ?? null, ...extra });

/** An item is a sentence, a button or a node. */
export function openMenu(items) {
  $('choices').replaceChildren(...items.map((item) => (typeof item === 'string' ? Object.assign(document.createElement('p'), { textContent: item }) : Array.isArray(item) ? button(item) : item)));
  if (!$('menu').open) $('menu').showModal();
}
export const closeMenu = () => $('menu').close();

let audio = null;
/** The sound of a stone. */
export function click() {
  audio ??= new AudioContext();
  audio.resume(); // phones start and leave it suspended
  const [tone, volume] = [audio.createOscillator(), audio.createGain()];
  tone.frequency.setValueAtTime(900, audio.currentTime);
  tone.frequency.exponentialRampToValueAtTime(180, audio.currentTime + 0.05);
  volume.gain.setValueAtTime(0.25, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.09);
}
