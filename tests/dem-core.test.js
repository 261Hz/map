'use strict';
const assert = require('node:assert/strict'), D = require('../src/dem-core.js'), rad = Math.PI / 180;
const land = f => { const m = new Map(); return (z, x, y) => { const k = `${z}/${x}/${y}`; if (!m.has(k)) { const t = new Float32Array(65536), n = 256 * 2 ** z; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const lon = (x * 256 + i + 0.5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y * 256 + j + 0.5) / n))) / rad; t[j * 256 + i] = f(lat, lon); } m.set(k, t); } return m.get(k); }; };
const L = [40.63, -73.98], polar = (la, lo) => { const n = (la - L[0]) * 111.195, e = (lo - L[1]) * 111.195 * Math.cos(L[0] * rad); return [Math.hypot(n, e), (Math.atan2(e, n) / rad + 360) % 360]; };
assert.deepEqual([...D.decode([128, 20, 128, 255, 127, 246, 0, 255])], [20.5, -10]);
{ const [x, y] = D.px(...L, 10).map(v => Math.floor(v / 256)); assert.deepEqual([x, y], [301, 385]); }
{ const n = D.needed(...L); assert.ok(n.length <= 20, `${n.length} tiles`); }
{ const g = land(() => 10), h = D.horizon(g, ...L, 0); assert.equal(h.length, 72); assert.ok(h.every(v => v === 0), 'flat ground'); assert.ok(Math.abs(D.height(g, ...L, 11) - 10) < 1e-6); }
{ const g = land((la, lo) => { const [d, a] = polar(la, lo); return a > 95 && a < 115 && d > 9.5 && d < 12 ? 810 : 10; }), h = D.horizon(g, ...L, 0), want = Math.atan2(798 - 0.87 * 9.5 ** 2 / 12742 * 1000, 9500) / rad; assert.ok(Math.abs(h[21] - want) < 0.2, `${h[21]} against ${want}`); assert.equal(h[26], 0, 'does not spread'); assert.equal(h[3], 0); }
{ const g = land((la, lo) => polar(la, lo)[0] < 3 ? -430 : 0), a = D.horizon(g, ...L, 0); assert.ok(a[0] > 5, 'below sea level, the land round you still rises'); }
assert.equal(D.horizon(() => undefined, ...L, 0), null);
console.log('all dem-core checks passed');
