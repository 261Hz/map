/* Finding a junction by the directions of its roads. */
const assert = require('node:assert'), J = require('../src/junction-core.js');
const o = { lat: 41, lon: -74 }, kx = 111195 * Math.cos(41 * Math.PI / 180), p = (x, y) => ({ lat: o.lat + y / 111195, lon: o.lon + x / kx });
// A road from a middle in a direction, as the map would have it: its points and their numbers
let id = 100; const arm = (c, n, dir, t = {}) => ({ t: { highway: 'residential', ...t }, n: [n, id++], g: [p(...c), p(c[0] + 200 * Math.sin(dir * Math.PI / 180), c[1] + 200 * Math.cos(dir * Math.PI / 180))] }), cross = (c, n, dirs, t) => dirs.map((d, i) => arm(c, n, d, Array.isArray(t) ? t[i] : t));
const ways = [...cross([0, 0], 1, [10, 100, 250]), ...cross([3000, 0], 2, [0, 90, 180, 270]), ...cross([6000, 0], 3, [40, 130, 280], { name: 'Mill Road' }), ...cross([9000, 0], 4, [10, 100, 250, 320], [{}, {}, {}, { highway: 'service' }]), ...cross([12000, 0], 5, [5, 95])];
const l = J.junctions(ways); assert.equal(l.length, 4, 'two roads that meet are no junction');
// Seen a little wrong: the first, and the one that has a driveway besides; the one turned by 30 degrees comes last
const r = J.find(l, [14, 97, 254]); assert.ok(r.length >= 2); assert.ok(Math.abs(r[0].lon - o.lon) < 1e-9 && r[0].err < 5, JSON.stringify(r[0])); assert.equal(J.alike(r), 2, 'both are told');
// The compass is not believed at all: the same angles turned by 30 degrees fit as well
const q = J.find(l, [14, 97, 254], { compass: 180 }); assert.ok(q.some(x => x.names[0] === 'Mill Road' && Math.abs(x.off - 30) < 4)); assert.deepEqual(J.find(l, [14, 97, 254], { compass: 180, name: 'mill' }).length, 1, 'a name leaves one');
// The order in which they were taken does not matter, and a crossroads is not taken for a fork of other angles
assert.equal(J.alike(J.find(l, [254, 14, 97])), 2); assert.equal(J.find(l, [0, 120, 240], { compass: 5, each: 8 }).length, 0); assert.equal(J.find(l, [10]).length, 0); assert.equal(J.find(l, [10, 100, 250], { round: true }).length, 0);
// One large road too many is allowed and told
const m = J.find(l, [0, 90, 180]); assert.ok(m.length && m[0].missed === 1);
// A street that runs through a junction leaves it both ways
const t = J.junctions([{ t: { highway: 'primary' }, n: [7, 8, 9], g: [p(-100, 0), p(0, 0), p(100, 0)] }, { t: { highway: 'primary' }, n: [8, 10], g: [p(0, 0), p(0, 100)] }]); assert.deepEqual(t[0].arms.map(a => Math.round(a.dir)).sort((a, b) => a - b), [0, 90, 270]);
console.log('junction: ok');
