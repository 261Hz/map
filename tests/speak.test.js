/* A route in spoken legs: the digits, the checkpoints, and the features beside, across and behind a leg. */
const assert = require('node:assert'), S = require('../src/speak-core.js');
// Digits one by one, plainly and as on the radio
assert.equal(S.spell('18T WL 8920'), 'one eight Tango Whiskey Lima eight nine two zero'); assert.equal(S.spell('395', true), 'tree niner fife'); assert.equal(S.spell('-7.99'), 'minus seven decimal nine nine');
assert.equal(S.azimuth(65, false), 'zero six five'); assert.equal(S.azimuth(359.8, false), 'zero zero zero'); assert.equal(S.azimuth(90, true), 'one six zero zero'); assert.equal(S.distance(447), 'four five zero meters'); assert.equal(S.distance(2400), 'two decimal four kilometers'); assert.equal(S.distance(2), 'one zero meters');
// A way 400 m north and then 300 m east, drawn with many points, is two legs
const o = { lat: 41, lon: -74 }, kx = 111195 * Math.cos(41 * Math.PI / 180), p = (x, y) => ({ lat: o.lat + y / 111195, lon: o.lon + x / kx }), line = [...Array(21)].map((_, i) => p(i % 2 * 4, i * 20)).concat([...Array(15)].map((_, i) => p((i + 1) * 20, 400))), w = (t, ...g) => ({ t, g: g.map(q => p(...q)) });
const ways = [w({ waterway: 'stream', name: 'Mill Brook' }, [-40, -50], [-40, 300], [-45, 480]), w({ highway: 'track' }, [-80, 200], [80, 200]), w({ highway: 'secondary', ref: 'NY 17' }, [-200, 500], [700, 500]), w({ highway: 'path' }, [0, 0], [0, 400]), w({ waterway: 'stream', tunnel: 'culvert' }, [-50, 100], [50, 100])];
const l = S.legs(line, { ways, norths: () => ({ decl: -12, conv: .5 }), secs: m => m / 1.2, ele: q => 100 + (q.lat - 41) * 111195 / 10 }); assert.equal(l.length, 2);
assert.ok(Math.abs(l[0].az.mag - 12) < 1 && Math.abs(l[1].az.true - 90) < 1); assert.deepEqual(l[0].rail, { k: 'stream', name: 'Mill Brook', side: 'left' }); assert.equal(l[0].over.length, 1, 'the dirt road, and not the culvert'); assert.ok(l[0].over[0].k === 'track' && Math.abs(l[0].over[0].m - 204) < 10); assert.ok(l[0].stop.name === 'NY 17' && Math.abs(l[0].stop.m - 100) < 2); assert.equal(l[1].stop, null);
assert.ok(Math.abs(l[0].climb - 40) < 1);
assert.equal(S.say(l[1], 2, { north: 'mag' }), 'Leg two. Azimuth one zero two degrees magnetic. Three zero zero meters. About 4 minutes.');
assert.match(S.say(l[0], 1, { north: 'true', grid: '18T WL 1' }), /^Leg one\. Azimuth zero zero zero degrees true\. .*Up four zero meters\. Stream Mill Brook on your left\. Cross dirt road at two .* meters\. If you reach road NY 17, you have gone one zero zero meters too far\. End at grid one eight/);
// With no map, and with no declination, only the geometry is told
const b = S.legs(line, {}); assert.ok(b[0].over.length === 0 && b[0].rail === null && b[0].stop === null && b[0].climb === null && b[0].az.mag === null); assert.match(S.say(b[0], 1, { north: 'mag' }), /degrees true/); assert.deepEqual(S.legs([o], {}), []);
console.log('speak: ok');
