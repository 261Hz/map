/* A position by steps. node tests/steps.test.js */
const assert = require('assert'), S = require('../src/steps-core.js'), C = require('../src/card-core.js'), K = require('../src/travel-core.js');
const P = { lat: 42.65, lon: -74.18, acc: 4, t: 1e12, speed: 1.2 }, near = (a, b, d, s) => assert(Math.abs(a - b) <= d, `${s}: ${a}, not ${b}`);
// Walks n steps, two a second, from a time, in one direction
const walk = (w, t, n, h, err = 5) => { for (let i = 1; i <= n; i++) { w.head(t + i * 500 - 100, h, err); w.step(t + i * 500); } return t + n * 500; };
let w = S.walker(); assert.strictEqual(w.at(), null, 'no beginning'); w.set(P); walk(w, P.t, 10, 90); assert.strictEqual(w.at(), null, 'no step length is made up');
// The length may come afterwards; the steps are not lost
w.use(S.ofPace(62.5)); near(w.at().m, 8, 1e-6, '10 steps of 80 cm'); near(K.bearingTo(P, w.at()), 90, .1, 'east');
// A square brings one back, and the error has grown all the same
w = S.walker(); w.use({ len: .8, rel: .02, by: 'gps' }); w.set(P); let t = P.t; for (const h of [0, 90, 180, 270]) t = walk(w, t, 100, h); let q = w.at(); near(K.meters(P, q), 0, .5, 'back'); assert.strictEqual(q.steps, 400); near(q.acc, 4 + 400 * .8 * Math.sin(5 * Math.PI / 180), .5, 'error'); assert.strictEqual(q.line.length, 400);
// The true place lies within the error, when the compass and the length are as far off as they say
w.set(P); walk(w, P.t, 500, 45); q = w.at(); const truth = C.polar(P, 50, 500 * .8 * 1.02); assert(K.meters(q, truth) <= q.acc, `${K.meters(q, truth)} within ${q.acc}`);
// Steps with no direction and steps that were missed: one may be anywhere that they reach
w.set(P); w.missed(50); q = w.at(); near(q.acc, 4 + 50 * .8 * 1.02, .01, 'missed'); assert.strictEqual(q.blind, 50); near(K.meters(P, q), 0, .01, 'and no guess where'); w.step(P.t + 9e6); assert.strictEqual(w.at().blind, 51, 'an old direction is not used');
// An unknown error of the compass is not a zero
w.set(P); walk(w, P.t + 1e7, 5, 10, null); assert.strictEqual(w.at().acc, null);
// A step from before the position is in it already; a ride is not followed
w.set({ ...P, t: P.t + 1e9 }); w.step(P.t); assert.strictEqual(w.steps(), 0); w.set({ ...P, speed: 14 }); walk(w, P.t, 5, 10); assert.strictEqual(w.at(), null, 'the last place was in a car');
// Measuring the step against the GPS, with a compass that is 30 degrees off
const measure = (n, h, spd = 1.5) => { const w = S.walker(); w.measure(P); let t = P.t, got = null; for (let i = 0; i < n && !got; i++) { t = walk(w, t, 2, typeof h === 'function' ? h(i) : h); got = w.measure({ ...C.polar(P, 60, (i + 1) * 1.5), acc: 4, speed: spd, t }); } return got; };
q = measure(90, 90); near(q.len, .75, .01, 'length'); near(q.rel, .08, .01, 'its error'); assert.strictEqual(measure(90, i => i * 20), null, 'not on a winding way'); assert.strictEqual(measure(90, 90, 9), null, 'not on wheels'); assert.strictEqual(measure(20, 90), null, 'not on a short one');
console.log('steps: ok');
// Kept on the trails: a compass that is 12 degrees off walks away from the trail; the trail holds it
{ const as = require('node:assert'), S = require('../src/steps-core.js'), K0 = 111195, P = (x, y) => ({ lat: 50 + y / K0, lon: 8 + x / K0 / Math.cos(50 * Math.PI / 180) }), ways = [{ name: 'Main', g: [P(0, 0), P(0, 200), P(0, 400)] }, { name: 'Side', g: [P(0, 200), P(300, 200)] }], walk = (n, h, from = [0, 0]) => { const l = [P(...from)]; let [x, y] = from; for (let i = 0; i < n; i++) { const a = h(i) * Math.PI / 180; x += .75 * Math.sin(a); y += .75 * Math.cos(a); l.push(P(x, y)); } return l; };
  let q = S.onWays(walk(400, () => 12), ways); as.ok(q && q.name === 'Main' && Math.abs((q.lat - 50) * K0 - 300) < 3 && q.off > 50, JSON.stringify(q));
  q = S.onWays(walk(400, i => (i < 267 ? 8 : 98)), ways); as.ok(q.name === 'Side' && Math.abs((q.lon - 8) * K0 * Math.cos(50 * Math.PI / 180) - 100) < 6 && !q.fork, JSON.stringify(q));
  as.strictEqual(S.onWays(walk(200, () => 90), ways), null, 'straight off the trail'); as.strictEqual(S.onWays(walk(200, () => 0, [80, 0]), ways), null, 'not begun at a trail'); q = S.onWays(walk(400, i => (i < 200 ? 0 : 180)), ways); as.ok(Math.abs((q.lat - 50) * K0) < 2, 'there and back'); }
// The compass kept by the gyroscope
{ const as = require('node:assert'), H = require('../src/heading-core.js'), k = H.keeper(); let r = null; for (let t = 0; t <= 90000; t += 100) { r = k.add({ t, h: 40, g: 300 - t / 60000, bent: false, err: 5 }); as.strictEqual(r, null); } for (let t = 90100; t <= 120000; t += 100) r = k.add({ t, h: 130, g: 300 - t / 60000 + 20, bent: true, err: 5 }); as.ok(Math.abs(r.h - 60) < 2, `held ${r.h}`); as.ok(Math.abs(r.s - 30) < .2 && r.err > 5 && r.err < 7.5, JSON.stringify(r));
  r = k.add({ t: 120100, h: 60, g: 318, bent: false, err: 5 }); as.ok(r, 'not believed at once'); for (let t = 120200; t <= 122500; t += 100) r = k.add({ t, h: 60, g: 318, bent: false, err: 5 }); as.strictEqual(r, null); const z = H.keeper(); as.strictEqual(z.add({ t: 0, h: 10, g: 0, bent: true }), null, 'iron from the beginning'); }
