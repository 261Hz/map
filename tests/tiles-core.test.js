// Building tiles, read from an archive written by other programs (pmtiles + mapbox_vector_tile for Python).
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), T = require('../src/tiles-core.js');
const u8 = new Uint8Array(fs.readFileSync(__dirname + '/fixtures/buildings.pmtiles')), kx = 111320 * Math.cos(40.7 * Math.PI / 180), off = b => [(b.pts[0][0] - 40.7) * 110540, (b.pts[0][1] + 74) * kx];
(async () => {
  for (const [q, id] of [[[0, 0, 0], 0], [[1, 1, 0], 4], [[3, 5, 2], 76], [[14, 4824, 6160], 138128917], [[14, 16383, 16383], 268435455]]) assert.equal(T.tileId(...q), id, `tile number ${q}`);
  const pm = await T.open(async (o, l) => u8.slice(o, o + l)), b = await T.buildings(pm, 40.7, -74, 450);
  assert.equal(b.length, 3, 'underground is skipped'); const a = b.find(x => x.h === 17.5), f = b.find(x => x.est && x.h); assert.ok(a && !a.est); assert.ok(Math.abs(f.h - 9.3) < 1e-9, 'three floors'); assert.ok(b.some(x => x.h == null));
  assert.ok(Math.abs(off(a)[0] - 50) < 1 && Math.abs(off(a)[1]) < 1, 'in the right place: ' + off(a)); assert.equal(await pm.tile(14, 1, 1), null);
  const sq = (n, e, s, o) => ({ ...o, name: '', pts: [[n, e], [n, e + s], [n + s, e + s], [n + s, e], [n, e]].map(([y, x]) => [40.7 + y / 110540, -74 + x / kx]) });
  const m = T.merge([sq(51, 1, 18, { h: 6, est: true }), sq(-80, 30, 15, { h: 21, est: false })], b);
  assert.equal(m.blds[0].h, 17.5); assert.equal(m.blds[0].est, false); assert.equal(m.blds[1].h, 21, 'a height mapped in OpenStreetMap is kept'); assert.equal(m.heights, 1); assert.equal(m.added, 1); assert.equal(m.blds.length, 3);
  await assert.rejects(T.open(async () => new Uint8Array(127)), /not a PMTiles/);
  console.log('all tiles-core checks passed');
})().catch(e => { console.error(e); process.exit(1); });
