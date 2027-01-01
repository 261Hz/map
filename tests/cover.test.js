/* Where there is a cell signal (src/cover-core.js). */
const a = require('node:assert'), V = require('../src/cover-core.js'), K = require('../src/route-core.js');
const ky = 111194.93, kx = ky * Math.cos(42 * Math.PI / 180), at = (x, y, acc = 8) => ({ lat: 42 + y / ky, lon: -74.5 + x / kx, acc }), T = 1.8e12;
a.strictEqual(V.bars('lte', -97), 4); a.strictEqual(V.bars('lte', -119), 1); a.strictEqual(V.bars('lte', -130), 0); a.strictEqual(V.bars('tdscdma', -80), null); a.strictEqual(V.bars('lte', null), null);
const b = V.book(), cell = (dbm, used = true, k = 'lte') => ({ k, dbm, used, name: 'Net' });
a.ok(!b.add(at(0, 0, 90), [cell(-100)], T), 'a place that is not well known is not written down'); a.ok(!b.add(at(0, 0), [], T), 'an empty list says nothing');
b.add(at(0, 0), [cell(-90, false)], T); a.strictEqual(b.list()[0].none, true, 'heard, but not registered: no service');
b.add(at(500, 0), [cell(-120)], T); b.add(at(1000, 0), [cell(-112)], T); b.add(at(1060, 0), [cell(-110)], T); b.add(at(3000, 0), [cell(-95), cell(-80, false)], T);
let l = b.nearest(at(0, 0)); a.strictEqual(l.length, 2, 'one bar is not enough, and neighbors are one place'); a.ok(Math.abs(l[0].m - 1000) < 3 && l[0].bars === 2 && l[1].bars === 4 && l[1].dbm === -95);
const n = b.size(); b.add(at(3000, 0), [cell(-105)], T + 6e4); a.strictEqual(b.size(), n); a.strictEqual(b.list().pop().dbm, -100, 'the same day: the mean'); b.add(at(3000, 0), [cell(-119)], T + 2 * 864e5); a.strictEqual(b.list().pop().dbm, -119, 'later: the newer one');
const c = V.book(JSON.parse(JSON.stringify(b.save()))); a.deepStrictEqual(c.list().map(q => [q.lat, q.dbm, q.bars]), b.list().map(q => [q.lat, q.dbm, q.bars]), 'kept and read back'); a.strictEqual(V.book('bad').size(), 0);
// masts
a.strictEqual(V.tall('115 ft').toFixed(1), '35.1'); a.strictEqual(V.tall('35 m'), 35); a.strictEqual(V.tall('tall'), null);
l = V.read([{ lat: 1, lon: 1, tags: { man_made: 'mast', 'tower:type': 'lighting' } }, { lat: 1, lon: 2, tags: { man_made: 'mast', 'tower:type': 'communication', height: '40' } }, { center: { lat: 1, lon: 3 }, tags: { man_made: 'tower', 'communication:lte': 'yes', operator: 'Net' } }, { lat: 1, lon: 4, tags: { 'tower:type': 'communication', 'communication:mobile_phone': 'no' } }]);
a.deepStrictEqual(l.map(q => [q.lon, q.high, q.cell]), [[2, 40, false], [3, null, true]]); a.ok(V.query([1, 2, 3, 4]).includes('(1,2,3,4)'));
// A ridge of 100 m, 1 km east, hides a mast 3 km east; on the ridge one sees it
const h = (la, lo) => { const x = (lo + 74.5) * kx; return 200 + 100 * Math.max(0, 1 - Math.abs(x - 1000) / 400); }, masts = [{ ...at(3000, 0), high: 30, cell: true, name: '' }];
let r = V.look(at(0, 0), masts, h)[0]; a.strictEqual(r.seen, false); a.ok(r.need > 200 && r.need < 400 && Math.abs(r.az - 90) < .1, `it would have to be so high: ${r.need}`);
r = V.spot(at(0, 0), masts, h); a.ok(r && r.m >= 800 && r.m <= 1100 && r.up > 50, `up on the ridge: ${JSON.stringify(r)}`); a.strictEqual(V.spot(at(0, 0), masts, h, { far: 500 }), null); a.strictEqual(V.look(at(0, 0), masts, () => NaN)[0].seen, null, 'no heights: not known'); a.strictEqual(V.spot(at(0, 0), [], h), null);
