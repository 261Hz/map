/* Countries, emergency numbers and the ways of writing a place. The numbers for the grids were worked out with PROJ (pyproj). */
const assert = require('node:assert'), { readFileSync } = require('node:fs'), vm = require('node:vm');
// country-coder as the page has it, and the module built on it
const box = vm.createContext({}); vm.runInContext(readFileSync(`${__dirname}/../node_modules/@rapideditor/country-coder/dist/country-coder.iife.js`, 'utf8') + ';globalThis.C = countryCoder', box);
const ECC = require('../src/emergency-data.js'), K = require('../src/country-core.js')(box.C, ECC);
// Countries by place, and the side of the road
assert.deepEqual([[31.63, -7.99], [25.04, 102.71], [40.7, -74], [51.5, -.12], [31.78, 35.22], [18.22, -66.43], [22.3, 114.17]].map(p => K.at(...p).iso), ['MA', 'CN', 'US', 'GB', 'IL', 'PR', 'HK']);
assert.deepEqual([[31.63, -7.99], [18.22, -66.43], [-1.3, 36.8]].map(p => K.at(...p).iso3), ['MAR', 'PRI', 'KEN']); assert.ok(K.at(51.5, -.12).left && !K.at(40.7, -74).left && K.at(40.7, -74).mph && !K.at(31.63, -7.99).mph); assert.equal(K.at(0, -140), null, 'the open sea is no country');
// The numbers: each with its services, and last the one for when they do not answer
assert.deepEqual(K.numbers('CN'), [{ n: '110', for: ['p'] }, { n: '120', for: ['a'] }, { n: '119', for: ['f'] }, { n: '112', for: [] }]); assert.deepEqual(K.numbers('US'), [{ n: '911', for: ['p', 'a', 'f'] }]);
assert.deepEqual(K.numbers('IL').map(q => q.n), ['100', '101', '102', '112']); assert.deepEqual(K.numbers('ZZ'), [{ n: '112', for: [] }]); for (const k of Object.keys(ECC)) assert.ok(K.numbers(k).length && K.numbers(k).every(q => /^\d+$/.test(q.n)), k);
assert.equal(K.sends('GB'), 'yes'); assert.equal(K.sends('US'), 'part'); assert.equal(K.sends('MA'), '');
// Ways of writing
assert.equal(K.minutes(39.601, -76.857), '39° 36.06′ N, 76° 51.42′ W'); assert.equal(K.minutes(9.99999, 0), '10° 00.00′ N, 0° 00.00′ E'); assert.equal(K.plus(47.36559, 8.524997), '8FVC9G8F+6X'); assert.equal(K.plus(-41.2730625, 174.7859375), '4VCPPQGP+Q9');
// Grids against PROJ, in meters
const P = require('./data/grids.json'), nums = s => s.replace(/(\d) (?=\d{3})/g, '$1').split('/').map(Number), near = (a, b, m, w) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < m, `${w} ${a} ${b}`);
for (const q of P.il) near(nums(K.israeli(q[0], q[1]).replaceAll(' ', '')), q.slice(2), 3, 'ITM'); for (const q of P.ch) near(nums(K.swiss(q[0], q[1]).replaceAll(' ', '')), q.slice(2), 2, 'LV95');
for (const [la, lo, e, n] of P.gb) { const [, l, x, y] = /^(..) (\d+) (\d+)$/.exec(K.british(la, lo)); near([+x, +y], [e % 1e5, n % 1e5], 8, `OS ${l}`); }
assert.match(K.british(52.657977, 1.716052), /^TG 514\d\d 131\d\d$/); assert.match(K.british(51.4778, -.0014), /^TQ 38/); assert.equal(K.local('GB', 54.6, -5.93), null, 'Belfast has another grid'); assert.equal(K.local('FR', 48, 2), null);
const g = K.chinese(31.1774276, 121.5272106); near([g.lat * 111195, g.lon * 95000], [31.17530398364597 * 111195, 121.531541859215 * 95000], .1, 'GCJ-02');
console.log('country: ok');
