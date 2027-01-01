/* A picture laid on the map. */
const assert = require('node:assert'), P = require('../src/paper-core.js'), D = Math.PI / 180;
// A picture 1000 by 800, turned by 20 degrees, each of its points 4 flat meters wide
const [x0, y0] = P.flat(41, -74), at = (px, py, k = 1) => { const c = Math.cos(20 * D), s = Math.sin(20 * D), x = px * 4 * k, y = -py * 4, X = x0 + x * c - y * s, Y = y0 + x * s + y * c; return { px, py, lon: X / 6378137 / D, lat: Math.atan(Math.sinh(Y / 6378137)) / D }; }, near = (a, b) => assert.ok(Math.abs(a.lat - b.lat) < 1e-8 && Math.abs(a.lon - b.lon) < 1e-8, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
{ const q = P.lay([at(0, 0), at(900, 700)]); near(P.where(q.m, 300, 500), at(300, 500)); assert.ok(q.worst < 1e-3 && !q.checked); }
// Stretched one way: three places find it, a fourth that is wrong is seen
{ const q = P.lay([at(0, 0, 1.2), at(900, 50, 1.2), at(200, 700, 1.2)]); near(P.where(q.m, 500, 500), at(500, 500, 1.2)); const w = at(800, 700, 1.2); w.lat += .002; const e = P.lay([at(0, 0, 1.2), at(900, 50, 1.2), at(200, 700, 1.2), w]); assert.ok(e.checked && e.worst > 40); }
// Three in a line are treated as two; one alone, or one spot twice, is nothing
{ const q = P.lay([at(0, 0), at(100, 100), at(500, 500)]); near(P.where(q.m, 500, 0), at(500, 0)); assert.equal(P.lay([at(0, 0)]), null); assert.equal(P.lay([at(5, 5), at(5, 5)]), null); }
console.log('paper: ok');
