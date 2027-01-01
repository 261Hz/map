/*
 * What one does before going: a route cut into areas to keep, fuel and charging along the way, marks that run out, and the size of a printed map.
 * All of it is geometry and reading; the page does the asking. Tested in tests/kit.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMKit on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'));
  else root.PMKit = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';

  // ---------- a whole route for no signal ----------
  // Points along a line, at most `step` meters apart
  function points(line, step) { const out = line.length ? [line[0]] : []; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(K.dist(a, b) / step)); for (let k = 1; k <= n; k++) out.push({ lat: a.lat + (b.lat - a.lat) * k / n, lon: a.lon + (b.lon - a.lon) * k / n }); } return out; }
  /**
   * The boxes to keep for a line: one box round all of it when that is not too large, since everything works best inside one; otherwise one after the other along it.
   * pad: meters to each side; most: square kilometers in one box. [[south, west, north, east], ...]
   */
  function boxes(line, { pad = 1000, most = 390 } = {}) {
    if (!line?.length) return []; const all = K.box(line, pad); if (K.boxKm2(all) <= most) return [all];
    const out = []; let run = []; for (const p of points(line, 400)) { const next = [...run, p]; if (run.length && K.boxKm2(K.box(next, pad)) > most) { out.push(K.box(run, pad)); run = [run[run.length - 1], p]; } else run = next; } if (run.length) out.push(K.box(run, pad)); return out;
  }
  /** What part of a line lies in the saved areas that have one thing (0 to 1), and the age of the oldest of them: {part, at} */
  function kept(line, areas, k) {
    const l = points(line, 250), have = (areas || []).filter(q => q.has?.[k]); let n = 0, at = null;
    for (const p of l) { const q = have.filter(x => K.holds(x.b, [p.lat, p.lon, p.lat, p.lon])).sort((a, b) => b.at - a.at)[0]; if (q) { n++; at = at == null ? q.at : Math.min(at, q.at); } }
    return { part: l.length ? n / l.length : 0, at };
  }

  // The length of a line through places
  const length = l => l.slice(1).reduce((s, q, i) => s + K.dist(l[i], q), 0);

  // ---------- fuel and charging ----------
  /** The question for a box: fuel stations, charging stations, or both */
  const fuelQuery = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:60];(nwr["amenity"="fuel"]${q};nwr["amenity"="charging_station"]${q};);out tags center;`; };
  // The plugs as OpenStreetMap writes them, and how people call them
  const PLUG = { type2: 'Type 2', type2_cable: 'Type 2', type2_combo: 'CCS2', type1: 'Type 1 (J1772)', type1_combo: 'CCS1', chademo: 'CHAdeMO', nacs: 'NACS', tesla_supercharger: 'Tesla', tesla_destination: 'Tesla', gb_dc: 'GB/T DC', gb_ac: 'GB/T AC', schuko: 'Schuko' };
  /** [{k: 'fuel' | 'ev', lat, lon, name, hours, plugs: [words], kw: the highest power that is written, priv}] */
  const fuel = els => (els || []).map(e => {
    const t = e.tags || {}, k = t.amenity === 'fuel' ? 'fuel' : t.amenity === 'charging_station' ? 'ev' : '', lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (!k || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const plugs = [], kw = []; for (const [n, v] of Object.entries(t)) { const s = /^socket:([a-z0-9_]+)$/.exec(n), o = /^socket:[a-z0-9_]+:output$/.exec(n) || n === 'maxpower' || n === 'charging_station:output'; if (s && v !== 'no' && v !== '0' && PLUG[s[1]] && !plugs.includes(PLUG[s[1]])) plugs.push(PLUG[s[1]]); if (o) for (const w of String(v).split(';')) { const q = /^\s*(\d+(?:\.\d+)?)\s*(kW|kVA|W)?\s*$/i.exec(w); if (q) kw.push(/^w$/i.test(q[2] || '') ? q[1] / 1000 : n === 'maxpower' && !q[2] ? q[1] / 1000 : +q[1]); } }
    return { k, lat, lon, name: t.brand || t.name || t.operator || '', hours: t.opening_hours || '', plugs, kw: kw.length ? Math.max(...kw) : null, priv: /^(private|no)$/.test(t.access || '') };
  }).filter(Boolean);
  /** Those within `side` meters of a line, in the order in which one comes by: [{...one, at: meters along the line, off: meters to the side}] */
  function along(line, l, side = 2000) {
    if (line.length < 2) return []; const out = [], pts = points(line, 300), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + K.dist(pts[i - 1], pts[i]));
    for (const q of l) { let b = -1, d = Infinity; pts.forEach((p, i) => { if (Math.abs(p.lat - q.lat) * 111195 > d) return; const m = K.dist(p, q); if (m < d) { d = m; b = i; } }); if (d <= side) out.push({ ...q, at: cum[b], off: d }); }
    return out.sort((a, b) => a.at - b.at);
  }
  /** The longest stretch of a line with none of them, the two ends counted as well: {from, m} */
  function gap(total, l) { let last = 0, best = { from: 0, m: 0 }; for (const at of [...l.map(q => q.at), total]) { if (at - last > best.m) best = { from: last, m: at - last }; last = at; } return best; }

  // ---------- marks that run out ----------
  // A mark without an hour stays for good
  const live = (w, now) => !(w.until > 0) || w.until > now;

  // ---------- a printed map ----------
  /**
   * The picture for a sheet of paper. scale: 25000 for 1:25,000; mm: [width, height] of the map on the paper; lat: its middle. tiles are drawn at a whole zoom, the sharpest whose picture is no wider than `px`.
   * {zoom, w, h: points of the picture, wide, high: meters of ground, dpi}
   */
  function paper(scale, mm, lat, { px = 1900, top = 17 } = {}) { const wide = mm[0] / 1000 * scale, high = mm[1] / 1000 * scale; for (let z = top; z >= 3; z--) { const per = 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** z, w = Math.round(wide / per); if (w <= px || z === 3) return { zoom: z, w, h: Math.round(high / per), wide, high, dpi: Math.round(w / (mm[0] / 25.4)) }; } }
  /** A round length for the scale bar, at most a third of the width of the map: {m, mm: its length on paper}. feet: in miles and feet */
  function bar(scale, mm, feet) { const most = mm / 3 / 1000 * scale, unit = feet ? most >= 1609.344 ? 1609.344 : .3048 : 1, v = most / unit, p = 10 ** Math.floor(Math.log10(v)), n = [5, 2, 1].find(q => q * p <= v) * p; return { n, m: n * unit, mm: n * unit / scale * 1000 }; }
  return { points, boxes, kept, length, fuelQuery, fuel, along, gap, live, paper, bar };
});
