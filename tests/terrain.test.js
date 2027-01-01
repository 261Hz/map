/* Ways over open ground, and where to leave the car (src/terrain-core.js). */
const a = require('node:assert'), T = require('../src/terrain-core.js'), K = require('../src/route-core.js');
const A = { lat: 41, lon: -74 }, B = { lat: 41.018, lon: -74 }, b = T.box(A, B), D = K.dist(A, B), go = (h, ways = [], k = 'plain', o) => T.way(T.land(b, h, ways, o), A, B, k), rect = (s, w, n, e) => [[s, w], [s, e], [n, e], [n, w], [s, w]].map(([lat, lon]) => ({ lat, lon }));
a.ok(Math.abs(T.pace(0) * 3.6 - 5.04) < .01 && Math.abs(T.pace(-.05) * 3.6 - 6) < .001, 'five km an hour on the flat');
// flat: nearly straight, at six tenths of that
let r = go(() => 100); a.ok(Math.abs(r.m - D) < D * .02, `${r.m} ${D}`); a.ok(r.line.length <= 4, `no corners: ${r.line.length}`); a.ok(Math.abs(r.sec - D / (T.pace(0) * .6)) < D * .03); a.strictEqual(r.off, 1);
// a lake across: it goes round, and over a bridge when there is one
const lake = { id: 1, t: { natural: 'water' }, g: rect(41.008, -74.006, 41.010, -73.998) }, bridge = { id: 2, t: { highway: 'footway', bridge: 'yes' }, g: [{ lat: 41.0075, lon: -74.0005 }, { lat: 41.0105, lon: -74.0005 }] };
r = go(() => 100, [lake]); a.ok(r.m > D * 1.005 && r.line.some(p => p.lon > -73.9985), 'round the near end'); a.deepStrictEqual(K.meets(r.line, [lake]).filter(q => q.kind === 'water' && q.len > 20), []); const over = go(() => 100, [lake, bridge]); a.ok(over.m < r.m && over.line.some(p => Math.abs(p.lon + 74.0005) < .0004));
// a river from side to side without a bridge: no way
const river = { id: 3, t: { waterway: 'river' }, g: [{ lat: 41.009, lon: -74.2 }, { lat: 41.0092, lon: -73.8 }] }; a.strictEqual(go(() => 100, [river]).why, 'none'); a.ok(go(() => 100, [river, bridge]).m > 0);
// a hill in the middle: over it, or round it with less climbing; a steep one is never climbed straight
const hill = top => (la, lo) => 100 + top * Math.exp(-((la - 41.009) ** 2 + ((lo + 74) * .75) ** 2) / 2 / .0025 ** 2); const p = go(hill(90)), c = go(hill(90), [], 'climb'); a.ok(c.up < p.up * .7 && c.m > p.m, `${p.up} ${c.up}`); const s = go(hill(200), [], 'gentle'); a.ok(s.top < 16, s.top);
// a place someone marked as blocked
r = go(() => 100, [], 'plain', { shut: [{ lat: 41.009, lon: -74, r: 100 }] }); a.ok(r.line.every((q, i) => !i || Math.min(...[0, .25, .5, .75, 1].map(u => K.dist({ lat: q.lat + (r.line[i - 1].lat - q.lat) * u, lon: q.lon + (r.line[i - 1].lon - q.lon) * u }, { lat: 41.009, lon: -74 }))) > 75));
// out of sight behind a long ridge
const ridge = (la, lo) => 100 + 30 * Math.max(0, 1 - Math.abs(lo + 74.004) / .0012), eye = { lat: 41.009, lon: -73.99 }, open = go(ridge, [], 'plain', { eye }), hid = go(ridge, [], 'hidden', { eye }); a.ok(open.open > .9 && hid.open < .6, `${open.open} ${hid.open}`);
// a stretcher keeps off the side of a slope, and a wide flat place is found beside a steep one
const side = (la, lo) => 100 + Math.max(0, Math.min(40, (lo + 74.001) * 84000 * .2)), lay = T.land(b, side, []), f = T.way(lay, A, { lat: 41.018, lon: -73.9995 }, 'plain'), h2 = T.way(lay, A, { lat: 41.018, lon: -73.9995 }, 'carry'); const lean = w => { let m = 0; w.line.forEach((q, i) => { if (!i) return; const p = w.line[i - 1]; for (let u = .05; u < 1; u += .1) { const lo = p.lon + (q.lon - p.lon) * u; if (lo > -74.001 && lo < -73.9987) m += K.dist(p, q) / 10; } }); return m; }; a.ok(lean(h2) < lean(f) * .3, `${lean(f)} ${lean(h2)}`);
const fl = T.flats(lay, A); a.ok(fl.length >= 2 && fl.every(q => q.tilt <= 5 && q.wide >= 40 && side(q.lat, q.lon) % 40 === 20 || side(q.lat, q.lon) === 100 || side(q.lat, q.lon) === 140), JSON.stringify(fl[0]));
// how far in half an hour: three km/h over open flat ground, and less where a river stops it
const near = T.land(b, () => 100, [river]), t = T.spread(near, { lat: 41.005, lon: -74 }, 1800), tm = p => t[near.cell(p)]; a.ok(Math.abs(tm({ lat: 41.005, lon: -74.008 }) - K.dist({ lat: 41.005, lon: -74 }, { lat: 41.005, lon: -74.008 }) / (T.pace(0) * .6)) < 40); a.strictEqual(tm({ lat: 41.012, lon: -74 }), Infinity);
// where to leave the car: the near road is behind a wall with no way through, so the far one counts
const W = (id, t, ...g) => ({ id, t, g: g.map(([lat, lon]) => ({ lat, lon })) }), goal = { lat: 41.0005, lon: -74 }, ways = [W(1, { highway: 'residential', name: 'Near' }, [41.001, -74.01], [41.001, -73.99]), W(2, { highway: 'footway', width: '1.2' }, [41.0005, -74], [41, -74], [41, -73.998]), W(3, { highway: 'steps' }, [41, -73.998], [40.9995, -73.998]), W(4, { highway: 'residential', name: 'Gate' }, [40.9995, -73.998], [40.9995, -73.99])];
const l = T.stops(ways, goal); a.strictEqual(l.length, 1, JSON.stringify(l.map(q => q.road))); a.strictEqual(l[0].road, 'Gate'); a.ok(Math.abs(l[0].walk - 279) < 6 && Math.abs(l[0].steps - 56) < 2 && l[0].tight === 1.2, JSON.stringify(l[0]));
