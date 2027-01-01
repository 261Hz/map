/* Ways to choose from, on what the real engine gave for a real place (tools/router-test/run.sh writes tests/data/ways.json; map data © OpenStreetMap contributors, ODbL). node tests/ways.test.js */
const a = require('assert'), W = require('../src/ways-core.js'), J = require('./data/ways.json'), K = require('../src/route-core.js');
a.strictEqual(W.area({ lat: 42.6, lon: -74.1 }), 'W75_N40'); a.strictEqual(W.area({ lat: -33.8, lon: 151.2 }), 'E150_S35'); a.strictEqual(W.area({ lat: 0, lon: 0 }), 'E0_N0'); a.deepStrictEqual(W.areaBox('W75_N40'), [40, -75, 45, -70]); a.deepStrictEqual(W.areaBox('E150_S35'), [-35, 150, -30, 155]);
a.deepStrictEqual(W.areas([{ lat: 42, lon: -76 }, { lat: 42, lon: -69 }]).sort(), ['W70_N40', 'W75_N40', 'W80_N40'], 'the one between them too');
const w = Object.fromEntries(Object.keys(J).filter(k => k.includes(':')).map(k => [k, W.fromBrouter(J[k])]));
for (const [k, q] of Object.entries(w)) {
  const P = J[k].features[0].properties, sum = Object.values(q.facts.by).reduce((x, y) => x + y, 0); a(Math.abs(q.m - P['track-length']) < 12, `${k}: ${q.m} and ${P['track-length']}`); a(Math.abs(sum - q.m) < 1, `${k}: every meter is on some ground`); a(Math.abs(q.facts.firm + q.facts.soft + q.facts.unsaid - q.m) < 1);
  a.strictEqual(q.line.length, J[k].features[0].geometry.coordinates.length); a(q.line.slice(1).every(p => p.w?.t.highway), `${k}: every piece has its road`); a(Math.abs(q.line.reduce((s, p) => s + p.s, 0) - q.sec) < 3, `${k}: the seconds of the pieces make the whole`);
}
// The characters do what they say
const part = (q, ...g) => g.reduce((s, x) => s + (q.facts.by[x] || 0), 0) / q.m; a(part(w['foot:trails'], 'trail', 'track', 'foot') > part(w['foot:'], 'trail', 'track', 'foot') + .1, 'more trail'); a(part(w['foot:quiet'], 'main') < part(w['foot:'], 'main')); a(w['foot:firm'].facts.soft / w['foot:firm'].m < w['foot:trails'].facts.soft / w['foot:trails'].m, 'firmer'); a(part(w['car:'], 'trail', 'steps', 'foot') === 0, 'a car on roads');
a(W.same(w['foot:'], w['foot:gentle'])); a(!W.same(w['foot:'], w['foot:trails']));
// As points of a route: the pieces join, and together they are the way
{ const q = w['foot:trails'], from = { lat: 50.0075, lon: 8.703 }, to = { lat: 49.996, lon: 8.723 }, p = W.toPoints(q, from, to); a.strictEqual(p.length, 6); a.deepStrictEqual([p[0].lat, p[5].lon], [from.lat, to.lon]); for (let i = 2; i < p.length; i++) a.deepStrictEqual(p[i].via[0].slice(0, 2), p[i - 1].via[p[i - 1].via.length - 1].slice(0, 2)); a(Math.abs(p.slice(1).reduce((s, x) => s + x.m, 0) - q.m) < 1); a(p.slice(1).every(x => x.steps.length && x.via.length > 1)); }
// Through a place the user set: it stays where it is, and those added between are marked
{ const q = w['foot:trails'], mid = q.line[70], P = [{ lat: 50.0075, lon: 8.703 }, { lat: mid.lat, lon: mid.lon }, { lat: 49.996, lon: 8.723 }], p = W.route(q, P); const own = p.filter(x => !x.auto); a.strictEqual(own.length, 3); a(K.dist(own[1], mid) < .1); a.strictEqual(p.length, 5); a(Math.abs(p.slice(1).reduce((s, x) => s + x.m, 0) - q.m) < 1); }
a.strictEqual(W.fromBrouter({ features: [] }), null); a.strictEqual(W.fromBrouter('{}'), null);
// Valhalla: rounded points, a packed line, streets by name
{ const u = new URL(W.askValhalla([{ lat: 42.123456, lon: -74.123456 }, { lat: 42.2, lon: -74.2 }], 'car', W.KINDS.car[0])), q = JSON.parse(u.searchParams.get('json')); a.deepStrictEqual(q.locations[0], { lat: 42.1235, lon: -74.1235 }); a.strictEqual(q.costing_options.auto.use_highways, 0);
  const pack = l => { let s = '', y = 0, x = 0; const put = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } s += String.fromCharCode(v + 63); }; for (const [la, lo] of l) { put(Math.round(la * 1e6) - y); put(Math.round(lo * 1e6) - x); y = Math.round(la * 1e6); x = Math.round(lo * 1e6); } return s; };
  const r = W.fromValhalla({ trip: { status: 0, summary: { has_toll: true, has_highway: false }, legs: [{ shape: pack([[42, -74], [42.01, -74], [42.01, -74.01]]), maneuvers: [{ begin_shape_index: 0, end_shape_index: 1, time: 60, street_names: ['Mill Road'] }, { begin_shape_index: 1, end_shape_index: 2, time: 50, street_names: ['Hill Street'] }, { begin_shape_index: 2, end_shape_index: 2, time: 0 }] }] } });
  a.strictEqual(r.steps.length, 2); a.strictEqual(r.steps[1].name, 'Hill Street'); a(Math.abs(r.steps[1].turn + 90) < 1); a.strictEqual(r.sec, 110); a.strictEqual(r.facts, null, 'what it does not say is not made up'); a(r.toll && Math.abs(r.m - 1112 - 826) < 5); a.strictEqual(W.fromValhalla({ trip: { status: 1 } }), null); a.strictEqual(W.toPoints(r, r.line[0], r.line[2], 0)[1].steps[0].name, 'Mill Road'); }
// By bicycle: each profile of BRouter gives its own way, with a time of its own, and every character has an engine
for (const k of ['trekking:', 'gravel:', 'mtb:', 'fastbike-verylowtraffic:']) { const q = W.fromBrouter(J[k]); a(q.m > 2000 && q.sec > 240 && q.sec < 900, k); }
for (const k of W.KINDS.bike) a(W.fileOf('bike', k) && (k.set || k.k === 'short') && (k.v || k.k === 'signed')); a.equal(W.fileOf('car', W.KINDS.car[0]), 'car'); a.equal(W.fileOf('walk', W.KINDS.walk[0]), 'foot');
{ const u = k => JSON.parse(decodeURIComponent(W.askValhalla([{ lat: 50, lon: 8 }, { lat: 50.1, lon: 8 }], k === 'scooter' ? 'car' : 'bike', W.KINDS[k === 'scooter' ? 'car' : 'bike'].find(q => q.k === k)).split('json=')[1])); a.equal(u('mtb').costing, 'bicycle'); a.equal(u('scooter').costing, 'motor_scooter'); }
console.log('ways: ok');

// Further ways from Valhalla, the roundabout that it names, and the three ways of OSRM
{
  const a = require('node:assert'), W = require('../src/ways-core.js'), P = [{ lat: 50.00754, lon: 8.70304 }, { lat: 49.996, lon: 8.723 }], j = (k, o) => JSON.parse(decodeURIComponent(W.askValhalla(P, 'walk', W.KINDS.walk.find(q => q.k === k), o).split('json=')[1]));
  a.equal(j('short').costing_options.pedestrian.shortest, true); a.equal(j('lit').alternates, undefined); a.equal(j('lit', 1).alternates, 2);
  const trip = (n, type) => ({ trip: { status: 0, summary: {}, legs: [{ shape: n, maneuvers: [{ type, begin_shape_index: 0, end_shape_index: 1, time: 60, street_names: [] }] }] } }), one = '_p~iF~ps|U_ulLnnqC'; // two points, as Google's own example has them
  a.equal(W.fromValhalla({ ...trip(one, 26), alternates: [trip(one, 2)] }).steps[0].round, true); a.equal(W.fromValhalla({ ...trip(one, 26), alternates: [trip(one, 2)] }, 1).steps[0].round, undefined); a.equal(W.fromValhalla(trip(one, 2), 1), null);
  a.equal(W.askOsrm(P, 'walk'), 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/8.7030,50.0075;8.7230,49.9960?overview=false&geometries=geojson&steps=true&alternatives=3'); a.ok(!W.askOsrm([...P, P[0]], 'car').includes('alternatives')); a.ok(W.askOsrm(P, 'bike').includes('routed-bike'));
  const st = (name, type, dur, ...c) => ({ name, mode: 'walking', duration: dur, maneuver: { type }, geometry: { coordinates: c } }), r = W.fromOsrm({ code: 'Ok', routes: [{ duration: 130, legs: [{ summary: 'Mill Road, Hill Street', steps: [st('Mill Road', 'depart', 60, [8, 50], [8.001, 50]), st('', 'roundabout', 10, [8.001, 50], [8.0012, 50.0001]), st('Hill Street', 'exit roundabout', 60, [8.0012, 50.0001], [8.0012, 50.001]), st('', 'arrive', 0, [8.0012, 50.001], [8.0012, 50.001])] }] }] });
  a.equal(r.length, 1); a.deepEqual(r[0].steps.map(s => [s.name, !!s.round]), [['Mill Road', false], ['', true], ['Hill Street', false]]); a.equal(r[0].by, 'Mill Road, Hill Street'); a.ok(Math.abs(r[0].line.reduce((s, p) => s + p.s, 0) - 130) < .01); a.deepEqual(W.fromOsrm({ code: 'NoRoute' }), []); a.equal(W.toPoints(r[0], r[0].line[0], r[0].line.at(-1), 0)[1].steps[1].round, true);
  console.log('more engines: ok');
}

// Out of an area that is to be avoided, by the real engine on the phone
{ const T = require('../src/tour-core.js'), no = [{ name: 'x', polys: [[[49.9984,8.7094],[49.9984,8.711],[49.9994,8.711],[49.9994,8.7094]]] }], r = W.fromBrouter(J['foot:around']); a.deepStrictEqual(T.broken(w['foot:'].line, no), ['x']); a.deepStrictEqual(T.broken(r.line, no), []); }
