// The rule for a fall of pressure.
// First a real storm, as JFK airport measured it. The rows after it are the rule worked by hand, not weather.
const assert = require('assert');
const B = require('../src/baro-core.js'), H = 36e5, T0 = 1766570400000;
const row = (...q) => q.map(([m, p]) => ({t: T0 + m*6e4, p}));
const jfk = require('./data/metar-jfk-20261224.json').rows.map(([t, p]) => ({t: Date.parse(t), p})), upTo = t => jfk.filter(q => q.t <= Date.parse(t));
// It rained from 06:05 UTC, and the gusts passed 35 knots from 09:51. The rule first speaks at 05:51.
assert.deepStrictEqual(jfk.filter((q, i) => i > 3 && B.storm(jfk.slice(0, i + 1))).map(q => new Date(q.t).toISOString().slice(11, 16)), ['05:51', '07:51', '09:51', '10:51', '11:51', '12:51']);
const cases = [
  ['JFK before the rain', upTo('2026-12-24T05:51Z'), -3.2, true], ['JFK an hour earlier', upTo('2026-12-24T04:51Z'), -2.3, false], ['JFK at the height of it', upTo('2026-12-24T11:51Z'), -4, true],
  ['3.2 in three hours, evenly', row([0, 1012], [30, 1011.4], [60, 1010.9], [90, 1010.4], [120, 1009.8], [150, 1009.3], [180, 1008.8]), -3.2, true],
  ['2.9 is not yet 3', row([0, 1012], [60, 1011], [120, 1010], [180, 1009.1]), -2.9, false],
  ['a hill of 30 meters, all between two readings', row([0, 1012], [30, 1012], [60, 1012], [90, 1008.4], [120, 1008.4], [180, 1008.4]), -3.6, false],
  ['the same hill, read every ten minutes on the way up', row([0, 1012], [60, 1012], [70, 1010.8], [80, 1009.6], [90, 1008.4], [120, 1008.4], [180, 1008.4]), -3.6, false],
  ['rising', row([0, 1000], [90, 1002], [180, 1004.5]), 4.5, false],
  ['four hours between them, counted for three', row([0, 1012], [48, 1010.8], [96, 1009.6], [144, 1008.4], [192, 1007.2], [240, 1006]), -4.5, true],
  ['one gap of 68 minutes in an even fall', row([0, 1018.8], [68, 1016.9], [100, 1016.5], [180, 1015.6]), -3.2, true],
  ['nothing from three hours ago', row([0, 1012], [60, 1006]), null, false],
];
for (const [n, l, d, w] of cases) { const g = B.trend(l); d == null ? assert.strictEqual(g, null, n) : assert(Math.abs(g - d) < 1e-6, `${n}: ${g}`); assert.strictEqual(B.storm(l), w, n); }
// the Met Office's words, at their edges
for (const [d, w] of [[0, 'steady'], [-1.5, 'falling slowly'], [-1.6, 'falling'], [-3.5, 'falling'], [-3.6, 'falling quickly'], [-6, 'falling quickly'], [-6.1, 'falling very rapidly'], [2, 'rising']]) assert.strictEqual(B.say(d), w);
for (const bad of [null, undefined, NaN, Infinity, -Infinity]) { assert.strictEqual(B.say(bad), null); assert.strictEqual(B.say(bad, true), null); }
assert.strictEqual(B.join(row([0, 1], [10, 2]), row([0, 1], [20, 3])).length, 3);
console.log(`baro: ${cases.length} cases`);
