import { isolate } from '../src/isolate.js';
import { createEngine, PASS } from '../src/engine.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const TURNS = Number(query.get('turns') ?? 30);
const VISITS = Number(query.get('visits') ?? 200);
const KEY = 'baduk-check';
const remember = (value) => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* the check still runs */ } };
const recall = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

/** One full turn of the real app: two deep looks, one quick look, twelve candidates. */
async function turn(engine, moves) {
  const start = performance.now();
  const root = await engine.analyze(moves, { visits: VISITS, human: true, ownership: true });
  await engine.analyze(moves, { visits: 60 });
  const color = 'BW'[moves.length % 2];
  const chances = root.humanPolicy ?? root.policy;
  const candidates = chances.map((p, point) => ({ p, point })).filter((c) => c.point !== PASS && c.p > 0).sort((a, b) => b.p - a.p).slice(0, 12);
  for (const { point } of candidates) await engine.analyze([...moves, { color, point }], { visits: 12 });
  const point = root.best === PASS || !candidates.length ? PASS : candidates[Math.floor(Math.random() * Math.min(3, candidates.length))].point;
  moves.push({ color, point });
  if (moves.length > 1 && moves.at(-2).point === PASS && point === PASS) moves.length = 0;
  await engine.analyze(moves, { visits: VISITS, ownership: true });
  return (performance.now() - start) / 1000;
}

async function run() {
  $('go').disabled = true;
  $('bar').hidden = false;
  $('result').textContent = '받는 중입니다';
  remember({ stage: 'load' });
  const times = [];
  try {
    const started = performance.now();
    const engine = await createEngine({ human: true, onProgress(got, total) {
      $('bar').value = got / total;
      $('detail').textContent = `${Math.round(got / 1e6)}MB / ${Math.round(total / 1e6)}MB`;
      if (got === total) $('result').textContent = '엔진을 켜는 중입니다';
    } });
    const load = (performance.now() - started) / 1000;
    const moves = [];
    for (let i = 1; i <= TURNS; i++) {
      remember({ stage: 'play', turn: i });
      $('result').textContent = `${i} / ${TURNS}수`;
      times.push(await turn(engine, moves));
      $('bar').value = i / TURNS;
      $('detail').textContent = `방금 ${times.at(-1).toFixed(1)}초`;
    }
    engine.stop();
    const mean = times.reduce((a, b) => a + b) / times.length;
    const pass = mean <= 5;
    $('result').textContent = pass ? '통과' : '실패: 조금 느립니다';
    $('detail').textContent = `한 수 평균 ${mean.toFixed(1)}초\n가장 긴 수 ${Math.max(...times).toFixed(1)}초\n준비 ${load.toFixed(0)}초\n\n${navigator.userAgent}`;
    remember(null);
  } catch (error) {
    $('result').textContent = '실패: 멈췄습니다';
    $('detail').textContent = `${times.length}수까지 두었습니다.\n${error.message}\n\n${navigator.userAgent}`;
    remember(null);
  }
  $('go').disabled = false;
  $('go').textContent = '다시 시험';
}

if (await isolate().catch(() => false)) {
  const last = recall();
  if (last) {
    $('result').textContent = '실패: 지난번에 페이지가 꺼졌습니다';
    $('detail').textContent = `${last.stage === 'play' ? `${last.turn}번째 수에서` : '엔진을 준비하다가'} 꺼졌습니다.\n\n${navigator.userAgent}`;
    remember(null);
  }
  $('go').disabled = false;
  $('go').onclick = run;
} else {
  $('result').textContent = '실패: 이 브라우저에서는 엔진을 켤 수 없습니다';
  $('detail').textContent = navigator.userAgent;
}
