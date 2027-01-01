/* What the road itself tells: pavement sensors (RWIS, gathered by the Iowa Environmental Mesonet), road works (the WZDx feeds of the states, by the registry of the US DOT) and message signs.
 * Each thing is set on the way one drives: how far along it lies, and only on the side one drives on where that is told. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(require('./route-core.js')); else root.PMRoads = f(root.PMRoute); })(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  // [south, west, north, east] of each state, a little wide, only to know whom to ask
  const BOX = { AL: [30.1, -88.6, 35.1, -84.8], AK: [51, -180, 71.6, -129.9], AZ: [31.3, -114.9, 37.1, -109], AR: [33, -94.7, 36.6, -89.6], CA: [32.5, -124.5, 42.1, -114.1], CO: [36.9, -109.1, 41.1, -102], CT: [40.9, -73.8, 42.1, -71.7], DE: [38.4, -75.8, 39.9, -75], FL: [24.4, -87.7, 31.1, -79.9], GA: [30.3, -85.7, 35.1, -80.8], HI: [18.8, -160.4, 22.4, -154.7], ID: [41.9, -117.3, 49.1, -111], IL: [36.9, -91.6, 42.6, -87], IN: [37.7, -88.2, 41.8, -84.7], IA: [40.3, -96.7, 43.6, -90.1], KS: [36.9, -102.1, 40.1, -94.5], KY: [36.4, -89.6, 39.2, -81.9], LA: [28.9, -94.1, 33.1, -88.8], ME: [42.9, -71.1, 47.5, -66.9], MD: [37.8, -79.5, 39.8, -75], MA: [41.2, -73.6, 42.9, -69.9], MI: [41.6, -90.5, 48.3, -82.3], MN: [43.4, -97.3, 49.5, -89.4], MS: [30.1, -91.7, 35.1, -88], MO: [35.9, -95.8, 40.7, -89], MT: [44.3, -116.1, 49.1, -104], NE: [39.9, -104.1, 43.1, -95.2], NV: [35, -120.1, 42.1, -114], NH: [42.6, -72.6, 45.4, -70.6], NJ: [38.8, -75.6, 41.4, -73.8], NM: [31.3, -109.1, 37.1, -103], NY: [40.4, -79.8, 45.1, -71.8], NC: [33.8, -84.4, 36.6, -75.4], ND: [45.9, -104.1, 49.1, -96.5], OH: [38.4, -84.9, 42.4, -80.5], OK: [33.6, -103.1, 37.1, -94.4], OR: [41.9, -124.7, 46.3, -116.4], PA: [39.7, -80.6, 42.4, -74.6], RI: [41.1, -71.9, 42.1, -71.1], SC: [32, -83.4, 35.3, -78.5], SD: [42.4, -104.1, 46, -96.4], TN: [34.9, -90.4, 36.7, -81.6], TX: [25.8, -106.7, 36.6, -93.5], UT: [36.9, -114.1, 42.1, -109], VT: [42.7, -73.5, 45.1, -71.4], VA: [36.5, -83.7, 39.5, -75.2], WA: [45.5, -124.9, 49.1, -116.9], WV: [37.1, -82.7, 40.7, -77.7], WI: [42.4, -92.9, 47.4, -86.2], WY: [40.9, -111.1, 45.1, -104] };
  // The states by their letters
  const NAME = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
  // Which states a way passes through, by their boxes
  const states = pts => Object.keys(BOX).filter(k => { const b = BOX[k]; return pts.some(p => p.lat >= b[0] && p.lat <= b[2] && p.lon >= b[1] && p.lon <= b[3]); });
  // A number or null, and a date as milliseconds or null
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null), when = v => { const t = Date.parse(v || ''); return isFinite(t) ? t : null; };

  // ---------- pavement ----------
  const rwisUrl = st => `https://mesonet.agron.iastate.edu/api/1/currents.json?network=${st}_RWIS&minutes=90`;
  /** One station: {id, name, county, lat, lon, t, pave: C of the coldest sensor, cond: its own words, k: 'ice' (it says so) | 'freeze' (wet, at or under freezing) | 'cold' (at or under freezing, not told to be wet) | '' , salt} or null when it has no pavement sensor that tells */
  function rwis(q) {
    const t = when(q.utc_valid), lat = num(q.lat), lon = num(q.lon), S = [0, 1, 2, 3].map(i => ({ f: num(q[`tsf${i}`]), w: /^(na|n\/a|other|error|no report|unknown)?$/i.test(String(q[`scond${i}`] ?? '').trim()) ? '' : String(q[`scond${i}`]).trim() })).filter(s => (s.f == null || s.f > -70 && s.f < 180) && (s.f != null || s.w)); if (t == null || lat == null || lon == null || !S.length) return null;
    const kind = s => /\bice|icy|snow|slush|frost|frozen|black ice/i.test(s.w) && !/free|no ice/i.test(s.w) ? 3 : s.f != null && s.f <= 32 ? /wet|moist|damp|standing|flow/i.test(s.w) ? 2 : 1 : 0; const best = S.reduce((a, s) => (kind(s) > kind(a) || kind(s) === kind(a) && (s.f ?? 999) < (a.f ?? 999) ? s : a)), k = kind(best);
    return { id: q.station, name: String(q.name || q.station).replace(/\s+(PA|NY|NJ)?\s*US\s+\w*DOT$/, ''), county: q.county || '', lat, lon, t, pave: best.f == null ? null : (best.f - 32) / 1.8, cond: best.w, k: ['', 'cold', 'freeze', 'ice'][k], salt: /chemical|treated/i.test(best.w), gust: num(q.gust) == null || q.gust > 120 ? null : q.gust * .514444 };
  }

  // ---------- road works ----------
  const REGISTRY = 'https://data.transportation.gov/resource/69qe-yiui.json?$limit=200';
  /** The feeds of these states that ask for no key: [{url, by, st}] */
  function feeds(reg, sts) {
    const l = []; for (const q of reg || []) { const u = q.url?.url || q.url || '', s = String(q.state || '').toLowerCase(); if (!/^https:\/\//.test(u) || q.needapikey === true || q.needapikey === 'true' || q.active === false || q.active === 'false' || /INSERT|=$/.test(u)) continue; const st = sts.filter(k => s.split(/,\s*/).includes(NAME[k].toLowerCase())); if (st.length && !l.some(x => x.url === u)) l.push({ url: u, by: q.issuingorganization || q.feedname || '', st }); } return l;
  }
  // What a road work does to the lanes, in one word: shut, some lanes, or taking turns
  const IMPACT = { 'all-lanes-closed': 'shut', 'some-lanes-closed': 'some', 'alternating-one-way': 'alt', 'some-lanes-closed-merge-left': 'some', 'some-lanes-closed-merge-right': 'some' };
  /** What is on now, by its own dates, and takes lanes: [{id, k, road, dir, text, pts, line, from, to, sure}]. A work whose text says that it stands still for the season is left out. */
  function works(j, now) {
    const out = []; for (const f of j?.features || []) {
      const p = f.properties || {}, c = p.core_details || p, k = IMPACT[p.vehicle_impact]; if (!k) continue; const a = when(p.start_date), b = when(p.end_date); if (a == null || b == null || a > now || b < now || p.event_status && /completed|cancelled|planned/i.test(p.event_status) || /shut down for the/i.test(c.description || '')) continue;
      const g = f.geometry || {}, l = g.type === 'LineString' || g.type === 'MultiPoint' ? g.coordinates : g.type === 'Point' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates.flat() : [], pts = l.filter(x => num(x?.[0]) != null && num(x[1]) != null && Math.abs(x[1]) <= 90).map(x => ({ lat: x[1], lon: x[0] })); if (!pts.length) continue;
      const v = x => p[`is_${x}_verified`] === true || p[`${x}_accuracy`] === 'verified'; out.push({ id: f.id || p.road_event_id || '', k, road: (c.road_names || []).filter((x, i, y) => y.indexOf(x) === i).join(', '), dir: c.direction || '', text: String(c.description || '').replace(/\s+/g, ' ').trim(), pts, line: /LineString/.test(g.type), from: a, to: b, sure: v('start_date') });
    } return out;
  }

  // ---------- message signs ----------
  /** The sign language of the road departments ("[pt40o0][jl3]LEFT LANE[nl]CLOSED") as words */
  const words = s => String(Array.isArray(s) ? s.join('[np]') : s || '').replace(/\\n|\r?\n|<br\s*\/?>/gi, '[nl]').replace(/<[^>]*>/g, '').replace(/\[np\]/gi, ' / ').replace(/\[nl\d*\]/gi, ' ').replace(/\[[a-z]{1,3}[^\]]*\]/gi, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/^[ /]+|[ /]+$/g, '').trim();
  // Where each state's message signs are read; Iowa's list also holds its neighbors'
  const SIGNS = { IA: { url: () => 'https://services.arcgis.com/8lRhdTsQyJpO52F1/arcgis/rest/services/DMS_View/FeatureServer/0/query?where=1%3D1&outFields=DeviceName,Direction,Route,EditDate,msgtext,NTCIP&f=geojson&resultRecordCount=1000' },
    NY: { key: 'https://511ny.org/', url: k => `https://511ny.org/api/getmessagesigns?format=json&key=${encodeURIComponent(k)}` }, GA: { key: 'https://511ga.org/', url: k => `https://511ga.org/api/v2/get/messagesigns?format=json&key=${encodeURIComponent(k)}` }, LA: { key: 'https://www.511la.org/', url: k => `https://511la.org/api/v2/get/messagesigns?format=json&key=${encodeURIComponent(k)}` }, WI: { key: 'https://511wi.gov/', url: k => `https://511wi.gov/api/getmessagesigns?format=json&key=${encodeURIComponent(k)}` } };
  // The signs that show something now. Dark ones and those with no place are left out.
  function signs(j) {
    const l = Array.isArray(j) ? j : (j?.features || []).map(f => ({ ...f.properties, Latitude: f.geometry?.coordinates?.[1], Longitude: f.geometry?.coordinates?.[0] })), out = [];
    for (const q of l) { let la = num(+q.Latitude), lo = num(+q.Longitude); if (la == null || lo == null) continue; if (Math.abs(la) > 90) { la /= 1e6; lo /= 1e6; } const text = words(q.msgtext) || words(q.Messages ?? q.NTCIP); if (!text || /^(no message|blank)$/i.test(text) || !la) continue; const t = q.EditDate ?? q.LastUpdated; out.push({ name: q.DeviceName || q.Name || '', road: q.Route || q.Roadway || '', dir: q.Direction || q.DirectionOfTravel || '', lat: la, lon: lo, text, t: num(+t) ? (+t < 1e11 ? +t * 1000 : +t) : null }); } return out;
  }

  // ---------- California, from Caltrans itself: every district a file ----------
  const CA = { 1: [38.7, -124.6, 42.1, -122.3], 2: [39.5, -124, 42.1, -119.9], 3: [38, -123.1, 40.2, -119.8], 4: [36.8, -123.6, 38.9, -121.2], 5: [34.3, -122.4, 37.3, -119.4], 6: [34.7, -121, 37.8, -117.6], 7: [33.6, -119.5, 34.9, -117.6], 8: [33.4, -117.9, 35.9, -114.1], 9: [34.8, -119.8, 38.8, -115.6], 10: [36.7, -121.7, 39, -119.2], 11: [32.5, -117.7, 33.6, -114.4], 12: [33.3, -118.2, 34, -117.4] };
  // The districts of California that a way touches, and the address of a district's file
  const caDistricts = pts => Object.keys(CA).map(Number).filter(k => pts.some(p => p.lat >= CA[k][0] && p.lat <= CA[k][2] && p.lon >= CA[k][1] && p.lon <= CA[k][3])), caUrl = (n, k) => `https://cwwp2.dot.ca.gov/data/d${n}/${k}/${k}StatusD${String(n).padStart(2, '0')}.json`;
  // California's signs, whose words are spread over up to three pages of three lines each
  const caSigns = j => (j?.data || []).map(x => x.cms).filter(q => q && q.inService !== 'false').map(q => { const m = q.message || {}, L = q.location || {}, ph = k => [1, 2, 3].map(i => m[`phase${k}`]?.[`phase${k}Line${i}`]).filter(v => v && !/^not reported$/i.test(v)).join(' '); return { name: L.locationName || '', road: L.route || '', dir: L.direction || '', lat: num(+L.latitude), lon: num(+L.longitude), text: words([ph(1), ph(2)].filter(Boolean).join('[np]')), t: null }; }).filter(q => q.text && q.lat && q.lon);
  /** Closures that the crew has called in as set up (code 10-97) and not yet as taken away (10-98) or called off (10-22) */
  const caWorks = (j, now) => (j?.data || []).map(x => x.lcs).filter(Boolean).map(q => { const c = q.closure || {}, T = c.closureTimestamp || {}, a = q.location?.begin || {}, b = q.location?.end || {}, on = (k, n) => c[`code${n}`]?.[`isCode${n}`] === 'true', from = +T.closureStartEpoch * 1000, to = T.isClosureEndIndefinite === 'true' ? now + 864e5 : +T.closureEndEpoch * 1000, n = String(c.lanesClosed || '').split(',').filter(v => /\d/.test(v)).length, all = +c.totalExistingLanes;
    if (!on(c, 1097) || on(c, 1098) || on(c, 1022) || !(from <= now && to >= now) || !/lane|full|one-way/i.test(c.typeOfClosure || '')) return null; const p = [[a.beginLatitude, a.beginLongitude], [b.endLatitude, b.endLongitude]].map(v => ({ lat: num(+v[0]), lon: num(+v[1]) })).filter(v => v.lat && v.lon); if (!p.length) return null;
    return { id: q.index, k: /full/i.test(c.typeOfClosure) || all > 0 && n >= all ? /one-way/i.test(c.typeOfClosure) ? 'alt' : 'shut' : /one-way/i.test(c.typeOfClosure) ? 'alt' : 'some', road: a.beginRoute || '', dir: q.location?.travelFlowDirection || '', text: [a.beginRoute, c.typeOfWork, a.beginLocationName && b.endLocationName ? `${a.beginLocationName} – ${b.endLocationName}` : '', c.lanesClosed && all ? `lanes ${c.lanesClosed} of ${all}` : '', c.facility && c.facility !== 'Mainline' ? c.facility : ''].filter(Boolean).join(', '), pts: p, line: false, from, to, sure: true, ramp: !!c.facility && c.facility !== 'Mainline' }; }).filter(q => q && !q.ramp);
  // ---------- Minnesota's loops in the road: each station with its place in order along its highway ----------
  const attr = (x, k) => { const m = new RegExp(`\\b${k}=["']([^"']*)["']`).exec(x); return m ? m[1] : null; };
  /** [{road, dir, l: [{id, lat, lon}]}]: the nodes of each side of each highway, in the order of driving; only stations have an id */
  function mnRoads(xml) { const out = []; for (const m of String(xml).matchAll(/<corridor\b([^>]*)>([\s\S]*?)<\/corridor>/g)) { const l = []; for (const n of m[2].matchAll(/<r_node\b([^>]*)>/g)) { const lat = num(parseFloat(attr(n[1], 'lat'))), lon = num(parseFloat(attr(n[1], 'lon'))), k = attr(n[1], 'n_type') || 'Station'; if (lat == null || lon == null || !/^(station|exit|entrance|intersection|access)$/i.test(k)) continue; l.push({ id: /station/i.test(k) ? attr(n[1], 'station_id') : null, main: !/^(exit|entrance|access)$/i.test(k), lat, lon }); } if (l.some(q => q.id)) out.push({ road: attr(m[1], 'route') || '', dir: attr(m[1], 'dir') || '', l: l.filter(q => q.main) }); } return out; }
  /** Each station's speed laid on the road up to the next one: lines like the other measured roads. A station more than three kilometers from the next tells of its first three only. */
  function mnSpeeds(roads, xml, toMs) {
    const head = /<traffic_sample\b([^>]*)>/.exec(xml)?.[1] || '', st = attr(head, 'time_stamp'), M = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 }, w = /(\w{3}) (\d+) (\d\d):(\d\d):\d\d \w+ (\d{4})/.exec(st || ''), t = w ? toMs(`${w[5]}-${String(M[w[1]]).padStart(2, '0')}-${w[2].padStart(2, '0')}T${w[3]}:${w[4]}`) : Date.parse(st || ''), by = new Map(), out = []; if (!isFinite(t)) return out;
    for (const m of String(xml).matchAll(/<sample\b([^>]*?)\/?>/g)) { const v = parseFloat(attr(m[1], 'speed')), id = attr(m[1], 'sensor'); if (id && v > 0 && v < 110) by.set(id, v * .44704); }
    for (const c of roads) c.l.forEach((q, i) => { const v = q.id && by.get(q.id); if (!v) return; const pts = [{ lat: q.lat, lon: q.lon }]; let m = 0; for (let j = i + 1; j < c.l.length && m < 3000; j++) { const n = c.l[j]; m += R.dist(pts[pts.length - 1], n); if (m > 4500) break; pts.push({ lat: n.lat, lon: n.lon }); if (n.id) break; } if (pts.length > 1) out.push({ id: q.id, name: `${c.road} ${c.dir}`, v, t, pts }); }); return out;
  }

  // ---------- set on the way ----------
  const HEAD = { n: 0, e: 90, s: 180, w: 270 }, headOf = d => { const m = /^(north|east|south|west)(-?bound)?$|^(n|e|s|w)b?$/i.exec(String(d || '').trim()); return m ? HEAD[(m[1] || m[3])[0].toLowerCase()] : null; };
  // The angle between two directions, 0 to 180
  const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  /** Where a thing lies on the way: {m: from its start, off: m to the side, dir: the way's direction there} or null. `skip`: ways passed over because they run the other way. */
  function on(line, p, reach, dir = null, tol = 100) {
    const kx = 111320 * Math.cos(p.lat * Math.PI / 180), ky = 110574; let m = 0, best = null;
    for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], d = R.dist(a, b), ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky, dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky, u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), off = Math.hypot(ax + dx * u, ay + dy * u); if (off <= reach && (!best || off < best.off) && d > 0) { const h = R.bearing(a, b); if (dir == null || turn(h, dir) < tol) best = { m: m + d * u, off, dir: h }; } m += d; }
    return best;
  }
  // ---------- bridges that open for boats ----------
  // The National Bridge Inventory (Federal Highway Administration): kinds 15 lift, 16 bascule, 17 swing. All of the country at once, so that no place is told
  const DRAWS = "https://services.arcgis.com/xOi1kZaI0eWDREZv/ArcGIS/rest/services/NTAD_National_Bridge_Inventory/FeatureServer/0/query?where=STRUCTURE_TYPE_043B IN ('15','16','17')&outFields=FACILITY_CARRIED_007,FEATURES_DESC_006A,NAV_VERT_CLR_MT_039,NAVIGATION_038&outSR=4326&geometryPrecision=5&resultRecordCount=2000&f=json";
  // A street's name out of capitals, with "US", "NE" and the like left in them
  const nice = s => String(s || '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Us|Nyc|Ny|Nj|Sr|Cr|Rr|Ne|Nw|Se|Sw|Nb|Sb|Eb|Wb)\b/g, c => c.toUpperCase());
  /** [{road, over, up: meters over the water when it is shut, or null where it is not told, lat, lon}]. A bridge where no ship may pass any more (navigation control 0) does not open and is left out. */
  function draws(j) { if (!Array.isArray(j?.features)) throw new Error('another answer'); return j.features.map(f => { const a = f.attributes || {}, g = f.geometry || {}, up = num(a.NAV_VERT_CLR_MT_039); return { road: nice(a.FACILITY_CARRIED_007), over: nice(a.FEATURES_DESC_006A), up: up > 0 && up < 90 ? up : null, lat: num(g.y), lon: num(g.x), no: String(a.NAVIGATION_038) === '0' }; }).filter(q => q.lat != null && q.lon != null && !q.no && Math.abs(q.lat) > 1); }
  // The length of a line, in meters
  const ends = line => { let m = 0; for (let i = 1; i < line.length; i++) m += R.dist(line[i - 1], line[i]); return m; };
  /** Everything on one way, in order: [{m, t: 'pave'|'work'|'sign', ...}]. Pavement: within 3 km, since the weather of a road reaches farther than its sensor. Works and signs: on the road itself. */
  function along(line, { pave = [], work = [], sign = [], draw = [] }) {
    const out = [];
    for (const q of pave) { const w = on(line, q, 3000); if (w) out.push({ ...q, ty: 'pave', m: w.m, off: w.off }); }
    for (const q of work) { let first = null, last = null; const step = Math.max(1, Math.floor(q.pts.length / 60)); for (let i = 0; i < q.pts.length; i += step) { const a = q.pts[i], j = Math.min(q.pts.length - 2, i), w = on(line, a, q.line ? 30 : 60, q.line && q.pts.length > 1 ? R.bearing(q.pts[j], q.pts[j + 1]) : headOf(q.dir), q.line ? 50 : 100); if (w) { first = first == null ? w.m : Math.min(first, w.m); last = Math.max(last ?? 0, w.m); } } if (first == null || q.line && q.pts.length > 2 && last - first < 1 && step === 1 && q.pts.length > 5) continue; out.push({ ...q, pts: undefined, ty: 'work', m: first, len: last - first, lat: q.pts[0].lat, lon: q.pts[0].lon }); }
    for (const q of sign) { const w = on(line, q, 60, headOf(q.dir)); if (w) out.push({ ...q, ty: 'sign', m: w.m }); }
    // the two halves of one bridge, or its two directions, are listed apart: they are told once
    const dr = draw.map(q => ({ q, w: on(line, q, 90) })).filter(x => x.w).sort((a, b) => a.w.m - b.w.m); let was = -1e9; for (const { q, w } of dr) { if (w.m - was < 200) continue; was = w.m; out.push({ ...q, ty: 'draw', m: w.m }); }
    return out.sort((a, b) => a.m - b.m);
  }
  return { DRAWS, draws, caDistricts, caUrl, caSigns, caWorks, mnRoads, mnSpeeds, BOX, NAME, states, rwisUrl, rwis, REGISTRY, feeds, works, words, SIGNS, signs, on, along, headOf, ends };
});
