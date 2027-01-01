// Runs every test in tests/, one after the other, and stops with an error if any of them fails. A new test file needs no list to be added to.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const failed = [], files = readdirSync('tests').filter(f => f.endsWith('.test.js')).sort();
for (const f of files) {
  const r = spawnSync(process.execPath, [`tests/${f}`], { encoding: 'utf8' });
  if (r.status !== 0) { failed.push(f); console.log(`FAIL ${f}\n${(r.stdout + r.stderr).slice(-3000)}`); }
}
console.log(`${files.length - failed.length} of ${files.length} test files passed`);
process.exit(failed.length ? 1 : 0);
