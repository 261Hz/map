// Plans of buildings and the floor by the air pressure
const a = require('node:assert/strict'), I = require('../src/indoor-core.js');
a.deepEqual(I.levels('2'), [2]); a.deepEqual(I.levels('0;1'), [0, 1]); a.deepEqual(I.levels('-1-2'), [-1, 0, 1, 2]); a.deepEqual(I.levels('0.5'), [.5]); a.deepEqual(I.levels('ground'), []); a.deepEqual(I.levels(undefined), []);
const sq = (x, y, w) => [[0, 0], [0, w], [w, w], [w, 0], [0, 0]].map(([p, q]) => ({ lat: 50 + (y + p) / 1e5, lon: 8 + (x + q) / 1e5 }));
const R = I.read([{ type: 'way', id: 1, tags: { indoor: 'room', level: '2', ref: '2.14', name: 'Lab' }, geometry: sq(0, 0, 5) }, { type: 'way', id: 2, tags: { indoor: 'corridor', level: '0;1;2' }, geometry: sq(5, 0, 5) }, { type: 'way', id: 3, tags: { building: 'yes', 'building:levels': '4', height: '14' }, geometry: sq(-5, -5, 30) }, { type: 'node', id: 4, lat: 50, lon: 8, tags: { entrance: 'main' } }, { type: 'way', id: 5, tags: { indoor: 'room', level: '1', amenity: 'toilets' }, geometry: sq(0, 0, 5) }, { type: 'way', id: 6, tags: { indoor: 'room' }, geometry: [] }]);
a.deepEqual(R.floors, [0, 1, 2]); a.equal(R.parts.length, 4); a.equal(R.parts[0].name, '2.14 Lab'); a.equal(I.storey(R.houses, { lat: 50, lon: 8 }), 3.5); a.equal(I.storey(R.houses, { lat: 51, lon: 8 }), null, 'no height is made up');
a.equal(I.look(R.parts, '2.1')[0].id, 'w1'); a.equal(I.look(R.parts, 'toil')[0].id, 'w5'); a.equal(I.look(R.parts, 'zz').length, 0);
// 3.5 m up take off some 0.42 hPa
const P = m => 1013.25 * (1 - .0065 * m / 288.15) ** 5.2559, near = (x, y, d) => a.ok(Math.abs(x - y) < d, `${x} is not ${y}`); let q = I.floor([{ f: 0, p: P(0), t: 0 }], P(7), 6e4, 3.5, [0, 1, 2]); a.equal(q.f, 2); near(q.up, 7, .1); a.ok(!q.rough && q.by === 'map'); q = I.floor([{ f: 0, p: P(0), t: 0 }], P(5.2), 6e4, 3.5, [0, 1, 2]); a.ok(q.rough, 'between two floors it says so');
q = I.floor([{ f: 0, p: P(0), t: 0 }], P(7), 6e4); a.equal(q.f, null, 'without the height of a floor only meters are told'); near(q.up, 7, .1);
q = I.floor([{ f: 0, p: P(0), t: 0 }, { f: 2, p: P(9), t: 3e5 }], P(18), 6e5); a.equal(q.by, 'you'); near(q.step, 4.5, .05); a.equal(q.f, 4); a.equal(I.floor([], 1000, 0), null);
console.log('indoor: all checks passed');
