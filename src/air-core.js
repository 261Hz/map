/*
 * What is over and on the air about a place: airspace (FAA, United States), radio repeaters of amateurs (HearHam's open list, whole world), and whether the aircraft around have trouble with GPS.
 * The last needs no one else's map of jamming: each aircraft sends how well it knows its place, and the rules ask for a certain quality (14 CFR 91.227: NIC 7 and NACp 8 or better). Where many near one another fall short of it, something is wrong with the signals there.
 * All were asked on Jan 1, 2027 and answered. Tested in tests/air.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMAir on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js')); else root.PMAir = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const FAA = 'https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/', num = v => (v == null || v === '' || Number(v) <= -9998 ? null : Number(v));
  /** The questions for the airspace in a box of about 60 km round a place, rounded to a tenth of a degree: the classes, and the areas of special use. Outlines are made coarser by some 300 m. */
  const airUrls = p => { const a = +p.lat.toFixed(1), o = +p.lon.toFixed(1), q = (n, f) => `${FAA}${n}/FeatureServer/0/query?where=1%3D1&geometry=${[o - .35, a - .27, o + .35, a + .27].map(v => v.toFixed(2)).join(',')}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=${f},LOWER_VAL,LOWER_UOM,LOWER_CODE,UPPER_VAL,UPPER_UOM,UPPER_CODE&maxAllowableOffset=0.003&geometryPrecision=4&f=geojson`; return [q('Class_Airspace', 'NAME,CLASS'), q('Special_Use_Airspace', 'NAME,TYPE_CODE,TIMESOFUSE')]; };
  // A height as the charts write it: {ft, of: 'sea' | 'ground' | 'level' (in hundreds of feet by the standard air)} or null for "up to what lies over it"
  const level = (v, u, c) => { const n = num(v); return n == null ? null : u === 'FL' || c === 'STD' ? { ft: u === 'FL' ? n * 100 : n, of: 'level' } : { ft: n, of: c === 'SFC' || c === 'AGL' ? 'ground' : 'sea' }; };
  /** The answer as areas: [{name, cls: 'A'..'G', 'MODE C' or the kind of special use, low, high, times, rings: [[[lon, lat], ...]]}] */
  function areas(j, special) { return (j?.features || []).filter(f => f.geometry).map(f => { const q = f.properties; return { name: q.NAME || '', cls: special ? q.TYPE_CODE || '' : q.CLASS || (/MODE C/.test(q.NAME || '') ? 'MODE C' : ''), special: !!special, low: level(q.LOWER_VAL, q.LOWER_UOM, q.LOWER_CODE), high: level(q.UPPER_VAL, q.UPPER_UOM, q.UPPER_CODE), times: q.TIMESOFUSE || '', polys: f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates] }; }); }
  const inRing = (r, la, lo) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > la) !== (r[j][1] > la) && lo < (r[j][0] - r[i][0]) * (la - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  /** What lies over a place, from the ground up. A hole in an outline is not part of it. */
  const over = (l, p) => l.filter(a => a.polys.some(P => inRing(P[0], p.lat, p.lon) && !P.slice(1).some(r => inRing(r, p.lat, p.lon)))).sort((a, b) => (a.low?.ft ?? 0) - (b.low?.ft ?? 0) || (a.high?.ft ?? 1e9) - (b.high?.ft ?? 1e9));

  const REPEATERS = 'https://hearham.com/api/repeaters/v1';
  /** The list made small: rows of [call sign, latitude, longitude, Hz, offset Hz, tone to send, tone that comes, kind, town, works]. Those with no place or frequency are left out. */
  function pack(l) { const tone = v => { const s = String(v ?? '').trim(); return !s || /^0*\.?0*$/.test(s) ? '' : s.slice(0, 10); }; return (Array.isArray(l) ? l : []).filter(q => Number.isFinite(+q.latitude) && Number.isFinite(+q.longitude) && (+q.latitude || +q.longitude) && +q.frequency > 1e6).map(q => [String(q.callsign || '').slice(0, 16), +(+q.latitude).toFixed(4), +(+q.longitude).toFixed(4), +q.frequency, +q.offset || 0, tone(q.encode), tone(q.decode), String(q.mode || '').slice(0, 12), String(q.city || '').slice(0, 40), +q.operational ? 1 : 0]); }
  /** The nearest that are said to work: [{call, lat, lon, hz, send: Hz to send on, tone, back, mode, town, m}], each frequency of a place once */
  function repeaters(rows, p, { most = 20, far = 150000 } = {}) {
    const k = Math.cos(p.lat * Math.PI / 180), out = [], seen = new Set(); for (const r of rows) { if (!r[9] || Math.abs(r[1] - p.lat) * 111195 > far || Math.abs(r[2] - p.lon) * 111195 * k > far) continue; const m = K.dist(p, { lat: r[1], lon: r[2] }); if (m <= far) out.push({ call: r[0], lat: r[1], lon: r[2], hz: r[3], send: r[3] + r[4], tone: r[5], back: r[6], mode: r[7], town: r[8], m }); }
    return out.sort((a, b) => a.m - b.m).filter(q => { const id = `${q.hz}:${q.lat.toFixed(2)}:${q.lon.toFixed(2)}`; return !seen.has(id) && seen.add(id); }).slice(0, most);
  }

  // Whether an aircraft falls short, by what it sends: NIC comes with each position, NACp more seldom
  const nicOf = x => x.nic ?? x.lastPosition?.nic, poor = x => x.gpsOkBefore != null || nicOf(x) < 7 || Number.isFinite(x.nac_p) && x.nac_p < 8;
  /**
   * Listens to the lists of aircraft (readsb's) as they come, for half an hour back, so that one whose GPS was never good is told from one whose GPS went bad.
   * add(list, at). now(at): {n: aircraft that tell how good their GPS is, without those that never had it good, bad: [{lat, lon, call, nic, nac, at}], share, where: {lat, lon, m: meters about it, n} or null, word, leaps, heights, at: when the last list came, looks: how many lists}
   * word: 'few' (under 20 aircraft and under three bad ones, or under five) | 'good' (under three bad, or 2 of 100) | 'some' (up to 10 of 100) | 'much'. leaps: how many jumped farther than they can fly; heights: how many give a height by GPS that is far from what their neighbors' gauges make of it: both are signs of false signals, which leave NIC untouched.
   */
  function watcher(span = 1800000) {
    const M = new Map(); let last = null, looks = 0;
    return {
      add(list, at) {
        looks++; last = at;
        for (const x of list?.ac || list?.aircraft || list || []) {
          const lat = x?.lat ?? x?.lastPosition?.lat, lon = x?.lon ?? x?.lastPosition?.lon; if (!x?.hex || x.alt_baro === 'ground' || !Number.isFinite(lat) || /^(tisb|mode_s|other|mlat)/.test(x.type || '') || Array.isArray(x.mlat) && x.mlat.includes('lat') || !Number.isFinite(nicOf(x)) && x.gpsOkBefore == null) continue;
          const t = at - (x.seen_pos ?? x.lastPosition?.seen_pos ?? 0) * 1000, q = M.get(x.hex) || { ok: false, first: at }, bad = poor(x); if (q.t != null && t <= q.t && !x.gpsOkBefore) continue;
          if (q.t != null && t - q.t < 120000 && x.lat != null) { const m = K.dist(q, { lat, lon }), s = (t - q.t) / 1000; if (m > 5000 && m > 600 * Math.max(1, s)) q.leap = t; } if (!bad || x.gpsOkBefore != null) q.ok = true;
          Object.assign(q, { t, lat, lon, bad, call: (x.flight || x.hex).trim(), nic: nicOf(x) ?? null, nac: x.nac_p ?? null, was: q.was || (bad ? 'bad' : 'ok'), split: Number.isFinite(x.alt_geom) && Number.isFinite(x.alt_baro) ? x.alt_geom - x.alt_baro : null, baro: Number.isFinite(x.alt_baro) ? x.alt_baro : null, n: (q.n || 0) + 1 }); M.set(x.hex, q);
        }
        for (const [k, q] of M) if (at - q.t > span) M.delete(k);
      },
      now(at = last) {
        // Bad at every look, over ten minutes and more: its own equipment. At the first look that cannot be told yet.
        const l = [...M.values()].filter(q => at - q.t <= span), use = l.filter(q => q.ok || !q.bad || q.n < 2 || q.t - q.first < 600000), bad = use.filter(q => q.bad), n = use.length, share = n ? bad.length / n : 0; let where = null;
        if (bad.length >= 3) { const med = k => { const s = bad.map(q => q[k]).sort((a, b) => a - b); return s[s.length >> 1]; }, c = { lat: med('lat'), lon: med('lon') }, d = bad.map(q => K.dist(c, q)).sort((a, b) => a - b); where = { ...c, m: d[Math.floor(d.length * .7)], n: bad.length }; }
        const H = l.filter(q => q.split != null && q.baro > 5000), odd = H.filter(q => { const near = H.filter(o => o !== q && Math.abs(o.baro - q.baro) < 5000 && K.dist(o, q) < 200000).map(o => o.split).sort((a, b) => a - b); return near.length >= 5 && Math.abs(q.split - near[near.length >> 1]) > 1500; });
        return { n, bad: bad.map(({ lat, lon, call, nic, nac, t }) => ({ lat, lon, call, nic, nac, at: t })), share, where, leaps: l.filter(q => q.leap && at - q.leap < span).length, heights: odd.length, at: last, looks, word: n < 5 || n < 20 && bad.length < 3 ? 'few' : bad.length < 3 || share < .02 ? 'good' : share <= .1 ? 'some' : 'much' };
      }
    };
  }
  return { airUrls, areas, over, REPEATERS, pack, repeaters, watcher };
});
