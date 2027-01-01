// The traffic laid on the net of roads, and what the search makes of it
const a = require('assert'), D = require('../src/drive-core.js'), T = require('../src/travel-core.js'), L = require('../src/tiles-core.js');
const K = 111195, P = (x, y) => ({ lat: 40 + y / K, lon: -74 + x / (K * Math.cos(40 * Math.PI / 180)) });
// two highways side by side, 2 km apart, joined at both ends; km by km
let id = 0; const node = new Map(), nid = p => { const k = p.lat.toFixed(6) + p.lon.toFixed(6); if (!node.has(k)) node.set(k, ++id); return node.get(k); };
const way = (i, tags, pts) => ({ type: 'way', id: i, tags: { highway: 'primary', maxspeed: '80', ...tags }, nodes: pts.map(nid), geometry: pts });
const row = (y, x0 = 0, x1 = 10) => Array.from({ length: x1 - x0 + 1 }, (_, i) => P((x0 + i) * 1000, y));
const els = [way(1, { name: 'A' }, row(0)), way(2, { name: 'B' }, row(2000)), way(3, { name: 'W' }, [P(1000, 0), P(1000, 2000)]), way(4, { name: 'E' }, [P(9000, 0), P(9000, 2000)])];
const net = () => D.net(D.read(els)), from = P(10, 0), to = P(9990, 0), names = r => [...new Set(r.line.slice(1).map(q => q.w.t.name))].join('');
const line = (y, x0, x1, v, x = {}) => ({ pts: row(y, x0, x1), v, level: v / 22, shut: false, both: false, big: false, ...x });
{ const r = D.route(net(), from, to); a.equal(names(r), 'A'); a.equal(r.traf, undefined); }
// a jam on A for 5 km at 2 m/s: B is taken. The same jam in the other direction changes nothing
{ const G = net(); G.live = D.live(G, [line(0, 3, 8, 2)]); const r = D.route(G, from, to); a.equal(names(r), 'AWBE'); a.equal(r.traf.slow.length, 0);
  G.live = D.live(G, [{ ...line(0, 3, 8, 2), pts: row(0, 3, 8).reverse() }]); a.equal(names(D.route(G, from, to)), 'A'); a.equal(names(D.route(G, to, from)), 'AEBW');
  G.live = D.live(G, [{ ...line(0, 3, 8, 2), pts: row(0, 3, 8).reverse(), both: true }]); a.equal(names(D.route(G, from, to)), 'AWBE', 'a one-way road holds whichever way it is drawn'); }
// the way one is on, timed again: where the jam is, how long, what it costs
{ const G = net(), was = D.route(G, from, to), pts = was.line.map(q => ({ lat: q.lat, lon: q.lon, s: q.s })); G.live = D.live(G, [line(0, 3, 8, 2)]); const q = D.again(G, pts);
  a.equal(q.slow.length, 1); a(Math.abs(q.slow[0].m - 2990) < 20 && Math.abs(q.slow[0].len - 5000) < 20); a(Math.abs(q.lost - (2500 - 5000 / 22)) < 5, 'against the same road clear'); a(Math.abs(q.seen - .5) < .01); a.equal(q.s.length, pts.length); a(Math.abs(q.s.reduce((x, y) => x + y, 0) - q.sec) < 1e-6 && q.sec > was.sec + 2000);
  G.live = D.live(G, [line(0, 3, 4, 0, { shut: true, level: null })]); const c = D.again(G, pts); a.equal(c.sec, null); a(c.slow[0].shut); a(c.s.every(isFinite)); a.equal(names(D.route(G, from, to)), 'AWBE', 'round a closed road');
  G.live = D.live(G, [line(0, 0, 1, 0, { shut: true, level: null })]); a(D.route(G, from, to), 'out of a closed road one still gets'); }
// a motorway is not the street beside it; a red light is not counted twice
{ const G = net(); G.live = D.live(G, [line(0, 3, 8, 2, { big: true })]); a.equal(G.live.size, 0); a.equal(D.live(G, [{ ...line(0, 3, 8, 2), pts: row(60, 3, 8) }]).size, 0, 'a road 60 m off is another road');
  const S = D.net(D.read([...els, { type: 'node', id: nid(P(5000, 0)), tags: { highway: 'traffic_signals' } }])), n = D.route(S, from, to).sec - D.route(G, from, to).sec; a.equal(Math.round(n), 10); S.live = D.live(S, [line(0, 4, 5, 20)]); G.live = D.live(G, [line(0, 4, 5, 20)]); a(Math.abs(D.route(S, from, to).sec - D.route(G, from, to).sec) < 1e-6); }
// driving east on it, the search does not begin by turning round
{ const G = net(), p = P(5500, 0); a.equal(D.route(G, p, P(1200, 1900), 400, null, 90).line[1].lon > p.lon, true); a.equal(D.route(G, p, P(1200, 0)).line[1].lon < p.lon, true); a(D.routes(G, p, to, undefined, 90).length >= 1); }
// a square as TomTom packs it, read back
const vi = n => { const o = []; do { o.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }, ld = (f, b) => [...vi(f * 8 + 2), ...vi(b.length), ...b], str = s => [...Buffer.from(s)], zz = v => (v < 0 ? -2 * v - 1 : 2 * v);
const tile = feats => { const keys = [], vals = [], fs = feats.map(([pts, props]) => { const tags = []; for (const [k, v] of Object.entries(props)) { if (!keys.includes(k)) keys.push(k); vals.push(v); tags.push(keys.indexOf(k), vals.length - 1); } let x = 0, y = 0; const g = []; pts.forEach(([X, Y], i) => { if (i === 0) g.push(9); if (i === 1) g.push((pts.length - 1) * 8 + 2); g.push(zz(X - x), zz(Y - y)); x = X; y = Y; }); return ld(2, [...ld(2, tags.flatMap(vi)), 24, 2, ...ld(4, g.flatMap(vi))]); });
  const val = v => typeof v === 'string' ? ld(1, str(v)) : typeof v === 'boolean' ? [56, +v] : [25, ...new Uint8Array(new Float64Array([v]).buffer)]; return new Uint8Array(ld(3, [120, 2, ...ld(1, str('Traffic flow')), ...fs.flat(), ...keys.flatMap(k => ld(3, str(k))), ...vals.flatMap(v => ld(4, val(v))), 40, ...vi(4096)])); };
{ const sq = T.flowSquares([[P(0, 0), P(9000, 0)]]); a.equal(sq.z, 13); a(sq.l.length >= 2 && sq.l.length <= 4); a(T.flowSquares([[P(0, 0), P(300000, 0)]]).l.length <= 24);
  const [x, y] = sq.l[0], A = [[0, 100], [4095, 100]], B = [[4095, 140], [0, 140]], C = [[10, 10], [20, 20]], rd = (abs, rel) => T.flowLines(L.layer(tile(abs), 'Traffic flow'), rel && L.layer(tile(rel), 'Traffic flow'), 13, x, y);
  const l = rd([[A, { traffic_level: 18, road_type: 'Motorway', traffic_road_coverage: 'full' }], [B, { traffic_level: 90, road_type: 'Major road', traffic_road_coverage: 'one_side' }], [C, { road_closure: true, road_type: 'Local road' }]], [[A, { traffic_level: .2 }], [B, { traffic_level: 1 }]]);
  a.equal(l.length, 3); a(l[0].v === 5 && l[0].level === .2 && l[0].both && l[0].big === true); a(l[1].v === 25 && l[1].level === 1 && !l[1].both && l[1].big === false && l[1].pts[0].lon > l[1].pts[1].lon); a(l[2].shut && l[2].level === null);
  a.equal(rd([[A, { traffic_level: 18 }]])[0].level, null, 'without the second square no clear speed is told'); a.deepEqual(T.flowLines(L.layer(new Uint8Array(0), 'Traffic flow'), null, 13, x, y), []); a(l[0].pts[0].lat < 85 && Math.abs(l[0].pts[0].lat - 40) < .1 && Math.abs(l[0].pts[0].lon + 74) < .1); a(!T.flowTile('absolute', 13, 1, 2, 'k&y').includes('k&y')); }
console.log('all drive-traffic checks passed');
