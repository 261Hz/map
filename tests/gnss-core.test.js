'use strict';
const assert = require('node:assert/strict'), G = require('../src/gnss-core.js');
const P = { lat: 42.63, lon: -74.18 }, at = (e, n) => ({ lat: P.lat + n / 111047, lon: P.lon + e / (84605) });
let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 - 0.5;
{ const t = G.tracker(); let r; for (let i = 0; i < 30; i++) r = t.add({ ...at(rnd() * 6, rnd() * 6), acc: 5 }); assert.ok(G.metersApart(r, P) < 1.2, 'standing still averages the jitter'); assert.equal(r.acc, 5, 'but claims no better accuracy than the fixes');
  assert.ok(G.metersApart(t.add({ ...at(40, 0), acc: 55 }), P) < 1.5, 'one bad fix changes nothing');
  for (let i = 0; i < 6; i++) r = t.add({ ...at(12, 0), acc: 5 }); assert.ok(G.metersApart(r, at(12, 0)) < 1, 'walking 12 m is followed within a few fixes'); assert.equal(t.add({ lat: NaN, lon: 1, acc: 3 }), null); }
// open sky, with buildings to the east up to 40 degrees and to the west up to 35
const line = az => { const a = ((az % 360) + 360) % 360; return a > 50 && a < 130 ? 40 : a > 230 && a < 310 ? 35 : 0; };
const sky = [[10, 20], [30, 55], [80, 20], [95, 30], [100, 65], [160, 25], [180, 45], [200, 15], [220, 70], [265, 20], [280, 25], [285, 60], [340, 35], [350, 12]];
const hear = (truth, body = () => 0) => { const l = G.listener(); for (let k = 0; k < 10; k++) l.add(sky.map(([az, el], i) => ({ c: 1, id: i + 1, az, el, mhz: 1575, cn0: 45 - G.lowLoss(el) - (el < truth(az) ? 19 : 0) - body(az, el) + rnd() * 3 }))); return l.sats(); };
{ const r = G.check(hear(line), line); assert.ok(r.enough); assert.equal(r.agree, r.of); assert.ok(r.of >= 12); assert.equal(r.missing, null); assert.equal(r.wall, null); }
{ const r = G.check(hear(line), az => az > 50 && az < 130 ? 0 : line(az)); assert.ok(r.missing && Math.abs(r.missing.az - 88) < 6 && r.missing.lo === 20 && r.missing.hi === 30, 'a building the map lacks to the east'); assert.equal(r.wall, null); }
{ const r = G.check(hear(az => az > 200 ? 0 : line(az)), line); assert.ok(r.wall && Math.abs(r.wall.az - 272) < 6, 'open sky to the west where the map has a wall'); assert.equal(r.missing, null); }
{ const r = G.check(hear(() => 0, (az, el) => az === 160 ? 20 : 0), () => 0); assert.equal(r.missing, null, 'one weak satellite is never enough'); }
{ const l = G.listener(); for (let k = 0; k < 9; k++) l.add(sky.map(([az, el], i) => ({ c: 1, id: i, az, el, mhz: 1575, cn0: 18 + rnd() }))); assert.equal(G.check(l.sats(), line).enough, false, 'indoors: nothing concluded'); assert.equal(l.loud().n, sky.length); assert.ok(l.loud().max < 20); }
{ const l = G.listener(); for (let k = 0; k < 9; k++) l.add(sky.flatMap(([az, el], i) => [{ c: 1, id: i, az, el, mhz: 1575, cn0: 45 - G.lowLoss(el) - (i === 3 ? 20 : 0) }, { c: 1, id: i, az, el, mhz: 1176, cn0: 43 - G.lowLoss(el) }])); assert.equal(l.sats().length, sky.length); assert.equal(l.sats().find(q => q.id === 3).is, 'clear', 'the better of two bands counts'); }
{ const t = G.tracker(); let r, hi = 0; for (let i = 0; i < 200; i++) { r = t.add({ ...at(rnd() * 9, rnd() * 9), acc: 4 }); if (i > 10) hi = Math.max(hi, G.metersApart(r, P)); } assert.ok(hi < 3.5, `sitting still with a 4 m wobble never looks like walking: ${hi.toFixed(1)} m`); }
// a street between two rows of houses 20 m apart: standing by the east row while GPS says the west side
{ const wall = e => (az, h, x) => { const c = Math.sin(az * Math.PI / 180), d = (x - e) / c; return d > 0.5 ? Math.atan2(h, d) * 180 / Math.PI : 0; }, sl = p => az => Math.max(wall(p.e)(az, 12, 10), wall(p.e)(az, 14, -10)), truth = { e: 7, n: 0 }, gps = { e: -8, n: 2 }, spots = []; for (let e = -9; e <= 9; e += 3) for (let n = -9; n <= 9; n += 3) spots.push({ e, n });
  const L = hear(sl(truth)), b = G.place(L, gps, spots, sl); assert.ok(b && b.e >= 3, 'the satellites give the right side of the street'); assert.equal(G.place(L, truth, spots, sl), null, 'nothing to say when GPS is right'); assert.equal(G.place(hear(() => 0), gps, spots, () => () => 0), null, 'open field: nothing to tell places apart'); }
// on both sides of the 180th meridian (Taveuni, Fiji)
{ const t = G.tracker(); let r; for (const lon of [179.99999, -179.99999, 179.99998, -179.99998]) r = t.add({ lat: -16.8, lon, acc: 5 }); assert.equal(r.n, 4); assert.ok(180 - Math.abs(r.lon) < 1e-6, `the average stays at the date line: ${r.lon}`); assert.ok(G.metersApart({ lat: -16.8, lon: 179.99999 }, { lat: -16.8, lon: -179.99999 }) < 3); }
// a satellite that falls silent is forgotten, a short gap is not, and the last ones heard stay readable after the listening stops
{ const l = G.listener(), T = 1e12, all = [1, 2, 3, 4, 5, 6, 7], put = (ids, t) => l.add(ids.map(id => ({ c: 1, id, az: id * 40, el: 45, mhz: 1575, cn0: 45 })), t), has = () => l.sats().some(q => q.id === 7);
  for (let i = 0; i < 60; i++) put(all, T + i * 1e3); for (let i = 60; i < 70; i++) put(all.slice(0, 6), T + i * 1e3); assert.ok(has(), 'ten seconds of silence are nothing');
  for (let i = 70; i < 75; i++) put(all.slice(0, 6), T + i * 1e3); assert.ok(!has(), 'fifteen are'); assert.equal(l.sats().length, 6); assert.equal(l.loud().n, 6);
  put(all, T + 75e3); assert.ok(!has(), 'come back, it starts anew'); for (let i = 76; i < 80; i++) put(all, T + i * 1e3); assert.ok(has()); }
console.log('all gnss-core checks passed');
