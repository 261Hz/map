/* Ways out, one's place by one bearing or by height, and the helps of land navigation (src/out-core.js). */
const a = require('node:assert'), O = require('../src/out-core.js'), C = require('../src/card-core.js'), K = require('../src/route-core.js');
const o = { lat: 42, lon: -74.5 }, ky = 111194.93, kx = ky * Math.cos(42 * Math.PI / 180), at = (x, y) => ({ lat: 42 + y / ky, lon: -74.5 + x / kx });
let id = 0; const pts = new Map(), way = (t, ...l) => ({ id: `w${++id}`, t, g: l.map(([x, y]) => at(x, y)), n: l.map(q => { const k = q.join(); if (!pts.has(k)) pts.set(k, pts.size + 1); return pts.get(k); }) });
// A trail from 100 m east of here runs north to a road at 2 km; a branch of it reaches another road after 1.5 km. West, 800 m away, a road behind a river without a bridge.
const ways = [
  way({ highway: 'path', name: 'Ridge' }, [100, -500], [100, 0], [100, 500], [100, 2000]), way({ highway: 'path' }, [100, 500], [1100, 500]),
  way({ highway: 'tertiary', name: 'Mill Road' }, [-2000, 2000], [100, 2000], [3000, 2000]), way({ highway: 'residential', name: 'East Street' }, [1100, -3000], [1100, 500], [1100, 1200]),
  way({ highway: 'unclassified', name: 'West Road' }, [-800, -3000], [-800, 1500]), way({ waterway: 'river', name: 'Long River' }, [-400, -3000], [-400, 3000]),
  way({ highway: 'service', access: 'private' }, [150, -200], [300, -200]), way({ highway: 'residential', access: 'private', name: 'Gate' }, [100, 500], [100, 700], [200, 700])];
let l = O.byTrail(ways, o); a.deepStrictEqual(l.map(q => q.name), ['East Street', 'Mill Road']);
a.ok(Math.abs(l[0].m - 1600) < 5 && Math.abs(l[1].m - 2100) < 5, `along the trail: ${l.map(q => q.m)}`); a.ok(Math.abs(l[0].off - 100) < 1);
a.ok(K.dist(l[0].line[0], o) < 1 && K.dist(l[0].line[l[0].line.length - 1], at(1100, 500)) < 1, 'the line goes from here to the road');
a.deepStrictEqual(O.byTrail(ways, at(3000, -2000)), [], 'no trail near: nothing is made up'); a.strictEqual(O.byTrail(ways, at(1110, 0))[0].name, 'East Street');
l = O.byDirection(ways, o); const west = l.find(q => q.dir === 6), east = l.find(q => q.dir === 2); a.ok(Math.abs(west.m - 800) < 2 && west.name === 'West Road'); a.deepStrictEqual(west.stop.map(q => q.kind + q.name), ['streamLong River'], 'the river is told'); a.ok(Math.abs(east.m - 1100) < 2 && !east.stop.length);
a.ok(!l.some(q => q.name === 'Gate'), 'a private road is no way out');
// One landmark and a trail: a tower 1 km west of the trail, seen from it at 45 degrees back
const tower = at(-900, 800), me = at(100, -200), brg = K.bearing(me, tower); l = O.onTrail(tower, brg, ways); const q = l.find(x => K.dist(x, me) < 5); a.ok(q, 'the place is among them'); a.ok(q.err > 100 && q.err < 250, `five degrees at 1.4 km: ${q.err}`);
a.deepStrictEqual(O.onTrail(tower, NaN, ways), []);
// Height: the ground rises a meter in ten to the north
const h = la => (la - 42) * ky / 10 + 300; l = O.atHeight(ways, h, 340, { near: o, want: w => w.t.name === 'Ridge' }); a.strictEqual(l.length, 1); a.ok(K.dist(l[0], at(100, 400)) < 15 && l[0].len > 120 && l[0].len < 180, `a stretch of 160 m: ${l[0].len}`);
a.strictEqual(O.atHeight(ways, () => NaN, 340, { near: o }).length, 0, 'no heights, no place');
// The barometer: 1013.25 hPa at the sea is 898.75 hPa at 1000 m in the standard atmosphere
a.ok(Math.abs(O.risen(898.746, 1013.25) - 1000) < 1); a.ok(Math.abs(O.risen(794.95, 898.746, 1000) - 1000) < 1.5, 'and from there up to 2000'); a.strictEqual(O.risen(0, 1013), null);
// The sun
a.deepStrictEqual(O.againstSun(182, 190, false), { true: 190, off: 8 }); a.strictEqual(O.againstSun(5, 175, true).off, -10); a.strictEqual(O.againstSun(null, 1), null);
// A camp on the trail, reached from the west: turn left or right on the trail is not used (a path is easy to miss), but on a road it is
const camp = at(1100, 0); let r = O.aim(at(100, 0), camp, ways); a.ok(Math.abs(r.off - 87.5) < 1); a.strictEqual(r.line.name, 'East Street'); a.strictEqual(r.right.turn, 'left'); a.ok(Math.abs(r.right.az - 95) < .2 && Math.abs(r.left.az - 85) < .2);
// walked at 95 with five degrees of error either way, one always stands south of the camp, and never farther than it says
for (const e of [-5, 0, 5]) { const g = C.polar(at(100, 0), r.right.az + e, 1000 / Math.cos((5 + e) * Math.PI / 180)); a.ok(g.lat <= camp.lat + 1e-6 && K.dist(g, camp) <= r.right.m + 3, `${e}: ${K.dist(g, camp)}`); }
r = O.aim(at(-300, 600), at(100, 600), ways); a.strictEqual(r.left, null, 'no line, no aiming off'); a.ok(r.catch && r.catch.name === 'East Street' && Math.abs(r.catch.m - 1000) < 3, 'the street beyond is the limit');
