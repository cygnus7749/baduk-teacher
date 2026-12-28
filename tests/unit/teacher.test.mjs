import test from 'node:test';
import assert from 'node:assert/strict';
import { grade, shouldAsk, findFact } from '../../src/teacher.js';
import { GIFT, question, reason, illegal } from '../../src/words.js';
import { fromGtp, toGtp } from '../../src/engine.js';
import { line } from './helpers.mjs';

const ok = { loss: 5, sure: true, leadBefore: 5, asks: 0, askedThisTurn: false };
const p = fromGtp;
const scene = line('E5 D7 F7 D3 F3 E3 E4 D4 D5 C5 E6 D6 C6 B6 C7 B7');
const fact = (moves, point, { better, reply, loss = 13.7 }) =>
  findFact({ moves, point: p(point), before: { best: p(better) }, after: { best: p(reply) }, loss });

test('손해와 확실함을 잰다', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9);
  const g = grade({ before: { lead: 5 }, quick: { lead: -1 }, after: { lead: -3 } });
  near(g.loss, 8);
  assert.equal(g.sure, true);
  assert.equal(grade({ before: { lead: 5 }, quick: { lead: 0 }, after: { lead: -2.1 } }).sure, false);
  assert.equal(grade({ before: { lead: 1 }, quick: { lead: 2 }, after: { lead: 2 } }).loss, 0);
});

test('5집부터 묻는다', () => {
  assert.equal(shouldAsk(ok), true);
  assert.equal(shouldAsk({ ...ok, loss: 4.9 }), false);
});

test('세 번 물었거나, 20집 넘게 벌어졌거나, 같은 차례거나, 확실하지 않으면 묻지 않는다', () => {
  for (const x of [{ asks: 3 }, { leadBefore: -20.1 }, { leadBefore: 20.1 }, { askedThisTurn: true }, { sure: false }]) assert.equal(shouldAsk({ ...ok, ...x }), false, JSON.stringify(x));
});

test('시안 장면: 검은 돌 두 개가 위험하다', () => {
  const f = fact(scene, 'D8', { better: 'C8', reply: 'C8' });
  assert.deepEqual([f.kind, f.count, f.marks.map(toGtp)], ['danger', 2, ['C8']]);
  assert.equal(question(f), '검은 돌 두 개는 숨 쉴 자리가 하나만 남았습니다. 흰 돌이 그 자리에 오면 어떻게 될까요?');
  assert.equal(reason(f, 1), '표시한 자리에 흰 돌이 오면 검은 돌 두 개가 잡힙니다.');
});

test('들려 나가는 돌이 없으면 엔진이 나쁘다고 해도 잡힌다고 말하지 않는다', () => {
  const f = fact(scene, 'D8', { better: 'D9', reply: 'H8' });
  assert.equal(f.kind, 'unknown');
  assert.doesNotMatch(question(f) + reason(f, 1), /잡/);
  assert.equal(reason(f, 1), '제 계산으로는 다른 곳이 더 컸습니다. 이유는 저도 쉬운 말로 설명하기 어렵습니다.');
});

test('잡을 수 있던 흰 돌을 놓쳤다', () => {
  const moves = line('E6 E5 D5 A9 F5 J9');
  const f = fact(moves, 'H2', { better: 'E4', reply: 'E4', loss: 6 });
  assert.deepEqual([f.kind, f.count, f.marks.map(toGtp)], ['missed', 1, ['E4']]);
  assert.equal(reason(f, 1), '표시한 자리에 두면 흰 돌 한 개를 잡습니다.');
});

test('흰 돌이 사이에 오면 검은 돌이 이어지지 않는다', () => {
  const f = fact(line('E6 D5 E4 F5'), 'H2', { better: 'E5', reply: 'E5', loss: 6 });
  assert.deepEqual([f.kind, f.marks.map(toGtp)], ['cut', ['E5']]);
  assert.equal(reason(f, 1), '표시한 자리에 흰 돌이 오면 검은 돌은 그 자리에서 이어질 수 없습니다.');
});

test('바로 옆의 다른 길로 이어질 수 있으면 끊긴다고 하지 않는다', () => {
  // E5 is taken, but the two groups already touch elsewhere
  const f = fact(line('E6 D5 E4 A9 F6 A8 F5 A7 F4 A6'), 'H2', { better: 'E5', reply: 'E5', loss: 6 });
  assert.notEqual(f.kind, 'cut');
});

test('멀리 있는 더 큰 자리', () => {
  const f = fact(line('E5 E4'), 'A1', { better: 'D4', reply: 'D4', loss: 6.6 });
  assert.deepEqual([f.kind, f.marks.map(toGtp)], ['bigger', ['D4']]);
  assert.equal(reason(f, 1), '제 계산으로는 표시한 자리가 더 컸습니다.');
});

test('되묻는 말에는 자리 이름도 표시도 없다', () => {
  for (const kind of ['danger', 'missed', 'cut', 'bigger', 'unknown']) assert.doesNotMatch(question({ kind, count: 2, loss: 6, marks: [1] }), /[A-J][1-9]|표시/);
});

test('세 번째부터 용어가 붙는다', () => {
  const f = { kind: 'danger', count: 2, loss: 6, marks: [1] };
  assert.doesNotMatch(reason(f, 2), /단수/);
  assert.match(reason(f, 3), /\(단수\)/);
  assert.match(reason({ ...f, kind: 'cut' }, 3), /\(끊김\)/);
});

test('둘 수 없는 까닭을 한 문장으로 말한다', () => {
  assert.equal(illegal('suicide'), '그곳은 숨 쉴 자리가 없어 둘 수 없습니다.');
  assert.match(illegal('ko'), /다른 곳에 한 번/);
  assert.match(illegal('occupied'), /이미 돌/);
});

test('바로 옆에 두어 다시 이을 수 있으면 끊긴다고 하지 않는다', () => {
  // White E5 separates D5 and E6 only until Black plays D6
  const f = fact(line('D5 E4 E6 F5'), 'H2', { better: 'E5', reply: 'E5', loss: 6 });
  assert.notEqual(f.kind, 'cut');
});

test('엔진의 추정에 기대는 말에는 제 계산이라고 밝힌다', () => {
  for (const kind of ['bigger', 'unknown']) for (const said of [question({ kind }), reason({ kind }, 1)]) assert.match(said, /^제 계산으로는/);
  assert.match(GIFT, /제 계산으로는/);
});
