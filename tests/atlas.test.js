/* The maps of a place (src/atlas-core.js). */
const a = require('node:assert'), M = require('../src/atlas-core.js'), T = require('../src/topo-core.js');
const ids = (la, lo) => M.at(la, lo).map(q => q.id);
a.ok(M.ALL.length > 250); a.ok(M.ALL.every(q => q.name && q.url.startsWith('https://') && q.at.length && M.KINDS.includes(q.kind) && q.z >= 5));
a.ok(!M.ALL.some(q => /apikey|access_token/i.test(q.url)), 'no keys'); a.strictEqual(new Set(M.ALL.map(q => q.id)).size, M.ALL.length);
a.ok(ids(31.8, 35.2).includes('at-il-he')); a.ok(!ids(31.8, 35.2).includes('at-us-noaa')); a.ok(ids(41.2, -74).includes('at-us-oldtopo')); a.ok(ids(46.6, 8).includes('at-ch-dufour')); a.ok(ids(-33.8, 151).some(i => i.includes('nsw'))); a.ok(ids(55.95, -3.19).filter(i => i.includes('edinburgh')).length >= 3, 'old plans of a town'); a.ok(ids(-34.6, -58.4).length > 3);
a.ok(M.holds('at-il-he', 31.8, 35.2) && !M.holds('at-il-he', 41, -74) && M.holds('topo', 0, 0));
// each of them is a base map, and the short list stays short
a.ok(T.LAYERS['at-rocks'].url); a.ok(T.bases(true).length < 10 && T.bases(false).every(L => !L.more));
// the tile in every form of address
a.strictEqual(T.urlOf('at-rocks', 3, 2, 1), 'https://tiles.macrostrat.org/carto/3/2/1.png'); a.ok(T.urlOf('at-us-noaa', 1, 0, 0).includes('BBOX=-20037508.343,0.000,0.000,20037508.343&')); M.mine([{ id: 'my-1', name: 'x', url: 'https://a.b/{z}/{x}/{-y}.png', z: 15 }]); a.strictEqual(T.urlOf('my-1', 3, 2, 1), 'https://a.b/3/2/6.png'); M.mine([]); a.ok(!T.LAYERS['my-1']);
a.ok(M.ALL.every(q => !/[{}]/.test(T.urlOf(q.id, Math.max(8, q.min || 0), 5, 5))), 'nothing is left open in an address');
a.ok(T.urlOf('at-today', 3, 2, 1).includes(`/${new Date(Date.now() - 864e5).toISOString().slice(0, 10)}/`), 'the picture of yesterday');
// addresses as people write them
const u = s => M.address(s); a.strictEqual(u('https://{s}.x.org/${z}/${x}/${y}{r}.png').url, 'https://a.x.org/{z}/{x}/{y}.png'); a.strictEqual(u('tms[3,18]:https://{switch:a,b}.x.org/{zoom}/{x}/{-y}.jpg').url, 'https://a.x.org/{z}/{x}/{-y}.jpg'); a.strictEqual(u('http://x.org/{z}/{x}/{y}.png').why, 'http'); a.strictEqual(u('https://x.org/map').why, 'form'); a.ok(u('https://x.org/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=a&CRS=EPSG:4326&BBOX=1,2,3,4').url.endsWith('CRS=EPSG:3857&BBOX={bbox}&WIDTH=256&HEIGHT=256'));
