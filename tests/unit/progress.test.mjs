import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseLevel, dayOf, finish, fresh, loadProgress, miss, more, openDay, refill, saveProgress } from '../../src/progress.js';

// Thirty of each stage, the easiest first. The number in the id is the turn in which it is given out:
// from the middle to the hardest, and then from the middle back to the easiest.
const PUZZLES = [1, 2, 3, 4].flatMap((stage) => Array.from({ length: 30 }, (_, i) => ({ id: `${stage}-${i >= 15 ? i - 15 : 29 - i}`, stage })));
const noon = (day) => new Date(2027, 0, day, 12); // January 2027
const stageOf = (id) => Number(id[0]);
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
/** Finishes everything that is left today. `right(id)` says how it went. */
function solve(progress, date, right = () => true) {
  let now = progress;
  while (now.at < now.list.length) now = finish(right(now.list[now.at]) ? now : miss(now), date);
  return now;
}

test('새벽 3시 59분은 어제, 4시는 오늘이다', () => {
  assert.equal(dayOf(new Date(2026, 11, 29, 3, 59)), '2026-12-28');
  assert.equal(dayOf(new Date(2026, 11, 29, 4, 0)), '2026-12-29');
  assert.equal(dayOf(new Date(2027, 0, 1, 0, 30)), '2026-12-31');
});

test('첫날은 1계단 새 문제 다섯 개이고, 다시 열어도 같다', () => {
  const first = openDay(fresh(), noon(1), PUZZLES);
  assert.deepEqual(first.list, ['1-0', '1-1', '1-2', '1-3', '1-4']);
  const later = finish(first, noon(1));
  assert.equal(openDay(later, noon(1), PUZZLES), later);
  assert.deepEqual([later.at, later.results], [1, [true]]);
});

test('틀린 문제는 사흘 뒤, 그때 맞히면 이레 뒤, 또 맞히면 졸업한다', () => {
  let p = solve(openDay(fresh(), noon(1), PUZZLES), noon(1), (id) => id !== '1-2');
  assert.deepEqual(p.reviews, { '1-2': { step: 0, due: '2027-01-04' } });
  assert.ok(!openDay(p, noon(3), PUZZLES).list.includes('1-2'));
  p = openDay(p, noon(4), PUZZLES);
  assert.equal(p.list[0], '1-2');
  p = solve(p, noon(4));
  assert.deepEqual(p.reviews, { '1-2': { step: 1, due: '2027-01-11' } });
  p = solve(openDay(p, noon(11), PUZZLES), noon(11));
  assert.deepEqual(p.reviews, {});
});

test('다시 만난 문제를 또 틀리면 다시 사흘 뒤다', () => {
  let p = solve(openDay(fresh(), noon(1), PUZZLES), noon(1), (id) => id !== '1-2');
  p = solve(openDay(p, noon(4), PUZZLES), noon(4));
  p = solve(openDay(p, noon(11), PUZZLES), noon(11), (id) => id !== '1-2');
  assert.deepEqual(p.reviews['1-2'], { step: 0, due: '2027-01-14' });
});

test('다시 만나는 문제는 날짜가 된 것만, 오래된 것부터 두 개까지 앞에 넣는다', () => {
  const p = { ...fresh(), seen: ['1-0', '1-1', '1-2', '1-3'], reviews: {
    '1-0': { step: 0, due: '2027-01-05' }, '1-1': { step: 0, due: '2027-01-03' }, '1-2': { step: 1, due: '2027-01-04' }, '1-3': { step: 0, due: '2027-01-09' } } };
  assert.deepEqual(openDay(p, noon(6), PUZZLES).list, ['1-1', '1-2', '1-4', '1-5', '1-6']);
});

/** New problems on one day: '1' is solved at once, '0' is missed. */
function run(stage, pattern) {
  let p = openDay({ ...fresh(), stage }, noon(1), PUZZLES);
  for (const c of pattern) {
    if (p.at === p.list.length) p = more(p, noon(1), PUZZLES);
    p = finish(c === '1' ? p : miss(p), noon(1));
  }
  return [p.stage, p.recent.length];
}

test('새 문제 열 개 가운데 여덟 개를 맞히면 올라가고, 네 개 이하면 내려간다', () => {
  assert.deepEqual(run(1, '1110111011'), [2, 0]);
  assert.deepEqual(run(2, '1101110110'), [2, 10]);
  assert.deepEqual(run(2, '1010101010'), [2, 10]);
  assert.deepEqual(run(2, '1010101000'), [1, 0]);
  assert.deepEqual(run(1, '0000000000'), [1, 10]);
});

test('새 문제 다섯 개를 이어서 한 번에 풀면 바로 올라간다', () => {
  assert.deepEqual(run(1, '1111'), [1, 4]);
  assert.deepEqual(run(1, '11111'), [2, 0]);
  assert.deepEqual(run(1, '011111'), [2, 0]);
  assert.deepEqual(run(1, '111111111111111'), [4, 0]);
  assert.equal(run(4, '11111')[0], 4);
});

test('가장 쉬운 문제는 건너뛰고 가운데쯤부터 나온다', () => {
  const place = (id) => PUZZLES.findIndex((p) => p.id === id);
  assert.deepEqual(openDay(fresh(), noon(1), PUZZLES).list.map(place), [15, 16, 17, 18, 19]);
  const seen = PUZZLES.slice(15, 30).map((p) => p.id);
  assert.deepEqual(openDay({ ...fresh(), seen }, noon(1), PUZZLES).list.map(place), [14, 13, 12, 11, 10]);
});

test('난이도를 고르면 풀지 않은 오늘 문제부터 바뀌고, 푼 것은 그대로다', () => {
  const p = finish(openDay(fresh(), noon(1), PUZZLES), noon(1));
  const easy = chooseLevel(p, 'easy', PUZZLES);
  assert.deepEqual(easy.list.map(stageOf), [1, 1, 1, 1, 1]);
  const normal = chooseLevel(p, 'normal', PUZZLES);
  assert.deepEqual([normal.list, normal.at, normal.results], [['1-0', '2-0', '2-1', '2-2', '2-3'], 1, [true]]);
  const hard = chooseLevel(p, 'hard', PUZZLES);
  assert.deepEqual(hard.list.map(stageOf), [1, 2, 3, 4, 2]);
  const place = PUZZLES.filter((x) => x.stage === 2).findIndex((x) => x.id === hard.list[1]);
  assert.ok(place >= 22, '돌이 많은 문제'); // the last quarter
  assert.deepEqual(openDay(hard, noon(2), PUZZLES).list.map(stageOf), [2, 3, 4, 2, 3]);
  assert.equal(new Set(more(hard, noon(1), PUZZLES).list).size, 5);
});

test('이미 틀린 문제와 다시 만난 문제는 난이도를 바꾸어도 남는다', () => {
  const start = openDay({ ...fresh(), seen: ['1-20', '1-21'], reviews: { '1-20': { step: 0, due: '2027-01-01' }, '1-21': { step: 0, due: '2027-01-01' } } }, noon(1), PUZZLES);
  const p = miss(finish(finish(start, noon(1)), noon(1)));
  assert.deepEqual(chooseLevel(p, 'normal', PUZZLES).list, ['1-20', '1-21', '1-0', '2-0', '2-1']);
  assert.equal(chooseLevel(p, 'normal', PUZZLES).missed, true);
  assert.deepEqual(chooseLevel(start, 'normal', PUZZLES).list, ['1-20', '1-21', '2-0', '2-1', '2-2']);
});

test('오늘을 끝낸 뒤에 난이도를 바꾸면 끝난 채로 두고 다음부터 바뀐다', () => {
  const p = chooseLevel(solve(openDay(fresh(), noon(1), PUZZLES), noon(1)), 'hard', PUZZLES);
  assert.deepEqual([p.at, p.list.map(stageOf)], [5, [1, 1, 1, 1, 1]]);
  assert.deepEqual(more(p, noon(1), PUZZLES).list.map(stageOf), [2, 3, 4, 2, 3]);
});

test('고른 난이도는 맞고 틀림에 따라 바뀌지 않고, 자동으로 돌리면 그 자리에서 이어진다', () => {
  const p = solve(openDay(chooseLevel(openDay(fresh(), noon(1), PUZZLES), 'normal', PUZZLES), noon(2), PUZZLES), noon(2));
  assert.deepEqual([p.level, p.stage, p.recent, openDay(p, noon(3), PUZZLES).list.map(stageOf)], ['normal', 2, [], [2, 2, 2, 2, 2]]);
  const auto = chooseLevel(p, 'auto', PUZZLES);
  assert.deepEqual(openDay(auto, noon(3), PUZZLES).list.map(stageOf), [1, 2, 2, 2, 2]);
});

test('계단이 오르면 남은 오늘 문제도 새 계단에서 고른다', () => {
  let p = openDay({ ...fresh(), recent: [true, true, true, true] }, noon(1), PUZZLES);
  p = finish(p, noon(1));
  assert.equal(p.stage, 2);
  assert.deepEqual(refill(p, PUZZLES).list, ['1-0', '1-1', '2-0', '2-1', '2-2']);
});

test('예전 기록에는 난이도가 없어도 자동으로 이어진다', () => {
  globalThis.localStorage = memory();
  const { level, ...old } = { ...fresh(), stage: 2, seen: ['1-0'] };
  localStorage.setItem('baduk-puzzles/v1', JSON.stringify(old));
  assert.deepEqual([loadProgress().level, loadProgress().stage, loadProgress().seen], ['auto', 2, ['1-0']]);
  localStorage.setItem('baduk-puzzles/v1', JSON.stringify({ ...old, level: 'x' }));
  assert.deepEqual(loadProgress(), fresh());
});

test('다시 만난 문제의 결과는 계단에 넣지 않는다', () => {
  const p = openDay({ ...fresh(), seen: ['1-0'], reviews: { '1-0': { step: 0, due: '2027-01-01' } } }, noon(2), PUZZLES);
  assert.deepEqual(solve(p, noon(2)).recent, [true, true, true, true]);
});

test('2계단부터는 새 문제 가운데 하나가 한 계단 쉬운 문제다', () => {
  assert.deepEqual(openDay({ ...fresh(), stage: 3 }, noon(1), PUZZLES).list.map(stageOf), [2, 3, 3, 3, 3]);
});

test('쉰 날의 문제는 쌓이지 않고, 풀지 않은 문제는 본 것으로 치지 않는다', () => {
  const p = finish(openDay(fresh(), noon(1), PUZZLES), noon(1));
  const back = openDay(p, noon(9), PUZZLES);
  assert.deepEqual(back.list, ['1-1', '1-2', '1-3', '1-4', '1-5']);
  assert.deepEqual([back.at, back.results, back.missed], [0, [], false]);
});

test('휴대폰 시계가 뒤로 가도 새 날로 본다', () => {
  const ahead = openDay(fresh(), noon(20), PUZZLES);
  assert.equal(openDay(ahead, noon(2), PUZZLES).day, '2027-01-02');
});

test('틀린 뒤 저장하고 다시 읽어도 missed가 남는다', () => {
  globalThis.localStorage = memory();
  assert.equal(saveProgress(miss(openDay(fresh(), noon(1), PUZZLES))), true);
  const p = openDay(loadProgress(), noon(1), PUZZLES);
  assert.deepEqual([p.missed, p.at], [true, 0]);
  assert.deepEqual(finish(p, noon(1)).results, [false]);
});

test('모음에서 사라진 문제는 건너뛰고 새 문제로 채운다', () => {
  const p = { ...openDay(fresh(), noon(1), PUZZLES), reviews: { gone: { step: 0, due: '2027-01-01' } } };
  p.list = ['1-0', 'gone', '1-2', '1-3', '1-4'];
  p.at = 1;
  p.results = [true];
  p.missed = true;
  const same = openDay(p, noon(1), PUZZLES);
  assert.deepEqual([same.list, same.at, same.results, same.missed], [['1-0', '1-2', '1-3', '1-4', '1-1'], 1, [true], false]);
  assert.ok(!openDay(p, noon(5), PUZZLES).list.includes('gone'));
});

test('깨진 저장, 막힌 저장에서는 fresh()로 시작한다', () => {
  for (const text of ['{oops', 'null', '5', '{}', JSON.stringify({ ...fresh(), list: 'x' }), JSON.stringify({ ...fresh(), stage: 9 }), JSON.stringify({ ...fresh(), reviews: { a: null } }), JSON.stringify({ ...fresh(), at: 3 })]) {
    globalThis.localStorage = memory();
    localStorage.setItem('baduk-puzzles/v1', text);
    assert.deepEqual(loadProgress(), fresh(), text);
  }
  const blocked = () => { throw new Error('blocked'); };
  globalThis.localStorage = { getItem: blocked, setItem: blocked };
  assert.deepEqual(loadProgress(), fresh());
  assert.equal(saveProgress(fresh()), false);
});

test('한 계단이 바닥나면 위에서, 그다음 아래에서 채운다', () => {
  const seen = PUZZLES.filter((p) => p.stage === 1).map((p) => p.id);
  assert.deepEqual(openDay({ ...fresh(), seen }, noon(1), PUZZLES).list.map(stageOf), [2, 2, 2, 2, 2]);
  const upper = PUZZLES.filter((p) => p.stage === 4).map((p) => p.id);
  assert.deepEqual(openDay({ ...fresh(), stage: 4, seen: upper }, noon(1), PUZZLES).list.map(stageOf), [3, 3, 3, 3, 3]);
});

test('모든 문제를 다 풀면 오래전에 본 것부터 다시 나온다', () => {
  const seen = [...PUZZLES.map((p) => p.id)].reverse();
  const p = { ...fresh(), seen, reviews: { [seen[1]]: { step: 0, due: '2027-02-01' } } };
  const open = openDay(p, noon(1), PUZZLES);
  assert.deepEqual(open.list, [seen[0], ...seen.slice(2, 6)]);
  assert.equal(finish(open, noon(1)).seen.at(-1), seen[0]);
});

test('다섯 문제 더: 끝낸 것 뒤에 이어지고 겹치지 않는다', () => {
  const p = more(solve(openDay(fresh(), noon(1), PUZZLES), noon(1), (id) => id !== '1-2'), noon(1), PUZZLES);
  assert.deepEqual([p.list.length, p.at, p.results.length], [5, 0, 0]);
  assert.deepEqual(p.list, ['1-5', '1-6', '1-7', '1-8', '1-9']);
  assert.equal(openDay(p, noon(1), PUZZLES), p);
});

test('오늘의 문제가 모두 사라지면 새 다섯 문제이고, 이미 끝낸 날은 끝난 채로 둔다', () => {
  const p = openDay(fresh(), noon(1), PUZZLES);
  const all = openDay({ ...p, list: ['a', 'b', 'c', 'd', 'e'], at: 5, results: Array(5).fill(true) }, noon(1), PUZZLES);
  assert.deepEqual([all.list.length, all.at, all.results], [5, 0, []]);
  const done = openDay({ ...p, list: ['1-0', 'b', '1-2', '1-3', '1-4'], at: 5, results: [true, false, true, true, true] }, noon(1), PUZZLES);
  assert.deepEqual([done.list, done.at, done.results], [['1-0', '1-2', '1-3', '1-4'], 4, [true, true, true, true]]);
});
