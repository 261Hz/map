// What the pages share: places, fetching, warnings, and the Travel map's data
const a = require('node:assert'), fs = require('node:fs'), P = require('../src/place-core.js'), N = require('../src/net-core.js'), S = require('../src/severe-core.js');
globalThis.tzlookup = require('@photostructure/tz-lookup');
// places
a.deepStrictEqual(P.parseCoords('40.63, -73.98'), [40.63, -73.98]); a.strictEqual(P.parseCoords('a shop'), null);
{ const q = P.parseCoords('40°37\'48"N 73°58\'48"W'); a.ok(Math.abs(q[0] - 40.63) < 1e-9 && Math.abs(q[1] + 73.98) < 1e-9); }
a.strictEqual(P.tzAt(31.778, 35.235), 'Asia/Jerusalem'); a.strictEqual(P.tzAt(51.5, -.1276), 'Europe/London');
a.strictEqual(new Date(P.tzTo('2026-07-01T12:00', 'America/New_York')).toISOString(), '2026-07-01T16:00:00.000Z');
a.strictEqual(new Date(P.tzTo('2026-12-31T12:00', 'America/New_York')).toISOString(), '2026-12-31T17:00:00.000Z');
a.ok(P.inUS(40.6, -74) && !P.inUS(31.8, 35.2));
// a storm's outline and a file's time
a.strictEqual(S.ringsOf({ type: 'MultiPolygon', coordinates: [[[1]], [[2]]] }).length, 2); a.deepStrictEqual(S.ringsOf(null), []);
a.strictEqual(S.psTime('MRMS_PROBSEVERE_20261231_140200.json'), Date.UTC(2026, 11, 31, 14, 2));
(async () => {
  // Open-Meteo's limit: nothing more is asked until it ends, and then the page is told, once. This file starts no page's work by itself
  const kept = new Map(), req = v => { const q = { result: v }; setTimeout(() => q.onsuccess?.(), 0); return q; };
  const store = { get: k => ({ result: kept.get(k) }), put: (v, k) => { kept.set(k, v); return {}; }, delete: k => { kept.delete(k); return {}; }, getAllKeys: () => ({ result: [...kept.keys()] }) };
  globalThis.indexedDB = { open: () => req({ transaction: () => { const t = { objectStore: () => store }; setTimeout(() => t.oncomplete?.(), 0); return t; } }) };
  let asked = 0, told = 0, limited = true, wx = true; const wait = [], st = globalThis.setTimeout, ct = globalThis.clearTimeout;
  globalThis.fetch = async () => { asked++; return limited ? { ok: false, status: 429, json: async () => ({ reason: 'Minutely API request limit exceeded.' }) } : { ok: true, status: 200, json: async () => ({ v: 1 }) }; };
  const net = N.make({ NATIVE: false, CP: {}, dlog() {}, netWx: () => wx, kmBetween: P.kmBetween, limitOver: () => told++ }), url = la => `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=-74&hourly=x`;
  globalThis.setTimeout = (f, ms) => ms > 40000 ? (wait.push([f, ms]), wait.length) : st(f, ms); globalThis.clearTimeout = () => {};
  await a.rejects(net.getJSON(url(40)), /429 minute limit/); await a.rejects(net.getJSON(url(50)), /429/); a.strictEqual(asked, 1); a.strictEqual(told, 0); a.strictEqual(wait.length, 1);
  wait[0][0](); a.strictEqual(told, 1); globalThis.setTimeout = st; globalThis.clearTimeout = ct;
  net.OM.stop = {}; limited = false; a.deepStrictEqual(await net.getJSON(url(40)), { v: 1 }); a.strictEqual(asked, 2);
  a.deepStrictEqual(await net.getJSON(url('40.01')), { v: 1 }); a.strictEqual(asked, 2, 'a place within 3 km uses the copy');
  // weather switched off in Privacy is not asked for
  wx = false; await a.rejects(net.getJSON(url(10)), /switched off/); a.strictEqual(asked, 2);
  await a.rejects(net.getRange('https://noaa-mrms-pds.s3.amazonaws.com/x', 0, 5), /switched off/); a.strictEqual(asked, 2);
  a.deepStrictEqual(await net.getJSON(`${url(40)}&timezone=auto`), { v: 1 }, 'the zone and height of a place are no weather'); asked = 2;
  // the shared files know of no page
  for (const f of ['place-core', 'net-core', 'severe-core', 'travel-host']) { const s = fs.readFileSync(`${__dirname}/../src/${f}.js`, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''); for (const w of ['loadWeather', 'showTab', 'goPage', 'renderToday', 'PMTravelUI', 'S\\.loc', 'S\\.opt', '\\$\\(']) a.ok(!new RegExp(`(?<![\\w.])${w}`).test(s), `${f} reaches into the page: ${w}`); }
  console.log('all checks of the shared files passed');
})().catch(e => { console.error(e); process.exit(1); });
