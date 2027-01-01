const a = require('assert'), L = require('../src/land-core.js');
// squares
a.equal(L.cellKey('lots', 41.3126, -74.0063), '2065/-3701'); a.deepEqual(L.cellBox('lots', '2065/-3701'), [41.3, -74.02, 41.32, -74]);
a.deepEqual(L.cellBox('land', L.cellKey('land', 41.3126, -74.0063)), [41.2, -74.2, 41.4, -74]);
a.equal(L.cellsIn('land', [41.1, -74.1, 41.3, -73.9]).length, 4); a.equal(L.cellsIn('land', [41.2, -74.2, 41.4, -74]).length, 1, 'a square is only itself');
// states
a.deepEqual(L.statesAt([41.3, -74.02, 41.32, -74]).map(s => s.id), ['NY', 'NJ']); a.equal(L.statesAt([34, -118, 34.1, -117.9]).length, 0);
// nothing about owners is ever asked
for (const s of L.STATES) { const u = new URL(L.lotsUrl(s, [41, -74, 41.02, -73.98])); a.equal(u.searchParams.get('outFields'), 'OBJECTID'); a.equal(u.searchParams.get('geometry'), '-74,41,-73.98,41.02'); a.equal(u.protocol, 'https:'); }
a(!/own/i.test(new URL(L.landUrl([41, -74, 41.2, -73.8])).searchParams.get('outFields')));
// clipping
const b = [41, -74, 41.2, -73.8], sq = (w, s, e, n) => [w, s, e, s, e, n, w, n].map(v => Math.round(v * 1e5));
a.equal(L.clip(sq(-74.5, 40, -74.2, 40.5), b), null); a.deepEqual([...L.clip(sq(-73.9, 41.1, -73.85, 41.15), b)].sort(), sq(-73.9, 41.1, -73.85, 41.15).sort());
{ const c = L.clip(sq(-75, 40, -73.9, 41.1), b), lo = c.filter((_, i) => !(i % 2)), la = c.filter((_, i) => i % 2); a.deepEqual([Math.min(...lo), Math.max(...lo), Math.min(...la), Math.max(...la)], [-7400000, -7390000, 4100000, 4110000]); }
// units: a hole in the land is not the land
const ring = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const park = L.landOf({ properties: { OBJECTID: 1, Unit_Nm: 'Park', Pub_Access: 'OA', Category: 'Fee', MngNm_Desc: 'State Park and Recreation' }, geometry: { type: 'Polygon', coordinates: [ring(-74.1, 40.9, -73.9, 41.1), ring(-73.96, 41.04, -73.94, 41.06)] } }, b);
a(L.within(park, 41.02, -73.98) && !L.within(park, 41.05, -73.95) && !L.within(park, 41.15, -73.95)); a.equal(park.k, 'open');
const base = L.landOf({ properties: { Unit_Nm: 'Base', Pub_Access: 'XA', Category: 'Proclamation' }, geometry: { type: 'MultiPolygon', coordinates: [[ring(-73.98, 41.01, -73.96, 41.03)], [ring(-73.85, 41.1, -73.84, 41.12)]] } }, b);
a.equal(L.at([park, base], 41.02, -73.975)[0].name, 'Base', 'the closed one comes first'); a.equal(L.landOf({ properties: { Pub_Access: 'UK' }, geometry: { type: 'Polygon', coordinates: [ring(-73.9, 41, -73.89, 41.01)] } }, b).k, 'unknown');
// along a way: public, closed, no record, not read
const pts = [0, 1, 2, 3, 4].map(i => ({ lat: 41.02, lon: -73.9 - .02 - i * .02, m: i * 100 }));
{ const w = L.along(pts, (la, lo) => lo < -73.98 ? null : L.at([park, base], la, lo)); a.equal(w.known, 300); a.equal(w.parts.reduce((s, p) => s + p.m, 0), 400); a(w.parts.some(p => p.unread) && w.parts.some(p => p.u?.name === 'Base')); }
// drawing: the edge of a square is no border
class P2 { constructor() { this.c = []; } moveTo(x, y) { this.c.push(['M', x, y]); } lineTo(x, y) { this.c.push(['L', x, y]); } closePath() { this.c.push(['Z']); } }
{ const p = L.paths([park], b, P2); a.equal(p.fill.c.filter(q => q[0] === 'L').length, 6); a.equal(p.line.c.filter(q => q[0] === 'L').length, 2 + 4, 'two true sides of the park and the hole'); }
a(L.more({ properties: { exceededTransferLimit: true } }) && !L.more({ features: [] }));
{ const f = L.fireOf({ properties: { poly_IncidentName: 'Pine', attr_PercentContained: 40 }, geometry: { type: 'Polygon', coordinates: [ring(-73.9, 41.05, -73.88, 41.07)] } }, b); a(f.pc === 40 && L.within(f, 41.06, -73.89)); a(L.fireUrl(b).includes('attr_PercentContained')); }
console.log('all land-core checks passed');
