import test from 'node:test';
import assert from 'node:assert/strict';
import { fromGtp, toGtp } from '../../src/engine.js';
import { group, play } from '../../src/rules.js';
import { caughtIn, isSafe, judge, nextAnswer, reply, spots, start } from '../../src/solve.js';
import { CATCH2, CATCH3, LIVE, SAMPLES, SAVE, stonesOf } from './puzzle-samples.mjs';

const put = (board, color, point) => play(board, { color, point }).board;
const after = (p, ...names) => names.reduce((b, name, i) => put(b, 'BW'[i % 2], fromGtp(name)), start(p));
const legal = (board) => board.stones.flatMap((c, p) => (!c && play(board, { color: 'B', point: p }).ok ? [p] : []));
const boardOf = (rows) => ({ stones: stonesOf(rows), captures: { B: 0, W: 0 }, ko: null });

test('정답인 첫 수는 하나뿐이다', () => {
  for (const p of SAMPLES) {
    const right = legal(start(p)).filter((q) => judge(p, put(start(p), 'B', q), p.moves - 1) !== 'bad');
    assert.deepEqual(right, [p.answer], p.id);
    assert.equal(nextAnswer(p, start(p), p.moves), p.answer);
  }
});

test('맞으면 흰 돌이 응수하고, 끝까지 두면 잡는다', () => {
  for (const p of [CATCH2, CATCH3]) {
    let board = start(p);
    const verdicts = [];
    for (let left = p.moves; left > 0; left--) {
      board = put(board, 'B', nextAnswer(p, board, left));
      verdicts.push(judge(p, board, left - 1));
      if (verdicts.at(-1) === 'done') break;
      board = put(board, 'W', reply(p, board, left - 1, 'good'));
    }
    assert.deepEqual(verdicts, [...Array(p.moves - 1).fill('good'), 'done'], p.id);
  }
});

test('틀리면 흰 돌이 벌하는 자리에 둔다', () => {
  assert.equal(judge(CATCH2, after(CATCH2, 'E7'), 1), 'bad');
  assert.equal(toGtp(reply(CATCH2, after(CATCH2, 'E7'), 1, 'bad')), 'F7');
  assert.equal(toGtp(reply(LIVE, after(LIVE, 'B4'), 0, 'bad')), 'B1');
  const wrong = after(SAVE, 'A1');
  const hit = put(wrong, 'W', reply(SAVE, wrong, 0, 'bad'));
  for (const q of hit.stones[SAVE.target] ? legal(hit) : []) assert.ok(caughtIn(put(hit, 'B', q), SAVE.target, 2) > 0, toGtp(q));
});

test('첫 수마다 틀린 까닭을 보여 줄 응수가 있다', () => {
  for (const p of SAMPLES) for (const q of legal(start(p))) if (q !== p.answer) assert.notEqual(reply(p, put(start(p), 'B', q), p.moves - 1, 'bad'), null, `${p.id} ${toGtp(q)}`);
});

test('벌할 수 없으면 응수를 지어내지 않는다', () => {
  const alreadySafe = { ...LIVE, stones: after(LIVE, 'B1').stones };
  assert.equal(reply(alreadySafe, start(alreadySafe), 0, 'bad'), null);
});

test('살리기와 두 집은 한 수로 끝난다', () => {
  assert.equal(judge(SAVE, after(SAVE, 'F6'), 0), 'done');
  assert.equal(judge(LIVE, after(LIVE, 'B1'), 0), 'done');
  assert.ok(caughtIn(start(SAVE), SAVE.target, 3) > 0);
  assert.equal(caughtIn(after(SAVE, 'F6'), SAVE.target, 3), 0);
});

test('caughtIn은 가장 적은 수를 말한다', () => {
  assert.equal(caughtIn(start(CATCH2), CATCH2.target, 3), 2);
  assert.equal(caughtIn(start(CATCH3), CATCH3.target, 3), 3);
  assert.equal(caughtIn(start(CATCH3), CATCH3.target, 2), 0);
});

test('힌트는 정답을 포함한 서로 다른 세 곳이고 모두 둘 수 있다', () => {
  for (const p of SAMPLES) {
    const found = spots(p, start(p), p.moves);
    assert.equal(new Set(found).size, 3, p.id);
    assert.ok(found.includes(p.answer));
    assert.deepEqual(found, [...found].sort((a, b) => a - b));
    assert.ok(found.every((q) => legal(start(p)).includes(q)));
  }
});

test('안전한 모양: 두 집은 참, 한 집과 옥집은 거짓', () => {
  const rest = '.........\n'.repeat(6);
  const two = boardOf(`${rest}BBBB.....\nB.BB.....\nBB.B.....`);
  assert.equal(isSafe(two, fromGtp('A1')), true);
  const one = boardOf(`${rest}.........\nBBB......\n..B......`);
  assert.equal(isSafe(one, fromGtp('A2')), false);
  const falseEye = boardOf(`${rest}WWWWW....\nBBBWW....\n.B.BW....`); // D1 hangs on the eye at C1
  assert.equal(isSafe(falseEye, fromGtp('A2')), false);
  assert.ok(group(falseEye, fromGtp('A2')).liberties.length === 2);
});

test('힌트의 세 곳 가운데 맞는 수는 하나뿐이다 (둘째 수에서 답이 여럿이어도)', async () => {
  const { PUZZLES } = await import('../../src/puzzles.js');
  const p = PUZZLES.find((x) => x.id === '03356c09');
  let board = put(start(p), 'B', p.answer);
  board = put(board, 'W', reply(p, board, p.moves - 1, 'good'));
  const left = p.moves - 1;
  const works = (q) => { const m = play(board, { color: 'B', point: q }); return m.ok && judge(p, m.board, left - 1) !== 'bad'; };
  assert.ok(Array.from({ length: 81 }, (_, i) => i).filter(works).length > 1);
  const found = spots(p, board, left);
  assert.deepEqual([found.length, found.filter(works).length], [3, 1]);
});
