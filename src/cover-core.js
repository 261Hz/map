/*
 * Where there is a cell signal: what this phone measured where it was, and the masts that OpenStreetMap knows, with the ground between.
 * Two things that are kept apart: "it had a signal here", which was measured, and "nothing of the ground stands between", which was reckoned from heights and says nothing about the network itself.
 * Tested in tests/cover.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMCover on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'), require('./field-core.js'));
  else root.PMCover = make(root.PMRoute, root.PMField);
})(typeof self !== 'undefined' ? self : this, function (K, F) {
  'use strict';
  // The limits between Android's bars, in dBm, as Android's own settings have them (CarrierConfigManager): one, two, three and four bars
  const BARS = { lte: [-128, -118, -108, -98], nr: [-110, -90, -80, -65], wcdma: [-115, -105, -95, -85], gsm: [-107, -103, -97, -89] };
  /** Bars, 0 to 4, or null when the kind of network or the strength is not known */
  const bars = (k, dbm) => (BARS[k] && Number.isFinite(dbm) ? BARS[k].filter(v => dbm >= v).length : null);
  // A square of about 55 m; at most so many of them are kept
  const SIDE = 2000, MOST = 4000, DAY = 864e5;

  /** What was measured, square by square. kept: what save() gave */
  function book(kept) {
    const all = new Map(); for (const q of Array.isArray(kept) ? kept : []) if (Array.isArray(q) && q.length === 7) all.set(q[0], { lat: q[1], lon: q[2], k: q[3], op: q[4], dbm: q[5], t: q[6], n: 1 });
    return {
      /**
       * What the phone hears at a place that the GPS gave. cells: [{k, dbm, used, name}], `used` being the one the phone is registered with.
       * With none registered it is written down that there was no service. An empty list says nothing: it also comes when the phone was not asked.
       */
      add(pos, cells, t) {
        if (!pos || !(pos.acc <= 50) || !cells?.length) return false; const on = cells.filter(c => c.used).sort((a, b) => (bars(b.k, b.dbm) ?? -1) - (bars(a.k, a.dbm) ?? -1))[0];
        const sq = `${Math.round(pos.lat * SIDE)},${Math.round(pos.lon * SIDE * Math.cos(Math.round(pos.lat) * Math.PI / 180))}`, e = all.get(sq), q = { lat: +pos.lat.toFixed(5), lon: +pos.lon.toFixed(5), k: on ? on.k : '', op: on?.name || '', dbm: on && Number.isFinite(on.dbm) ? Math.round(on.dbm) : null, t, n: 1 };
        // On one day readings of one network are averaged; otherwise the newer one counts
        if (e && e.k === q.k && e.op === q.op && t - e.t < DAY && e.dbm != null && q.dbm != null) { const n = Math.min(8, e.n + 1); q.dbm = Math.round((e.dbm + (q.dbm - e.dbm) / n) * 10) / 10; q.n = n; }
        all.delete(sq); all.set(sq, q); if (all.size > MOST) all.delete(all.keys().next().value); return true;
      },
      /** All squares: [{lat, lon, k, op, dbm, t, bars: 0..4 | null, none: no service}] */
      list: () => [...all.values()].map(q => ({ ...q, bars: q.k ? bars(q.k, q.dbm) : 0, none: !q.k })),
      /** The nearest places that had a signal of so many bars, each at least 250 m from the others */
      nearest(p, { least = 2, most = 4, far = 30000 } = {}) { const out = []; for (const q of this.list().filter(x => !x.none && x.bars >= least).map(x => ({ ...x, m: K.dist(p, x) })).filter(x => x.m <= far).sort((a, b) => a.m - b.m)) { if (out.some(o => K.dist(o, q) < 250)) continue; out.push(q); if (out.length === most) break; } return out; },
      save: () => [...all].map(([sq, q]) => [sq, q.lat, q.lon, q.k, q.op, q.dbm, q.t]), size: () => all.size, clear: () => all.clear()
    };
  }

  /** The question for masts in a box */
  const query = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:40];(nwr["communication:mobile_phone"="yes"]${q};nwr["tower:type"="communication"]${q};nwr["man_made"="communications_tower"]${q};nwr["telecom"="antenna"]${q};nwr["man_made"="mast"]${q};);out tags center;`; };
  // A height as it is written on the map: "35", "35 m", "115 ft", or none
  const tall = s => { const m = /^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/i.exec(String(s ?? '')); if (!m) return null; const v = +m[1] * (/ft|'/i.test(m[2] || '') ? .3048 : 1); return v > 0 && v < 900 ? v : null; };
  /** The masts: [{lat, lon, name, high: meters or null, cell: it is written that phones use it}]. Masts for other things only (lighting, wind, flags) are left out. */
  function read(els) {
    const out = []; for (const e of els || []) {
      const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (!Number.isFinite(lat) || !Number.isFinite(lon) || t['communication:mobile_phone'] === 'no') continue;
      const cell = t['communication:mobile_phone'] === 'yes' || ['gsm', 'umts', 'lte', '5g', 'nr'].some(k => t[`communication:${k}`] === 'yes'), talk = cell || t['tower:type'] === 'communication' || t.man_made === 'communications_tower' || t.telecom === 'antenna';
      if (talk) out.push({ lat, lon, name: t.operator || t.name || '', high: tall(t.height ?? t['tower:height']), cell });
    }
    return out;
  }
  /** Each mast with what the ground does on the way to it: {...mast, m, az, seen: true | false | null (no heights), need: meters over the ground there that would be seen, over: meters over the ground there that are in sight} */
  function look(p, masts, h, { eye = 1.7, most = 20 } = {}) {
    return masts.map(q => ({ ...q, m: K.dist(p, q), az: K.bearing(p, q) })).sort((a, b) => a.m - b.m).slice(0, most).map(q => { const s = F.sight(p, q, h, { eye, top: q.high ?? 0, step: Math.max(30, q.m / 400) }); return { ...q, seen: s && !(s.gap > q.m * .1) ? s.seen : null, need: s ? s.need : null, close: !!s?.close }; });
  }
  /**
   * The nearest place, within `far` meters, from which some mast stands clear of the ground: {lat, lon, m, az, mast, up: meters higher than here} or null. The ground is looked at every `step` meters, ring after ring.
   * A mast of unknown height is taken as if it had none, so that what is found holds for any.
   */
  function spot(p, masts, h, { far = 2000, step = 100, eye = 1.7 } = {}) {
    const ky = 111194.93, kx = ky * Math.cos(p.lat * Math.PI / 180), near = masts.map(q => ({ ...q, d: K.dist(p, q) })).sort((a, b) => a.d - b.d).slice(0, 8), e0 = h(p.lat, p.lon); if (!near.length) return null;
    for (let r = step; r <= far; r += step) {
      const n = Math.max(8, Math.round(2 * Math.PI * r / step)), ring = []; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, q = { lat: p.lat + r * Math.cos(a) / ky, lon: p.lon + r * Math.sin(a) / kx }; q.e = h(q.lat, q.lon); if (Number.isFinite(q.e)) ring.push(q); }
      // The highest places of the ring first: they see the most
      for (const q of ring.sort((a, b) => b.e - a.e).slice(0, 24)) for (const m of near) { const s = F.sight(q, m, h, { eye, top: m.high ?? 0, step: Math.max(30, m.d / 250) }); if (s?.seen && !s.close && !(s.gap > 0)) return { lat: q.lat, lon: q.lon, m: K.dist(p, q), az: K.bearing(p, q), mast: m, up: q.e - e0 }; }
    }
    return null;
  }
  return { BARS, bars, book, query, read, look, spot, tall };
});
