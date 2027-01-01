/* What can be seen from a place (src/view-core.js). */
const a = require('node:assert'), V = require('../src/view-core.js'), p = { lat: 41, lon: -74 }, km = la => (la - 41) * 111.195;
const has = (r, az, m) => r.seen.some(([z, f, t]) => z === az && f <= m && t >= m);
// flat ground is all in sight, as far as the earth's curve lets an eye of 1.7 m see: 5 km
let r = V.seen(() => 100, p, { far: 4000 }); a.ok(r.part > .999); r = V.seen(() => 100, p, { far: 10000 }); a.ok(has(r, 0, 4800) && !has(r, 0, 5300), 'the horizon'); a.ok(has(V.seen(() => 100, p, { far: 10000, thing: 10 }), 0, 9900), 'a mast stands over it');
// a ridge to the north hides what is behind it, and a higher mountain shows over it
r = V.seen(la => (km(la) > 1 && km(la) < 1.2 ? 150 : km(la) > 3 && km(la) < 3.2 ? 400 : 100), p, { far: 5000 }); a.ok(has(r, 0, 1010) && !has(r, 0, 2000) && has(r, 0, 3010) && !has(r, 0, 4000)); a.ok(has(r, 180, 4000));
// what is not known is not said to be seen
r = V.seen(la => (km(la) > 2 ? NaN : 100), p, { far: 4000 }); a.ok(r.holes && !has(r, 0, 3000) && has(r, 180, 3000)); a.strictEqual(V.seen(() => NaN, p), null); a.ok(V.needs(p, 5000).length > 60);
