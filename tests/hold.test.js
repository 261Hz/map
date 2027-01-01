/* Small failures of the GPS, and the practice (src/hold-core.js). */
const a = require('node:assert'), H = require('../src/hold-core.js'), C = require('../src/card-core.js'), o = { lat: 42.05, lon: -74.25 };
// A walk or a drive of `n` seconds with some noise, each position put through `f` first; the first thing that is said, and when
const rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647 - .5; })();
function run(n, speed, acc, f = x => x, w = H.watch()) { let q = null; for (let i = 0; i < n; i++) { const p = C.polar(o, 20, speed * i), x = f({ ...C.polar(p, 360 * (rnd() + .5), Math.abs(rnd()) * acc), acc, speed, sacc: .4, t: 1e12 + i * 1000 }); const r = x && w.add(x); if (r && !q) q = { ...r, i }; } return q; }
for (const [v, acc] of [[0, 5], [1.3, 6], [1.3, 25], [14, 8], [33, 4]]) a.strictEqual(run(600, v, acc), null, `no false word at ${v} m/s, ±${acc}`);
// speeding up from rest to 30 m/s, and standing still in a street with a slow wander
{ const w = H.watch(); let d = 0; for (let i = 0; i < 60; i++) { const v = Math.min(30, i * 3); d += v; a.strictEqual(w.add({ ...C.polar(o, 0, d), acc: 5, speed: v, sacc: .5, t: 1e12 + i * 1000 }), null, 'a car that sets off'); } }
// the practice against the watch: a leap is told at once; a drift of 2 m/s, when it has grown; a frozen one after some seconds
const go = (k, v) => { const p = H.practice(k, 1e12, { wait: 30000 }); return run(200, v, 5, f => p.put(f)); }; let q = go('leap', 1.3); a.strictEqual(q.k, 'leap'); a.strictEqual(q.i, 30, 'in its first second'); a.ok(q.m > 100 && q.m < 220); q = go('far', 20); a.ok(q.i === 30 && q.m > 4500);
q = go('stuck', 1.5); a.strictEqual(q.k, 'stuck'); a.ok(q.i - 30 < 12); a.strictEqual(go('stuck', 0), null, 'standing still is no failure'); q = go('drift', 0); a.strictEqual(q, null, 'a slow drift is NOT noticed by this alone: it must not be claimed');
{ const p = H.practice('lost', 0, { wait: 10 }); a.ok(p.put({ ...o, t: 5 })); a.strictEqual(p.put({ ...o, t: 20 }), null); p.noticed(5); a.strictEqual(p.state(5).after, null); p.noticed(1010); p.noticed(9999); a.strictEqual(p.state(2000).after, 1, 'the first time counts'); }
// a pause, or a position without a speed, begins anew
{ const w = H.watch(), f = (t, m) => ({ ...C.polar(o, 0, m), acc: 5, speed: 0, sacc: .3, t }); w.add(f(1000, 0)); a.strictEqual(w.add(f(20000, 900)), null); a.strictEqual(w.add({ ...f(21000, 900), speed: null }), null); a.strictEqual(w.add(f(22000, 0)), null); }
// height and hills
a.ok(H.height(305, 5, 300).ok && !H.height(200, 5, 300).ok && H.height(900, 5, 300).ok); a.strictEqual(H.height(NaN, 5, 3), null);
const h = (la, lo) => { const x = (lo - o.lon) * 82570; return x > 500 && x < 1500 ? 700 : 300; }; q = H.behind(o, [{ c: 1, id: 4, az: 90, el: 20, cn0: 41 }, { c: 1, id: 4, az: 90, el: 20, cn0: 39 }, { c: 1, id: 7, az: 270, el: 20, cn0: 41 }, { c: 1, id: 9, az: 90, el: 50, cn0: 41 }, { c: 1, id: 8, az: 90, el: 10, cn0: 18 }], h); a.deepStrictEqual(q.map(s => s.id), [4]); a.ok(q[0].hill > 35 && q[0].hill < 40); a.strictEqual(H.behind(o, [], () => NaN), null);
