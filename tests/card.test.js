/* The route card: azimuths from three norths, the way back, polar coordinates, paces. node tests/card.test.js */
const assert = require('assert'), C = require('../src/card-core.js'), K = require('../src/travel-core.js');
const near = (a, b, d, say) => assert(Math.abs(a - b) <= d, `${say}: ${a}, not ${b}`), P = { lat: 42.65, lon: -74.18 };
// New York: the needle points 12.6 degrees west of true north, so it reads more than the map
near(C.from(64, 'mag', { decl: -12.6 }), 76.6, 1e-9, 'west is added'); near(C.from(5, 'mag', { decl: 12 }), 353, 1e-9, 'east is taken away, past north');
near(C.from(64, 'grid', { conv: .66 }), 63.34, 1e-9, 'grid'); assert.strictEqual(C.from(64, 'mag', {}), null, 'no declination, no azimuth');
for (const n of C.NORTHS) for (const az of [0, 1, 179, 359.5]) near(C.toTrue(C.from(az, n, { decl: -12.6, conv: 1.2 }), n, { decl: -12.6, conv: 1.2 }), az, 1e-9, 'there and back');
assert.strictEqual(C.back(0), 180); assert.strictEqual(C.back(270), 90); assert.strictEqual(C.back(null), null);
// Set out by azimuth and distance, then measure what was laid out
for (const p of [P, { lat: -33.9, lon: 151.2 }, { lat: 64, lon: 179.999 }]) for (const az of [0, 71, 180, 301]) for (const m of [50, 1200, 40000]) { const q = C.polar(p, az, m); near(K.meters(p, q), m, m * 1e-4 + .05, 'distance'); near(Math.abs(((K.bearingTo(p, q) - az + 540) % 360) - 180), 0, .05, 'azimuth'); }
assert.strictEqual(C.polar(P, NaN, 5), null); assert.strictEqual(C.polar(P, 5, -1), null);
// A card of two legs
const a = C.polar(P, 90, 400), b = C.polar(a, 0, 250), l = C.legs([P, a, b], () => ({ decl: -12.6, conv: .7 }), 65);
assert.strictEqual(l.length, 2); near(l[0].az.mag, 102.6, .05, 'magnetic'); near(l[0].back.mag, 282.6, .05, 'back'); near(l[1].sum, 650, .2, 'sum'); assert.strictEqual(l[0].paces, 260); assert.strictEqual(C.legs([P, a], () => ({}))[0].paces, null, 'no pace count is made up');
assert.strictEqual(C.legs([P, P], () => ({ decl: 1, conv: 1 }))[0].az.mag, null, 'no way to where one stands'); assert.deepStrictEqual(C.legs([], () => ({})), []);
assert.strictEqual(C.paceOf('65'), 65); for (const v of ['', '0', 'x', '900']) assert.strictEqual(C.paceOf(v), null);
console.log('card: ok');
