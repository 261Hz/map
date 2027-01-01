/* The picture of a hard turn: made only where an arrow may mislead, true in its directions, and without the roads that only pass above. */
const a = require('node:assert'), B = require('../src/bend-core.js'), K = require('../src/route-core.js');
const P = K.plane({ lat: 41, lon: -74 }), p = (x, y) => P.from([x, y]), near = (x, y, e = 2) => a.ok(Math.abs(x - y) <= e, `${x} is not ${y}`), road = (t, ...g) => ({ t: { highway: 'residential', ...t }, g: g.map(q => p(...q)) }), way = (...g) => g.map(q => p(...q));
const S = road({}, [0, -200], [0, 0]), N = road({}, [0, 0], [0, 200]), E = road({}, [0, 0], [200, 0]), W = road({}, [0, 0], [-200, 0]), right = way([0, -200], [0, 0], [200, 0]);
// A plain crossing needs no picture, but it has one: one comes from below and goes to the right
{ const v = B.view([S, N, E, W], right, 1, { car: true }); a.equal(v.why, ''); a.equal(v.exits, 4); near(v.turn, 90); near(v.path[0][0], 0); near(v.path[0][1], -v.r); near(v.path.at(-1)[0], v.r); near(v.path.at(-1)[1], 0); a.equal(v.roads.length, 4); a.ok(v.roads.every(q => Math.hypot(...q.a) <= v.r + .1 && Math.hypot(...q.b) <= v.r + .1)); }
// The same seen by someone who comes from the west: the picture is turned with him
{ const v = B.view([S, N, E, W], way([-200, 0], [0, 0], [0, -200]), 1, {}); near(v.path[0][1], -v.r); near(v.path.at(-1)[0], v.r); }
// Two roads on the right, 30 degrees apart; a sharp turn back; five roads; two turns in a row; a roundabout
a.equal(B.view([S, E, road({}, [0, 0], [173, 100])], right, 1, { car: true }).why, 'fork');
a.equal(B.view([S, E, road({ highway: 'service' }, [0, 0], [173, 100])], right, 1, { car: true }).why, '', 'a driveway is no second road for a car');
a.equal(B.view([S, road({}, [0, 0], [100, -170])], way([0, -200], [0, 0], [100, -170]), 1, { car: true }).why, 'sharp');
a.equal(B.view([S, N, E, W, road({}, [0, 0], [-140, -140])], right, 1, { car: true }).why, 'many');
{ const v = B.view([S, E, road({}, [30, 0], [30, 200])], way([0, -200], [0, 0], [30, 0], [30, 200]), 1, { car: true, next: 30 }); a.equal(v.why, 'twice'); near(v.path.at(-1)[1], Math.sqrt(v.r ** 2 - 15 ** 2), 3); }
{ const c = [...Array(13)].map((_, i) => [20 * Math.sin(i * Math.PI / 6), 20 - 20 * Math.cos(i * Math.PI / 6)]), v = B.view([S, road({ junction: 'roundabout' }, ...c), road({}, [0, 40], [0, 200])], way([0, -200], [0, 0], ...c.slice(1, 7), [0, 200]), 1, { car: true, ring: true, next: 63 }); a.equal(v.why, 'ring'); a.ok(v.r > 50 && v.roads.length >= 14); near(v.path[0][0], -20, 3); near(v.path.at(-1)[0], -20, 3); /* the picture has the middle of the circle's side in its middle */ }
// A bridge above that does not join is left out, and so is a footway for a car
a.equal(B.view([S, N, E, W, road({ bridge: 'yes' }, [-200, 20], [200, 20]), road({ highway: 'footway' }, [0, 0], [50, 50])], right, 1, { car: true }).roads.length, 4);
// The place of a turn that the route passes twice is the one at the right distance
{ const l = way([0, 0], [100, 0], [100, 100], [0, 100], [0, 0], [-50, 0]); a.equal(B.where(l, p(0, 0), 395), 4); a.equal(B.where(l, p(0, 0), 3), 0); a.equal(B.where(l, p(50, 50), 3), -1); a.equal(B.view([], l, 0), null); }
// It can be painted
{ let n = 0; const g = new Proxy({}, { get: (_, k) => (k === 'roundRect' ? undefined : () => { n++; }), set: () => true }); B.paint(g, B.view([S, E], right, 1, {}), 150); a.ok(n > 20); }
console.log('bend: ok');
