import test from 'node:test';
import assert from 'node:assert/strict';
import { shape } from '../../scripts/find-puzzles.mjs';
import { PUZZLES } from '../../src/puzzles.js';
import { play } from '../../src/rules.js';
import { judge, start } from '../../src/solve.js';

const stage = (s) => PUZZLES.filter((p) => p.stage === s);

test('개수 기준을 넘는다', () => {
  assert.ok(PUZZLES.length >= 300, `${PUZZLES.length}`);
  assert.ok(stage(1).length >= 100);
  assert.ok(stage(4).length >= 30);
});

test('id와 모양이 겹치지 않는다', () => {
  assert.equal(new Set(PUZZLES.map((p) => p.id)).size, PUZZLES.length);
  assert.equal(new Set(PUZZLES.map((p) => `${p.stage} ${shape(p)}`)).size, PUZZLES.length);
});

test('계단마다 스무 문제를 다시 채점해도 정답이 하나다', () => {
  for (const s of [1, 2, 3, 4]) {
    const list = stage(s);
    for (let i = 0; i < 20; i++) {
      const p = list[Math.floor((i * list.length) / 20)];
      const right = p.stones.flatMap((c, point) => {
        const result = !c && play(start(p), { color: 'B', point });
        return result.ok && judge(p, result.board, p.moves - 1) !== 'bad' ? [point] : [];
      });
      assert.deepEqual(right, [p.answer], p.id);
    }
  }
});
