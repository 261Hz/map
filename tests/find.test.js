/* Finding things by what they are (src/find-core.js). */
const a = require('node:assert'), F = require('../src/find-core.js'), P = require('../src/place-core.js');
const T = id => F.THINGS.find(q => q.id === id), box = [41.1, -74.1, 41.3, -73.9];
a.strictEqual(new Set(F.THINGS.map(q => q.id)).size, F.THINGS.length); a.ok(F.THINGS.every(q => q.en && q.he && q.tags.length));
// the questions
let q = F.ask([T('spring')], box, 0, 300); a.strictEqual(q, '[out:json][timeout:40];(nwr["natural"="spring"](41.1000,-74.1000,41.3000,-73.9000);nwr["man_made"="water_well"](41.1000,-74.1000,41.3000,-73.9000););out tags center 300;');
q = F.ask([T('wtower'), T('cross')], box, 200, 300); a.ok(q.includes('nwr.a0(around.a1:200)->.r0;nwr.a1(around.r0:200)->.r1;(.r0;.r1;);out tags center 300;'), q); a.ok(q.includes('["railway"~"^(level_crossing|crossing)$"]'));
a.ok(F.ask([T('empty')], box, 0, 9).includes('[~"^(abandoned|disused):'));
// typed tags
a.deepStrictEqual(F.own('man_made=tower height'), ['man_made=tower', 'height']); a.deepStrictEqual(F.own('name="Old Mill", building'), ['name=Old Mill', 'building']); a.strictEqual(F.own('bridge!=yes'), null, 'only what a thing is not would be everything'); a.strictEqual(F.own(''), null); a.strictEqual(F.own('water tower?'), null);
a.ok(F.ask([{ all: ['name=a"b', 'x!=1|2'] }], box, 0, 9).includes('["name"="a\\"b"]["x"!~"^(1|2)$"]'));
// someone's own question
q = F.raw('node[natural=peak]({{bbox}});out;', box); a.strictEqual(q, '[out:json][timeout:40];node[natural=peak](41.1000,-74.1000,41.3000,-73.9000);out center;'); a.ok(F.raw('[out:xml][timeout:9];way[x]({{bbox}});out body;', box).startsWith('[out:json][timeout:9];')); a.ok(F.raw('[timeout:9];way[x]({{bbox}});out geom;', box).endsWith('out geom;'));
// the answers, in the form in which Overpass gives them
const els = [{ type: 'node', id: 1, lat: 41.2, lon: -74, tags: { man_made: 'water_tower', name: 'North' } }, { type: 'way', id: 2, center: { lat: 41.201, lon: -74 }, tags: { railway: 'level_crossing' } }, { type: 'node', id: 3, lat: 41.25, lon: -74, tags: { man_made: 'water_tower' } }, { type: 'node', id: 1, lat: 41.2, lon: -74, tags: { man_made: 'water_tower' } }, { type: 'node', id: 4, lat: 41.2, lon: -74.0005, tags: { railway: 'crossing' } }, { type: 'node', id: 5, lat: 41.2, lon: -74, tags: { shop: 'x' } }];
const l = F.read(els, [T('wtower'), T('cross')]); a.deepStrictEqual(l.map(p => p.key), ['node/1', 'way/2', 'node/3', 'node/4']); const g = F.together(l, 2, 200); a.strictEqual(g.length, 1); a.strictEqual(g[0].all[1].key, 'node/4', 'the nearest one'); a.ok(Math.abs(g[0].far - 42) < 2, g[0].far);
// along a way
const w = [{ lat: 41, lon: -74 }, { lat: 41.1, lon: -74 }]; const s = F.along(w, [{ lat: 41.08, lon: -74.001 }, { lat: 41.02, lon: -74.002 }, { lat: 41.05, lon: -74.2 }], 300); a.strictEqual(s.length, 2); a.ok(Math.abs(s[0].at - 2224) < 15 && Math.abs(s[0].off - 168) < 3, JSON.stringify(s[0]));
// notes, encyclopedia and photographs, as their servers answered on Dec 31, 2026
const n = F.notes({ features: [{ geometry: { coordinates: [-73.97, 40.75] }, properties: { id: 7, date_created: '2026-12-29 23:24:06 UTC', comments: [{ text: 'The gate is gone\n#organicmaps android' }] } }] }); a.deepStrictEqual([n[0].name, n[0].day], ['The gate is gone', '2026-12-29']);
const k = F.wiki({ query: { pages: { 127099: { pageid: 127099, title: 'Thiells, New York', coordinates: [{ lat: 41.2075, lon: -74.0069 }], description: 'Census-designated place' }, 5: { pageid: 5, title: 'no place' } } } }, 'en'); a.strictEqual(k.length, 1); a.strictEqual(k[0].url, 'https://en.wikipedia.org/?curid=127099');
const ph = F.photos({ query: { pages: { 2: { pageid: 2, title: 'File:Old bridge.jpg', coordinates: [{ lat: 1, lon: 2 }], imageinfo: [{ thumburl: 'https://t/x.jpg', descriptionurl: 'https://c/x', extmetadata: { Artist: { value: '<a href="x">A. Moses</a>' }, LicenseShortName: { value: 'Public domain' } } }] } } } }); a.strictEqual(ph[0].sub, 'A. Moses, Public domain'); a.strictEqual(ph[0].name, 'Old bridge');
// pasted lists
const p = F.paste('name,lat,lon\nOld mill, 41.20123, -74.01234\n41.5 N 74.25\n41.5012° N, 74.2512° W\nhttps://www.google.com/maps/place/Blue+Lake/@41.3001,-74.1002,15z\nCamp: 18TWL8040062000\nsomewhere 12', P.parseCoords);
a.deepStrictEqual(p.l.slice(0, 1), [{ lat: 41.20123, lon: -74.01234, name: 'Old mill' }]); a.ok(p.l.some(x => x.lon === -74.2512 && x.name === '')); a.ok(p.l.some(x => x.name === 'Blue Lake' && x.lat === 41.3001)); a.deepStrictEqual(p.bad.slice(-1), ['somewhere 12']);
// who asks is not told where exactly someone is
const b = F.around({ lat: 41.20123, lon: -74.01234 }, 2000); a.ok(Math.abs((b[0] + b[2]) / 2 - 41.2) < 1e-9 && b[0] < 41.20123 - 2000 / 111195);
// A live camera leads to its picture, and only an address of the web is taken
{ const r = F.read([{ type: 'node', id: 1, lat: 1, lon: 2, tags: { man_made: 'surveillance', 'contact:webcam': 'https://example.org/c.jpg' } }, { type: 'node', id: 2, lat: 1, lon: 2.1, tags: { webcam: 'javascript:alert(1)' } }], [T('cam')]); a.ok(r.some(q => q.cam && q.url === 'https://example.org/c.jpg') && !r.some(q => /javascript/.test(q.url || '')), JSON.stringify(r)); }
