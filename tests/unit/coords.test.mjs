import test from 'node:test';
import assert from 'node:assert/strict';
import { toGtp, fromGtp, PASS } from '../../src/engine.js';

test('자리와 이름을 서로 바꾼다', () => {
  assert.equal(toGtp(0), 'A9');
  assert.equal(toGtp(80), 'J1');
  assert.equal(toGtp(PASS), 'pass');
  assert.equal(fromGtp('E5'), 40);
  assert.equal(fromGtp('pass'), 81);
  for (let p = 0; p <= 81; p++) assert.equal(fromGtp(toGtp(p)), p);
});
