/* Searching for a person (src/search-core.js). */
const a = require('node:assert'), S = require('../src/search-core.js'), K = require('../src/route-core.js'), c = { lat: 41, lon: -74 }, near = (x, y, d, w) => a.ok(Math.abs(x - y) <= d, `${w}: ${x} ${y}`);
const len = l => l.slice(1).map((p, i) => K.dist(l[i], p));
let l = S.lines(c, { long: 400, wide: 200, gap: 40 }); a.strictEqual(l.length, 10); near(len(l)[0], 400, 2, 'a long leg'); near(len(l)[1], 40, 1, 'the next line'); near(K.bearing(l[0], l[1]), 0, .5, 'north'); near(K.bearing(...S.lines(c, { long: 400, wide: 200, gap: 40, az: 90 }).slice(0, 2)), 90, .5, 'turned');
l = S.square(c, { legs: 6, gap: 50 }); [50, 50, 100, 100, 150, 150].forEach((m, i) => near(len(l)[i], m, 1, `leg ${i}`)); near(K.bearing(l[1], l[2]), 90, 1, 'to the right');
l = S.sectors(c, { radius: 300 }); a.strictEqual(l.length, 10); len(l).forEach(m => near(m, 300, 2, 'every leg alike')); for (let i = 1; i < 9; i++) if (i !== 3 && i !== 6) near((K.bearing(l[i], l[i + 1]) - K.bearing(l[i - 1], l[i]) + 720) % 360, 120, 1.5, `turn ${i}`);
near(S.reach(0, 7200000, 3), 6000, 0, 'two hours');
const A = S.lines(c, { long: 400, wide: 400, gap: 40 }), full = S.passed(A, A, 20), half = S.passed(A, A.slice(0, 10), 20); a.ok(full.part > .9, full.part); near(half.part, .5, .07, 'half of it'); a.strictEqual(S.passed(A, [], 20), null);
