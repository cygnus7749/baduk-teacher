const NS = 'http://www.w3.org/2000/svg';
const place = (point) => [20 + 40 * (point % 9), 20 + 40 * Math.floor(point / 9)];
const INK = { B: '#15120f', W: '#efe8da' };
const GRID = Array.from({ length: 9 }, (_, i) => `M20 ${20 + 40 * i}H340M${20 + 40 * i} 20V340`).join('');

function add(svg, tag, attributes) {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  svg.append(node);
}

/** Every value is a point, a list of points or a list of 81. `dead` stones are drawn faintly;
 * the stones at `aim` carry a small square. */
export function drawBoard(svg, { stones, ghost = null, last = null, marks = [], aim = [], owner = null, dead = [], onTap = null }) {
  svg.replaceChildren();
  add(svg, 'path', { d: GRID, stroke: '#4a3216', 'stroke-width': 1.2, fill: 'none' });
  add(svg, 'circle', { cx: 180, cy: 180, r: 4, fill: '#4a3216' });
  stones.forEach((color, point) => {
    const [cx, cy] = place(point);
    if (color) add(svg, 'circle', { class: dead.includes(point) ? 'stone dead' : 'stone', cx, cy, r: 18.5, fill: INK[color], opacity: dead.includes(point) ? 0.55 : 1 });
    if (owner?.[point] && (!color || dead.includes(point))) add(svg, 'rect', { class: 'area', x: cx - 7, y: cy - 7, width: 14, height: 14, fill: INK[owner[point]] });
    if (point === last && color) add(svg, 'circle', { class: 'last', cx, cy, r: 6, fill: INK[color === 'B' ? 'W' : 'B'] });
  });
  for (const point of aim) {
    const [cx, cy] = place(point);
    add(svg, 'rect', { class: 'aim', x: cx - 9, y: cy - 9, width: 18, height: 18, fill: 'none', stroke: INK[stones[point] === 'B' ? 'W' : 'B'], 'stroke-width': 2 });
  }
  if (ghost !== null) {
    const [cx, cy] = place(ghost);
    add(svg, 'circle', { class: 'ghost', cx, cy, r: 18.5, fill: INK.B, opacity: 0.5 });
  }
  for (const point of marks) {
    const [cx, cy] = place(point);
    add(svg, 'circle', { class: 'mark', cx, cy, r: 14, fill: 'none', stroke: '#fff6df', 'stroke-width': 4, 'stroke-dasharray': '6 5' });
  }
  const count = (color) => stones.filter((c) => c === color).length;
  svg.setAttribute('aria-label', `9줄 바둑판. 검은 돌 ${count('B')}개, 흰 돌 ${count('W')}개.`);
  svg.onclick = onTap && ((event) => {
    const box = svg.getBoundingClientRect();
    const line = (at, start, size) => Math.min(8, Math.max(0, Math.floor(((at - start) * 9) / size)));
    onTap(line(event.clientY, box.top, box.height) * 9 + line(event.clientX, box.left, box.width));
  });
}
