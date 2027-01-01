/* What the voice says on the way: each turn early and just before it, the leaving of the route, and the state of the GPS; and that it is silent otherwise. */
const assert = require('node:assert'), P = require('../src/prompt-core.js'), K = require('../src/route-core.js');
// Distances as they are said
assert.equal(P.far(91, true), '300 feet'); assert.equal(P.far(5, true), '50 feet'); assert.equal(P.far(1609, true), '1 mile'); assert.equal(P.far(805, true), '0.5 miles'); assert.equal(P.far(47), '50 meters'); assert.equal(P.far(320), '300 meters'); assert.equal(P.far(980), '1 kilometer'); assert.equal(P.far(2440), '2.4 kilometers');
// Turns
const s = (turn, name = 'Elm Street', m = 500, o = {}) => ({ name, kind: 'residential', m, turn, dir: 90, lat: 41 + Math.random(), lon: -74, ...o });
assert.equal(P.act(s(90)), 'turn right onto Elm Street'); assert.equal(P.act(s(-30)), 'bear left onto Elm Street'); assert.equal(P.act(s(-150)), 'turn sharply left onto Elm Street'); assert.equal(P.act(s(178)), 'turn around onto Elm Street'); assert.equal(P.act(s(10)), ''); assert.equal(P.act(s(null)), 'head east on Elm Street');
assert.equal(P.act(s(90, 'רחוב הרצל')), 'turn right', 'a name that an English voice cannot read'); assert.equal(P.act(s(90, '', 9, { kind: 'path' })), 'turn right onto a path'); assert.equal(P.act(s(90, 'I 95;US 1')), 'turn right onto I 95'); assert.equal(P.act(s(90, 'Rue de l’Église')), 'turn right onto Rue de l’Église');
const ring = s(40, '', 30, { round: true }); assert.equal(P.act(ring, s(0)), 'enter the roundabout'); assert.equal(P.act(s(5), ring), 'leave the roundabout onto Elm Street');
// A drive at 15 m/s: 1 km, right, 900 m, left, 60 m, right, 500 m
const st = [s(null, 'Main Street', 1000), s(90, 'Elm Street', 900), s(-90, 'Oak Street', 60), s(90, 'Pine Street', 500)], ends = [1000, 1900, 1960, 2460];
{
  const v = P.make(), all = []; for (let m = 0; m < 2455; m += 15) { const go = ends.findIndex(e => m < e - 5); for (const x of v.turn({ steps: st, go, left: ends[go] - m, v: 15, mode: 'car', us: false })) all.push([m, x]); }
  assert.deepEqual(all.map(x => x[1]), ['Head east on Main Street.', 'In 450 meters, turn right onto Elm Street.', 'Turn right onto Elm Street.', 'In 450 meters, turn left onto Oak Street, then turn right onto Pine Street.', 'Turn left onto Oak Street, then turn right onto Pine Street.', 'Turn right onto Pine Street.', 'In 450 meters, you reach the end of the route.']);
  const near = all.find(x => x[1] === 'Turn right onto Elm Street.')[0]; assert.ok(near >= 865 && near <= 895, `eight seconds before the turn, not ${near}`);
}
// At a red light 45 m before the turn the speed is nothing, and it was told all the same
{ const v = P.make(); v.turn({ steps: st, go: 0, left: 700, v: 0, mode: 'car' }); assert.deepEqual(v.turn({ steps: st, go: 0, left: 45, v: 0, mode: 'car', us: true }), ['In 150 feet, turn right onto Elm Street.']); assert.deepEqual(v.turn({ steps: st, go: 0, left: 45, v: 0, mode: 'car', us: true }), []); }
// On foot the second time is at the place itself
{ const v = P.make(), q = (go, left) => v.turn({ steps: st, go, left, v: 1.3, mode: 'foot' }); assert.equal(q(0, 900).length, 1); assert.deepEqual(q(0, 300), []); assert.deepEqual(q(0, 38), ['In 40 meters, turn right onto Elm Street.']); assert.deepEqual(q(0, 25), []); assert.deepEqual(q(1, 900), ['Turn right onto Elm Street.']); assert.deepEqual(q(1, 880), []); assert.equal(v.now({ steps: st, go: 1, left: 880, v: 1, mode: 'foot' })[0], 'In 900 meters, turn left onto Oak Street.'); v.reset(); assert.equal(q(0, 900)[0], 'Head east on Main Street.'); }
// Going straight on is not told, and the voice switched on tells the turn after it
{ const l = [s(null), s(3, 'Elm Street North', 400), s(90, 'Oak Street')], v = P.make(); v.turn({ steps: l, go: 0, left: 100, v: 15, mode: 'car' }); assert.deepEqual(v.turn({ steps: l, go: 0, left: 50, v: 15, mode: 'car' }), []); assert.deepEqual(v.now({ steps: l, go: 0, left: 50, v: 15, mode: 'car' }), ['In 450 meters, turn right onto Oak Street.']); assert.deepEqual(P.make().turn({ steps: [], go: 0 }), []); }
// Off the route: after five seconds, once, and once when back
{ const v = P.make(); assert.deepEqual(v.off(70, 50, 0), []); assert.deepEqual(v.off(20, 50, 2000), []); assert.deepEqual(v.off(70, 50, 3000), []); assert.deepEqual(v.off(80, 50, 8000), ['You are 80 meters off the route.']); assert.deepEqual(v.off(120, 50, 9000), []); assert.deepEqual(v.off(40, 50, 10000), [], 'not yet clearly back'); assert.deepEqual(v.off(20, 50, 11000), ['You are back on the route.']); assert.deepEqual(v.off(10, 50, 12000), []); }
// The GPS: a state that lasts is told, and one that passes is not
{ const v = P.make(); assert.deepEqual(v.gps('ok', 0), []); assert.deepEqual(v.gps('lost', 1000), []); assert.deepEqual(v.gps('ok', 2000), []); assert.deepEqual(v.gps('jam', 3000), []); assert.deepEqual(v.gps('jam', 6000), ['Possible GPS interference. Turn directions are paused.']); assert.deepEqual(v.gps('jam', 9000), []); v.gps('ok', 10000); assert.deepEqual(v.gps('ok', 13000), ['The GPS is back.']); v.gps('false', 14000); assert.match(v.gps('false', 17000)[0], /does not agree/); }
// The pieces of a route keep a roundabout apart, though it has the name of the road
{ const w = { t: { name: 'Mill Road', highway: 'tertiary' } }, r = { t: { ...w.t, junction: 'roundabout' } }, p = (x, y, w) => ({ lat: 41 + y / 111195, lon: -74 + x / 83900, w }), l = K.steps([p(0, 0), p(100, 0, w), p(110, -10, r), p(120, 0, r), p(220, 0, w)]); assert.deepEqual(l.map(q => !!q.round), [false, true, false]); assert.ok(!('round' in l[0])); }
console.log('prompt: ok');
