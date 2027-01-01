// Keep network policy in one place. New app code must not quietly bypass request timeouts and privacy checks.
const a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = path.join(__dirname, '..', 'src');
for (const name of fs.readdirSync(src).filter(n => /\.(?:js|mjs)$/.test(n) && n !== 'net-core.js')) {
  const code = fs.readFileSync(path.join(src, name), 'utf8');
  a.ok(!/\bfetch\s*\(/.test(code), `${name} must use PMNet, not fetch directly`);
  a.ok(!/CapacitorHttp\s*\.\s*request\s*\(/.test(code), `${name} must use PMNet.nativeRequest, not CapacitorHttp directly`);
}
// What is called on a module must be there: PMNet gives only make(), and its functions come from what make() returns
{ const has = Object.keys(require('../src/net-core.js')); for (const name of fs.readdirSync(src).filter(n => n.endsWith('.js'))) for (const m of fs.readFileSync(path.join(src, name), 'utf8').matchAll(/\bPMNet\.(\w+)\(/g)) a.ok(has.includes(m[1]), `${name} calls PMNet.${m[1]}, which is not there`); }
console.log('network-boundary: all checks passed');
