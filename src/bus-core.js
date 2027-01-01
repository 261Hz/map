/* Buses as a measure of the road: where each one is, from the open feeds of the transit agencies (GTFS-Realtime), and how fast it got from place to place.
 * A bus also stands at its stops, so its pace is less than that of the cars beside it. What it proves is the other way round: where a bus moves well, the road is open. */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMBus = f(); })(typeof self !== 'undefined' ? self : this, function () {
  // the fields of one protocol-buffer message: [number, wire type, value]
  function* fields(b, i, end) { const v = new DataView(b.buffer, b.byteOffset, b.byteLength), num = () => { let r = 0, m = 1, c; do { if (i >= end) throw new Error('cut off'); c = b[i++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; };
    while (i < end) { const k = num(), n = Math.floor(k / 8), w = k & 7; if (w === 0) yield [n, 0, num()]; else if (w === 1) { if (i + 8 > end) throw new Error('cut off'); yield [n, 1, v.getFloat64(i, true)]; i += 8; } else if (w === 5) { if (i + 4 > end) throw new Error('cut off'); yield [n, 5, v.getFloat32(i, true)]; i += 4; } else if (w === 2) { const l = num(); if (i + l > end) throw new Error('cut off'); yield [n, 2, [i, i + l]]; i += l; } else throw new Error('not a feed'); } }
  const text = (b, [i, j]) => new TextDecoder().decode(b.subarray(i, j));
  /** The vehicles of a feed: {id, line, lat, lon, dir, v: m/s when the bus itself tells it, t: ms}. Those with no hour of their own take the feed's; a feed with neither is not used. */
  function read(b) {
    let made = 0; const out = [];
    for (const [n, w, x] of fields(b, 0, b.length)) if (n === 1 && w === 2) { for (const [k, , y] of fields(b, ...x)) if (k === 3) made = y * 1000; } else if (n === 2 && w === 2) { const q = { id: '', line: '', lat: null, lon: null, dir: null, v: null, t: 0 };
      for (const [k, kw, y] of fields(b, ...x)) if (k === 1 && kw === 2) q.id = text(b, y); else if (k === 4 && kw === 2) for (const [a, aw, z] of fields(b, ...y)) {
        if (a === 1 && aw === 2) { for (const [c, cw, u] of fields(b, ...z)) if (c === 5 && cw === 2) q.line = text(b, u); } else if (a === 2 && aw === 2) { for (const [c, cw, u] of fields(b, ...z)) if (cw === 5 && c >= 1 && c <= 5) q[[, 'lat', 'lon', 'dir', '', 'v'][c]] = u; } else if (a === 5 && aw === 0) q.t = z * 1000; else if (a === 8 && aw === 2) for (const [c, cw, u] of fields(b, ...z)) if (c === 1 && cw === 2) q.id = text(b, u); }
      if (q.lat != null && q.lon != null && Math.abs(q.lat) <= 90 && Math.abs(q.lon) <= 180 && (q.lat || q.lon)) out.push(q); }
    for (const q of out) q.t ||= made; return out.filter(q => q.t);
  }
  const dist = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return 6371008 * Math.hypot(x, y); };
  /** A bus's track, with one more place on it; ten minutes are kept. The same report heard twice is one place, and a leap of more than 45 m/s is a new track. */
  function add(l, q) { const a = l[l.length - 1]; if (a && q.t <= a.t) return l; if (a && dist(a, q) / ((q.t - a.t) / 1000) > 45) l = []; return [...l, { t: q.t, lat: q.lat, lon: q.lon }].filter(p => q.t - p.t <= 600000); }
  /** Its pace over the last minutes, stops and all: {v: m/s, s: over how many seconds, stood: seconds in one place at the end}. Nothing is told from less than 90 seconds. */
  function pace(l, over = 300000) { const e = l[l.length - 1]; if (!e) return null; const p = l.filter(q => e.t - q.t <= over); if (p.length < 2 || e.t - p[0].t < 90000) return null; let m = 0; for (let i = 1; i < p.length; i++) m += dist(p[i - 1], p[i]); let i = p.length - 1; while (i > 0 && dist(p[i - 1], e) < 25) i--; const s = (e.t - p[0].t) / 1000; return { v: m / s, s, stood: (e.t - p[i].t) / 1000 }; }
  /** The feeds that run here, the most local first */
  const feedsAt = (l, lat, lon, max = 4) => l.filter(f => lat >= f[2] - .02 && lat <= f[4] + .02 && lon >= f[3] - .02 && lon <= f[5] + .02).sort((a, b) => (a[4] - a[2]) * (a[5] - a[3]) - (b[4] - b[2]) * (b[5] - b[3])).slice(0, max);
  /** New York City's road sensors: its own list (tabs) or the copy on the open-data site (JSON). A line without a speed, an hour or a shape is left out; a point that jumps five kilometers ends the shape, since long shapes come cut short.
   *  toMs(text): an hour written in New York's clock, as ms. */
  function speeds(raw, toMs) {
    let l; if (/^\s*\[/.test(raw)) l = JSON.parse(raw); else { const r = raw.trim().split(/\r?\n/).map(x => x.split('\t').map(y => y.replace(/^"|"$/g, ''))), h = r.shift(); l = r.map(q => Object.fromEntries(h.map((k, i) => [k, q[i]]))); }
    const get = (q, re) => { const k = Object.keys(q).find(x => re.test(x.toLowerCase().replace(/[_ ]/g, ''))); return k == null ? null : q[k]; }, by = new Map();
    for (const q of l) { const v = parseFloat(get(q, /^speed$/)), t = toMs(String(get(q, /^dataasof$/) || '')), id = String(get(q, /^(linkid|id)$/) || ''), pts = []; if (!(v > 0 && v < 100) || !isFinite(t) || !id) continue;
      for (const w of String(get(q, /^linkpoints$/) || '').trim().split(/\s+/)) { const m = /^(-?\d+\.\d+),(-?\d+\.\d+)$/.exec(w); if (!m) break; const p = { lat: +m[1], lon: +m[2] }; if (Math.abs(p.lat - 40.7) > .6 || Math.abs(p.lon + 74) > .8 || pts.length && dist(pts[pts.length - 1], p) > 5000) break; pts.push(p); }
      if (pts.length < 2) continue; const was = by.get(id); if (!was || t > was.t) by.set(id, { id, name: String(get(q, /^linkname$/) || ''), v: v * .44704, t, pts }); }
    return [...by.values()];
  }
  return { speeds, read, add, pace, feedsAt, dist };
});
