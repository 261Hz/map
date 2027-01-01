'use strict';
const a = require('node:assert/strict'), F = require('../src/field-core.js'), K = require('../src/route-core.js');
const o = { lat: 41.3, lon: -74 }, ky = 111195.08, kx = ky * Math.cos(o.lat * Math.PI / 180), p = (x, y) => ({ lat: o.lat + y / ky, lon: o.lon + x / kx });
const near = (x, y, d, m) => a.ok(Math.abs(x - y) <= d, `${m || ''} ${x} is not ${y}`), flat = () => 100, xy = q => [(q.lon - o.lon) * kx, (q.lat - o.lat) * ky];
const way = (id, t, ...g) => ({ id: `w${id}`, t, g: g.map(q => p(q[0], q[1])), n: g.map((q, i) => q[2] ?? `${id}-${i}`) });
const cost = (l, h) => K.measure(l, h, { step: 30 }).sec;
{ // flat and empty: straight, at three fifths of Tobler's speed
  const r = F.route(p(0, 0), p(2000, 700), flat, [], []); a.equal(r.line.length, 2); near(r.m, 2119, 3); near(r.sec, 2119 / (6 * Math.exp(-.175) * .6 / 3.6), 5); a.equal(Math.round(r.free), Math.round(r.m)); }
{ // a lake is walked round, a cliff too; neither is touched
  const lake = way(1, { natural: 'water' }, [800, -500], [1200, -500], [1200, 600], [800, 600], [800, -500]), W = [lake], r = F.route(p(0, 0), p(2000, 0), flat, W, F.walls(W));
  a.ok(r.m > 2200 && r.m < 2460, `round the lake ${r.m}`); a.equal(K.meets(r.line, W).length, 0); a.ok(r.line.some(q => xy(q)[1] < -490), 'the shorter side');
  const c = [way(2, { natural: 'cliff' }, [1000, -300], [1000, 900])], s = F.route(p(0, 0), p(2000, 0), flat, c, F.walls(c)); a.equal(K.meets(s.line, c).length, 0); near(s.m, 2 * Math.hypot(1000, 300), 40); }
{ // over a river only where the trail has a bridge
  const W = [way(1, { waterway: 'river' }, [1000, -3000], [1000, 3000]), way(2, { highway: 'path', bridge: 'yes' }, [960, 500], [1040, 500])], r = F.route(p(0, 0), p(2000, 0), flat, W, F.walls(W));
  a.ok(!r.fail && r.line.some(q => q.path)); const m = K.meets(r.line, W); a.equal(m.length, 1); a.equal(m[0].over, 'bridge'); a.equal(F.route(p(0, 0), p(2000, 0), flat, W.slice(0, 1), F.walls(W)).fail, 'none', 'no bridge, no way');
  const s = [way(3, { waterway: 'stream' }, [1000, -3000], [1000, 3000])]; a.ok(!F.route(p(0, 0), p(2000, 0), flat, s, F.walls(s)).fail, 'a stream is no wall; the way tells of it'); }
{ // a trail is joined where it helps, though nearer trails lead nowhere
  const W = [way(1, { highway: 'path' }, [100, 60], [100, 400]), way(2, { highway: 'path', name: 'Long' }, [300, -200], [2700, -200])], r = F.route(p(0, 0), p(3000, 0), flat, W, []);
  a.ok(r.m - r.free > 1900, 'most of it on the trail'); a.ok(r.sec < F.route(p(0, 0), p(3000, 0), flat, [], []).sec); }
{ // the box that was read is not left, and the directions add up
  const lake = [way(1, { natural: 'water' }, [800, -500], [1200, -500], [1200, 600], [800, 600], [800, -500])], c = p(-300, -450), d = p(2300, 700), r = F.route(p(0, 0), p(2000, 0), flat, lake, F.walls(lake), { box: [c.lat, c.lon, d.lat, d.lon] }); a.ok(!r.fail && r.line.every(q => xy(q)[1] > -451) && r.line.some(q => xy(q)[1] > 590), 'the other side');
  const W = [way(2, { highway: 'path', name: 'Long' }, [300, -200], [2700, -200])], q = F.route(p(0, 0), p(3000, 0), flat, W, []), s = F.steps(q.line); near(s.reduce((x, y) => x + y.m, 0), q.m, 5); a.equal(s[0].kind, 'open'); a.ok(s.some(x => x.name === 'Long')); a.equal(s[0].turn, null); a.ok(s.slice(1).every(x => Number.isFinite(x.turn))); }
{ // danger and closed land: gone round, also by trail; and an end that lies in one is said
  const z = [{ id: 'z', t: { military: 'training_area' }, g: way(0, {}, [900, -400], [1100, -400], [1100, 400], [900, 400], [900, -400]).g }], W = [way(1, { highway: 'path' }, [0, 0], [2000, 0])], r = F.route(p(0, 0), p(2000, 0), flat, W, F.walls(W, z)); a.equal(K.meets(r.line, z).length, 0); a.ok(r.m > 2050);
  a.equal(F.route(p(0, 0), p(1000, 0), flat, W, F.walls(W, z)).to, 'danger'); { const l = [way(9, { natural: 'water' }, [900, -400], [1100, -400], [1100, 400], [900, 400], [900, -400])]; a.deepEqual(F.route(p(0, 0), p(1000, 0), flat, l, F.walls(l)), { fail: 'in', k: 'water' }); } a.equal(F.route(p(1000, 0), p(2000, 0), flat, W, F.walls(W, z)).from, 'danger', 'out of it one may walk');
  const u = [{ k: 'closed', r: [Int32Array.from([[900, -400], [1100, -400], [1100, 400], [900, 400]].flatMap(q => { const g = p(...q); return [Math.round(g.lon * 1e5), Math.round(g.lat * 1e5)]; }))] }, { k: 'open', r: [Int32Array.from([0, 0, 1, 1, 2, 2])] }]; a.equal(F.walls([], [], u).length, 1); a.ok(F.route(p(0, 0), p(2000, 0), flat, [], F.walls([], [], u)).m > 2050); a.ok(F.route(p(0, 0), p(2000, 0), flat, W, F.walls(W, [], u)).m < 2010, 'a public trail through it stands'); a.ok(F.route(p(0, 0), p(2000, 0), flat, W, F.walls(W, [], [], u.slice(0, 1))).m > 2050, 'but not a trail through a fire'); }
{ // a hill: never slower than straight over it, and ground over 45 degrees is not walked
  const h = (la, lo) => { const [x, y] = xy({ lat: la, lon: lo }); return 100 + 300 * Math.exp(-((x - 1000) ** 2 + y ** 2) / (2 * 300 ** 2)); }, r = F.route(p(0, 0), p(2000, 0), h, [], []), s = cost([p(0, 0), p(2000, 0)], h); a.ok(cost(r.line, h) < s * .9, 'round the hill'); near(cost(r.line, h), r.sec, r.sec * .05, 'the two reckonings agree');
  const wall = (la, lo) => { const [x, y] = xy({ lat: la, lon: lo }); return y > 400 ? 100 : x < 950 ? 100 : x > 1050 ? 400 : 100 + (x - 950) * 3; }; const q = F.route(p(0, 0), p(2000, 0), wall, [], []); a.ok(q.fail || q.line.some(z => xy(z)[1] > 380) , 'not straight up'); }
{ a.equal(F.route(p(0, 0), p(30000, 0), flat, [], []).fail, 'far'); a.equal(F.route(p(0, 0), p(2000, 0), () => NaN, [], []).fail, 'heights'); const g = F.ground(p(0, 0), p(2000, 700)); a.ok(g.some(q => xy(q)[0] <= -600) && g.some(q => xy(q)[0] >= 2600)); }
{ // speed: trails everywhere and a wall of points
  const W = []; let n = 0; for (let i = 0; i < 40; i++) { W.push(way(++n, { highway: 'path' }, ...Array.from({ length: 60 }, (_, k) => [k * 150, i * 200 + 40 * Math.sin(k)]))); W.push(way(++n, { natural: 'water' }, ...Array.from({ length: 40 }, (_, k) => [i * 200 + 60 + 40 * Math.cos(k / 6.2), i * 190 + 100 + 40 * Math.sin(k / 6.2)]))); }
  const t = Date.now(), r = F.route(p(0, 0), p(8000, 7000), (la, lo) => 200 + 100 * Math.sin(la * 900) * Math.cos(lo * 700), W, F.walls(W)); a.ok(!r.fail); for (let i = 1; i < r.line.length; i++) if (!r.line[i].path) a.equal(K.meets(r.line.slice(i - 1, i + 1), W).length, 0, 'water only by trail'); console.log(`  a big search: ${Date.now() - t} ms`); }
{ // one's place from two and three landmarks
  const me = p(300, -200), ms = [p(2000, 1500), p(-1500, 1800), p(400, 3000)].map(q => ({ ...q, brg: K.bearing(me, q) })), r = F.resect(ms.slice(0, 2)); a.ok(K.dist(r, me) < 2, `off by ${K.dist(r, me)}`); a.ok(r.cut > 80 && r.per > 30 && r.per < 90); a.equal(r.miss, null);
  const s = F.resect(ms); a.ok(K.dist(s, me) < 2 && s.miss < .1); a.ok(F.resect(ms.map((m, i) => ({ ...m, brg: m.brg + [2, -2, 2][i] }))).miss > .5); a.equal(F.resect([ms[0], { ...ms[0], brg: ms[0].brg + 2 }]), null, 'too alike'); a.equal(F.resect(ms.slice(0, 2).map(m => ({ ...m, brg: m.brg + 180 }))), null, 'behind one'); }
{ // what the ground hides
  a.ok(F.sight(p(0, 0), p(2000, 0), flat).seen); const hill = (la, lo) => { const [x] = xy({ lat: la, lon: lo }); return Math.abs(x - 1000) < 40 ? 120 : 100; }, s = F.sight(p(0, 0), p(2000, 0), hill); a.ok(!s.seen && Math.abs(s.at.m - 1000) < 60); near(s.need, 2 * 20 - 1.7, 2); a.ok(F.sight(p(0, 0), p(2000, 0), hill, { top: s.need + .5 }).seen);
  a.ok(!F.sight(p(0, 0), p(20000, 0), () => 0).seen, 'the curve of the earth'); a.equal(F.sight(p(0, 0), p(2000, 0), () => NaN), null); }
{ // a helicopter that circles, and one that passes
  const c = n => Array.from({ length: n }, (_, i) => { const w = i * 40 * Math.PI / 180; return { t: i * 12000, ...p(600 * Math.sin(w), 600 * Math.cos(w)), dir: (i * 40 + 90) % 360 }; }), r = F.circles(c(20)); a.ok(r && r.r < 700 && r.turns >= 1.5 && K.dist(r, o) < 200); a.equal(F.circles(c(10)), null); a.equal(F.circles(Array.from({ length: 30 }, (_, i) => ({ t: i * 12000, ...p(i * 700, 0), dir: 90 + (i % 2) * 8 }))), null); }
console.log('all field-core checks passed');
