import test from 'node:test';
import assert from 'node:assert/strict';
import { puzzleWords as w } from '../../src/words.js';
import { CATCH2, CATCH3, LIVE, SAVE } from './puzzle-samples.mjs';

test('할 일', () => {
  assert.equal(w.task(CATCH2, 3), '네모로 표시한 흰 돌 세 개를 잡아 보십시오. 두 수면 잡을 수 있습니다.');
  assert.equal(w.task(CATCH3, 12), '네모로 표시한 흰 돌 12개를 잡아 보십시오. 세 수면 잡을 수 있습니다.');
  assert.equal(w.task(SAVE, 2), '네모로 표시한 검은 돌 두 개가 곧 잡힙니다. 한 수로 살려 보십시오.');
  assert.equal(w.task(LIVE, 5), '네모로 표시한 검은 돌이 무엇을 해도 잡히지 않게, 한 수로 만들어 보십시오.');
});
test('맞았을 때', () => {
  assert.equal(w.good(1), '맞습니다. 흰 돌이 숨 쉴 자리는 한 곳입니다. 이어서 두십시오.');
  assert.equal(w.done(CATCH2, 4), '잡았습니다. 흰 돌 네 개를 따냈습니다.');
  assert.equal(w.done(SAVE, 0), '맞습니다. 이제 세 수 안에는 잡히지 않습니다.');
  assert.equal(w.done(LIVE, 0), '맞습니다. 이제 무엇을 해도 잡히지 않습니다.');
});
test('틀렸을 때는 센 것과 증명한 것만 말한다', () => {
  assert.equal(w.wrong({ puzzle: CATCH2, replied: true, air: 2, left: 1 }), '흰 돌이 이렇게 받으면 숨 쉴 자리가 두 곳입니다. 이제 한 수로는 잡을 수 없습니다.');
  assert.equal(w.wrong({ puzzle: CATCH3, replied: true, air: 11, left: 2 }), '흰 돌이 이렇게 받으면 숨 쉴 자리가 11곳입니다. 이제 두 수로는 잡을 수 없습니다.');
  assert.equal(w.wrong({ puzzle: CATCH2, replied: true, air: 1, left: 0 }), '두 수 안에 잡지 못했습니다.');
  assert.equal(w.wrong({ puzzle: CATCH3, replied: false, air: 2, left: 1 }), '이제 한 수로는 잡을 수 없습니다.');
  assert.equal(w.wrong({ puzzle: SAVE, replied: true, taken: 2 }), '흰 돌이 검은 돌 두 개를 잡았습니다.');
  assert.equal(w.wrong({ puzzle: SAVE, replied: true, within: 1 }), '흰 돌이 이렇게 두면, 어떻게 두어도 다음 수에 잡힙니다.');
  assert.equal(w.wrong({ puzzle: SAVE, replied: true, within: 2 }), '흰 돌이 이렇게 두면, 어떻게 두어도 두 수 안에 잡힙니다.');
  assert.equal(w.wrong({ puzzle: LIVE, replied: true }), '흰 돌이 먼저 두었습니다. 이제 한 수를 더 두어도 안전한 모양이 되지 않습니다.');
});
