/* A route by one's own rules: places with their outlines, how near it passes, what it keeps out of, the order, and joining a kept route on the way. On a made-up town: streets every 100 m. */
const a = require('node:assert'), T = require('../src/tour-core.js'), K = require('../src/route-core.js'), D = require('../src/drive-core.js'), W = require('../src/ways-core.js');
const O = { lat: 41, lon: -74 }, P = K.plane(O), p = (x, y) => { const q = P.from([x, y]); return { lat: +q.lat.toFixed(7), lon: +q.lon.toFixed(7) }; }, near = (x, y, e = 2) => a.ok(Math.abs(x - y) <= e, `${x} is not ${y}`);
// 11 streets east (S0 to S10) and 11 north (A0 to A10)
const ways = []; for (let i = 0; i <= 10; i++) { ways.push({ id: `s${i}`, t: { highway: 'residential', name: `S${i}` }, n: [...Array(11)].map((_, j) => j * 100 + i), g: [...Array(11)].map((_, j) => p(j * 100, i * 100)) }); ways.push({ id: `a${i}`, t: { highway: 'residential', name: `A${i}` }, n: [...Array(11)].map((_, j) => i * 100 + j), g: [...Array(11)].map((_, j) => p(i * 100, j * 100)) }); }
const G = K.net(ways), nodes = [...G.N.values()], line = (...l) => l.map(q => p(...q));
// Questions
assertHas(T.ask({ word: 'St. Mary "x"' }, [1, 2, 3, 4]), '"name"~"St\\\\. Mary \\"x\\"",i'); assertHas(T.ask({ tags: ['leisure=golf_course'] }, [1, 2, 3, 4]), 'nwr["leisure"="golf_course"](1.0000,2.0000,3.0000,4.0000);'); assertHas(T.ask({ tags: ['leisure=golf_course'] }, [1, 2, 3, 4]), 'out geom');
function assertHas(s, x) { a.ok(s.includes(x), `${s} has no ${x}`); }
// A course 200 by 200 m between the streets, a house, and a wood of two pieces
const golf = { type: 'way', id: 1, tags: { leisure: 'golf_course', name: 'Hill Golf' }, geometry: line([420, 420], [620, 420], [620, 620], [420, 620], [420, 420]) }, L = T.places([golf, golf, { type: 'node', id: 2, tags: { leisure: 'golf_course' }, ...p(50, 50) }, { type: 'way', id: 3, tags: { shop: 'x' }, geometry: line([0, 0], [1, 1]) }], { tags: ['leisure=golf_course'] });
a.equal(L.length, 2); a.equal(L[0].name, 'Hill Golf'); a.ok(L[0].ring && !L[1].ring); near(T.gapAt(p(500, 500), L[0]), 0, 0); near(T.gapAt(p(500, 400), L[0]), 20); near(T.gapAt(p(0, 50), L[1]), 50);
a.equal(T.places([{ type: 'relation', id: 9, tags: { name: 'Two' }, members: [{ type: 'way', role: 'outer', geometry: line([0, 0], [10, 0]) }, { type: 'way', role: 'inner', geometry: line([2, 2], [3, 3]) }] }], { word: 'tw' })[0].shape.length, 1);
// A long straight piece that runs by a single point is measured along the piece and not only at its ends
{ const g = T.gap(line([0, 0], [1000, 0]), L[1]); near(g.d, 50); near(g.at, 50); } { const g = T.gap(line([0, 400], [1000, 400]), L[0]); near(g.d, 20); }
// The point on a road within 30 m of the course by which the way grows least
{ const s = T.spot(nodes, L[0], 30, p(0, 0), p(1000, 0)), q = P.to(s); near(q[1], 400); a.ok(q[0] >= 400 && q[0] <= 600); a.ok(s.d <= 30); a.equal(T.spot(nodes.filter(n => T.gapAt(n, L[0]) > 0), L[0], 5, p(0, 0), p(1000, 0)), null, 'no road comes so near');
  const long = T.stops([[p(0, 0), p(1000, 0)]], 40); a.ok(long.length >= 25 && T.spot(long, L[1], 60, p(0, 0), p(1000, 0)).d <= 60, 'a long road with no corner has places to pass at too'); }
// An area to avoid: on foot and by car the way goes round it, and a line through it is told
const block = { name: 'Block', polys: [[[350, -50], [450, -50], [450, 250], [350, 250]].map(q => { const z = p(...q); return [z.lat, z.lon]; })] };
{ const f = T.shut([block]); a.ok(f(p(300, 0), p(400, 0)) && f(p(300, 100), p(500, 100)) && !f(p(300, 0), p(300, 100))); a.equal(T.shut([]), null); a.deepEqual(T.broken(line([0, 0], [1000, 0]), [block]), ['Block']);
  const r = K.route(K.net(ways, f), p(0, 0), p(1000, 0)); near(r.m, 1600); a.deepEqual(T.broken(r.line, [block]), []); near(K.route(G, p(0, 0), p(1000, 0)).m, 1000);
  const R = { ways: ways.map((w, i) => ({ id: i, t: w.t, n: w.n, g: w.g.flatMap(q => [Math.round(q.lat * 1e6), Math.round(q.lon * 1e6)]) })), no: [], only: [], sig: [], bar: [] }; near(D.route(D.net(R), p(0, 0), p(1000, 0)).m, 1000, 5); near(D.route(D.net(R, f), p(0, 0), p(1000, 0)).m, 1600, 5); }
// A street to avoid: not along it, but across it
{ const s = T.street(ways, p(250, 8)); a.equal(s.name, 'S0'); a.equal(s.polys.length, 10, 'one for each block'); const N = K.net(ways, T.shut([s])); near(K.route(N, p(0, 0), p(1000, 0)).m, 1200); const s5 = T.street(ways, p(250, 503)), M = K.net(ways, T.shut([s5])); near(K.route(M, p(300, 0), p(300, 1000)).m, 1000); a.equal(T.street(ways, p(250, 50)), null, 'no road within 40 m'); }
// The order: three places given in a bad one
{ const l = [[0, 0], [900, 0], [300, 0], [600, 0], [1000, 0]].map(q => p(...q)), c = l.map(x => l.map(y => K.dist(x, y))); a.deepEqual(T.order(c), [2, 3, 1]); a.deepEqual(T.order([[0, 1], [1, 0]]), []); const bad = c.map(r => r.slice()); bad.forEach(r => { r[2] = Infinity; }); a.equal(T.order(bad), null); }
// A kept route, joined in the middle of its first piece and from 200 m beside it
{
  const leg = (from, to, name) => { const r = K.route(G, p(...from), p(...to)); return { ...p(...to), via: r.line.map(q => [q.lat, q.lon, 0, 0]), steps: r.steps, m: r.m }; }, kept = [p(0, 0), { ...leg([0, 0], [1000, 0]), pass: { name: 'Mill' } }, leg([1000, 0], [1000, 1000])];
  const j = T.join(kept, p(350, 5)); near(j.off, 5); near(j.left, 1650); a.equal(j.pts.length, 3); near(P.to(j.pts[0])[0], 350); near(j.pts[1].m, 650); a.equal(j.pts[1].pass.name, 'Mill'); near(j.pts[1].steps.reduce((s, q) => s + q.m, 0), 650); a.equal(j.pts[1].steps[0].turn, null); near(T.strung(j.pts).m, 1650);
  const k = T.join(kept, p(350, -200)); near(k.off, 200); a.equal(k.pts.length, 4); a.ok(k.pts[1].via === undefined && k.pts[1].auto); near(P.to(k.pts[0])[1], -200); const z = T.join(kept, p(1000, 600)); a.equal(z.pts.length, 2); near(z.left, 400);
  // After a missed turn, the place that was passed is not gone back to
  a.deepEqual(T.ahead(kept, 200).map(q => q.pass?.name), ['Mill', undefined]); a.equal(T.ahead(kept, 1100).length, 1);
}
// The questions to Valhalla hold what is avoided
{ const q = JSON.parse(decodeURIComponent(W.askValhalla([p(0, 0), p(1000, 0)], 'walk', W.KINDS.walk[0], 0, [block]).split('json=')[1])); a.equal(q.exclude_polygons.length, 1); a.deepEqual(q.exclude_polygons[0][0], [block.polys[0][0][1], block.polys[0][0][0]]); }
console.log('tour: ok');
