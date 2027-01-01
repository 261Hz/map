// The arithmetic of satellites that cross: against cases whose answer is known
'use strict';
const assert = require('node:assert/strict'), C = require('../src/crossing-core.js');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

// One overhead and three on the horizon, 120 degrees apart: by hand, HDOP = sqrt(4/3), VDOP = sqrt(4/3), PDOP = sqrt(8/3)
const best = [{ az: 0, el: 90 }, { az: 0, el: 0 }, { az: 120, el: 0 }, { az: 240, el: 0 }], d = C.dop(best);
near(d.h, Math.sqrt(4 / 3)); near(d.v, Math.sqrt(4 / 3)); near(d.p, Math.sqrt(8 / 3));
// Three do not suffice, nor do four in one ring of the same height, where height and clock cannot be told apart
assert.equal(C.dop(best.slice(1)), null);
assert.equal(C.dop([0, 90, 180, 270].map(az => ({ az, el: 30 }))), null);
// More satellites never make it worse
assert.ok(C.dop([...best, { az: 60, el: 40 }]).p <= d.p);
// The two lists of Android made one: a satellite heard twice is one, the more exact distance is taken, and one without a distance has none
const j = C.join([{ c: 1, id: 5, az: 10, el: 40, used: false }, { c: 1, id: 5, az: 10, el: 40, used: true }, { c: 6, id: 5, az: 99, el: 20 }, { c: 1, id: 9, az: 0, el: -3 }],
  [{ c: 1, id: 5, range: 22e6, rangeUnc: 9 }, { c: 1, id: 5, range: 22000010, rangeUnc: 3 }, { c: 3, id: 1, range: 20e6, rangeUnc: 1 }]);
assert.equal(j.length, 2); assert.deepEqual([j[0].used, j[0].km, j[0].unc, j[1].km], [true, 22000.01, 3, null]);
console.log('crossing ok');
