// Which official photograph reaches a place, the addresses of its tiles, and the editions of the world picture
'use strict';
const a = require('node:assert/strict'), A = require('../src/aerial-core.js');
const id = (la, lo) => A.at(la, lo)?.id ?? null;
// cities inside, and neighbors that must not be taken in
for (const [la, lo, x] of [[42.6326, -74.1903, 'us-ny'], [42.65, -73.75, 'us-ny'], [40.92, -72.66, 'us-ny'], [40.73, -74.17, null], [39.37, -76.72, 'us-md'], [48.8566, 2.3522, 'fr'], [52.37, 4.9, 'nl'], [47.37, 8.54, 'ch'], [40.4168, -3.7038, 'es'], [48.2082, 16.3738, 'at'], [50.0755, 14.4378, 'cz'], [35.6812, 139.7671, 'jp'], [-33.8688, 151.2093, 'au-nsw'], [-34.6, -58.38, 'ar'], [39.95, -75.16, 'us-phl'], [31.7781, 35.2354, null], [51.5, -.12, null], [55.75, 37.6, null], [0, 0, null]]) a.equal(id(la, lo), x, `${la}, ${lo}`);
// every address is whole: https, and nothing left to fill in
for (const q of A.ALL) { const u = A.url(q, 17, 66384, 45090); a.ok(u.startsWith('https://') && !/[{}]/.test(u), u); a.ok(q.by && q.z >= 17 && q.at.length); }
// rows from the south, and a box in meters: tile 0/0/0 is the whole world
a.match(A.url(A.ALL.find(q => q.id === 'es'), 17, 64188, 49420), /17\/64188\/81651/);
const ny = A.ALL.find(q => q.id === 'us-ny'), box = /bbox=([^&]+)/.exec(A.url(ny, 0, 0, 0))[1].split(',').map(Number); a.ok(Math.abs(box[0] + 20037508.343) < .01 && Math.abs(box[3] - 20037508.343) < .01);
a.match(A.url(ny, 18, 1, 1, 2004), /wms\/2004\/MapServer/); a.ok(ny.years.includes(2000) && !ny.years.includes(2019));
// the editions: newest first, and what has no day is left out
a.deepEqual(A.editions({ 10: { itemTitle: 'World Imagery (Wayback 2014-02-20)' }, 12718: { itemTitle: 'World Imagery (Wayback 2026-12-17)' }, 5: {}, x: { itemTitle: '2020-01-01' } }), [{ id: '12718', day: '2026-12-17' }, { id: '10', day: '2014-02-20' }]);
a.deepEqual(A.editions(null), []);
console.log('aerial ok');
