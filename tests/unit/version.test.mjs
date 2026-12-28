import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { appFiles, stamp } from '../../scripts/stamp.mjs';

const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');

test('오프라인 저장 목록에 모든 앱 파일이 있다', () => {
  const src = ['src', 'src/ui'].flatMap((d) => readdirSync(new URL(`../../${d}`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  assert.deepEqual(src.filter((f) => !appFiles(sw).includes(f)), []);
});

test('앱 파일이 바뀌면 sw.js의 버전도 바뀌어 있다 (node scripts/stamp.mjs)', () => {
  assert.equal(stamp(sw), sw);
});
