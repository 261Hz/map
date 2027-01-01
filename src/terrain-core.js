/*
 * A way over open ground, where no road or path is mapped: the land is cut into squares, and each step costs what it costs a walker by its slope.
 * Walking speed by slope after Tobler (1993), six tenths of it off the path, as he gives. Water, cliffs and slopes too steep are closed, a bridge or a ford opens them, and mapped paths are quicker.
 * Also: where to leave a car for a place that no car reaches. What the map does not know (fences, thickets, mud, rubble) is not counted. Tested in tests/terrain.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTerrain on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'), require('./drive-core.js'));
  else root.PMTerrain = make(root.PMRoute, root.PMDrive);
})(typeof self !== 'undefined' ? self : this, function (K, C) {
  'use strict';
  // Meters a second on a slope s (rise over run): quickest a little downhill
  const pace = s => 6 / 3.6 * Math.exp(-3.5 * Math.abs(s + .05));
  // The characters of a way: how steep the ground may be, and how many seconds each meter of climbing counts beside the time itself.
  // `carry` is for a stretcher: gentle ground, and a slope to the side counts heavily, since several people walk beside one another
  const KINDS = { plain: { steep: 35, climb: 0 }, climb: { steep: 35, climb: 12 }, gentle: { steep: 15, climb: 2 }, hidden: { steep: 35, climb: 0, hide: 6 }, carry: { steep: 14, climb: 3, side: 5 } };
  // The box to look at: both ends and room to go round
  function box(a, b) { const m = Math.max(400, K.dist(a, b) * .45), dy = m / 111195, dx = dy / Math.cos(a.lat * Math.PI / 180); return [Math.min(a.lat, b.lat) - dy, Math.min(a.lon, b.lon) - dx, Math.max(a.lat, b.lat) + dy, Math.max(a.lon, b.lon) + dx]; }
  // A heap of [cost, cell]: the cheapest comes out first
  function heap() { const h = []; return { get n() { return h.length; }, put(c, i) { let k = h.length; h.push([c, i]); while (k) { const j = (k - 1) >> 1; if (h[j][0] <= c) break; h[k] = h[j]; k = j; } h[k] = [c, i]; }, take() { const top = h[0], x = h.pop(); if (h.length) { let k = 0; for (;;) { let j = 2 * k + 1; if (j >= h.length) break; if (j + 1 < h.length && h[j + 1][0] < h[j][0]) j++; if (x[0] <= h[j][0]) break; h[k] = h[j]; k = j; } h[k] = x; } return top; } }; }

  /**
   * The land as squares. h(lat, lon) gives meters or NaN; ways are OpenStreetMap's lines and waters as src/route-core.js reads them; shut are places someone marked as blocked {lat, lon, r}; eye is a point one wants to stay out of sight of.
   */
  function land(b, h, ways, { shut = [], eye = null, most = 190 } = {}) {
    const pl = K.plane({ lat: b[0], lon: b[1] }), [W, H] = pl.to({ lat: b[2], lon: b[3] }), d = Math.max(12, Math.max(W, H) / most), nx = Math.ceil(W / d) + 1, ny = Math.ceil(H / d) + 1, N = nx * ny, z = new Float32Array(N), no = new Uint8Array(N), path = new Uint8Array(N), wet = new Uint8Array(N), seen = eye ? new Uint8Array(N) : null, grade = new Float32Array(N);
    const at = (x, y) => (x < 0 || y < 0 || x >= nx || y >= ny ? -1 : y * nx + x), P = i => pl.from([(i % nx) * d, Math.floor(i / nx) * d]), cell = p => { const [x, y] = pl.to(p); return at(Math.round(x / d), Math.round(y / d)); };
    let holes = 0; for (let i = 0; i < N; i++) { const p = P(i); z[i] = h(p.lat, p.lon); if (!Number.isFinite(z[i])) holes++; }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = at(x, y), v = (a, c) => { const q = at(a, c); return q < 0 ? z[i] : z[q]; }; grade[i] = Math.hypot(v(x + 1, y) - v(x - 1, y), v(x, y + 1) - v(x, y - 1)) / 2 / d; }
    const line = (g, f) => { for (let i = 1; i < g.length; i++) { const A = pl.to(g[i - 1]), B = pl.to(g[i]), m = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.ceil(m / d * 4)); for (let k = 0; k <= n; k++) { const q = at(Math.round((A[0] + (B[0] - A[0]) * k / n) / d), Math.round((A[1] + (B[1] - A[1]) * k / n) / d)); if (q >= 0) f(q); } } };
    // Waters as areas: the rings of one water are taken together, so that an island stays dry
    const lakes = new Map(); for (const w of ways) if (w.t.natural === 'water' || w.t.waterway === 'riverbank') { if (!lakes.has(w.id)) lakes.set(w.id, []); lakes.get(w.id).push(w.g.map(pl.to)); }
    for (const rings of lakes.values()) for (let y = 0; y < ny; y++) { const Y = y * d, xs = []; for (const r of rings) for (let i = 1; i < r.length; i++) { const [x1, y1] = r[i - 1], [x2, y2] = r[i]; if ((y1 > Y) !== (y2 > Y)) xs.push(x1 + (Y - y1) / (y2 - y1) * (x2 - x1)); } xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] / d)); x <= Math.min(nx - 1, xs[k + 1] / d); x++) no[at(x, y)] = 1; }
    for (const w of ways) { const s = w.t.waterway || ''; if (/^(yes|culvert)$/.test(w.t.tunnel || '')) continue; if (w.t.natural === 'cliff' || /^(river|canal|tidal_channel)$/.test(s)) line(w.g, q => { no[q] = 1; }); else if (s === 'stream') line(w.g, q => { wet[q] = 1; }); }
    for (const w of ways) if (K.isWalk(w.t)) { const over = w.t.bridge && w.t.bridge !== 'no' || w.t.ford === 'yes' || w.t.highway === 'steps'; line(w.g, q => { path[q] = Math.max(path[q], over ? 2 : 1); }); }
    for (const s of shut) { const [cx, cy] = pl.to(s), r = Math.max(s.r, d * .8); for (let x = Math.floor((cx - r) / d); x <= (cx + r) / d + 1; x++) for (let y = Math.floor((cy - r) / d); y <= (cy + r) / d + 1; y++) { const q = at(x, y); if (q >= 0 && Math.hypot(x * d - cx, y * d - cy) <= r) no[q] = 2; } }
    // In sight of the eye: a straight look over the heights, a person's height above the ground at both ends
    if (eye) { const e0 = h(eye.lat, eye.lon) + 1.7; for (let i = 0; i < N; i++) { const p = P(i), m = K.dist(eye, p), n = Math.min(120, Math.ceil(m / d)), e1 = z[i] + 1.7; let clear = Number.isFinite(e0 + e1); for (let k = 1; clear && k < n; k++) { const u = k / n, g = h(eye.lat + (p.lat - eye.lat) * u, eye.lon + (p.lon - eye.lon) * u); if (g - u * (1 - u) * m * m / 2 / 7320000 > e0 + (e1 - e0) * u && Number.isFinite(g)) clear = false; if (Number.isFinite(g) && g + u * (1 - u) * m * m / 2 / 7320000 > e0 + (e1 - e0) * u) clear = false; } seen[i] = clear ? 1 : 0; } }
    return { b, d, nx, ny, z, no, path, wet, seen, grade, at, P, cell, holes: holes / N };
  }

  // The costs of steps over the land L with a character. S and T are squares that are open whatever lies on them: the ends
  function steps(L, kind, S, T) {
    const o = KINDS[kind], lim = Math.tan(o.steep * Math.PI / 180), { nx, d, z, no, path, wet, seen, grade } = L;
    const open = i => Number.isFinite(z[i]) && (i === S || i === T || no[i] !== 2 && (path[i] === 2 || !no[i] && (path[i] || grade[i] <= lim)));
    // What a straight step of some squares costs: [cost, seconds], or null when it is closed
    const step = (i, j) => { const x = j % nx - i % nx, y = Math.floor(j / nx) - Math.floor(i / nx), n = Math.max(Math.abs(x), Math.abs(y)), m = Math.hypot(x, y) * d / n; let c = 0, sec = 0, q = i; for (let k = 1; k <= n; k++) { const X = i % nx + x * k / n, Y = Math.floor(i / nx) + y * k / n, r = L.at(Math.round(X), Math.round(Y)); if (!open(r)) return null; const px = q % nx, py = Math.floor(q / nx), rx = r % nx, ry = Math.floor(r / nx); if (px !== rx && py !== ry && !open(L.at(px, ry)) && !open(L.at(rx, py))) return null; const rise = z[r] - z[q], lean = o.side ? Math.sqrt(Math.max(0, grade[r] ** 2 - (rise / m) ** 2)) : 0, on = path[q] && path[r], t = m / pace(rise / m) / (on ? 1 : .6) + (wet[r] && !wet[q] && !path[r] ? 60 : 0); sec += t; c += t * (o.hide && seen?.[r] ? o.hide : 1) + Math.max(0, rise) * o.climb + (on ? 0 : t * lean * (o.side || 0) * 4); q = r; } return [c, sec]; };
    const MOVES = []; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if ((x || y) && (Math.abs(x) < 2 && Math.abs(y) < 2 || Math.abs(x) + Math.abs(y) === 3)) MOVES.push([x, y]);
    return { step, MOVES };
  }

  /** The way from a to b over the land L with one of the characters. {line, m, sec, up, down, top: steepest in degrees, open: the part in sight, off: the part off any path}, or {why: 'end' when an end is closed, 'none' when there is no way}. */
  function way(L, a, b, kind) {
    const { nx, ny, d, z, no, path, seen } = L, S = L.cell(a), T = L.cell(b); if (S < 0 || T < 0) return { why: 'end' };
    if (!Number.isFinite(z[S] + z[T]) || no[T] && path[T] !== 2) return { why: 'end' }; const { step, MOVES } = steps(L, kind, S, T);
    // The cheapest time to each square, where one came from, and how far it still is at best
    const g = new Float64Array(nx * ny).fill(Infinity), from = new Int32Array(nx * ny).fill(-1), done = new Uint8Array(nx * ny), Q = heap(), left = i => Math.hypot(i % nx - T % nx, Math.floor(i / nx) - Math.floor(T / nx)) * d * 3.6 / 6; g[S] = 0; Q.put(left(S), S);
    while (Q.n) { const [, i] = Q.take(); if (i === T) break; if (done[i]) continue; done[i] = 1; for (const [x, y] of MOVES) { const j = L.at(i % nx + x, Math.floor(i / nx) + y); if (j < 0 || done[j]) continue; const s = step(i, j); if (s && g[i] + s[0] < g[j]) { g[j] = g[i] + s[0]; from[j] = i; Q.put(g[j] + left(j), j); } } }
    if (from[T] < 0 && S !== T) return { why: 'none' };
    let l = []; for (let i = T; i >= 0; i = from[i]) l.unshift(i);
    // Straight where straight is as good: corners that come only from the squares are taken out
    const thin = [l[0]]; for (let i = 0; i < l.length - 1;) { let k = Math.min(l.length - 1, i + 60); while (k > i + 1) { const s = step(l[i], l[k]); if (s && s[0] <= (g[l[k]] - g[l[i]]) * 1.015 + .5) break; k--; } thin.push(l[k]); i = k; } l = thin;
    let sec = 0, up = 0, down = 0, top = 0, vis = 0, off = 0, m = 0; for (let i = 1; i < l.length; i++) { const s = step(l[i - 1], l[i]), x = l[i] % nx - l[i - 1] % nx, y = Math.floor(l[i] / nx) - Math.floor(l[i - 1] / nx), n = Math.max(Math.abs(x), Math.abs(y)); sec += s ? s[1] : 0; let q = l[i - 1]; for (let k = 1; k <= n; k++) { const r = L.at(Math.round(l[i - 1] % nx + x * k / n), Math.round(Math.floor(l[i - 1] / nx) + y * k / n)), e = Math.hypot(x, y) * d / n, rise = z[r] - z[q]; m += e; if (rise > 0) up += rise; else down -= rise; top = Math.max(top, Math.abs(rise) / e); if (seen?.[r]) vis += e; if (!(path[q] && path[r])) off += e; q = r; } }
    const line = l.map(L.P); line[0] = { lat: a.lat, lon: a.lon }; line[line.length - 1] = { lat: b.lat, lon: b.lon }; return { line, m, sec, up, down, top: Math.atan(top) * 180 / Math.PI, open: seen ? vis / m : null, off: off / m };
  }

  // How long it takes from a place to every square of the land, in seconds: how far someone can have gone over this ground
  function spread(L, a, most) {
    const { nx, ny } = L, S = L.cell(a), t = new Float64Array(nx * ny).fill(Infinity); if (S < 0 || !Number.isFinite(L.z[S])) return null; const { step, MOVES } = steps(L, 'plain', S, -1), done = new Uint8Array(nx * ny), Q = heap(); t[S] = 0; Q.put(0, S);
    while (Q.n) { const [c, i] = Q.take(); if (done[i] || c > most) continue; done[i] = 1; for (const [x, y] of MOVES) { const X = i % nx + x; if (X < 0 || X >= nx) continue; const j = L.at(X, Math.floor(i / nx) + y); if (j < 0 || done[j]) continue; const s = step(i, j); if (s && c + s[1] < t[j]) { t[j] = c + s[1]; Q.put(t[j], j); } } }
    return t;
  }
  // Flat and dry ground at least `wide` meters across, not under a path, the widest first and apart from one another: {lat, lon, wide, tilt: degrees}. ok(place): what else must hold
  function flats(L, near, { wide = 40, tilt = 5, far = 3000, ok = null } = {}) {
    const { nx, ny, d, z, no, wet, grade } = L, lim = Math.tan(tilt * Math.PI / 180), r = Math.max(1, Math.ceil(wide / 2 / d)), out = [], good = i => Number.isFinite(z[i]) && !no[i] && !wet[i] && grade[i] <= lim;
    for (let y = r; y < ny - r; y++) for (let x = r; x < nx - r; x++) { const i = L.at(x, y); if (!good(i)) continue; let k = 0, top = 0; ring: for (k = 1; k <= 6 * r; k++) for (let u = -k; u <= k; u++) for (const [p, q] of [[u, -k], [u, k], [-k, u], [k, u]]) { const j = L.at(x + p, y + q); if (j < 0 || !good(j)) break ring; top = Math.max(top, grade[j]); } if (k - 1 < r) continue; const p = L.P(i), m = K.dist(near, p); if (m <= far) out.push({ ...p, wide: (2 * (k - 1) + 1) * d, tilt: Math.atan(Math.max(top, grade[i])) * 180 / Math.PI, m }); }
    const got = []; for (const q of out.sort((p, o) => p.m - Math.min(200, p.wide) * 2 - (o.m - Math.min(200, o.wide) * 2))) { if (got.every(o => K.dist(o, q) > 250) && (!ok || ok(q))) got.push(q); if (got.length === 6) break; } return got;
  }

  // ---------- where to leave the car ----------
  // Ways that are built for cars, and open to them
  const ROAD = /^(trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|road)$/, car = t => (ROAD.test(t.highway) || /^(service|track)$/.test(t.highway || '')) && C.mayDrive(t);
  /**
   * Places where a car can stop and a person goes on by foot, looked for outward from the goal, so that a wall or a river between them counts. ways: OpenStreetMap's lines near the goal.
   * {lat, lon, walk: meters, steps: meters of steps, tight: the narrowest width written on the map or null, line, road} by the length of the walk, 120 m and more from one another.
   */
  function stops(ways, goal, reach = 1500) {
    const G = K.net(ways), s = K.snap(G, goal, 300); if (!s) return []; const g = new Map(), prev = new Map(), done = new Set(), Q = heap(), ids = [], put = (n, c, p, w) => { if (c < (g.get(n) ?? Infinity)) { g.set(n, c); prev.set(n, [p, w]); Q.put(c, ids.push(n) - 1); } }, cost = e => e.d * (e.w.t.highway === 'steps' ? 2.5 : 1);
    put(s.a, K.dist(s, s.a) + s.d, null, s.w); put(s.b, K.dist(s, s.b) + s.d, null, s.w); const out = [];
    while (Q.n && out.length < 8) {
      const [c, k] = Q.take(), n = ids[k]; if (done.has(n) || c > reach * 1.5) continue; done.add(n); const road = n.e.find(e => car(e.w.t) && ROAD.test(e.w.t.highway)) || n.e.find(e => car(e.w.t) && e.w.t.highway === 'service');
      if (road && out.every(q => K.dist(q, n) >= 120)) { const line = []; let m = s.d, st = 0, tight = null, x = n; for (; x; x = prev.get(x)[0]) { line.push({ lat: x.lat, lon: x.lon }); const [p, w] = prev.get(x), e = p ? K.dist(p, x) : K.dist(s, x), t = w?.t || {}; m += e; if (t.highway === 'steps') st += e; const v = parseFloat(t.width || t['maxwidth:physical'] || t.maxwidth); if (v > 0 && v < 20 && !car(t) && (tight == null || v < tight)) tight = v; } line.push({ lat: s.lat, lon: s.lon }, { lat: goal.lat, lon: goal.lon }); out.push({ lat: n.lat, lon: n.lon, walk: m, steps: st, tight, line, road: road.w.t.name || road.w.t.ref || '' }); }
      if (road) continue; // from here on one drives
      for (const e of n.e) if (!done.has(e.to)) put(e.to, c + cost(e), n, e.w);
    }
    return out;
  }
  return { KINDS, box, land, way, spread, flats, stops, pace };
});
