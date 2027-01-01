/*
 * A route by one's own rules: which places it passes and how near, what it stays out of, in which order; three routes kept beside one another (primary, alternate, backup), and how to get onto another of them on the way.
 * How near a route passes is measured from the outline of a place to the line of the route, and told as it is. No network here. Tested in tests/tour.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTour on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'), require('./find-core.js'));
  else root.PMTour = make(root.PMRoute, root.PMFind);
})(typeof self !== 'undefined' ? self : this, function (K, F) {
  'use strict';
  // At most so many answers are asked for, and so many points of an outline are kept
  const MOST = 150, OUTLINE = 80;

  // ---------- places ----------
  // A word as part of a name, whatever its capitals; its signs mean only themselves
  const named = w => `["name"~"${String(w).replace(/\\/g, '').replace(/[.*+?^${}()[\]|]/g, '\\\\$&').replace(/"/g, '\\"')}",i]`;
  // Does a thing belong to what is looked for? T: a kind as in find-core.js, or {word: part of its name}
  const fits = (T, t) => (T.word ? [t.name, t['name:en'], t.alt_name].some(n => n && n.toLowerCase().includes(T.word.toLowerCase())) : F.is(T, t));
  /** The question for places with their outlines, in a box [south, west, north, east] */
  function ask(T, b) {
    const box = `(${b.map(v => v.toFixed(4)).join(',')})`; if (T.word) return `[out:json][timeout:40];nwr${named(T.word)}${box};out geom ${MOST};`;
    return F.ask([T], b, 0, MOST).replace(/out tags center \d+;$/, `out geom ${MOST};`);
  }
  // All kinds at once, and every building with a name: for an area that is saved
  const ALL = 9000, askAll = b => { const box = `(${b.map(v => v.toFixed(4)).join(',')})`; return F.ask(F.THINGS, b, 0, 1).replace('[timeout:40]', '[timeout:90]').replace(/\);out tags center 1;$/, `nwr["building"]["name"]${box};);out geom ${ALL};`); };
  // Fewer points, so many at most, evenly chosen; the first and the last stay
  const thin = (g, n = OUTLINE) => { if (g.length <= n) return g; const o = []; for (let i = 0; i < n; i++) o.push(g[Math.round(i * (g.length - 1) / (n - 1))]); return o; };
  const bare = p => [+p.lat.toFixed(6), +p.lon.toFixed(6)];
  /** What came back: [{key, name, tags, lat, lon, shape: [pieces of its outline, each [[lat, lon], …]], ring: whether it holds ground}]. */
  function places(els, T) {
    const out = [], seen = new Set();
    for (const e of els || []) {
      const t = e.tags || {}, key = `${e.type}/${e.id}`; if (seen.has(key) || T && !fits(T, t)) continue; let g = [];
      if (e.type === 'node' && Number.isFinite(e.lat)) g = [[e]]; else if (e.type === 'way' && e.geometry) g = [e.geometry.filter(Boolean)]; else if (e.type === 'relation') g = (e.members || []).filter(m => m.type === 'way' && m.geometry && m.role !== 'inner').map(m => m.geometry.filter(Boolean));
      g = g.filter(q => q.length); if (!g.length) continue; seen.add(key); const all = g.flat(), la = all.map(p => p.lat), lo = all.map(p => p.lon), a = g[0][0], z = g[0][g[0].length - 1];
      out.push({ key, name: t.name || t.ref || '', tags: t, lat: (Math.min(...la) + Math.max(...la)) / 2, lon: (Math.min(...lo) + Math.max(...lo)) / 2, shape: g.map(q => thin(q).map(bare)), ring: g.length === 1 && g[0].length > 3 && a.lat === z.lat && a.lon === z.lon });
    }
    return out;
  }
  // The same as points with names, for those who reckon with them
  const pt = q => ({ lat: q[0], lon: q[1] });
  // Does a closed line hold a point?
  function inside(p, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [y1, x1] = ring[i], [y2, x2] = ring[j]; if ((y1 > p.lat) !== (y2 > p.lat) && p.lon < (x2 - x1) * (p.lat - y1) / (y2 - y1) + x1) c = !c; } return c; }
  /** Meters from a point to the outline of a place; nothing when the point lies in it */
  function gapAt(p, q) {
    if (q.ring && inside(p, q.shape[0])) return 0; const P = K.plane(p); let best = Infinity;
    for (const g of q.shape) { const l = g.map(x => P.to(pt(x))); if (l.length === 1) best = Math.min(best, Math.hypot(...l[0])); for (let i = 1; i < l.length; i++) best = Math.min(best, K.nearOn([0, 0], l[i - 1], l[i]).d); } return best;
  }
  /** Meters between a route and a place where they are nearest: {d, at: meters along the route} */
  function gap(line, q) {
    let best = { d: Infinity, at: 0 }, m = 0;
    for (let i = 0; i < line.length; i++) {
      const a = gapAt(line[i], q); if (i) { const len = K.dist(line[i - 1], line[i]); if (len > 15) for (const g of q.shape) for (const x of g) { const P = K.plane(pt(x)), r = K.nearOn([0, 0], P.to(line[i - 1]), P.to(line[i])); if (r.d < best.d) best = { d: r.d, at: m + len * r.u }; } m += len; }
      if (a < best.d) best = { d: a, at: m };
    }
    return best;
  }
  /** Where on the roads one passes a place: of the points no farther than `near` meters from it, that by which the way from a to b grows least. nodes: points of the net that is used. null when no road comes so near. */
  function spot(nodes, q, near, a, b) {
    const P = K.plane(q), all = q.shape.flat().map(x => P.to(pt(x))), x0 = Math.min(...all.map(x => x[0])) - near, x1 = Math.max(...all.map(x => x[0])) + near, y0 = Math.min(...all.map(x => x[1])) - near, y1 = Math.max(...all.map(x => x[1])) + near; let best = null;
    for (const n of nodes) { const [x, y] = P.to(n); if (x < x0 || x > x1 || y < y0 || y > y1) continue; const more = K.dist(a, n) + K.dist(n, b); if (best && more >= best.more) continue; const d = gapAt(n, q); if (d <= near) best = { lat: n.lat, lon: n.lon, d, more }; }
    return best;
  }

  // Points along the pieces of a net, no farther apart than `step` meters: a long road with no corner passes things too. segs: [[a, b], …]
  function stops(segs, step = 40) { const out = new Map(), add = q => out.set(`${q.lat.toFixed(6)},${q.lon.toFixed(6)}`, { lat: q.lat, lon: q.lon }); for (const [a, b] of segs) { const n = Math.max(1, Math.ceil(K.dist(a, b) / step)); for (let i = 0; i <= n; i++) add({ lat: a.lat + (b.lat - a.lat) * i / n, lon: a.lon + (b.lon - a.lon) * i / n }); } return [...out.values()]; }

  // ---------- what to stay out of ----------
  // All closed lines of a list of things to avoid: [{name, polys: [[[lat, lon], …]]}]
  const rings = avoid => (avoid || []).flatMap(q => q.polys);
  /** A question for the nets: does the piece of road from a to b touch what is avoided? null when nothing is, so that nothing is asked */
  function shut(avoid) {
    const l = rings(avoid).filter(r => r.length > 2).map(r => ({ r, s: Math.min(...r.map(p => p[0])), n: Math.max(...r.map(p => p[0])), w: Math.min(...r.map(p => p[1])), e: Math.max(...r.map(p => p[1])) })); if (!l.length) return null;
    const side = (a, b, c) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]), cut = (a, b, c, d) => side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
    return (a, b) => { const A = [a.lat, a.lon], B = [b.lat, b.lon], s = Math.min(a.lat, b.lat), n = Math.max(a.lat, b.lat), w = Math.min(a.lon, b.lon), e = Math.max(a.lon, b.lon);
      return l.some(q => q.s <= n && q.n >= s && q.w <= e && q.e >= w && (inside(a, q.r) || inside(b, q.r) || q.r.some((c, i) => cut(A, B, c, q.r[(i + 1) % q.r.length])))); };
  }
  // The names of what a line goes through though it was to be avoided
  const broken = (line, avoid) => (avoid || []).filter(q => { const f = shut([q]); return f && line.some((p, i) => i && f(line[i - 1], p)); }).map(q => q.name);
  /**
   * A street to avoid, by a point on it: the pieces of the same name that hang together. Crossing it stays possible: what is closed is a small square in the middle of each block, between two corners.
   * {name, polys} or null when no road is within 40 m. ways: {t, g, n}
   */
  function street(ways, p) {
    const roads = (ways || []).filter(w => w.t.highway && w.g.length > 1), P = K.plane(p), off = w => { const l = w.g.map(P.to); let d = Infinity; for (let i = 1; i < l.length; i++) d = Math.min(d, K.nearOn([0, 0], l[i - 1], l[i]).d); return d; };
    const first = roads.map(w => ({ w, d: off(w) })).filter(q => q.d <= 40).sort((a, b) => a.d - b.d || (b.w.t.name ? 1 : 0) - (a.w.t.name ? 1 : 0))[0]; if (!first) return null;
    const name = first.w.t.name || first.w.t.ref || '', key = (w, i) => String(w.n?.[i] ?? bare(w.g[i])), uses = new Map(); for (const w of roads) w.g.forEach((_, i) => { const k = key(w, i); uses.set(k, (uses.get(k) || 0) + (i && i < w.g.length - 1 ? 2 : 1)); });
    const same = name ? roads.filter(w => (w.t.name || w.t.ref || '') === name) : [first.w], got = new Set([first.w]), ends = new Set(first.w.g.map((_, i) => key(first.w, i))); for (let more = true; more;) { more = false; for (const w of same) if (!got.has(w) && w.g.some((_, i) => ends.has(key(w, i)))) { got.add(w); w.g.forEach((_, i) => ends.add(key(w, i))); more = true; } }
    const polys = []; for (const w of got) { let from = 0; for (let i = 1; i < w.g.length; i++) { if (i < w.g.length - 1 && uses.get(key(w, i)) < 3) continue; const l = w.g.slice(from, i + 1); from = i; let all = 0; for (let j = 1; j < l.length; j++) all += K.dist(l[j - 1], l[j]); let m = 0; for (let j = 1; j < l.length; j++) { const d = K.dist(l[j - 1], l[j]); if (m + d < all / 2) { m += d; continue; } const u = d ? (all / 2 - m) / d : 0, c = { lat: l[j - 1].lat + (l[j].lat - l[j - 1].lat) * u, lon: l[j - 1].lon + (l[j].lon - l[j - 1].lon) * u }, Q = K.plane(c), r = Math.min(4, all / 4); if (r > .3) polys.push([[-r, -r], [r, -r], [r, r], [-r, r]].map(x => bare(Q.from(x)))); break; } } }
    return polys.length ? { name, kind: 'street', polys } : null;
  }

  // ---------- the order ----------
  /** The order of the places between a start and an end by which the whole is shortest. cost[i][j]: from i to j, 0 the start and the last the end. Up to ten places; every order is weighed (Held and Karp). Gives the numbers of the places, or null when they cannot all be reached. */
  function order(cost) {
    const n = cost.length - 2; if (n < 1) return []; if (n > 10) return null; const N = 1 << n, best = Array.from({ length: N }, () => new Array(n).fill(Infinity)), from = Array.from({ length: N }, () => new Array(n).fill(-1)); for (let j = 0; j < n; j++) best[1 << j][j] = cost[0][j + 1];
    for (let s = 1; s < N; s++) for (let j = 0; j < n; j++) { const c = best[s][j]; if (c === Infinity) continue; for (let k = 0; k < n; k++) { if (s >> k & 1) continue; const v = c + cost[j + 1][k + 1], q = s | 1 << k; if (v < best[q][k]) { best[q][k] = v; from[q][k] = j; } } }
    let end = -1, least = Infinity; for (let j = 0; j < n; j++) { const v = best[N - 1][j] + cost[j + 1][n + 1]; if (v < least) { least = v; end = j; } } if (end < 0) return null; const out = []; for (let s = N - 1, j = end; j >= 0;) { out.unshift(j + 1); const p = from[s][j]; s ^= 1 << j; j = p; } return out;
  }

  // ---------- onto another route, on the way ----------
  // The pieces of a route as one line: where each of its points lies on it
  function strung(pts) { const line = [], ends = [0]; let m = 0; pts.forEach((p, i) => { const g = i ? p.via?.length > 1 ? p.via.map(v => ({ lat: v[0], lon: v[1], v })) : [pts[i - 1], p] : [p]; for (let j = i ? 1 : 0; j < g.length; j++) { const a = line[line.length - 1]; if (a) m += K.dist(a, g[j]); line.push({ lat: g[j].lat, lon: g[j].lon, m, k: i, j }); } if (i) ends.push(m); }); return { line, ends, m }; }
  /**
   * What is left of a kept route for someone who joins it here: from its point nearest to him on. On it already, the route begins there; else the first piece leads to it and is still to be worked out.
   * {pts, off: meters to it, left: meters on it}. Places that lie behind are left out.
   */
  function join(pts, here, on = 40) {
    const s = strung(pts); if (s.line.length < 2) return null; const P = K.plane(here); let best = null;
    for (let i = 1; i < s.line.length; i++) { const r = K.nearOn([0, 0], P.to(s.line[i - 1]), P.to(s.line[i])); if (!best || r.d < best.d - 1) best = { d: r.d, i, u: r.u, ...P.from(r.q) }; }
    const at = { lat: +best.lat.toFixed(6), lon: +best.lon.toFixed(6) }, k = s.line[best.i].k, j = s.line[best.i].j, next = { ...pts[k] }, m = s.line[best.i - 1].m + (s.line[best.i].m - s.line[best.i - 1].m) * best.u, base = s.ends[k - 1];
    if (next.via?.length > 1) { const v = next.via[j], rest = [[at.lat, at.lon, 0, v[3] || 0], ...next.via.slice(j).map((x, i) => (i ? x : [x[0], x[1], +((x[2] || 0) * (1 - best.u)).toFixed(2), x[3] || 0]))]; next.via = rest; if (next.sec != null) next.sec = rest.reduce((x, y) => x + (y[2] || 0), 0);
      // of its steps those that are not over
      let a = base; const steps = []; for (const q of next.steps || []) { const z = a + q.m; if (z > m + 1) steps.push(a >= m ? { ...q } : { ...q, m: z - m, turn: null, lat: at.lat, lon: at.lon }); a = z; } if (steps.length) steps[0] = { ...steps[0], turn: null }; next.steps = steps; if (next.m != null) next.m = s.ends[k] - m; }
    const rest = [next, ...pts.slice(k + 1).map(p => ({ ...p }))], off = best.d; if (s.m - m < 5) return { pts: [{ lat: here.lat, lon: here.lon }, { lat: pts[pts.length - 1].lat, lon: pts[pts.length - 1].lon }], off, left: 0 };
    return { pts: off <= on ? [at, ...rest] : [{ lat: here.lat, lon: here.lon }, { ...at, auto: true }, ...rest], off, left: s.m - m };
  }
  /** After a missed turn: the points still to come, by how far one had gone along the route. Those that were passed are not gone back to. */
  function ahead(pts, done) { const s = strung(pts); return pts.slice(1).filter((p, i) => i === pts.length - 2 || !p.auto && s.ends[i + 1] > done + 30).map(p => ({ lat: p.lat, lon: p.lon, ...(p.pass ? { pass: p.pass } : {}) })); }
  return { MOST, ALL, askAll, ask, fits, places, gapAt, gap, spot, stops, shut, broken, street, order, join, ahead, strung, inside };
});
