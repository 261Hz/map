const a = require('assert'), D = require('../src/drive-core.js');
const K = 111195, P = (x, y) => ({ lat: 40 + y / K, lon: -74 + x / (K * Math.cos(40 * Math.PI / 180)) });
// corners by number: a grid of blocks of 100 m; way(id, tags, corners)
const at = {}; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) at[i * 10 + j] = P(i * 100, j * 100);
const way = (id, tags, n) => ({ type: 'way', id, tags: { highway: 'residential', maxspeed: '25 mph', ...tags }, nodes: n, geometry: n.map(k => at[k]) });
const go = (els, f, t) => { const r = D.route(D.net(D.read(els)), f, t); return r && r.line.slice(1, -1).map(p => +Object.keys(at).find(k => Math.abs(at[k].lat - p.lat) < 1e-5 && Math.abs(at[k].lon - p.lon) < 1e-5)); };
const box = [way(1, { name: 'South' }, [0, 10, 20]), way(2, { name: 'East' }, [20, 21, 22]), way(3, { name: 'West' }, [0, 1, 2]), way(4, { name: 'North' }, [2, 12, 22])];
const from = P(50, 0), to = P(200, 150);
a.deepEqual(go(box, from, to), [10, 20, 21]);
a.deepEqual(go([way(1, { oneway: '-1' }, [0, 10, 20]), ...box.slice(1)], from, to), [0, 1, 2, 12, 22], 'one way, the other way round');
a.deepEqual(go([box[0], way(2, { oneway: 'yes' }, [22, 21, 20]), ...box.slice(2)], from, to), [0, 1, 2, 12, 22]);
const rel = (r, f, v, t, x = {}) => ({ type: 'relation', id: 9, tags: { type: 'restriction', restriction: r, ...x }, members: [{ type: 'way', role: 'from', ref: f }, { type: 'node', role: 'via', ref: v }, { type: 'way', role: 'to', ref: t }] });
a.deepEqual(go([...box, rel('no_left_turn', 1, 20, 2)], from, to), [0, 1, 2, 12, 22], 'a forbidden turn'); a.deepEqual(go([...box, rel('no_left_turn', 1, 20, 2, { except: 'motorcar' })], from, to), [10, 20, 21]);
a.deepEqual(go([...box, way(5, {}, [20, 30]), rel('only_straight_on', 1, 20, 5)], from, to), [0, 1, 2, 12, 22]);
a.deepEqual(go([...box, { type: 'node', id: 20, tags: { barrier: 'bollard' } }], from, to), [0, 1, 2, 12, 22], 'a bollard');
a.deepEqual(go([box[0], way(2, { motor_vehicle: 'no' }, [20, 21, 22]), ...box.slice(2)], P(50, 0), P(150, 200)), [0, 1, 2, 12]); a.equal(go([box[0]], from, P(0, 3000)), null);
a.deepEqual(go([...box, { type: 'node', id: 20, tags: { barrier: 'gate' } }], from, to), [10, 20, 21], 'a gate stands open'); a.deepEqual(go([...box, { type: 'node', id: 20, tags: { barrier: 'gate', access: 'private' } }], from, to), [0, 1, 2, 12, 22]); a.deepEqual(go([...box, { type: 'node', id: 20, tags: { barrier: 'bollard', motor_vehicle: 'yes' } }], from, to), [10, 20, 21]);
a.deepEqual(go([...box, { ...rel('no_left_turn', 1, 20, 2), tags: { type: 'restriction:motorcar', 'restriction:motorcar': 'no_left_turn' } }], from, to), [0, 1, 2, 12, 22]);
a.deepEqual(go([box[0], way(2, { access: 'destination' }, [20, 21, 22]), way(3, {}, [0, 1, 2]), way(4, {}, [2, 12, 22, 32])], P(150, 0), P(290, 200)), [10, 0, 1, 2, 12, 22], 'no short cut through a street for its own people'); a.deepEqual(go([box[0], way(2, { access: 'destination' }, [20, 21, 22]), ...box.slice(2)], from, to), [10, 20, 21], 'but to a place in it');
a(D.speed({ highway: 'unclassified', surface: 'gravel' }) < 26 && D.speed({ highway: 'service', service: 'parking_aisle' }) < 9 && !D.mayDrive({ highway: 'service', service: 'emergency_access' }) && !D.mayDrive({ highway: 'service', area: 'yes' }));
a(Math.abs(D.meters("13'6\"") - 4.115) < .01 && D.meters('3.5') === 3.5 && Math.abs(D.meters('10 ft') - 3.048) < 1e-9 && D.meters('default') === 0);
// a road on the map cannot be left where two only cross (a bridge): no shared corner
a.equal(go([way(1, {}, [0, 20]), { type: 'way', id: 2, tags: { highway: 'residential' }, nodes: [101, 102], geometry: [P(100, -300), P(100, 900)] }], P(20, 0), P(100, 800)), null);
// time: 25 mph less 15%, a light 10 s, a corner 5 s
{ const G = D.net(D.read([box[0]])), r = D.route(G, P(0, 0), P(200, 0)); a(Math.abs(r.sec - 200 / (25 * 1.609344 / 3.6 * .85)) < .3); const q = D.route(D.net(D.read([box[0], { type: 'node', id: 10, tags: { highway: 'traffic_signals' } }])), P(0, 0), P(200, 0)); a(Math.abs(q.sec - r.sec - 10) < .1); a(Math.abs(r.line.reduce((s, p) => s + p.s, 0) - r.sec) < 1e-6); }
a.equal(D.route(D.net(D.read([way(1, { toll: 'yes', name: 'Tunnel' }, [0, 10])])), P(10, 0), P(90, 0)).toll[0], 'Tunnel');
a.equal(Math.round(D.speed({ highway: 'motorway' })), 95); a(D.oneWay({ highway: 'residential', junction: 'roundabout' }) === 1 && D.oneWay({ highway: 'motorway' }) === 1 && D.oneWay({ highway: 'primary' }) === 0);
// other ways: round the block the other way, not the same with a small step aside
{ const G = D.net(D.read(box)), l = D.routes(G, P(0, 0), P(200, 200)); a.equal(l.length, 2); a(Math.abs(l[0].sec - l[1].sec) < 1); const south = l.map(r => r.edges.filter(e => e.w.id === 1).reduce((q, e) => q + e.d, 0) > 100); a(south[0] !== south[1]); a.equal(D.routes(G, P(50, 0), P(90, 0)).length, 1); a(Math.abs(l[1].line.reduce((s, p) => s + p.s, 0) - l[1].sec) < 1e-6 && Math.abs(l[1].sec - D.route(G, P(0, 0), P(200, 200)).sec) < 1, 'its time is its own, not the raised one'); }
// far and near
a.equal(D.plan([P(0, 0), P(8000, 8000)]).level, 1); a.equal(D.plan([P(0, 0), P(25000, 25000)]).level, 2); a.equal(D.plan([P(0, 0), P(90000, 60000)]).level, 3); a.equal(D.plan([P(0, 0), P(400000, 400000)]), null);
console.log('all drive-core checks passed');
