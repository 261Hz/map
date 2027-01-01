/* Where Wi-Fi and cell transmitters are. node tests/signals.test.js */
const assert = require('assert'), S = require('../src/signals-core.js'), C = require('../src/card-core.js'), K = require('../src/travel-core.js');
const P = { lat: 42.65, lon: -74.18 }, near = (a, b, d, s) => assert(Math.abs(a - b) <= d, `${s}: ${a}, not ${b}`);
// The same numbers at each run
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
near(S.TA.lte, 78.07, .01, '4G step'); near(S.TA.gsm, 553.5, .3, '2G step');
assert(S.changes('da:a1:19:00:00:01')); assert(!S.changes('00:1a:2b:00:00:01')); assert(S.optOut('home_nomap')); assert(!S.optOut('nomap cafe'));
// Distances from an L-shaped walk
const AP = C.polar(P, 60, 35), walk = [[0, 0], [0, 20], [0, 40], [90, 15], [90, 30], [90, 45]].map(([a, m]) => C.polar(P, a, m)), ranged = (l, to, sd, acc) => l.map(p => ({ ...p, acc, d: K.meters(p, to) + gauss() * sd, sd }));
let r = S.fromRanges(ranged(walk, AP, .5, 2)); assert(K.meters(r, AP) <= r.err && r.err < 8, `${K.meters(r, AP)} within ${r.err}`);
r = S.fromRanges(ranged([0, 10, 20, 30, 40].map(m => C.polar(P, 0, m)), AP, .3, 0)); assert.strictEqual(r.two.length, 2, 'a straight walk does not tell the side'); assert(r.two.some(p => K.meters(p, AP) < 4)); assert.strictEqual(S.fromRanges(ranged(walk.slice(0, 2), AP, .5, 2)), null);
// Standing in one place settles nothing
assert.strictEqual(S.fromRanges(ranged([P, P, P, P], AP, .5, 2)), null);
// Is the radius honest? Of many tries nearly all lie in it
let inside = 0, found = 0; for (let i = 0; i < 200; i++) { const t = C.polar(P, rnd() * 360, 20 + rnd() * 40), q = S.fromRanges(ranged(walk, t, 1, 0)); if (q && !q.two) { found++; if (K.meters(q, t) <= q.err) inside++; } } assert(found > 100 && inside / found > .93, `${inside} of ${found}`);
// Strength alone: a walk round a block, the sender 20 dBm or so and the fall unknown to the sum
const block = []; for (let i = 0; i < 40; i++) { const s = i * 6; block.push(s < 60 ? C.polar(P, 90, s) : s < 120 ? C.polar(C.polar(P, 90, 60), 0, s - 60) : s < 180 ? C.polar(C.polar(P, 0, 60), 90, 180 - s) : C.polar(P, 0, 240 - s)); }
const heard = (to, sd, n = 3) => block.map(p => ({ ...p, dbm: Math.round(-38 - 10 * n * Math.log10(Math.max(1, K.meters(p, to))) + gauss() * sd) }));
const T = C.polar(P, 40, 40);
inside = found = 0; for (let i = 0; i < 60; i++) { const to = C.polar(P, rnd() * 90, 10 + rnd() * 60), q = S.fromLevels(heard(to, 4, 2 + rnd() * 2)); if (q) { found++; if (K.meters(q, to) <= q.err) inside++; } } assert(found > 30 && inside / found >= .9, `${inside} of ${found}`);
assert.strictEqual(S.fromLevels(heard(T, 3).slice(0, 7)), null, 'too few'); assert.strictEqual(S.fromLevels(block.map(p => ({ ...p, dbm: Math.round(-70 + gauss() * 4) }))), null, 'noise has no place');
// The book
const b = S.book(), t0 = 1e12; let t = t0; b.wifi([{ id: '00:1a:2b:00:00:01', name: 'cafe', dbm: -50, mhz: 5180, can: true, t }, { id: 'da:a1:19:00:00:01', name: 'phone', dbm: -40, mhz: 2412, t }], { ...P, acc: 4, t });
let l = b.list({ ...P, acc: 4 }, t); assert.strictEqual(l[0].name, 'phone'); assert(l[0].d.how === 'power' && l[0].d.err === undefined, 'one strength gives a rough distance, with bounds and no ±'); assert(l[0].changes);
for (const p of walk) { t += 5000; b.ranges([{ id: '00:1a:2b:00:00:01', m: K.meters(p, AP), sd: .5, t }], { ...p, acc: 3, t }); } l = b.list({ ...P, acc: 3 }, t); let e = l.find(x => x.name === 'cafe'); assert.strictEqual(e.d.how, 'measured'); near(K.meters(e.at, AP), 0, e.at.err, 'its place'); near(e.az, 60, 15, 'its direction');
l = b.list({ ...P, acc: 3 }, t + 30000); e = l.find(x => x.name === 'cafe'); assert.strictEqual(e.d.how, 'range', 'later: from its place'); near(e.d.m, 35, 6, 'distance'); assert.strictEqual(b.list(P, t + 1e6).length, 0, 'no longer heard');
// A phone's changing address is not placed, however often it is heard
for (const p of block) { t += 5000; b.wifi([{ id: 'da:a1:19:00:00:01', name: 'phone', dbm: -40 - Math.round(K.meters(p, T) / 3), t }], { ...p, acc: 3, t }); } assert.strictEqual(b.place('da:a1:19:00:00:01'), null);
// A cell site: two sectors are one, and its timing advance from a drive finds it
const c = S.book(), site = C.polar(P, 120, 1500), drive = [[0, 0], [0, 600], [0, 1200], [90, 500], [90, 1000], [90, 2000], [45, 900]].map(([a, m]) => C.polar(P, a, m)); t = t0;
drive.forEach((p, i) => { t += 60000; c.cells([{ k: 'lte', name: 'Net', cell: 5000 * 256 + i % 3, ta: Math.floor(K.meters(p, site) / S.TA.lte + .5), dbm: -90, used: true, t }, { k: 'lte', name: '', pci: 12, ch: 700, dbm: -110, t }], { ...p, acc: 5, t }); });
l = c.list({ ...P, acc: 5 }, t); assert.strictEqual(l.length, 2); assert(l[0].used && l[0].site === 5000); assert(K.meters(l[0].at, site) <= l[0].at.err && l[0].at.err < 150, `${K.meters(l[0].at, site)} within ${l[0].at.err}`); assert.strictEqual(l[1].d, null);
// By strength alone: the same loss as the ITU's formula, and wider bounds than a measurement
{ const p = S.atOne(2440, 20), q = S.byLevel(p - 28, p, 10); assert(Math.abs(q.m - 10) < 1e-9 && q.lo < 5 && q.hi > 20); const b = S.book(); b.wifi([{ id: 'da:a1:19:00:00:05', name: 'x', dbm: -60, mhz: 2412, t: 5 }], null); const e = b.list(null, 1000)[0]; assert.strictEqual(e.d.how, 'power'); assert(e.d.lo < e.d.m && e.d.m < e.d.hi && e.at === null, 'a distance, and no place'); assert.strictEqual(b.list(null, 60000)[0].d, null, 'an old strength is not the present one'); }
// A beacon says its power; other Bluetooth that does not has a distance with wide bounds, marked as such
{ const b = S.book(); b.bt([{ id: 'ib:1', name: '', dbm: -73, one: -59, fixed: true, t: 1 }, { id: 'aa', name: 'Watch', dbm: -60, t: 1 }], null); const l = Object.fromEntries(b.list(null, 10).map(e => [e.id, e])); assert(Math.abs(l['ib:1'].d.m - 10 ** .5) < .01); assert(l.aa.d.guess && l.aa.d.hi / l.aa.d.lo > 7); assert(!l['ib:1'].d.guess); }
// The phone's own place, by senders whose places were learned: six about a yard, the strengths scattered as the model says, one of them moved since
{ let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()), o = { lat: 42.65, lon: -74.15 }, put = (x, y) => ({ lat: o.lat + y / 111195, lon: o.lon + x / 111195 / Math.cos(o.lat * Math.PI / 180) }), K = require('../src/travel-core.js'), sites = [[-40, -30], [45, -25], [50, 40], [-35, 45], [5, 60], [0, -55]].map(([x, y], i) => ({ id: `00:1a:2b:00:00:1${i}`, kind: 'wifi', name: `n${i}`, ...put(x, y), err: 8, how: 'level', p1: -35, rate: 2.8, t: 1 }));
  const off = [], held = []; let moved = 0; for (let k = 0; k < 60; k++) { const b = S.book(), me = put(rnd() * 40 - 20, rnd() * 40 - 20); b.load(JSON.parse(JSON.stringify(sites))); const hear = extra => sites.map((s, i) => ({ id: s.id, name: s.name, mhz: 2412, t: 1000 + extra, dbm: Math.round(-35 - 28 * Math.log10(Math.max(1, K.meters(me, s))) + 4 * gauss()) })); b.wifi(hear(0), null); const r = b.locate(1500); if (k % 10 === 0) { const far = JSON.parse(JSON.stringify(sites)); Object.assign(far[2], put(900, 900)); const c = S.book(); c.load(far); c.wifi(hear(1), null); const m = c.locate(1500); if (K.meters(m, me) <= Math.max(m.err, 30)) moved++; } off.push(K.meters(r, me)); held.push(K.meters(r, me) <= r.err); assert(r.n >= 3); }
  off.sort((x, y) => x - y); assert(off[30] < 25, `half within ${off[30]} m`); assert(moved >= 5, `one that was moved: ${moved} of 6 hold`); assert(held.filter(Boolean).length >= 54, `${held.filter(Boolean).length} of 60 inside`);
  const b = S.book(); b.load(sites.slice(0, 1)); assert.strictEqual(b.locate(1500), null, 'nothing heard, no place'); b.wifi([{ id: sites[0].id, name: 'n0', mhz: 2412, t: 1000, dbm: -60 }], null); const r = b.locate(1500); assert(r.n === 1 && r.err > 8 && K.meters(r, sites[0]) < 3, 'by one alone: near it'); assert.deepStrictEqual(b.save().map(q => q.id), [sites[0].id]); assert.strictEqual(b.locate(90000), null); }
console.log('signals: ok');
