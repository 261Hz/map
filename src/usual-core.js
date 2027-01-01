/*
 * What is usual on a road, what is allowed on it, and whether two sources tell the same. For every country alike.
 * Usual: the phone keeps, for each piece of road that some open source measures (sensors, buses), the mean speed of each hour, workdays and weekends apart. Nothing is taken as usual before it was seen on three different days. It holds roads and speeds, and not where you were.
 * Allowed: the posted limit as OpenStreetMap has it. Where none is written there, none is told: the rules of a country for roads with no sign are not guessed.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMUsual = f(); })(typeof self !== 'undefined' ? self : this, function () {
  // A day, the days needed before anything is called usual, distances and directions good for a street, and the angle between two directions
  const DAY = 864e5, NEED = 3, r = Math.PI / 180, dist = (a, b) => Math.hypot((a.lat - b.lat) * 110574, (a.lon - b.lon) * 111320 * Math.cos(a.lat * r)), brg = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos(a.lat * r), b.lat - a.lat) / r + 360) % 360, off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  // ---------- what is usual ----------
  // m: {road: {slot: [mean, days seen, the last day, how many looks on that day, the mean of that day, the mean before it]}}; slot = hour, +24 for a weekend. The mean goes by days, so that a day looked at for hours counts no more than one looked at once, and an old habit of the road fades
  const slot = (t, wk) => { const d = new Date(t), w = d.getDay(); return d.getHours() + ((wk || [0, 6]).includes(w) ? 24 : 0); };
  /** Tells the memory one measured speed. wk: the days of the weekend there */
  function learn(m, id, v, t, wk) { if (!(v >= 0) || v > 80 || !isFinite(t)) return m; const s = slot(t, wk), q = (m[id] ||= {}), day = Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / DAY), c = q[s]; if (!c) q[s] = [v, 1, day, 1, v, v]; else if (c[2] === day) { c[3]++; c[4] += (v - c[4]) / c[3]; const n = Math.min(c[1], 10); c[0] = n > 1 ? c[5] + (c[4] - c[5]) / n : c[4]; } else if (day > c[2]) { c[5] = c[0]; c[1]++; c[2] = day; c[3] = 1; c[4] = v; c[0] = c[5] + (v - c[5]) / Math.min(c[1], 10); } return m; }
  /** {v, days} at that hour, or null while too few days are known */
  function usual(m, id, t, wk) { const c = m?.[id]?.[slot(t, wk)]; return c && c[1] >= NEED ? { v: c[0], days: c[1] } : null; }
  // On how many days this road was seen at this hour
  const days = (m, id, t, wk) => m?.[id]?.[slot(t, wk)]?.[1] || 0;
  /** Keeps the memory small: roads not seen for 60 days go, then the oldest beyond `max` */
  function trim(m, t, max = 6000) { const day = Math.floor(t / DAY), l = Object.entries(m).map(([k, q]) => [k, Math.max(...Object.values(q).map(c => c[2]))]); for (const [k, d] of l) if (day - d > 60) delete m[k]; const left = l.filter(([k]) => m[k]).sort((a, b) => b[1] - a[1]); for (const [k] of left.slice(max)) delete m[k]; return m; }
  /** Now beside what is usual, or else beside the limit: {k: 'slow' | 'heavy' | 'open', part, by: 'usual' | 'limit', days} or null when there is nothing to hold it against */
  function judge(v, u, limit) { const ref = u ? u.v : limit; if (!(ref > 1) || !isFinite(ref) || v == null) return null; const part = v / ref; return { k: part < .5 ? 'slow' : part < .8 ? 'heavy' : 'open', part, by: u ? 'usual' : 'limit', days: u?.days || 0 }; }
  /** The name of the piece of road a bus is on: about 200 meters, and which of eight ways it goes */
  const cell = (lat, lon, dir) => `b${Math.round(lat / .002)},${Math.round(lon * Math.cos(Math.round(lat) * r) / .002)},${Math.round(((dir % 360) + 360) % 360 / 45) % 8}`;
  // ---------- do two sources agree ----------
  /** line: a measured road [{lat, lon}…], in the direction of travel, v its speed; buses [{lat, lon, dir, v}] with a known pace. A bus stops, so it is slower than the cars: only a road called slow is put to the test. -> {n, k: 'agree' | 'doubt' | ''} */
  function agree(line, v, buses, slow = 7) { const l = buses.filter(b => b.v != null && b.dir != null && line.some((p, i) => i && off(brg(line[i - 1], p), b.dir) < 45 && away(line[i - 1], p, b) < 40)); if (!l.length) return { n: 0, k: '' }; const s = l.map(b => b.v).sort((a, b) => a - b), m = s[s.length >> 1]; return { n: l.length, k: v < slow ? m > v * 1.3 + 1 ? 'doubt' : 'agree' : m > v * 1.5 ? 'doubt' : m > 3 ? 'agree' : '' }; }
  // How far a point is from a piece of road, in meters
  function away(a, b, p) { const kx = 111320 * Math.cos(p.lat * r), ky = 110574, x = (a.lon - p.lon) * kx, y = (a.lat - p.lat) * ky, dx = (b.lon - a.lon) * kx, dy = (b.lat - a.lat) * ky, u = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x + dx * u, y + dy * u); }
  // ---------- the posted limit ----------
  /** "35 mph", "50", "none", "DE:zone:30" -> {n: as on the sign, u: 'mph' | 'km/h' | 'kn', v: m/s, none} or null where no number is written */
  function limit(s) { s = String(s || '').trim(); if (/^none$/i.test(s)) return { n: null, u: '', v: Infinity, none: true }; const m = /^(\d{1,3}(?:\.\d+)?)\s*(mph|km\/h|kmh|kph|knots)?$/i.exec(s) || /^[A-Z]{2}(?:-[A-Z]+)?:(?:zone:?)(\d{2,3})$/i.exec(s); if (!m) return null; const n = +m[1], u = /mph/i.test(m[2] || '') ? 'mph' : /knot/i.test(m[2] || '') ? 'kn' : 'km/h'; if (!(n > 0 && n <= 160)) return null; return { n, u, v: n * (u === 'mph' ? .44704 : u === 'kn' ? .514444 : 1 / 3.6) }; }
  // The kinds of road that can have a limit
  const ROAD = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
  /** All roads in a box, those with no limit written too: so that a street with none is not given the limit of the next one */
  const ask = b => `[out:json][timeout:60];way["highway"~"^(${ROAD})$"](${b.join(',')});out tags geom;`;
  // OpenStreetMap's roads with their limits, for each direction by itself
  function roads(els) { const o = []; for (const e of els || []) { const q = e.tags || {}, g = (e.geometry || []).filter(Boolean); if (g.length < 2) continue; const f = limit(q['maxspeed:forward'] || q.maxspeed), b = limit(q['maxspeed:backward'] || q.maxspeed); o.push({ id: e.id, name: q.name || q.ref || '', one: /^(yes|1|true)$/.test(q.oneway || '') || /^(roundabout|circular)$/.test(q.junction || '') || /^motorway/.test(q.highway) && q.oneway !== 'no' ? 1 : q.oneway === '-1' ? -1 : 0, f, b, sign: /signals|variable/.test(q.maxspeed || '') || /^(yes|obstruction|congestion|environment|weather|peak_traffic)/.test(q['maxspeed:variable'] || ''), when: q['maxspeed:conditional'] || '', g: g.map(p => ({ lat: p.lat, lon: p.lon })) }); } return o; }
  /** The road under one who drives there, and its limit in his direction: the nearest that runs his way. Two roads side by side with different limits: none is told. -> {road, lim} or null */
  function here(l, p, dir, reach = 25) { const c = []; for (const q of l) for (let i = 1; i < q.g.length; i++) { const a = q.g[i - 1], b = q.g[i]; if (Math.min(Math.abs(a.lat - p.lat), Math.abs(b.lat - p.lat)) > .02) continue; const d = away(a, b, p); if (d > reach) continue; const w = brg(a, b), fw = dir == null || off(w, dir) < 35, bw = dir != null && off(w + 180, dir) < 35; if (dir != null && !(fw && q.one >= 0 || bw && q.one <= 0)) continue; c.push({ d, q, lim: fw && !(dir != null && bw) ? q.f : q.b }); } if (!c.length) return null; c.sort((a, b) => a.d - b.d); const a = c[0], near = c.filter(x => x.d < a.d + 8 && x.q !== a.q && x.q.name !== a.q.name); if (near.some(x => (x.lim?.v ?? -1) !== (a.lim?.v ?? -1))) return { road: null, lim: null, two: true }; return { road: a.q, lim: a.lim }; }
  /** The box of squares of .04 degrees that a place lies in: asked for whole, so that the place itself is not told */
  const square = p => { const s = .04, y = Math.floor(p.lat / s), x = Math.floor(p.lon / s); return { k: `${y},${x}`, b: [y * s, x * s, (y + 1) * s, (x + 1) * s].map(v => +v.toFixed(4)) }; };
  // ---------- open sensors of other countries ----------
  /** Finland (Digitraffic, no key): the stations and their numbers -> [{id, name, v, t, lat, lon, dir: 1 | 2}], the mean of the last five minutes */
  function finland(st, data, now = Date.now()) { const at = new Map((st?.features || []).filter(f => f.geometry?.coordinates && !/REMOVED/.test(f.properties?.collectionStatus || '')).map(f => [f.id ?? f.properties.id, f])), o = []; for (const s of data?.stations || []) { const f = at.get(s.id); if (!f) continue; for (const q of s.sensorValues || []) { const m = /^KESKINOPEUS_5MIN_LIUKUVA_SUUNTA([12])$/.exec(q.name || ''); if (!m) continue; const t = Date.parse(q.measuredTime || s.dataUpdatedTime), v = +q.value; if (!(v > 0 && v < 200) || !(now - t < 12e5)) continue; o.push({ id: `fi${s.id}:${m[1]}`, name: String(f.properties.name || '').replace(/_/g, ' '), v: v / 3.6, t, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], dir: +m[1] }); } } return o; }
  return { learn, usual, days, trim, judge, cell, agree, limit, ask, roads, here, square, finland, slot, NEED };
});
