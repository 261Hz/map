'use strict';
const a = require('node:assert/strict'), K = require('../src/route-core.js'), near = (x, y, e, m) => a.ok(Math.abs(x - y) <= e, `${m || ''} ${x} against ${y}`);
// Tobler's own figures: 6 km/h at 5% down, 5.04 on the flat, three fifths of it off the path
near(K.walk(-.05, true), 6, 1e-9); near(K.walk(0, true), 5.0367, 1e-3); near(K.walk(0, false), 5.0367 * .6, 1e-3);
const o = { lat: 41.3, lon: -74 }, KY = 6371008.8 * Math.PI / 180, KX = KY * Math.cos(41.3 * Math.PI / 180), p = (x, y) => ({ lat: 41.3 + y / KY, lon: -74 + x / KX }), xy = (la, lo) => [(lo + 74) * KX, (la - 41.3) * KY];
// a plane that rises 1 in 5 to the east: 1 km east climbs 200 m at 11.31 degrees; due north the line is flat, the ground is not
{ const h = (la, lo) => 100 + xy(la, lo)[0] / 5, r = K.measure([p(0, 0), { ...p(1000, 0), path: true }], h); near(r.m, 1000, .5); near(r.up, 200, 3.1); a.equal(r.down, 0); near(r.steep.deg, 11.31, .02); near(r.side.deg, 11.31, .02); near(r.sec, 1000 / (6 * Math.exp(-3.5 * .25) / 3.6), 3);
  const b = K.measure([p(1000, 0), { ...p(0, 0), path: true }], h); near(b.down, 200, 3.1); a.ok(b.sec < r.sec, 'down is quicker than up'); near(K.at(r, r.sec / 2).m, 500, 1);
  const n = K.measure([p(0, 0), p(0, 900)], h); near(n.up, 0, 1e-6); near(n.side.deg, 11.31, .02); near(n.steep.deg, 0, .01); near(n.sec, 900 / (5.0367 * .6 / 3.6), 2); }
// noise of a meter is no climb; a hole in the heights is told, never filled
{ const r = K.measure([p(0, 0), p(3000, 0)], (la, lo) => 50 + Math.sin(xy(la, lo)[0])); a.equal(r.up, 0); const g = K.measure([p(0, 0), p(1000, 0)], (la, lo) => (xy(la, lo)[0] > 500 ? NaN : 10)); near(g.gap, 500, 35); }
const way = (id, tags, ...q) => ({ type: 'way', id, tags, nodes: q.map(z => z[2] ?? `${id}:${z[0]},${z[1]}`), geometry: q.map(z => p(z[0], z[1])) });
// water: a stream at 300 m with a bridge beside, a pond from 500 to 700 with its own stream inside it (told once), a cliff at 900, a stream in a pipe left out
{ const W = K.lines([way(1, { waterway: 'stream', name: 'Brook' }, [300, -100], [300, 100]), way(2, { natural: 'water' }, [500, -50], [700, -50], [700, 50], [500, 50], [500, -50]), way(3, { waterway: 'river', name: 'Long' }, [600, -200], [600, 200]), way(4, { natural: 'cliff' }, [900, -9], [900, 9]), way(5, { waterway: 'stream', tunnel: 'culvert' }, [100, -9], [100, 9]), way(6, { highway: 'path', bridge: 'yes' }, [290, 5], [310, 5])]);
  const m = K.meets([p(0, 0), p(1000, 0)], W); a.deepEqual(m.map(q => [q.kind, q.name, Math.round(q.m), Math.round(q.len), q.over]), [['stream', 'Brook', 300, 0, 'bridge'], ['water', 'Long', 500, 200, ''], ['cliff', '', 900, 0, '']]);
  const i = K.meets([p(600, 0), p(1000, 0)], W); a.deepEqual([i[0].kind, i[0].m, Math.round(i[0].len)], ['water', 0, 100], 'setting out from inside the water'); a.equal(K.meets([p(0, 80), p(200, 80)], W).length, 0); }
// the net: round by the trail and not over the private road; the turn and the names are told
{ const W = K.lines([way(1, { highway: 'residential', name: 'Mill Road' }, [0, 0, 1], [400, 0, 2]), way(2, { highway: 'path', name: 'Ridge Trail' }, [400, 0, 2], [400, 300, 3], [800, 300, 4]), way(3, { highway: 'service', access: 'private' }, [400, 0, 2], [800, 300, 4]), way(4, { highway: 'motorway' }, [0, 0, 1], [800, 300, 4]), way(5, { highway: 'path' }, [5000, 0, 8], [5100, 0, 9])]), G = K.net(W);
  const r = K.route(G, p(100, 10), p(700, 295)); near(r.m, 300 + 300 + 300, 1); a.deepEqual(r.steps.map(s => [s.name, Math.round(s.m), s.turn == null ? null : Math.round(s.turn)]), [['Mill Road', 300, null], ['Ridge Trail', 600, -90]]); near(r.off[0], 10, .1);
  near(K.route(G, p(100, 0), p(300, 0)).m, 200, .5, 'both on one piece'); a.equal(K.route(G, p(100, 0), p(5050, 0)), null, 'not joined'); a.equal(K.route(G, p(100, 500), p(700, 300)), null, 'too far from any trail'); near(K.route(G, p(700, 300), p(100, 0)).m, 900, 1, 'and back'); }
// a bigger net against plain search over every way
{ let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, el = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const n = i * 12 + j; if (i < 11 && rnd() < .8) el.push(way(el.length, { highway: 'path' }, [i * 100, j * 100, n], [i * 100 + 100, j * 100, n + 12])); if (j < 11 && rnd() < .8) el.push(way(el.length, { highway: 'path' }, [i * 100, j * 100, n], [i * 100, j * 100 + 100, n + 1])); }
  const G = K.net(K.lines(el)), src = G.N.get(0), d = new Map([[src, 0]]); for (let k = 0; k < 200; k++) for (const [n, v] of [...d]) for (const e of n.e) if (v + e.d < (d.get(e.to) ?? 1e9) - 1e-9) d.set(e.to, v + e.d); let n = 0; for (const [q, v] of d) if (q !== src) { near(K.route(G, src, q, 1).m, v, .01); n++; } a.ok(n > 100); }
// what a server is told: a box rounded outward, and nothing finer
{ const b = K.box([p(0, 0), p(1234, 987)], 500); a.ok(b.every(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)); a.ok(K.holds(b, [41.2955, -74.006, 41.313, -74.18]) || b[0] <= 41.2955); a.ok(K.boxKm2(b) > 1 && K.boxKm2(b) < 40); a.ok(K.query(b).includes(`(${b.join(',')})`)); }
{ const g = require('../src/gpx-core.js'), x = K.gpx([p(0, 0), p(10, 0)], 'A & B', () => 5); a.ok(x.includes('A &amp; B') && x.includes('<ele>5.0</ele>')); }
console.log('all route-core checks passed');

{ // the last place to turn back from: on flat ground half the time is out, half is home
  const R = require('../src/route-core.js'), a = require('assert'), l = [{ lat: 41, lon: -74, path: true }, { lat: 41.02, lon: -74, path: true }], f = () => 100;
  const o = R.measure(l, f), b = R.measure([...l].reverse(), f);
  const h = R.turnBack(o, b, o.sec); a(h && !h.all && Math.abs(h.m - o.m / 2) < 70, 'half way');
  a(R.turnBack(o, b, o.sec * 2 + 60).all, 'the whole way'); a(h.home <= o.sec, 'never late');
  console.log('turn back: ok');
}

{ // danger: from the middle of a zone, in and out of it, and one whose border is far away
  const R = require('../src/route-core.js'), a = require('assert'), sq = (s, w, n, e) => [[s, w], [s, e], [n, e], [n, w], [s, w]].map(p => ({ lat: p[0], lon: p[1] }));
  const w = [{ id: 'w1', t: { landuse: 'military', military: 'training_area', ref: '520' }, g: sq(30.601, 34.69, 30.605, 34.71) }, { id: 'w2', t: { military: 'range', name: 'big' }, g: sq(30, 34, 31, 35) }, { id: 'w3', t: { hazard: 'minefield' }, g: sq(30.7, 34.69, 30.8, 34.71) }];
  const m = R.meets([{ lat: 30.6, lon: 34.7 }, { lat: 30.61, lon: 34.7 }], w); a.equal(m.length, 2);
  const z = m.find(q => q.ref === '520'); a(z.what === 'fire' && Math.abs(z.m - 111) < 3 && Math.abs(z.len - 445) < 5); a(m.find(q => q.name === 'big').len > 1100, 'a zone with no border near is still found');
  a.equal(R.danger({ landuse: 'military' }), 'mil'); a.equal(R.danger({ military: 'bunker' }), ''); a.equal(R.danger({ highway: 'path' }), '');
  const q = R.queryDanger([30.6, 34.7, 30.7, 34.8]); a(q.includes('is_in(30.650,34.750)->.a;') && q.includes('way(pivot.a)["military"];'));
  console.log('danger: ok');
}

{ const R = require('../src/route-core.js'), a = require('assert'), l = R.help([{ type: 'way', tags: { amenity: 'hospital', name: 'A', emergency: 'yes' }, center: { lat: 1, lon: 2 } }, { type: 'node', lat: 3, lon: 4, tags: { emergency: 'defibrillator', 'defibrillator:location': 'lobby', access: 'private' } }, { type: 'node', lat: 3, lon: 4, tags: { amenity: 'cafe' } }]); a.equal(l.length, 2); a.deepEqual([l[0].k, l[0].er, l[0].lat, l[1].k, l[1].priv, l[1].note], ['hosp', 'yes', 1, 'aed', true, 'lobby']); a(R.queryHelp([1, 2, 3, 4]).endsWith('out tags center;')); console.log('help: ok'); }
