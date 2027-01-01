/*
 * Out of the wild, and back to knowing where one is, from what is already on the phone:
 *   the nearest roads by trail and by direction, a place from one bearing or from the height on a trail, the compass against the sun,
 *   and the three helps of land navigation: aiming off, the attack point and the catching feature (US Army FM 3-25.26, 2001, public, chapter 11).
 * Nothing here is measured or asked for, and what is not known comes back as null. Tested in tests/out.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMOut on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'), require('./card-core.js'), require('./junction-core.js'));
  else root.PMOut = make(root.PMRoute, root.PMCard, root.PMJunction);
})(typeof self !== 'undefined' ? self : this, function (K, C, J) {
  'use strict';
  // Roads on which a car comes by. Tracks and service roads are left out: many of them end at a field or a gate.
  const ROAD = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|road)(_link)?$/;
  // A road that one may reach: not a private or a closed one
  const isRoad = t => ROAD.test(t?.highway || '') && !/^(private|no)$/.test(t.access || '');
  // What a road is called: its name, its number, or nothing
  const nameOf = t => t?.name || t?.ref || '';
  // The smallest turn between two directions, without its side
  const apart = (a, b) => Math.abs((a - b + 540) % 360 - 180);

  // A heap of [cost, thing]: the cheapest comes out first
  function heap() {
    const h = [];
    return {
      size: () => h.length,
      // Puts one in, and lets it rise to its place
      put(c, x) { h.push([c, x]); let i = h.length - 1; while (i) { const j = (i - 1) >> 1; if (h[j][0] <= h[i][0]) break; [h[i], h[j]] = [h[j], h[i]]; i = j; } },
      // Takes the cheapest out, and lets the last one sink from the top
      take() {
        const top = h[0], x = h.pop();
        if (h.length) { h[0] = x; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= h.length) break; if (k + 1 < h.length && h[k + 1][0] < h[k][0]) k++; if (h[i][0] <= h[k][0]) break; [h[i], h[k]] = [h[k], h[i]]; i = k; } }
        return top;
      }
    };
  }

  /**
   * The roads that are reached along trails, the nearest first: [{lat, lon, m (along the trail, with the way to its beginning), name, line, off: meters from here to the trail}].
   * p: where one stands; reach: how far the nearest trail may be; most: how many. Two places on one road, or less than 400 m apart, count as one.
   */
  function byTrail(ways, p, { reach = 300, most = 5 } = {}) {
    const G = K.net(ways), S = K.snap(G, p, reach); if (!S) return [];
    const here = { lat: p.lat, lon: p.lon }, cost = new Map(), prev = new Map(), done = new Set(), H = heap(), out = [], start = S.d;
    // One stands on a road already, or beside it
    if (isRoad(S.w.t)) return [{ lat: S.lat, lon: S.lon, m: S.d, name: nameOf(S.w.t), line: [here, { lat: S.lat, lon: S.lon }], off: S.d }];
    for (const q of [S.a, S.b]) { const c = start + K.dist(S, q); if (c < (cost.get(q) ?? Infinity)) { cost.set(q, c); H.put(c, q); } }
    while (H.size() && out.length < most) {
      const [c, n] = H.take(); if (done.has(n)) continue; done.add(n);
      const road = n.e.find(e => isRoad(e.w.t));
      // At a road the search ends on that side: from there a car can come
      if (road) {
        const name = nameOf(road.w.t); if (out.some(o => name && o.name === name || K.dist(o, n) < 400)) continue;
        const line = []; for (let q = n; q; q = prev.get(q)) line.unshift({ lat: q.lat, lon: q.lon });
        out.push({ lat: n.lat, lon: n.lon, m: c, name, line: [here, { lat: S.lat, lon: S.lon }, ...line], off: S.d }); continue;
      }
      for (const e of n.e) { const d = c + e.d; if (d < (cost.get(e.to) ?? Infinity)) { cost.set(e.to, d); prev.set(e.to, n); H.put(d, e.to); } }
    }
    return out;
  }

  /**
   * The nearest road in each of eight directions, in a straight line: [{dir: 0..7 (north, northeast...), lat, lon, m, az, name, stop: [{kind, name, m}]}]. A direction with no road in the box is left out.
   * stop: water with no bridge and cliffs that the straight line meets. Brush, fences and private land are not known here.
   */
  function byDirection(ways, p) {
    const best = new Array(8).fill(null);
    for (const w of ways) if (isRoad(w.t)) for (let i = 1; i < w.g.length; i++) {
      const a = w.g[i - 1], b = w.g[i], n = Math.max(1, Math.ceil(K.dist(a, b) / 25));
      for (let k = 0; k <= n; k++) {
        const q = { lat: a.lat + (b.lat - a.lat) * k / n, lon: a.lon + (b.lon - a.lon) * k / n }, m = K.dist(p, q), az = K.bearing(p, q), dir = Math.round(az / 45) % 8;
        if (!best[dir] || m < best[dir].m) best[dir] = { dir, ...q, m, az, name: nameOf(w.t) };
      }
    }
    return best.filter(Boolean).map(o => ({ ...o, stop: K.meets([p, o], ways).filter(x => (x.kind === 'water' || x.kind === 'cliff' || x.kind === 'stream' && x.big) && !x.over).map(x => ({ kind: x.kind, name: x.name, m: x.m })) }));
  }

  // Meters on a plane about a place, and back
  const plane = o => { const ky = 111194.93, kx = ky * Math.cos(o.lat * Math.PI / 180); return { to: p => [(p.lon - o.lon) * kx, (p.lat - o.lat) * ky], from: (x, y) => ({ lat: o.lat + y / ky, lon: o.lon + x / kx }) }; };
  // Where two pieces cross, as the part of the first (0 to 1), or null
  function cross(a, b, c, d) { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], k = rx * sy - ry * sx; if (Math.abs(k) < 1e-9) return null; const u = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k, v = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k; return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? u : null; }
  // Which lines of the map a straight line crosses: [{lat, lon, m: meters from its beginning, w: the line of the map, cut: angle between the two}]
  function crossings(a, b, ways, want) {
    const P = plane(a), B = P.to(b), len = Math.hypot(...B), out = []; if (!len) return out;
    for (const w of ways) { if (!want(w.t)) continue; for (let i = 1; i < w.g.length; i++) { const c = P.to(w.g[i - 1]), d = P.to(w.g[i]), u = cross([0, 0], B, c, d); if (u == null) continue; const q = apart(K.bearing(a, b), K.bearing(w.g[i - 1], w.g[i])); out.push({ ...P.from(B[0] * u, B[1] * u), m: len * u, w, cut: Math.min(q, 180 - q) }); } }
    return out.sort((x, y) => x.m - y.m);
  }

  /**
   * One's place on a trail from one landmark (modified resection). mark: {lat, lon}; brg: its direction from where one stands, from true north; err: degrees that the bearing may be off.
   * [{lat, lon, name, m: meters to the landmark, err: meters along the trail that the error of the bearing makes}], the nearest to the landmark first. More than one may fit, and then all are told.
   */
  function onTrail(mark, brg, ways, { err = 5, far = 15000 } = {}) {
    if (!Number.isFinite(brg)) return []; const end = C.polar(mark, C.back(brg), far), out = [];
    for (const q of crossings(mark, end, ways, t => K.isWalk(t))) { if (q.m < 20 || out.some(o => K.dist(o, q) < 30)) continue; out.push({ lat: q.lat, lon: q.lon, name: nameOf(q.w.t), m: q.m, err: q.m * Math.tan(err * Math.PI / 180) / Math.max(.17, Math.sin(q.cut * Math.PI / 180)) }); }
    return out;
  }

  // Meters up from a place where the pressure was p0, by the barometric formula of the International Standard Atmosphere
  const risen = (p, p0, z0 = 0) => { const T = 288.15 - .0065 * z0; return p > 0 && p0 > 0 ? T / .0065 * (1 - (p / p0) ** .190263) : null; };

  /**
   * One's place on a trail from the height alone. ele: height in meters; tol: how far it may be off; h(lat, lon): height of the ground.
   * [{lat, lon, name, miss: meters of height between the two, from, to: the piece of trail that fits}], nearest to `near` first.
   */
  function atHeight(ways, h, ele, { tol = 8, near, far = 3000, want } = {}) {
    const out = [];
    for (const w of ways) {
      if (!K.isWalk(w.t) || want && !want(w)) continue; let run = null;
      // A run is a stretch of the trail whose ground is at that height, as well as the two are known
      const close = () => { if (!run) return; const mid = run.pts.reduce((a, q) => (Math.abs(q.e - ele) < Math.abs(a.e - ele) ? q : a)); out.push({ lat: mid.lat, lon: mid.lon, name: nameOf(w.t), miss: mid.e - ele, from: run.pts[0], to: run.pts[run.pts.length - 1], len: run.m }); run = null; };
      for (let i = 1; i < w.g.length; i++) {
        const a = w.g[i - 1], b = w.g[i], d = K.dist(a, b), n = Math.max(1, Math.ceil(d / 20));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const q = { lat: a.lat + (b.lat - a.lat) * k / n, lon: a.lon + (b.lon - a.lon) * k / n }; if (near && K.dist(near, q) > far) { close(); continue; }
          q.e = h(q.lat, q.lon); if (Number.isFinite(q.e) && Math.abs(q.e - ele) <= tol) { if (!run) run = { pts: [], m: 0 }; else run.m += d / n; run.pts.push(q); } else close();
        }
      }
      close();
    }
    return near ? out.sort((a, b) => K.dist(near, a) - K.dist(near, b)) : out;
  }

  /** The compass against the sun: what the phone said when its top pointed along the line, and where that line truly goes. shadow: the top pointed along the shadow, away from the sun. {off: degrees to add to the compass, true} or null */
  function againstSun(heading, sunAz, shadow) { if (!Number.isFinite(heading) || !Number.isFinite(sunAz)) return null; const t = (sunAz + (shadow ? 180 : 0)) % 360; return { true: t, off: (t - heading + 540) % 360 - 180 }; }

  // What one cannot walk past without seeing it: a road, a river, a railway, a lake's shore
  const LINE = t => isRoad(t) || t?.highway === 'track' || /^(river|canal|stream)$/.test(t?.waterway || '') || t?.natural === 'water';
  // What such a line is, in one word
  const kindOf = t => (t.waterway || t.natural === 'water' ? 'water' : t.highway === 'track' ? 'track' : 'road');

  /**
   * How to reach a place that is easy to miss. from, to: places; err: degrees that one may walk off; ways: lines of the map.
   * off: meters to one side that the error makes at the end; line: the road, track or water on which the place lies (within 40 m), if it lies on one.
   * left, right: azimuths that come to that line surely to one side of the place, and there one turns the other way: {az, turn: 'right' | 'left', m: meters that remain at most}.
   * attack: a junction 60 to 600 m from the place, on the near side, from which the last piece is short: {lat, lon, m, az, names}.
   * catch: the first such line beyond the place: when one meets it, one has gone too far: {lat, lon, m: meters past the place, kind, name}.
   */
  function aim(from, to, ways, { err = 5 } = {}) {
    const m = K.dist(from, to), az = K.bearing(from, to), off = m * Math.tan(err * Math.PI / 180), P = plane(to), at = [0, 0]; let line = null;
    // The nearest line to the place
    for (const w of ways || []) if (LINE(w.t)) for (let i = 1; i < w.g.length; i++) { const a = P.to(w.g[i - 1]), b = P.to(w.g[i]), x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, u = l ? Math.max(0, Math.min(1, -(a[0] * x + a[1] * y) / l)) : 0, d = Math.hypot(a[0] + x * u - at[0], a[1] + y * u - at[1]); if (d <= 40 && (!line || d < line.d)) { const q = apart(az, K.bearing(w.g[i - 1], w.g[i])); line = { d, kind: kindOf(w.t), name: nameOf(w.t), cut: Math.min(q, 180 - q), w }; } }
    // Aiming off helps only where one comes upon the line from the side
    const can = !!line && line.cut >= 30, side = s => ({ az: (az + s * err + 360) % 360, turn: s < 0 ? 'right' : 'left', m: 2 * off / Math.sin(line.cut * Math.PI / 180) });
    const past = C.polar(to, az, 1500), hit = crossings(to, past, ways || [], LINE).find(q => q.m > 40 && q.w !== line?.w);
    const near = J.junctions(ways || []).map(q => ({ ...q, m: K.dist(q, to) })).filter(q => q.m >= 60 && q.m <= 600 && K.dist(from, q) < m).sort((a, b) => a.m - b.m)[0];
    return { m, az, off, line: line && { kind: line.kind, name: line.name, cut: line.cut }, left: can ? side(-1) : null, right: can ? side(1) : null, attack: near ? { lat: near.lat, lon: near.lon, m: near.m, az: K.bearing(near, to), names: near.names } : null, catch: hit ? { lat: hit.lat, lon: hit.lon, m: hit.m, kind: kindOf(hit.w.t), name: nameOf(hit.w.t) } : null };
  }
  return { isRoad, byTrail, byDirection, onTrail, risen, atHeight, againstSun, aim, crossings };
});
