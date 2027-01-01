/* The position from raw distances, on the recording of a real station whose place is known. node tests/fix.test.js */
const assert = require('assert'), F = require('../src/fix-core.js'), S = require('./data/station-0759.json');
const near = (a, b, d, s) => assert(Math.abs(a - b) <= d, `${s}: ${a}, not ${b}`), nav = F.parse(S.nav), at = F.geo(S.xyz), begin = { lat: at.lat + .03, lon: at.lon - .03, alt: 0 };
const off = r => F.enu(at, F.xyz(r.lat, r.lon, r.alt).map((v, i) => v - S.xyz[i]));
F.xyz(at.lat, at.lon, at.alt).forEach((v, i) => near(v, S.xyz[i], 1e-3, 'there and back')); assert(nav.ion?.length === 8, 'the numbers for the ionosphere'); assert(nav.eph.size >= 7);
for (const e of S.epochs) {
  const r = F.solve(e.obs, e.t, nav, begin), [x, y, z] = off(r); assert(Math.hypot(x, y) < 3, `${Math.hypot(x, y)} m from the station`); near(z, 0, 6, 'height'); assert(r.acc > 0 && r.acc < 24); assert(Math.hypot(x, y) < r.acc); near(Math.hypot(r.oval.a, r.oval.b), r.acc * Math.sqrt(-2 * Math.log(.32)), 1e-6, 'the oval is the same error'); assert(r.oval.a >= r.oval.b && r.oval.b > 0);
  // each line passes near the place: that is what it means to agree
  for (const s of r.sats) if (s.shift != null) near(s.shift, 0, 8, `line of ${s.id}`);
}
// One distance that is 200 m too long, as by an echo: it is counted less, and its line stands far off
{ const e = S.epochs[0], bad = e.obs[3].id, r = F.solve(e.obs.map(o => (o.id === bad ? { ...o, range: o.range + 200 } : o)), e.t, nav, begin), q = r.sats.find(s => s.id === bad); assert(Math.hypot(...off(r).slice(0, 2)) < 5, 'held'); assert(q.out && q.off > 150 && r.sats.filter(s => s.out).length === 1, 'the one that errs is left out, and seen'); }
// Begun from the other side of the world it comes to the same place
for (const from of [{ lat: 50.7, lon: 3.2, alt: 0 }, { lat: -40, lon: -60, alt: 0 }, null]) assert(Math.hypot(...off(F.solve(S.epochs[0].obs, S.epochs[0].t, nav, from)).slice(0, 2)) < 3, 'from anywhere');
assert.strictEqual(F.solve(S.epochs[0].obs.slice(0, 3), S.epochs[0].t, nav, begin).why, 'few'); assert.strictEqual(F.solve(S.epochs[0].obs, S.epochs[0].t + 864e3, nav, begin).why, 'orbits', 'old orbits are not used'); assert.strictEqual(F.solve([], 0, nav, begin).why, 'few');
assert.strictEqual(F.fileUrl(Date.UTC(2026, 11, 31, 21)), 'https://igs.bkg.bund.de/root_ftp/IGS/BRDC/2026/365/BRDC00WRD_S_20263650000_01D_MN.rnx.gz'); assert.match(F.fileUrl(Date.UTC(2027, 0, 1)), /2027\/001\/BRDC00WRD_S_20270010000/);
// Unsure distances stay out, and so does the second frequency of BeiDou
assert.strictEqual(F.solve(S.epochs[0].obs.map(o => ({ ...o, unc: 500 })), S.epochs[0].t, nav, begin).why, 'few'); assert.strictEqual(F.solve(S.epochs[0].obs.map(o => ({ ...o, c: 5, mhz: 1176.45 })), S.epochs[0].t, nav, begin).why, 'few');
// The second frequency of GPS has a clock of its own: the same distances, all of them 40 m longer, lead to the same place, and a satellite heard on both counts once
{ const e = S.epochs[0], one = F.solve(e.obs, e.t, nav, begin), r = F.solve([...e.obs, ...e.obs.map(o => ({ ...o, range: o.range + 40, mhz: 1176.45 }))], e.t, nav, begin); assert(Math.hypot(...off(r).slice(0, 2)) < 4, 'both'); assert.strictEqual(r.n, one.n); assert.strictEqual(r.two, one.n); assert.strictEqual(new Set(r.sats.map(s => s.id)).size, r.sats.length); }
console.log('fix: ok');
