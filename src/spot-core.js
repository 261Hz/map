/*
 * A place looked at through the eyes of others: photographs taken on its streets (Panoramax, Mapillary), and the air there with its pollen (Copernicus by Open-Meteo). Here the answers are read; nothing is fetched. Tested in tests/spot.test.js.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMSpot = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, num = v => (Number.isFinite(v) ? v : null), web = u => (typeof u === 'string' && /^https:\/\//.test(u) ? u : ''), text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
  /** West, south, east, north, so many meters about a point */
  const box = (p, m) => { const a = m / 111195, b = a / Math.max(.05, Math.cos(p.lat * D)); return [p.lon - b, p.lat - a, p.lon + b, p.lat + a].map(v => +v.toFixed(6)); };
  // ---------- photographs ----------
  const at = g => (Array.isArray(g?.coordinates) && Number.isFinite(g.coordinates[0]) && Number.isFinite(g.coordinates[1]) ? { lon: g.coordinates[0], lat: g.coordinates[1] } : null);
  /** [{id, lat, lon, t, az: which way the camera looked or null, all: taken all round, small, big, who, by, rights}] */
  const panoramax = j => (j?.features || []).map(f => { const p = at(f.geometry), q = f.properties || {}, big = web(f.assets?.sd?.href) || web(f.assets?.hd?.href); return p && big ? { id: `p${f.id}`, ...p, t: Date.parse(q.datetime) || null, az: num(q['view:azimuth']), all: q['pers:interior_orientation']?.field_of_view === 360, small: web(f.assets?.thumb?.href) || big, big, who: text(q['geovisio:producer'] || f.providers?.[0]?.name, 40), by: 'Panoramax', rights: text(q.license, 30) } : null; }).filter(Boolean);
  const mapillary = j => (j?.data || []).map(q => { const p = at(q.computed_geometry) || at(q.geometry), big = web(q.thumb_1024_url); return p && big ? { id: `m${q.id}`, ...p, t: num(q.captured_at), az: num(q.compass_angle), all: !!q.is_pano, small: web(q.thumb_256_url) || big, big, who: text(q.creator?.username, 40), by: 'Mapillary', rights: 'CC BY-SA 4.0' } : null; }).filter(Boolean);
  const gap = (a, b) => Math.hypot((a.lat - b.lat) * 111195, (a.lon - b.lon) * 111195 * Math.cos(a.lat * D));
  /** The nearest first; of a row of pictures taken a step apart on one drive only every one that looks or stands differently, twenty-four at most */
  function near(l, p) { const out = []; for (const q of l.map(x => ({ ...x, m: gap(p, x) })).sort((a, b) => a.m - b.m || (b.t || 0) - (a.t || 0))) { if (out.some(o => gap(o, q) < 8 && Math.abs((o.t || 0) - (q.t || 0)) < 864e5 && (o.az == null || q.az == null || Math.abs(((o.az - q.az + 540) % 360) - 180) < 40))) continue; out.push(q); if (out.length > 23) break; } return out; }
  // ---------- air ----------
  const POLLEN = ['alder_pollen', 'birch_pollen', 'grass_pollen', 'mugwort_pollen', 'olive_pollen', 'ragweed_pollen'], ASK = ['us_aqi', 'pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'uv_index', ...POLLEN].join(',');
  /** The steps of the American index, 0 to 5: good, moderate, unhealthy for some, unhealthy, very unhealthy, hazardous (EPA) */
  const step = v => (v == null ? null : v <= 50 ? 0 : v <= 100 ? 1 : v <= 150 ? 2 : v <= 200 ? 3 : v <= 300 ? 4 : 5);
  /** {now: {aqi, pm2_5, pm10, ozone, nitrogen_dioxide, uv_index}, h: [{t, aqi, uv}], pollen: [{k, now, top, t}] grains in a cubic meter, or null where the model has none: it covers Europe only} */
  function air(j) {
    const H = j?.hourly, T = H?.time; if (!Array.isArray(T) || !T.length) throw new Error('no data'); const v = (k, i) => num(H[k]?.[i]), h = T.map((t, i) => ({ t: t * 1000, aqi: v('us_aqi', i), uv: v('uv_index', i) })), now = { aqi: v('us_aqi', 0) }; for (const k of ['pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide', 'uv_index']) now[k] = v(k, 0);
    const pollen = POLLEN.some(k => H[k]?.some(Number.isFinite)) ? POLLEN.map(k => { const l = (H[k] || []).map(num), top = Math.max(...l.map(x => x ?? -1)); return { k: k.replace('_pollen', ''), now: l[0], top: top < 0 ? null : top, t: top < 0 ? null : T[l.indexOf(top)] * 1000 }; }) : null; if (h.every(q => q.aqi == null)) throw new Error('no data'); return { now, h, pollen };
  }
  return { box, panoramax, mapillary, near, ASK, step, air };
});
