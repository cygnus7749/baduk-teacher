import test from 'node:test';
import assert from 'node:assert/strict';
import { steadyEngine } from '../../src/steady.js';

/** Each entry is one start of the engine: 'ok', 'silent', 'dead' or 'no start'. */
function setup(...lives) {
  const log = [];
  const start = async (signal) => {
    const life = lives[Math.min(log.filter((l) => l === 'start').length, lives.length - 1)];
    log.push('start');
    signal.addEventListener('abort', () => log.push('stop'));
    if (life === 'stuck') return new Promise(() => {});
    if (life === 'no start') throw new Error('no start');
    return {
      analyze: () => (life === 'ok' ? Promise.resolve('answer') : life === 'dead' ? Promise.reject(new Error('dead')) : new Promise(() => {})),
    };
  };
  return { log, engine: steadyEngine(start, { patience: 3, startPatience: 6, tick: 5 }) };
}

test('잘 도는 엔진은 한 번만 켠다', async () => {
  const { log, engine } = setup('ok');
  assert.deepEqual([await engine.analyze(), await engine.analyze(), log], ['answer', 'answer', ['start']]);
});

test('답이 없으면 끄고 다시 켜서 같은 것을 묻는다', async () => {
  const { log, engine } = setup('silent', 'ok');
  assert.equal(await engine.analyze(), 'answer');
  assert.deepEqual(log, ['start', 'stop', 'start']);
});

test('함께 기다리던 물음은 엔진을 한 번만 다시 켠다', async () => {
  const { log, engine } = setup('dead', 'ok');
  assert.deepEqual(await Promise.all([engine.analyze(), engine.analyze()]), ['answer', 'answer']);
  assert.deepEqual(log, ['start', 'stop', 'start']);
});

test('다시 켜도 답이 없으면 실패를 알린다', async () => {
  await assert.rejects(setup('silent', 'silent').engine.analyze());
  await assert.rejects(setup('no start', 'no start').engine.analyze());
});

test('켜지다가 멈춘 엔진도 끄고 다시 켠다', async () => {
  const { log, engine } = setup('stuck', 'ok');
  assert.equal(await engine.analyze(), 'answer');
  assert.deepEqual(log, ['start', 'stop', 'start']);
  await assert.rejects(setup('stuck', 'stuck').engine.analyze());
});
