import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReview } from '../../src/review.js';
import * as words from '../../src/words.js';

const log = (...items) => items.map(([color, change, extra = {}], index) => ({ index, color, point: 1, best: 2, leadBefore: 0, leadAfter: change, sure: true, filledOwn: false, fact: null, ...extra }));
const gifts = (...sizes) => log(...sizes.map((s) => ['W', s]));

test('3집 이상 양보한 수 가운데 큰 것 두 곳만', () => {
  assert.deepEqual(buildReview(gifts(4.5, 3, 6, 2.9)).gifts.map((e) => e.leadAfter), [6, 4.5]);
});

test('작은 양보뿐이면 조금씩 양보했다고 말한다', () => {
  const r = buildReview(gifts(2.5, 2.5, 2));
  assert.deepEqual([r.gifts.length, words.giftSentence(r)], [0, '크게 양보한 수는 없고, 조금씩 양보했습니다.']);
});

test('합계가 1집보다 작을 때만 양보하지 않았다고 말한다', () => {
  assert.equal(words.giftSentence(buildReview(gifts(0.9))), '이번 판은 양보하지 않았습니다.');
  assert.equal(words.giftSentence(buildReview(gifts(1))), '크게 양보한 수는 없고, 조금씩 양보했습니다.');
});

test('엔진이 가장 좋다고 본 수는 결과가 나빠도 양보가 아니다', () => {
  const r = buildReview(log(['W', 5, { best: 1 }], ['W', null]));
  assert.deepEqual([r.gifts, r.giftTotal], [[], 0]);
});

test('가장 큰 손해 하나를 고르고 3집보다 작으면 없다', () => {
  assert.equal(buildReview(log(['B', -4], ['W', 9], ['B', -7], ['B', -5])).regret.index, 2);
  assert.equal(buildReview(log(['B', -2.9])).regret, null);
  assert.equal(buildReview(log(['B', -5, { best: 1 }])).regret, null);
});

test('끝난 집 안에 두 번 이상 둔 때만 알려 준다', () => {
  const own = { filledOwn: true };
  assert.equal(words.filledOwn(buildReview(log(['B', -1, own])).filledOwn), '');
  assert.match(words.filledOwn(buildReview(log(['B', -1, own], ['B', -1, own])).filledOwn), /이미 끝난 내 집 안에 두 번/);
});

test('집의 수를 말로 바꾼다', () => {
  assert.deepEqual([31, 28.5, 0.5, 0].map(words.area), ['31집', '28집 반', '반 집', '0집']);
  assert.equal(words.result({ sure: true, margin: 2.5 }), '2집 반 이겼습니다');
  assert.equal(words.result({ sure: true, margin: -0.5 }), '반 집 졌습니다');
  assert.equal(words.result({ sure: false, margin: 2.5 }), '이 판은 제가 정확히 세지 못했습니다');
  assert.equal(words.result({ resigned: true, margin: -0.5 }), '이 판은 여기서 마쳤습니다');
});

test('확실하지 않은 수는 확실하지 않다고만 말한다', () => {
  const [entry] = log(['B', -8, { sure: false }]);
  assert.deepEqual([words.regret(entry), words.regretReason(entry)], ['이 부분은 저도 확실하지 않습니다.', '']);
});

test('큰 양보가 더 있으면 몇 번 더 있었는지 말한다', () => {
  assert.equal(words.giftSentence(buildReview(gifts(9, 8, 7, 3, 2))), '이 밖에도 크게 양보한 수가 두 번 더 있습니다.');
  assert.equal(words.giftSentence(buildReview(gifts(9, 8, 2))), '');
});

test('상대가 쉰 것은 양보한 자리로 보여 주지 않는다', () => {
  assert.deepEqual(buildReview(log(['W', 5, { point: 81 }])).gifts, []);
});
