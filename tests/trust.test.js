/* When the GPS is not to be believed. node tests/trust.test.js */
const assert = require('assert'), T = require('../src/trust-core.js');
const t0 = 1.8e12, at = (lat, lon, acc, s = 0) => ({ lat, lon, acc, t: t0 + s * 1000 }), HAIFA = at(32.794, 34.99, 8), WIFI = at(32.7945, 34.9905, 40, 2), BEIRUT = at(33.821, 35.488, 5, 3);
// All is well
assert.strictEqual(T.judge({ p: HAIFA, net: WIFI, last: HAIFA }).k, 'ok'); assert.strictEqual(T.judge({ p: HAIFA }).k, 'ok', 'nothing to compare with is no reason for doubt'); assert.strictEqual(T.judge({}).k, 'ok');
// Put a hundred kilometers away in three seconds
let r = T.judge({ p: BEIRUT, net: WIFI, last: HAIFA }); assert.deepStrictEqual([r.k, r.use, r.jump], ['bad', 'net', true]); assert(r.apart > 100000);
// With no Wi-Fi or cell the last place is held, and goes on being held when an hour has passed
r = T.judge({ p: BEIRUT, last: HAIFA }); assert.deepStrictEqual([r.k, r.use], ['bad', 'last']); r = T.judge({ p: at(33.821, 35.488, 5, 3600), last: HAIFA, was: r }); assert.strictEqual(r.k, 'bad', 'it does not become true by lasting');
r = T.judge({ p: at(32.795, 34.991, 6, 3700), last: HAIFA, was: r }); assert.strictEqual(r.k, 'ok', 'the GPS is back');
// Opened inside such a place, with nothing known from before: told, not decided
assert.strictEqual(T.judge({ p: BEIRUT, net: WIFI }).k, 'doubt'); assert.strictEqual(T.judge({ p: BEIRUT, net: WIFI, skew: 4000 }).k, 'bad', 'and the time is wrong too');
// Wi-Fi is the one that errs: a router that was moved here from another town
assert.strictEqual(T.judge({ p: at(32.7941, 34.99, 8, 10), net: at(32.08, 34.78, 40, 9), last: HAIFA }).k, 'ok');
// A real flight and a real drive are no jump
assert(!T.jumped(HAIFA, at(33.821, 35.488, 5, 600))); assert(!T.jumped(HAIFA, at(32.81, 34.99, 8, 60))); assert(!T.jumped(HAIFA, at(32.80, 34.99, 8, 1)), 'an echo of a few hundred meters');
// Old readings are not compared
assert.strictEqual(T.agree(at(33, 35, 5, 100), WIFI), null);
// The receiver
const run = (list, x = T.radio()) => { for (const [n, a, c] of list) for (let i = 0; i < n; i++) x.add(a + (i % 2 ? .2 : -.2), c + (i % 3) * .3); return x; };
assert.strictEqual(run([[60, 40, 35]]).now(), null, 'steady'); assert.strictEqual(run([[10, 40, 35]]).ready(), false, 'too early to tell'); assert.strictEqual(run([[50, 40, 35], [10, 40, 22]]).now(), null, 'indoors the strength falls and the gain does not');
let q = run([[50, 40, 35], [10, 28, 24]]); assert.strictEqual(q.now().k, 'jam'); run([[300, 28, 24]], q); assert.strictEqual(q.now().k, 'jam', 'a long jamming stays one'); assert(Math.abs(q.now().was - 40) < .1); run([[10, 40, 35]], q); assert.strictEqual(q.now(), null, 'over');
assert.strictEqual(run([[50, 40, 35], [10, 30, 44]]).now().k, 'spoof'); q = T.radio(); q.add(NaN, 30); q.add(undefined, 30); assert.strictEqual(q.ready(), false);
console.log('trust: ok');
// Another app sets the position: Wi-Fi and cell say the same, and it is known all the same
const FAKE = at(50.677, 3.18, 1, 3), FNET = at(50.677, 3.18, 1, 3), RAW = at(32.7941, 34.9902, 9, 3); r = T.judge({ p: FAKE, net: FNET, last: HAIFA, mock: true }); assert.deepStrictEqual([r.k, r.use, r.mock], ['bad', 'last', true]);
r = T.judge({ p: FAKE, net: FNET, last: HAIFA, mock: true, own: RAW }); assert.strictEqual(r.use, 'own'); r = T.judge({ p: FAKE, net: FNET, last: HAIFA, own: RAW }); assert.deepStrictEqual([r.k, r.use], ['bad', 'own'], 'even when Android does not say so'); assert(r.raw > 3e6);
// Raw distances that agree do not clear a false signal on the air, since they would be false as well
assert.strictEqual(T.judge({ p: BEIRUT, net: WIFI, last: HAIFA, own: { ...BEIRUT, acc: 9 } }).k, 'bad'); assert.strictEqual(T.judge({ p: HAIFA, net: WIFI, last: HAIFA, own: { ...RAW, t: HAIFA.t } }).k, 'ok');
console.log('trust, other apps: ok');
