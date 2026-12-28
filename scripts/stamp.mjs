// Writes a fingerprint of all app files into sw.js, so phones notice a new app.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (name) => new URL(`../${name}`, import.meta.url);
export const appFiles = (sw) => [...sw.match(/APP_FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));

export function stamp(sw) {
  const hash = createHash('sha256');
  for (const name of appFiles(sw)) hash.update(name).update(readFileSync(at(name)));
  const blank = sw.replace(/const VERSION = '.*'/, "const VERSION = ''");
  return blank.replace("const VERSION = ''", `const VERSION = '${hash.update(blank).digest('hex').slice(0, 12)}'`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(at('sw.js'), stamp(readFileSync(at('sw.js'), 'utf8')));
