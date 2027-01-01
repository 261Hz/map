/* Ways between houses (src/gaps-core.js). */
const a = require('node:assert'), G = require('../src/gaps-core.js'), K = require('../src/route-core.js'), c = { lat: 50, lon: 8 }, pl = K.plane(c), box = (x, y, w, h) => ({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]].map(q => { const p = pl.from(q); return [p.lat, p.lon]; }) });
const two = [box(-12, 0, 10, 20), box(0, 0, 10, 20)], g = G.gaps(two, c); a.strictEqual(g.length, 1, JSON.stringify(g)); a.ok(Math.abs(g[0].w - 2) < .1 && g[0].m > 18 && g[0].m < 22 && g[0].open === 2 && !g[0].drawn, JSON.stringify(g[0]));
a.strictEqual(G.gaps([...two, box(-12, 21, 22, 8)], c).find(q => q.w > 1.9 && Math.abs(q.line[0].lon - 8) < 1)?.open !== 2 || G.gaps([...two, box(-12, 21, 22, 8)], c).length > 1, true); a.strictEqual(G.gaps([...two, box(-12, 20.1, 22, 8)], c)[0].open, 1, 'a house shuts one end');
a.strictEqual(G.gaps([box(-10.3, 0, 10, 20), box(0, 0, 10, 20)], c).length, 0, 'too narrow'); a.strictEqual(G.gaps([box(-20, 0, 10, 20), box(0, 0, 10, 20)], c).length, 0, 'a street'); a.strictEqual(G.gaps([box(-12, 0, 10, 4), box(0, 0, 10, 4)], c).length, 0, 'too short');
const row = [box(-12, 0, 10, 15), box(0, 0, 10, 15), box(-12, 16, 10, 15), box(0, 16, 10, 15)], r = G.gaps(row, c); a.ok(r.some(q => q.m > 28), 'two in a row are one way: ' + JSON.stringify(r.map(q => q.m)));
const w = [{ g: [pl.from([-1, -5]), pl.from([-1, 30])], t: { highway: 'footway' } }]; a.ok(G.gaps(two, c, w)[0].drawn, 'the map has it'); a.strictEqual(G.gaps(two, { lat: 50.1, lon: 8 }).length, 0);
console.log('gaps ok');
