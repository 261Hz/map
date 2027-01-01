/*
 * What the Travel map asks for: the ground, roads, land, warnings, aircraft, and the areas kept for use with no signal. Shared, so that the map can stand in an app of its own.
 * make(env): env.net (src/net-core.js), env.place (PMPlace.make), env.dlog, env.lang(), env.loc(), env.fix() (where the phone is), env.us() (miles and Fahrenheit?),
 * env.netWx() (may weather be asked for?), env.tzSay(ms, zone), env.packs() (other areas whose heights must stay). `host()` is read anew at each drawing, since the switches may have changed.
 */
// The wrapper: in Node (the tests) this file is a module; in the app it hangs its functions on the page as PMTravelHostData.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMTravelHostData = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = 864e5, IEM = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/';
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  // the list as it stands at this moment: every airplane carried on along its course since it was heard
  const planesNow = (P, me, far) => { const dt_ = (Date.now() - P.at)/1000; return PMPlanes.around({ac:P.l.map(x => ({...x, seen_pos:(x.seen_pos ?? 1e9) + dt_}))}, me, {geoid:(a, b) => PMGeoid.at(a, b), blind:x => PMPlanes.blind(x), old:75, far}); };
  function make(env){
    const {IDB, getJSON, getDoc, getTxt, getBytes, again, demBytes, demPng, demFine} = env.net, {placeSearch:find_} = env.place, {inUS, tzTo, tzAt, kmBetween, parseCoords} = PMPlace, {HAZ_HE, ringsOf} = PMSevere, A = window.Astronomy;
    const obsAt = (lat, lon, ele = 0) => new A.Observer(lat, lon, ele);
    const planesAsk = async (lat, lon, nm) => { let err; const a = lat.toFixed(1), o = lon.toFixed(1); for (const u of [`https://opendata.adsb.fi/api/v3/lat/${a}/lon/${o}/dist/${nm}`, `https://api.adsb.lol/v2/lat/${a}/lon/${o}/dist/${nm}`]) try { let j = await getDoc(u); if (typeof j === 'string') j = JSON.parse(j); if (Array.isArray(j?.ac) || Array.isArray(j?.aircraft)) return {l:j.ac || j.aircraft, at:Date.now(), by:new URL(u).host.replace(/^(opendata|api)\./, '')}; throw new Error('another answer'); } catch(e) { err = e; env.dlog('net', `airplanes near by, ${new URL(u).host}: ${e.message || e}`); } throw err; };
    // ---------- the Travel map: areas kept for use with no signal, and whose land it is ----------
    async function tvOsm(b, ask = PMRoute.query, read = PMRoute.lines, ms = 75000){
      let last; for (const [n, url] of [...OVERPASS, ...OVERPASS].entries()) { if (n === OVERPASS.length) { if (!navigator.onLine) break; await new Promise(r => setTimeout(r, 1e4)); } // all of them busy: they ask to wait ten seconds, once
        try { const r = await env.net.request(`${url}?data=${encodeURIComponent(ask(b))}`, { timeoutMs: ms }), x = await r.text(); if (!r.ok || !x.trim().startsWith('{')) throw new Error(`HTTP ${r.status}`); const j = JSON.parse(x); if (!Array.isArray(j.elements) || /error|timed out/i.test(j.remark || '')) throw new Error(j.remark || 'no data'); return read(j.elements); } catch(e) { last = e; env.dlog('net-fail', `trails ${new URL(url).hostname}: ${e.message}`); } }
      throw last;
    }
    const tvAreas = async () => await IDB.get('travelareas').catch(() => null) || [];
    /** One square of the land map: {at, u}. Kept 60 days, and used after that too when there is no signal; the 60 squares used last stay, those of a saved area as long as the area. */
    async function tvCell(kind, st, key){
      const id = `${kind}:${st || 'US'}:${key}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < (kind === 'fire' ? D/24 : 60*D) || !navigator.onLine && kind !== 'fire')) return c; // a fire of yesterday is not shown as today's
      const b = PMLand.cellBox(kind, key), s = PMLand.STATES.find(q => q.id === st), u = [], seen = new Set(); let from = 0;
      try {
        for (let page = 0; ; page++) {
          if (page > 11) throw new Error('too many'); const ac = new AbortController(), tid = setTimeout(() => ac.abort(), 45000); let j;
          try { j = await getJSON(kind === 'land' ? PMLand.landUrl(b, from) : kind === 'fire' ? PMLand.fireUrl(b, from) : PMLand.lotsUrl(s, b, from), {signal:ac.signal}); } finally { clearTimeout(tid); }
          if (!Array.isArray(j.features)) throw new Error(j.error?.message || 'no data'); // an error comes with status 200
          for (const f of j.features) { const i = f.id ?? f.properties?.OBJECTID; if (seen.has(i)) continue; seen.add(i); const x = kind === 'land' ? PMLand.landOf(f, b) : kind === 'fire' ? PMLand.fireOf(f, b) : PMLand.lotOf(f, b); if (x) u.push(x); }
          if (!PMLand.more(j) || !j.features.length) break; from += j.features.length;
        }
      } catch(e) { env.dlog('net-fail', `${id}: ${e.name === 'AbortError' ? 'timed out' : e.message}`); if (c && kind !== 'fire') return c; throw e; }
      const o = {at:Date.now(), u}; await IDB.set(id, o).catch(() => {}); tvIdx = tvIdx.then(async () => { const l = [id, ...(await IDB.get('landidx') || []).filter(x => x !== id)], keep = new Set((await tvAreas()).flatMap(a => a.cells)); let n = 0; const stay = []; for (const x of l) { if (keep.has(x) || n++ < 60) stay.push(x); else await IDB.del(x); } await IDB.set('landidx', stay); }).catch(() => {}); return o;
    }
    let tvIdx = Promise.resolve();
    /** Keeps what the map needs round a place. Each part stands for itself: what did not come is written down as missing. say(name, done, of) */
    async function tvAreaSave(name, b, o, say){
      // A saved area begins as an empty list. Each part of it is fetched by itself, so that one failure does not lose the rest; what failed is written down.
      const id = `a${Date.now().toString(36)}`, a = {id, name, b, auto:!!o.auto, at:Date.now(), has:{}, cells:[], dem:[], miss:[]}, part = async (k, f) => { try { await f(); a.has[k] = true; } catch(e) { a.miss.push(k); env.dlog('net-fail', `area ${k}: ${e.message}`); } };
      await part('trails', async () => { say('trails'); const w = await tvOsm(b); await IDB.set(`area:${id}:osm`, w); });
      await part('danger', async () => { say('danger'); await IDB.set(`area:${id}:dng`, await tvOsm(b, PMRoute.queryDanger)); });
      await part('help', async () => { say('help'); await IDB.set(`area:${id}:help`, await tvOsm(b, PMRoute.queryHelp, PMRoute.help)); });
      // The roads for cars, with their forbidden turns
      if (!o.auto) await part('roads', async () => { say('roads'); await IDB.set(`area:${id}:roads`, await tvOsm(b, PMDrive.all, PMDrive.read, 120000)); });
      // Landmarks with their outlines, so that a route past them can be made with no signal
      if (!o.auto) await part('places', async () => { say('places'); const l = await tvOsm(b, () => PMTour.askAll(b), x => x, 120000); if (l.length >= PMTour.ALL) throw new Error('too many'); await IDB.set(`area:${id}:places`, PMTour.places(l)); });
      // The heights: every tile of zoom 13 over the area
      await part('heights', async () => { const n = 2 ** 13, X = lo => Math.floor((lo + 180)/360*n), Y = la => Math.floor((1 - Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n), l = []; for (let x = X(b[1]); x <= X(b[3]); x++) for (let y = Y(b[2]); y <= Y(b[0]); y++) l.push(`13/${x}/${y}`); let i = 0; for (const k of l) { say('heights', ++i, l.length); await demBytes(k, true); a.dem.push(k); } });
      // The drawn map, down to the houses. Its server asks that each such download be begun by a person, and be no larger than 3000 squares
      if (!o.auto) await part('map', async () => { const l = PMVector.squares(b); if (l.length > 3000) throw new Error('too many'); a.vec = []; let i = 0; for (let n = 0; n < l.length; n += 4) await Promise.all(l.slice(n, n + 4).map(async k => { await tvSquare(k, true); a.vec.push(`vec:${k}`); say('map', ++i, l.length); })); });
      if (o.us) await part('land', async () => { const l = PMLand.cellsIn('land', b); let i = 0; for (const k of l) { say('land', ++i, l.length); await tvCell('land', '', k); a.cells.push(`land:US:${k}`); } });
      const st = o.us ? PMLand.statesAt(b) : [];
      if (o.lots && st.length) await part('lots', async () => { const l = st.flatMap(s => PMLand.cellsIn('lots', b).filter(k => PMLand.touches(PMLand.cellBox('lots', k), s.box)).map(k => [s.id, k])); let i = 0; for (const [s, k] of l) { say('lots', ++i, l.length); a.cells.push(`lots:${s}:${k}`); await tvCell('lots', s, k); } });
      if (!Object.keys(a.has).length) { await tvAreaWipe(a); throw new Error('nothing'); }
      await IDB.set('travelareas', [a, ...await tvAreas()]);
      for (const k of a.cells) if (!await IDB.get(k)) { const [kind, s, c] = k.split(':'); await tvCell(kind, kind === 'land' ? '' : s, c).catch(() => { const w = kind === 'land' ? 'land' : 'lots'; if (!a.miss.includes(w)) { a.miss.push(w); delete a.has[w]; } }); } // what the limit of 60 took away before the area was on the list
      await IDB.set('travelareas', [a, ...(await tvAreas()).filter(x => x.id !== a.id)]);
      if (o.auto) for (const x of (await tvAreas()).filter(x => x.auto).slice(3)) await tvAreaDel(x.id); // of those kept by themselves, the last three
      return a;
    }
    async function tvAreaWipe(a){ const rest = await tvAreas(), cells = new Set(rest.flatMap(x => x.cells)), dem = new Set([...rest.flatMap(x => x.dem), ...env.packs().flatMap(k => k.tiles || [])]); await IDB.del(`area:${a.id}:osm`); await IDB.del(`area:${a.id}:dng`); await IDB.del(`area:${a.id}:help`); await IDB.del(`area:${a.id}:places`); await IDB.del(`area:${a.id}:roads`); { const left = new Set(rest.flatMap(x => x.vec || [])); for (const k of a.vec || []) if (!left.has(k)) await IDB.del(k).catch(() => {}); } for (const k of a.cells) if (!cells.has(k)) await IDB.del(k); for (const k of a.dem) if (!dem.has(k)) await IDB.del('dem:' + k); }
    async function tvAreaDel(id){ const l = await tvAreas(), a = l.find(x => x.id === id); if (!a) return; await IDB.set('travelareas', l.filter(x => x.id !== id)); await tvAreaWipe(a); }
    // ---------- the drawn map, and Overture ----------
    // Writes down that something was used, and takes away what was not used for the longest time. keep: what must stay
    let keepRun = Promise.resolve(); const keepSome = (list, id, most, keep = new Set()) => (keepRun = keepRun.then(async () => { const l = [id, ...(await IDB.get(list).catch(() => null) || []).filter(x => x !== id)]; let n = 0; const stay = []; for (const x of l) { if (keep.has(x) || n++ < most) stay.push(x); else await IDB.del(x).catch(() => {}); } await IDB.set(list, stay); }).catch(() => {}));
    // Where the squares lie now: the address changes with each edition, and is asked for once a week
    let vecAt = null; const vecUrl = () => (vecAt ||= (async () => { const c = await IDB.get('vecurl').catch(() => null); if (c && (Date.now() - c.at < 7*D || !navigator.onLine)) return c.u; try { let j = await getDoc(PMVector.INDEX); if (typeof j === 'string') j = JSON.parse(j); const u = j.tiles?.[0]; if (!/^https:\/\/tiles\.openfreemap\.org\//.test(u || '')) throw new Error('no address'); await IDB.set('vecurl', {at:Date.now(), u}).catch(() => {}); return u; } catch(e) { vecAt = null; if (c) return c.u; throw e; } })());
    const unzip = async u => (u[0] === 31 && u[1] === 139 ? new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : u);
    async function tvSquare(k, area = false){ const id = `vec:${k}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < 30*D || !navigator.onLine)) return unzip(c.u); if (!navigator.onLine) throw new Error('offline'); const [z, x, y] = k.split('/'); try { const u = await getBytes((await vecUrl()).replace('{z}', z).replace('{x}', x).replace('{y}', y), {'User-Agent':'PaperMap (Android)'}); await IDB.set(id, {at:Date.now(), u}); if (!area) keepSome('vecidx', id, 1500, new Set((await tvAreas()).flatMap(a => a.vec || []))); return unzip(u); } catch(e) { if (c) return unzip(c.u); throw e; } }
    // One of Overture's files, of which only parts are fetched. The newest edition is looked up in the list once for each time the app runs; old editions are taken away there after two months.
    const overAt = {}; const overFile = n => (overAt[n] ||= (async () => { const ed = await (overAt.ed ||= getTxt(`${PMVector.OVER}?list-type=2&prefix=tiles/&delimiter=/`).then(PMVector.edition)); if (!ed) { delete overAt.ed; throw new Error('no edition'); } const u = `${PMVector.OVER}tiles/${ed}/${n}.pmtiles`; return PMTiles.open(async (o, l) => { const r = await env.net.getRange(u, o, o + l - 1); return r instanceof Uint8Array ? r : new Uint8Array(r.bytes || r); }); })().catch(e => { delete overAt[n]; if (!overAt.ed?.ok) delete overAt.ed; env.dlog('net-fail', `Overture ${n}: ${e.message}`); throw e; }));
    const host = () => ({
      solar: (lat, lon, ms) => {
        try {
          const d = new Date(ms), o = obsAt(lat, lon, env.loc()?.elev || 0);
          const eq = A.Equator(A.Body.Sun, d, o, true, true);
          const h = A.Horizon(d, o, eq.ra, eq.dec, 'normal');
          const g = A.Horizon(d, o, eq.ra, eq.dec, null);
          return { alt: h.altitude, geo: g.altitude, az: h.azimuth, ra: eq.ra, dec: eq.dec };
        } catch(e) { return null; }
      },
      moon: (lat, lon, ms) => {
        try {
          const d = new Date(ms), o = obsAt(lat, lon, env.loc()?.elev || 0);
          const eq = A.Equator(A.Body.Moon, d, o, true, true);
          const h = A.Horizon(d, o, eq.ra, eq.dec, 'normal');
          const ill = A.Illumination(A.Body.Moon, d);
          return { alt: h.altitude, az: h.azimuth, frac: ill.phase_fraction, mag: ill.mag };
        } catch(e) { return null; }
      },
      // Heights of the ground round a line, from the terrain tiles; what does not load is a hole (NaN), never a guess
      heights: async (pts, step) => {
        const list = z => { const m = new Map(); for (const p of pts) for (const q of PMDem.tiles(p.lat, p.lon, z, (step + 40)/1000)) m.set(q.join('/'), q); return m; };
        // The finest survey that covers all of it; where a part is missing the old heights serve for the whole, since a seam between two surveys would look like a cliff
        if (navigator.onLine !== false) for (const f of [16, 15, 14]) { const w = list(f); if (!w.size || w.size > 48) continue; try { const l = [...w.keys()], first = await demFine(l[l.length >> 1]); if (!first) continue; const got = new Map(), all = await Promise.all(l.map(k => demFine(k))); if (all.some(q => !q)) continue; l.forEach((k, i) => got.set(k, all[i])); const at = (la, lo) => { const h = PMDem.height((a, b, c) => got.get(`${a}/${b}/${c}`), la, lo, f); return h > -450 && h < 8900 ? h : NaN; }; if (!pts.some(p => Number.isFinite(at(p.lat, p.lon)))) continue; at.step = 156543 * Math.cos(pts[0].lat * Math.PI/180) / 2 ** f; at.by = 'Mapterhorn'; return at; } catch(e) { env.dlog('net-fail', `fine heights: ${e.message}`); break; } }
        let z = 13, m = list(z); while (m.size > 60 && z > 9) m = list(--z);
        const got = new Map(), l = [...m]; for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map(async ([k, q]) => { try { const u8 = await demBytes(k, true); got.set(k, await demPng(u8)); } catch(e) {} }));
        if (l.length && !got.size) throw new Error('no terrain'); return (la, lo) => { const h = PMDem.height((a, b, c) => got.get(`${a}/${b}/${c}`), la, lo, z); return h > -450 && h < 8900 ? h : NaN; };
      },
      // The speeds of a state's own sensors in the road, as lines like New York's: Minnesota (the list of its stations is kept for a day)
      // Any other question, by the same rules as all the rest: the switch for weather, and no endless wait
      request: env.net.request,
      mem: {get:k => IDB.get(k), set:(k, v) => IDB.set(k, v)},
      // The orbits of the satellites, as they were an hour ago or less: BKG's file for the day, about 1 MB. After midnight UTC the file of the day before is read too.
      orbits: async () => {
        const read = async ms => { let u8 = await getBytes(PMFix.fileUrl(ms)); if (u8[0] === 0x1f && u8[1] === 0x8b) u8 = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return PMFix.parse(new TextDecoder().decode(u8)); };
        const now = Date.now(), n = await read(now), t = now / 1000 - PMFix.EPOCH; if (now % D < 3*3600e3) try { const p = await read(now - D); for (const [k, l] of p.eph) n.eph.set(k, [...l, ...(n.eph.get(k) || [])]); n.ion ||= p.ion; } catch (e) { /* the new day alone, then */ }
        for (const [k, l] of n.eph) { const q = l.filter(e => Math.abs(e.toe - t) < 5*3600); if (q.length) n.eph.set(k, q); else n.eph.delete(k); } return n; // the rest of the day only takes room
      },
      // The editions of Esri's world picture. The list is asked for once a week, and the old one serves when there is no answer.
      // The passes of Sentinel-2 over a place, kept for six hours, and longer with no signal
      fresh: async p => { const id = `fresh:${p.lat.toFixed(1)}:${p.lon.toFixed(1)}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < D/4 || !navigator.onLine)) return c.l; try { const l = PMFresh.read(await getDoc(PMFresh.askUrl(p))); await IDB.set(id, {at:Date.now(), l}).catch(() => {}); return l; } catch(e) { env.dlog('net-fail', `passes of Sentinel-2: ${e.message}`); if (c) return c.l; throw e; } },
      editions: async () => { const c = await IDB.get('wayback').catch(() => null); if (c && Date.now() - c.at < 7*D) return c.l; try { const l = PMAerial.editions(await getJSON(PMAerial.LIST)); if (!l.length) throw new Error('empty'); await IDB.set('wayback', {at:Date.now(), l}).catch(() => {}); return l; } catch(e) { if (c) return c.l; throw e; } },
      // the posted limits of one square of the map, from OpenStreetMap; kept 30 days, and longer with no signal
      limits: async sq => { const id = `lim:${sq.k}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < 30*D || !navigator.onLine)) return c.l; try { const l = await tvOsm(sq.b, PMUsual.ask, PMUsual.roads, 60000), ks = (await IDB.get('limkeys').catch(() => null) || []).filter(k => k !== id); IDB.set(id, {at:Date.now(), l}).catch(() => {}); for (const k of ks.splice(0, Math.max(0, ks.length - 79))) IDB.set(k, null).catch(() => {}); IDB.set('limkeys', [...ks, id]).catch(() => {}); return l; } catch(e) { if (c) return c.l; throw e; } },
      finSpeeds: async () => { const box = window.PMRoadBox ||= new Map(), B = 'https://tie.digitraffic.fi/api/tms/v1/stations'; let c = box.get('fi'); if (!c || Date.now() - c.at > D) { c = {at:Date.now(), v:await getJSON(B)}; box.set('fi', c); } return PMUsual.finland(c.v, await getJSON(`${B}/data`)); },
      stateSpeeds: async st => { if (st !== 'MN') return []; const box = window.PMRoadBox ||= new Map(), gz = async u => { const b = await getBytes(u); return b[0] === 31 && b[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(b); }, B = 'https://data.dot.state.mn.us/iris_xml/'; let c = box.get('mn'); if (!c || Date.now() - c.at > D) { c = {at:Date.now(), v:PMRoads.mnRoads(await gz(B + 'metro_config.xml.gz'))}; box.set('mn', c); } return PMRoads.mnSpeeds(c.v, await gz(B + 'stat_sample.xml.gz'), x => tzTo(x, 'America/Chicago')); },
      // A place by its name, near the part of the map looked at (rounded to a tenth of a degree); coordinates in any of the usual forms
      find: (q, c) => find_(q, {lat:+c.lat.toFixed(1), lon:+c.lon.toFixed(1)}), coords: q => parseCoords(q),
      // Things of OpenStreetMap by a question in Overpass QL: what came, as it came
      // The landmarks of a saved area that holds a box, or null. With no signal an area is enough that holds the route itself (tight); part: it does not hold all of the box
      landmarks: async (b, tight) => { const all = (await tvAreas()).filter(q => q.has.places), a = all.find(q => PMRoute.holds(q.b, b)) || !navigator.onLine && tight && all.find(q => PMRoute.holds(q.b, tight)), l = a && await IDB.get(`area:${a.id}:places`).catch(() => null); return l ? { l: l.filter(p => p.lat >= b[0] && p.lat <= b[2] && p.lon >= b[1] && p.lon <= b[3]), part: !PMRoute.holds(a.b, b) } : null; },
      things: ql => tvOsm(null, () => ql, l => l, 60000),
      // Tags that look like a word, with how often each is used
      tagsLike: w => getDoc(`https://taginfo.openstreetmap.org/api/4/tags/popular?query=${encodeURIComponent(w)}&sortname=count_all&sortorder=desc&page=1&rp=20`),
      // What people reported as wrong or missing on the map, in a box no larger than a quarter of a degree, as the server wants it
      mapNotes: b => { const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], h = [Math.min(.25, (b[2] - b[0]) / 2), Math.min(.25, (b[3] - b[1]) / 2)]; return getDoc(`https://api.openstreetmap.org/api/0.6/notes.json?bbox=${[c[1] - h[1], c[0] - h[0], c[1] + h[1], c[0] + h[0]].map(v => v.toFixed(3)).join(',')}&limit=100&closed=0`); },
      // Articles with a place, and free photographs, near a rounded point
      wikiNear: (lang, c, r) => getDoc(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${c.lat.toFixed(2)}|${c.lon.toFixed(2)}&ggsradius=${Math.round(r)}&ggslimit=50&prop=coordinates|description&colimit=50&origin=*`),
      photosNear: (c, r) => getDoc(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${c.lat.toFixed(2)}|${c.lon.toFixed(2)}&ggsradius=${Math.round(r)}&ggslimit=50&ggsnamespace=6&prop=imageinfo|coordinates&colimit=50&iiprop=url|extmetadata&iiurlwidth=240&iiextmetadatafilter=LicenseShortName|Artist&origin=*`),
      // Water, shelters, camps, trailheads and the like, from OpenStreetMap; the last six boxes stay on the phone
      spots: async (b, tight) => { const kept = await IDB.get('travelspots').catch(() => null) || [], hit = kept.find(q => PMRoute.holds(q.b, b)) || (!navigator.onLine ? kept.find(q => PMRoute.holds(q.b, tight)) : null); if (hit && (Date.now() - hit.at < 30*D || !navigator.onLine)) return {l:hit.w, at:hit.at}; try { const w = await tvOsm(b, PMGround.query, PMGround.read); await IDB.set('travelspots', [{b, at:Date.now(), w}, ...kept.filter(q => !PMRoute.holds(b, q.b))].slice(0, 6)).catch(() => {}); return {l:w, at:Date.now()}; } catch(e) { if (hit) return {l:hit.w, at:hit.at}; throw e; } },
      // What the states tell of their roads: {pave, work, sign, miss: [what did not come], need: [states whose signs need a key]}. Only the names of the states are asked for.
      roadNews: (sts, keys = {}, line = []) => { const box = window.PMRoadBox ||= new Map(), now = Date.now(), one = (k, ms, f) => { let q = box.get(k); if (!q || now - q.at > ms) { q = {at:now, p:f()}; q.p.catch(() => box.delete(k)); box.set(k, q); } return q.p; }, limit = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer in 45 s')), 45000))]);
        return (async () => { const out = {pave:[], work:[], sign:[], draw:[], miss:[], need:[], by:[], at:now}, go = async (k, ms, f, put, name) => { try { put(await one(k, ms, () => limit(f()))); } catch(e) { if (!out.miss.includes(name)) out.miss.push(name); env.dlog('net', `road news, ${k.replace(/key=[^&]*/, 'key=…').slice(0, 90)}: ${e.message || e}`); } };
          const obj = async u => { const j = await getDoc(u); return typeof j === 'string' ? JSON.parse(j) : j; };
          await Promise.all([...sts.map(s => go(`pave:${s}`, 5*60000, async () => ((await obj(PMRoads.rwisUrl(s))).data || []).map(PMRoads.rwis).filter(Boolean), l => out.pave.push(...l), 'pave')),
            (async () => { let reg = []; await go('registry', 864e5, () => obj(PMRoads.REGISTRY), j => { reg = j; }, 'work'); await Promise.all(PMRoads.feeds(reg, sts).map(f => go(`work:${f.url}`, 10*60000, async () => PMRoads.works(await obj(f.url), now), l => { out.work.push(...l); out.by.push(f.by); }, 'work'))); })(),
            ...(sts.includes('CA') ? PMRoads.caDistricts(line).flatMap(n => [go(`sign:ca${n}`, 3*60000, async () => PMRoads.caSigns(await obj(PMRoads.caUrl(n, 'cms'))), l => out.sign.push(...l), 'sign'), go(`work:ca${n}`, 5*60000, async () => PMRoads.caWorks(await obj(PMRoads.caUrl(n, 'lcs')), Date.now()), l => { out.work.push(...l); if (!out.by.includes('Caltrans')) out.by.push('Caltrans'); }, 'work')]) : []),
            go('draws', 864e5, async () => { const kept = await IDB.get('draws').catch(() => null); if (kept && now - kept.at < 60*D) return kept.l; try { const l = PMRoads.draws(await obj(PMRoads.DRAWS)); if (l.length < 100) throw new Error('a short list'); IDB.set('draws', {at:now, l}).catch(() => {}); return l; } catch(e) { if (kept) return kept.l; throw e; } }, l => out.draw.push(...l), 'draw'),
            ...sts.filter(s => PMRoads.SIGNS[s]).map(s => { const g = PMRoads.SIGNS[s]; if (g.key && !keys[s]) { out.need.push(s); return null; } return go(`sign:${s}:${keys[s] || ''}`, 3*60000, async () => PMRoads.signs(await obj(g.url(keys[s]))), l => out.sign.push(...l), 'sign'); })]);
          return out; })(); },
      // Trails, roads, water and cliffs in a box, from OpenStreetMap: from a saved area, else from the last six boxes on the phone, else asked for. `tight` is the box with no margin: with no signal that is enough
      osm: async (b, tight) => {
        const near = (w, q) => w.filter(x => x.g.some((p, i) => { const o = x.g[i ? i - 1 : 0]; return Math.max(p.lat, o.lat) >= q[0] && Math.min(p.lat, o.lat) <= q[2] && Math.max(p.lon, o.lon) >= q[1] && Math.min(p.lon, o.lon) <= q[3]; }));
        const area = (await tvAreas()).find(q => q.has.trails && (PMRoute.holds(q.b, b) || !navigator.onLine && tight && PMRoute.holds(q.b, tight))); if (area) { const w = await IDB.get(`area:${area.id}:osm`).catch(() => null); if (w) return Object.assign(near(w, b), {b:area.b}); }
        const kept = await IDB.get('travelosm').catch(() => null) || [], hit = kept.find(q => PMRoute.holds(q.b, b)); if (hit && (Date.now() - hit.at < 30*D || !navigator.onLine)) return Object.assign(hit.w, {b:hit.b});
        if (PMRoute.boxKm2(b) > 400) throw new Error('far');
        try { const w = await tvOsm(b); await IDB.set('travelosm', [{b, at:Date.now(), w}, ...kept.filter(q => !PMRoute.holds(b, q.b))].slice(0, 6)).catch(() => {}); return Object.assign(w, {b}); } catch(e) { if (hit) return Object.assign(hit.w, {b:hit.b}); throw e; }
      },
      // Aircraft in the air near a place, by their own radio; and the same list at this moment
      busFeed: async u => PMBus.read(await getBytes(u)), citySpeeds: async () => { const ms = x => { const m = /^(\d+)\/(\d+)\/(\d{4}) (\d+):(\d\d)/.exec(x), i = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(x), p = n => String(n).padStart(2, '0'); return m ? tzTo(`${m[3]}-${p(m[1])}-${p(m[2])}T${p(m[4])}:${m[5]}`, 'America/New_York') : i ? tzTo(x.slice(0, 16), 'America/New_York') : NaN; }; let err; for (const u of ['https://linkdata.nyctmc.org/data/LinkSpeedQuery.txt', 'https://data.cityofnewyork.us/resource/i4gi-tjb9.json?$order=data_as_of%20DESC&$limit=300']) try { const l = PMBus.speeds(await getTxt(u), ms); if (!l.length) throw new Error('no speeds in it'); return l; } catch(e) { err = e; env.dlog('net', `road speeds, ${new URL(u).host}: ${e.message || e}`); } throw err; },
      planes: (la, lo) => planesAsk(la, lo, 31), planesNow: (P, me) => { const raw = new Map(P.l.map(x => [x.hex, x])); return planesNow(P, me, 60).map(q => { const x = raw.get(q.hex) || {}; return {...q, heli:x.category === 'A7', mil:!!(x.dbFlags & 1), role:PMPlanes.role(x), sos:x.squawk === '7700' || !!x.emergency && x.emergency !== 'none'}; }); },
      // Roads for a car between some places. The last three nets stay on the phone, so that the way can be found again without asking when a turn is missed
      roads: async (pts, again) => {
        const tight = PMRoute.box(pts, 0), p = PMDrive.plan(pts), kept = await IDB.get('travelroads').catch(() => null) || [], end = q => pts.slice(1).every(x => q.pts.some(y => PMRoute.dist(x, y) < 1500));
        const hit = kept.find(q => PMRoute.holds(q.b, tight) && (q.level === 1 && (again || p?.level === 1) || end(q) && (again || PMRoute.dist(q.pts[0], pts[0]) < 2000))); if (hit && (Date.now() - hit.at < 14*D || !navigator.onLine)) return hit.w;
        { const room = navigator.onLine && p ? p.b : tight, area = (await tvAreas()).find(q => q.has.roads && PMRoute.holds(q.b, room)), w = area && await IDB.get(`area:${area.id}:roads`).catch(() => null); if (w) return w; } // a saved area that holds the way; with no signal it is enough when it holds the points
        if (!p) throw new Error('far'); try { const w = await tvOsm(p.b, () => p.q, PMDrive.read, 120000); await IDB.set('travelroads', [{b:p.b, level:p.level, pts:pts.map(x => ({lat:+x.lat.toFixed(3), lon:+x.lon.toFixed(3)})), at:Date.now(), w}, ...kept.filter(q => q !== hit)].slice(0, 3)).catch(() => {}); return w; } catch(e) { if (hit) return hit.w; throw e; }
      },
      // Firing zones, minefields and bases, a question of its own: when it fails the trails still stand, and the way is told to be unchecked
      danger: async (b, tight) => {
        const area = (await tvAreas()).find(q => q.has.danger && (PMRoute.holds(q.b, b) || !navigator.onLine && tight && PMRoute.holds(q.b, tight))); if (area) { const w = await IDB.get(`area:${area.id}:dng`).catch(() => null); if (w) return w; }
        const kept = await IDB.get('traveldng').catch(() => null) || [], hit = kept.find(q => PMRoute.holds(q.b, b)); if (hit && (Date.now() - hit.at < 7*D || !navigator.onLine)) return hit.w;
        try { const w = await tvOsm(b, PMRoute.queryDanger); await IDB.set('traveldng', [{b, at:Date.now(), w}, ...kept.filter(q => !PMRoute.holds(b, q.b))].slice(0, 6)).catch(() => {}); return w; } catch(e) { if (hit) return hit.w; throw e; }
      },
      // Ways from a server; the address holds the question
      ways: u => getDoc(u),
      // High and low waters: {l, station} of the nearest station of NOAA, or {l} from a model of the sea; null inland. The list of stations is kept for 60 days
      tides: env.netWx() ? async p => {
        let q = await IDB.get('tidestations').catch(() => null); const near = PMCountry.at(p.lat, p.lon)?.iso, us = !near || /^(US|PR|VI|GU|AS|MP)$/.test(near);
        if (us && (!q || Date.now() - q.at > 60*D)) try { const l = PMWorld.stations(await getJSON(PMWorld.STATIONS)); if (l.length) { q = {at:Date.now(), l}; await IDB.set('tidestations', q).catch(() => {}); } } catch(e) { env.dlog('net-fail', `tide stations: ${e.message}`); }
        const s = us && q ? PMWorld.station(q.l, p) : null; if (s) try { const l = PMWorld.hilo(await getJSON(PMWorld.tideUrl(s.id, new Date().toISOString().slice(0, 10)))); if (l.length) return {l, station:s}; } catch(e) { env.dlog('net-fail', `tides ${s.id}: ${e.message}`); }
        const l = PMWorld.turns(await getJSON(PMWorld.seaUrl(p))); return l ? {l} : null;
      } : null,
      // The flow of the largest river near a place; only where weather may be asked for, since it is the same service
      river: env.netWx() ? async p => PMWorld.river(await getJSON(PMWorld.riverUrl(p)), new Date().toISOString().slice(0, 10)) : null,
      // Masts, or fuel and charging, in a box: {l, at}. The last six boxes of each stay on the phone. `tight`: with no signal a kept box that holds this much is enough
      near: async (b, tight, kind) => {
        const key = `near:${kind}`, [ask, read] = kind === 'tall' ? [PMWorld.tallQuery, PMWorld.tall] : kind === 'mast' ? [PMCover.query, PMCover.read] : [PMKit.fuelQuery, PMKit.fuel], kept = await IDB.get(key).catch(() => null) || [], hit = kept.find(q => PMRoute.holds(q.b, b)) || (!navigator.onLine ? kept.find(q => PMRoute.holds(q.b, tight)) : null);
        if (hit && (Date.now() - hit.at < (kind === 'fuel' ? 3 : 30)*D || !navigator.onLine)) return {l:hit.w, at:hit.at};
        try { const w = await tvOsm(b, ask, read, 90000); await IDB.set(key, [{b, at:Date.now(), w}, ...kept.filter(q => !PMRoute.holds(b, q.b))].slice(0, 6)).catch(() => {}); return {l:w, at:Date.now()}; } catch(e) { if (hit) return {l:hit.w, at:hit.at}; throw e; }
      },
      // What the map's own sheets keep on the phone: pictures and layers, which are too large for the settings
      store: {get:k => IDB.get(k).catch(() => null), set:(k, v) => IDB.set(k, v), del:k => IDB.del(k).catch(() => {})},
      // One square of the drawn map, as it comes from the server: from the phone when it is there. The last 1500 stay, and those of a saved area as long as the area
      square: k => tvSquare(k),
      // The squares at zoom 14 of a box, opened: [{x, y, d}]
      squares: async b => { const l = []; for (const k of PMVector.squares(b).filter(q => q.startsWith('14/')).slice(0, 30)) { const u = await tvSquare(k).catch(() => null), [, x, y] = k.split('/').map(Number); if (u) l.push({x, y, d:PMVector.open(u)}); } return l; },
      // Overture's roads and addresses of one square at zoom 14, kept for 60 days
      overture: async k => { const id = `over:${k}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < 60*D || !navigator.onLine)) return c; const [z, x, y] = k.split('/').map(Number), a = await (await overFile('transportation')).tile(z, x, y), b = await (await overFile('addresses')).tile(z, x, y).catch(() => null), o = {at:Date.now(), roads:a ? PMVector.overRoads(a) : [], doors:b ? PMVector.overDoors(b) : []}; await IDB.set(id, o).catch(() => {}); keepSome('overidx', id, 200); return o; },
      // The outlines of the buildings round a place, within r meters
      houses: async (p, r) => PMTiles.buildings(await overFile('buildings'), p.lat, p.lon, r),
      // The repeaters of the whole world, made small and kept for 60 days
      repeaters: async () => { const c = await IDB.get('repeaters').catch(() => null); if (c && (Date.now() - c.at < 60*D || !navigator.onLine)) return c; try { let j = await getDoc(PMAir.REPEATERS); if (typeof j === 'string') j = JSON.parse(j); const l = PMAir.pack(j); if (l.length < 100) throw new Error('a short list'); const o = {at:Date.now(), l}; await IDB.set('repeaters', o).catch(() => {}); return o; } catch(e) { env.dlog('net-fail', `repeaters: ${e.message}`); if (c) return c; throw e; } },
      // Airspace round a place in the United States
      airspace: async p => { const [a, b] = PMAir.airUrls(p), id = `air:${p.lat.toFixed(1)}:${p.lon.toFixed(1)}`, c = await IDB.get(id).catch(() => null); if (c && (Date.now() - c.at < 7*D || !navigator.onLine)) return c.l; const l = [...PMAir.areas(await getJSON(a)), ...PMAir.areas(await getJSON(b), true)]; await IDB.set(id, {at:Date.now(), l}).catch(() => {}); return l; },
      // All aircraft within 250 nautical miles, as they were heard
      planesWide: async (la, lo) => (await planesAsk(la, lo, 250)).l,
      // The calls that the city of a place publishes: null where none does
      calls: async p => { const c = PMCalls.city(p); if (!c) return null; const rows = []; for (const u of c.ask) { let j = await getDoc(u); if (typeof j === 'string') j = JSON.parse(j); if (!Array.isArray(j)) throw new Error('no list'); rows.push(...j); } return {by:c.name, at:Date.now(), l:PMCalls.read(c, rows, Date.now())}; },
      // A large file of which only parts are fetched
      parts: async url => { const size = await env.net.getSize(url); if (!(size > 0)) throw new Error('none'); return {byteLength:size, slice:async (a, z = size) => { const r = await env.net.getRange(url, a, z - 1), u = r instanceof Uint8Array ? r : new Uint8Array(r.bytes || r); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); }}; },
      // The marked trails in a part of the map: [south, west, north, east], rounded to about a kilometer. Waymarked Trails asks in meters of the web map
      trails: async (kind, b) => { const X = v => Math.round(v*111319.49), Y = v => Math.round(Math.asinh(Math.tan(v*Math.PI/180))*6378137), [s, w, n, e] = b.map(v => +v.toFixed(2)); let j = await getDoc(`https://${kind}.waymarkedtrails.org/api/v1/list/by_area?bbox=${X(w)},${Y(s)},${X(e)},${Y(n)}&limit=50`); if (typeof j === 'string') j = JSON.parse(j); if (!Array.isArray(j?.results)) throw new Error('no list'); return j.results.map(q => ({id:q.id, name:q.name || '', ref:q.ref || '', group:q.group || '', sign:q.symbol_description || ''})); },
      // Asks beaconDB where the transmitters in the question are heard: https://beacondb.net
      beacondb: async body => { const u = 'https://api.beacondb.net/v1/geolocate', headers = {'Content-Type':'application/json', 'User-Agent':'PaperMap'}, native = env.NATIVE && env.CP?.CapacitorHttp; if (native) { const r = await env.net.nativeRequest(u, {method:'POST', headers, data:body, responseType:'text'}); if (r.status !== 200) throw new Error(`HTTP ${r.status}`); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; } const r = await env.net.request(u, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); },
      // Hospitals, fire stations, defibrillators and the like round a place
      help: async (b, tight) => {
        const area = (await tvAreas()).find(q => q.has.help && (PMRoute.holds(q.b, b) || !navigator.onLine && PMRoute.holds(q.b, tight))); if (area) { const w = await IDB.get(`area:${area.id}:help`).catch(() => null); if (w) return {l:w, at:area.at}; }
        const kept = await IDB.get('travelhelp').catch(() => null) || [], hit = kept.find(q => PMRoute.holds(q.b, b)) || (!navigator.onLine ? kept.find(q => PMRoute.holds(q.b, tight)) : null); if (hit && (Date.now() - hit.at < 14*D || !navigator.onLine)) return {l:hit.w, at:hit.at};
        try { const w = await tvOsm(b, PMRoute.queryHelp, PMRoute.help); await IDB.set('travelhelp', [{b, at:Date.now(), w}, ...kept.filter(q => !PMRoute.holds(b, q.b))].slice(0, 6)).catch(() => {}); return {l:w, at:Date.now()}; } catch(e) { if (hit) return {l:hit.w, at:hit.at}; throw e; }
      },
      // What the National Weather Service has in force at some points: weather, and what the authorities send out through it (evacuation, hazardous materials, shelter in place, police, 911 out of order). Never from an old copy
      warnings: env.netWx() ? async pts => { const m = new Map(); for (const p of pts) { const j = await getJSON(`https://api.weather.gov/alerts/active?point=${p.lat.toFixed(2)},${p.lon.toFixed(2)}`); for (const f of j.features || []) { const q = f.properties; if (q.status === 'Actual' && q.messageType !== 'Cancel') m.set(f.id || q.id, {n:env.lang() === 'he' && HAZ_HE[q.event] || q.event, on:Date.parse(q.onset || q.effective), end:Date.parse(q.ends || q.expires), s:({Extreme:0, Severe:1, Moderate:2, Minor:3})[q.severity] ?? 4, i:q.instruction || '', by:q.senderName || ''}); } } return [...m.values()].sort((a, b) => a.s - b.s || a.on - b.on); } : null,
      storms: env.netWx() ? async () => (await getJSON('https://mesonet.agron.iastate.edu/geojson/sbw.geojson')).features.map(f => ({ph:f.properties.phenomena, name:env.lang() === 'he' && HAZ_HE[f.properties.ps] || f.properties.ps || '', end:Date.parse(f.properties.polygon_end || f.properties.expire), r:ringsOf(f.geometry)})) : null,
      dial: n => { const a = document.createElement('a'); a.href = `tel:${n}`; a.click(); },
      landCell: (kind, st, key) => tvCell(kind, st, key),
      areas: tvAreas, areaSave: tvAreaSave, areaDel: tvAreaDel,
      wind: env.netWx() ? async (la, lo) => { const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m,precipitation_probability,weather_code&past_hours=1&forecast_hours=48&timeformat=unixtime&timezone=GMT`), h = j.hourly; return h.time.map((x, i) => ({t:x*1000, ws:h.wind_speed_10m[i], wd:h.wind_direction_10m[i], wg:h.wind_gusts_10m?.[i], tc:h.temperature_2m?.[i] ?? NaN, pp:h.precipitation_probability?.[i] ?? NaN, wc:h.weather_code?.[i]})); } : null,
      fmtT: c => (env.temp ? env.temp() === 'F' : env.us()) ? `${Math.round(c*1.8 + 32)}°F` : `${Math.round(c)}°C`,
      radar: env.netWx() ? async () => {
        const p = env.fix() || env.loc();
        if (inUS(p.lat, p.lon)) try { const j = await again('https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json', 2), at = Date.parse(j.meta.valid); if (Date.now() - at < 36e5) return {t:at, max:10, src:'NOAA NEXRAD, Iowa Environmental Mesonet', u:(z, x, y) => `${IEM}nexrad-n0q-900913/${z}/${x}/${y}.png?t=${at/6e4}`}; } catch(e) {}
        const j = await again('https://api.rainviewer.com/public/weather-maps.json', 2), f = (j.radar?.past || []).at(-1); if (!f || Date.now() - f.time*1000 > 36e5) throw new Error('no fresh radar'); return {t:f.time*1000, max:7, src:'RainViewer', u:(z, x, y) => `${j.host}${f.path}/256/${z}/${x}/${y}/2/1_1.png`};
      } : null,
      // The newest sweep of the nearest radar, and one some ten minutes older. In the United States from NOAA's own files, elsewhere from RainViewer's squares
      scope: env.netWx() ? async p => {
        for (const s of PMScope.near(p).slice(0, 3)) try {
          const id = s.id.slice(1), day = t => new Date(t).toISOString().slice(0, 13).replace(/[-T]/g, '_'), list = async t => [...(await getTxt(`https://unidata-nexrad-level3.s3.amazonaws.com/?list-type=2&prefix=${id}_N0B_${day(t)}`)).matchAll(/<Key>([^<]+)<\/Key>/g)].map(m => m[1]), n = Date.now(), keys = [...await list(n - 36e5), ...await list(n)].sort(), at = k => { const m = k.match(/(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)$/); return Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]); }, top = keys.at(-1); if (!top || n - at(top) > 15e5) continue;
          const was = keys.filter(k => at(top) - at(k) >= 48e4 && at(top) - at(k) < 18e5).at(-1), get = async k => PMScope.read(await getBytes(`https://unidata-nexrad-level3.s3.amazonaws.com/${k}`)), [now, old] = await Promise.all([get(top), was ? get(was).catch(() => null) : null]); return {now, old, src:`NOAA NEXRAD ${s.id}`};
        } catch(e) { env.dlog?.('net-fail', `radar ${s.id}: ${e.message}`); }
        const j = await again('https://api.rainviewer.com/public/weather-maps.json', 2), l = j.radar?.past || [], f = l.at(-1); if (!f || Date.now() - f.time*1000 > 36e5) throw new Error('no fresh radar'); const o = l.filter(q => f.time - q.time >= 480 && f.time - q.time < 1800).at(-1), z = 7, n = 2**z, cx = Math.floor((p.lon + 180)/360*n), cy = Math.floor((1 - Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)/2*n);
        const grid = async q => { const m = new Map(); await Promise.all([-1, 0, 1].flatMap(i => [-1, 0, 1].map(async k => { const x = ((cx + i) % n + n) % n, y = cy + k; if (y < 0 || y >= n) return; const b = await createImageBitmap(new Blob([await getBytes(`${j.host}${q.path}/256/${z}/${x}/${y}/2/0_1.png`)], {type:'image/png'})), c = document.createElement('canvas'); c.width = c.height = b.width; const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(b, 0, 0); m.set(`${x}/${y}`, {w:b.width, data:g.getImageData(0, 0, b.width, b.width).data}); }))); return PMScope.squares(z, m, q.time*1000); };
        const now = await grid(f); return {now, old:o ? await grid(o).catch(() => null) : null, src:'RainViewer'};
      } : null,
      // The newest picture of the clouds by their warmth, from the satellite over that part of the earth. It is looked for from half an hour back, step by step
      clouds: env.netWx() ? Object.assign(async k => {
        const S = {east:['GOES-East_ABI_Band13_Clean_Infrared', 'GOES East'], west:['GOES-West_ABI_Band13_Clean_Infrared', 'GOES West'], asia:['Himawari_AHI_Band13_Clean_Infrared', 'Himawari']}[k], step = S ? 6e5 : 9e5, half = 20037508.342789244, probe = {east:[2, 1, 1], west:[2, 0, 1], asia:[2, 3, 1], zero:[2, 2, 1], iodc:[2, 2, 1]}[k];
        for (let i = 2; i < 16; i++) { const t = Math.floor(Date.now()/step)*step - i*step, iso = new Date(t).toISOString().slice(0, 19) + 'Z', u = S ? (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${S[0]}/default/${iso}/GoogleMapsCompatible_Level6/${z}/${y}/${x}.png` : (z, x, y) => { const w = 2*half/2**z, a = -half + x*w, b = half - (y + 1)*w; return `https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=${k === 'iodc' ? 'msg_iodc' : 'msg_fes'}:ir108&styles=&format=image/png&transparent=true&crs=EPSG:3857&width=256&height=256&time=${iso}&bbox=${[a, b, a + w, b + w].map(v => v.toFixed(2)).join(',')}`; };
          try { const d = await getBytes(u(...probe)); if (d[0] === 137 && d[1] === 80 && d.length > 2000) return {u, t, max:S ? 6 : 7, src:S ? `NASA GIBS, ${S[1]}` : `EUMETSAT Meteosat${k === 'iodc' ? ' IODC' : ''}`}; } catch(e) {} }
        throw new Error('no fresh picture');
      }, {which: lon => lon > -30 && lon < 30 ? 'zero' : lon >= 30 && lon < 85 ? 'iodc' : lon >= 85 || lon < -170 ? 'asia' : lon < -105 ? 'west' : 'east'}) : null,
      // Every alert that counts for a place, from all sources at once, and which of them answered. Only the country, and for two of them a rounded place, is told
      alerts: async (p, iso) => {
        const A = PMAlerts, lang = env.lang() === 'he' ? 'he' : 'en', by = [], l = [], src = async (name, f) => { const e = {name, ok:false, n:0}; by.push(e); try { const r = (await f()).filter(Boolean); e.ok = true; e.n = r.length; l.push(...r); } catch(x) { env.dlog?.('net-fail', `alerts ${name}: ${x.message}`); } }, go = [src('GDACS', async () => A.gdacs(await getDoc('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP'))), src('USGS', async () => A.quakes(await getDoc('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'))), src('NASA EONET', async () => A.eonet(await getDoc('https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&days=14')))], la = +p.lat.toFixed(1), lo = +p.lon.toFixed(1);
        if (iso === 'US' && host().warnings) go.push(src('National Weather Service', async () => (await host().warnings([p])).map(a => ({id:`nws${a.n}${a.on}`, src:a.by || 'National Weather Service', kind:/tornado|storm|wind|snow|ice|heat|cold|flood|marine|gale|surf|fog|fire weather/i.test(a.n) ? 'weather' : 'official', what:a.n, text:a.i, sev:Math.min(3, a.s), on:a.on, end:a.end, lat:null, lon:null, here:true, area:''}))));
        if (iso === 'CA') go.push(src('Environment Canada', async () => A.canada(await getDoc(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=200&bbox=${lo - 4},${la - 3},${lo + 4},${la + 3}`))));
        if (iso === 'DE') for (const k of ['mowas', 'katwarn', 'biwapp', 'police', 'lhp']) go.push(src(`NINA ${k}`, async () => { const m = await getDoc(`https://warnung.bund.de/api31/${k}/mapData.json`); return Promise.all(m.filter(q => q.type !== 'Cancel').slice(0, 30).map(async q => A.nina(q, await getDoc(`https://warnung.bund.de/api31/warnings/${encodeURIComponent(q.id)}.geojson`).catch(() => null), lang))); }));
        if (iso === 'IL' || iso === 'PS') go.push(src('Tzofar', async () => { let c = await IDB.get('ilcities').catch(() => null); if (!c || Date.now() - c.at > 30*D) { c = {at:Date.now(), c:(await getDoc('https://www.tzevaadom.co.il/static/cities.json')).cities}; await IDB.set('ilcities', c).catch(() => {}); } const [a, b] = await Promise.all([getDoc('https://api.tzevaadom.co.il/notifications'), getDoc('https://api.tzevaadom.co.il/alerts-history')]); return A.israel([...a, ...b], c.c, Date.now(), lang === 'he'); }));
        if (iso === 'UA') { let k = ''; try { k = JSON.parse(localStorage.getItem('pm-ua-key') || '""'); } catch(e) {} if (k) go.push(src('alerts.in.ua', async () => A.ukraine(await getDoc(`https://api.alerts.in.ua/v1/alerts/active.json?token=${encodeURIComponent(k)}`)))); }
        // The official feeds of this country, by the register of the World Meteorological Organization
        if (iso && !['US', 'CA'].includes(iso)) { let r = await IDB.get('wmosources').catch(() => null); if (!r || Date.now() - r.at > 7*D) { try { r = {at:Date.now(), l:(await getDoc('https://severeweather.wmo.int/json/sources.json')).sources.map(q => q.source).filter(q => q.capAlertFeed && q.capAlertFeedStatus === 'operating').map(q => ({c:q.authorityCountry, n:`${q.countryName}, ${q.authorityAbbrev || q.sourceId}`.toUpperCase().slice(0, 40), u:q.capAlertFeed}))}; await IDB.set('wmosources', r).catch(() => {}); } catch(e) { by.push({name:'WMO', ok:false, n:0}); } }
          for (const q of [...new Map((r?.l || []).filter(q => q.c === iso.toLowerCase()).map(q => [q.u, q])).values()].slice(0, 4)) go.push(src(q.n, async () => { const f = A.feed(await getTxt(q.u), q.n), got = await Promise.all(f.items.filter(i => !i.t || Date.now() - i.t < 3*D).slice(0, 25).map(i => getTxt(i.link).then(x => A.cap(x, q.n, lang), () => null))); return [...f.alerts, ...got]; })); }
        await Promise.all(go); return {l, by};
      },
      // How far one sees near a place, anywhere in the world: what airports report, and two forecasts for the next day. The place is told rounded to a tenth of a degree
      sight: env.netWx() ? async p => {
        const la = +p.lat.toFixed(1), lo = +p.lon.toFixed(1), o = `latitude=${la}&longitude=${lo}&forecast_hours=24&timeformat=unixtime&timezone=GMT`, near = async d => { const w = d/Math.max(.2, Math.cos(la*Math.PI/180)), j = await getDoc(`https://aviationweather.gov/api/data/metar?bbox=${(la - d).toFixed(1)},${(lo - w).toFixed(1)},${(la + d).toFixed(1)},${(lo + w).toFixed(1)}&format=json`).catch(e => { if (/204|JSON/.test(e.message)) return []; throw e; }); return PMSight.reports(Array.isArray(j) ? j : []); };
        const [r, w, a] = await Promise.all([(async () => { const l = await near(1.5); return l.length > 2 ? l : near(4); })().catch(() => null), getJSON(`https://api.open-meteo.com/v1/forecast?${o}&hourly=visibility`).catch(() => null), getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${o}&hourly=dust,pm2_5,aerosol_optical_depth`).catch(() => null)]); if (!r && !w) throw new Error('no answer'); return {l:r, h:PMSight.hours(w, a), air:!!a};
      } : null,
      // The air and its pollen here and for the next day, by the models of Copernicus through Open-Meteo. The place is told rounded to a tenth of a degree
      breath: env.netWx() ? async p => PMSpot.air(await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${p.lat.toFixed(1)}&longitude=${p.lon.toFixed(1)}&hourly=${PMSpot.ASK}&forecast_hours=24&timeformat=unixtime&timezone=GMT`)) : null,
      // Photographs taken on the street about a point: Panoramax without a key, and Mapillary with the user's own
      street: async (p, key) => { const o = {l:[], miss:[]}, b = PMSpot.box(p, 120).join(','); await Promise.all([getDoc(`https://api.panoramax.xyz/api/search?bbox=${b}&limit=60`).then(j => o.l.push(...PMSpot.panoramax(j)), () => o.miss.push('Panoramax')), key ? getDoc(`https://graph.mapillary.com/images?access_token=${encodeURIComponent(key)}&fields=id,thumb_256_url,thumb_1024_url,computed_geometry,geometry,compass_angle,captured_at,creator,is_pano&bbox=${b}&limit=60`).then(j => o.l.push(...PMSpot.mapillary(j)), e => o.miss.push(/40[013]/.test(e.message) ? 'key' : 'Mapillary')) : null]); return {...o, l:PMSpot.near(o.l, p)}; },
      // What people saw near a place and wrote down in iNaturalist. The place is told rounded to about a kilometer
      animals: async (p, o) => {
        const q = new URLSearchParams({lat:p.lat.toFixed(2), lng:p.lon.toFixed(2), radius:'15', geo:'true', verifiable:'true', order_by:'observed_on', order:'desc', per_page:'200', d1:new Date(Date.now() - o.days*D).toISOString().slice(0, 10), locale:env.lang() === 'he' ? 'he' : 'en'}); if (o.name) q.set('taxon_name', o.name); else if (o.group) q.set('iconic_taxa', o.group); const j = await getDoc(`https://api.inaturalist.org/v1/observations?${q}`);
        return {n:j.total_results || 0, l:(j.results || []).filter(r => r.location && r.taxon).map(r => { const [lat, lon] = r.location.split(',').map(Number); return {id:r.id, lat, lon, t:Date.parse(r.time_observed_at || r.observed_on), name:r.taxon.preferred_common_name || r.taxon.name, latin:r.taxon.name, blur:!!r.obscured}; }).filter(r => Number.isFinite(r.t))};
      },
      // the next moment the clock here shows such an hour, also over the night the clocks change
      msAt: hm => { const f = new Intl.DateTimeFormat('en-GB', {timeZone:env.loc().tz, hour:'2-digit', minute:'2-digit', hourCycle:'h23'}), n = Math.floor(Date.now()/6e4)*6e4; for (let i = 0; i < 1500; i++) if (f.format(n + i*6e4) === hm) return n + i*6e4; return null; }
    });
    return {host, planesAsk, tvOsm, tvAreas, tvCell, tvAreaSave, tvAreaDel};
  }
  return {make, OVERPASS, planesNow, IEM};
});
