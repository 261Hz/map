/* Before going (src/kit-core.js). */
const a = require('node:assert'), Q = require('../src/kit-core.js'), K = require('../src/route-core.js');
const ky = 111194.93, kx = ky * Math.cos(42 * Math.PI / 180), at = (x, y) => ({ lat: 42 + y / ky, lon: -74.5 + x / kx }), near = (x, y, e, s) => a.ok(Math.abs(x - y) <= e, `${s || ''} ${x} ${y}`);
// a walk of 12 km is one box; a long ride is several, each within the limit, and together they hold all of it
a.strictEqual(Q.boxes([at(0, 0), at(6000, 6000), at(12000, 0)]).length, 1); const ride = [at(0, 0), at(60000, 40000), at(60000, 90000)], bx = Q.boxes(ride);
a.ok(bx.length > 2 && bx.every(b => K.boxKm2(b) <= 390)); const areas = bx.map((b, i) => ({ b, has: { trails: true, heights: i > 0 }, at: 1000 + i })); a.deepStrictEqual(Q.kept(ride, areas, 'trails'), { part: 1, at: 1000 }); a.ok(Q.kept(ride, areas, 'heights').part < .95); a.strictEqual(Q.kept(ride, [], 'help').part, 0); a.deepStrictEqual(Q.boxes([]), []);
// fuel and charging
const f = Q.fuel([{ lat: 42, lon: -74.5, tags: { amenity: 'fuel', brand: 'Oil', opening_hours: '24/7' } }, { center: { lat: 42.01, lon: -74.5 }, tags: { amenity: 'charging_station', 'socket:type2_combo': '4', 'socket:type2_combo:output': '150 kW;50 kW', 'socket:chademo': 'no', access: 'private' } }, { lat: 1, lon: 1, tags: { amenity: 'charging_station', maxpower: '22000' } }, { lat: 1, lon: 1, tags: { amenity: 'bar' } }]);
a.strictEqual(f.length, 3); a.deepStrictEqual([f[0].name, f[0].hours, f[0].kw], ['Oil', '24/7', null]); a.deepStrictEqual([f[1].plugs, f[1].kw, f[1].priv], [['CCS2'], 150, true]); a.strictEqual(f[2].kw, 22);
const road = [at(0, 0), at(50000, 0)], on = Q.along(road, [{ k: 'fuel', ...at(40000, 500) }, { k: 'fuel', ...at(10000, -300) }, { k: 'fuel', ...at(20000, 9000) }]); a.deepStrictEqual(on.map(q => Math.round(q.at / 1000)), [10, 40]); near(Q.gap(50000, on).m, 30000, 400); near(Q.gap(50000, []).m, 50000, 0);
// marks, and paper
a.ok(Q.live({}, 5) && Q.live({ until: 9 }, 5) && !Q.live({ until: 4 }, 5));
const p = Q.paper(25000, [190, 200], 42); a.strictEqual(p.wide, 4750); a.ok(p.w <= 1900 && p.dpi >= 127 && p.zoom === 15, JSON.stringify(p)); near(p.wide / p.w, 156543.03392 * Math.cos(42 * Math.PI / 180) / 2 ** 15, .01); const s = Q.bar(25000, 190); a.deepStrictEqual([s.n, s.m, s.mm], [1000, 1000, 40]); near(Q.bar(50000, 190, true).m, 1609.344, .01);
