/* Roads seen from the air, on a small file laid out like the real ones. */
const assert = require('node:assert'), { readFileSync } = require('node:fs');
(async () => {
  const A = await import('../src/airroads-entry.mjs'), u = readFileSync(`${__dirname}/data/airroads.parquet`), asked = [], file = { byteLength: u.length, slice: async (a, b) => { asked.push([a, b ?? u.length]); const q = u.subarray(a, b); return q.buffer.slice(q.byteOffset, q.byteOffset + q.length); } };
  const m = await A.head(file), box = [33.99, -5.01, 34.015, -4.98], p = A.pieces(m, box); assert.equal(p.length, 1, 'only the piece that touches the map'); assert.ok(p[0].bytes > 0 && p[0].to === 2); assert.equal(A.pieces(m, [0, 0, 1, 1]).length, 0);
  const r = await A.roads(file, m, p, box); assert.equal(r.length, 2); assert.deepEqual(r[0], { g: [{ lat: 34, lon: -5 }, { lat: 34, lon: -4.999 }], w: 10.5 });
  // The first lies on a road of OpenStreetMap, a few meters beside it; the second does not
  const ways = [{ t: { highway: 'residential' }, g: [{ lat: 34.00005, lon: -5.01 }, { lat: 34.00005, lon: -4.98 }] }, { t: { waterway: 'river' }, g: [{ lat: 34.01, lon: -5 }, { lat: 34.02, lon: -4.99 }] }], w = A.missing(r, ways); assert.equal(w.length, 1); assert.equal(w[0].w, 8);
  console.log('airroads: ok');
})().catch(e => { console.error(e); process.exit(1); });
