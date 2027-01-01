/* Tools for the field: a way over open ground with no trail, one's own place from bearings to landmarks, what the ground hides, and a
 * helicopter that keeps to one spot. No network here; tested in tests/field-core.test.js. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./route-core.js') : root.PMRoute);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMField = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (K) {
  'use strict';
  const D = Math.PI / 180, R = 6371008.8;
  const plane = o => { const kx = R * D * Math.cos(o.lat * D), ky = R * D; return { to: p => [(p.lon - o.lon) * kx, (p.lat - o.lat) * ky], from: (x, y) => ({ lat: o.lat + y / ky, lon: o.lon + x / kx }) }; };
  const STEEP = 1; // rise over run: ground steeper than 45 degrees is not walked

  /** What may not be walked across, as lines on the ground: [{k, g: [{lat, lon}], ring}]. ways: water, cliffs and roads; dng: danger areas; land: units of public land closed to the public (PMLand); fire: wildfires; rings in 1e-5 degree. */
  function walls(ways, dng, land, fire) {
    const out = [];
    for (const w of ways || []) {
      const t = w.t; if (/^(yes|culvert)$/.test(t.tunnel || '')) continue;
      if (t.natural === 'water' || t.waterway === 'riverbank') out.push({ k: 'water', id: w.id, g: w.g, ring: true });
      else if (/^(river|canal|tidal_channel)$/.test(t.waterway || '')) out.push({ k: 'water', id: w.id, g: w.g });
      else if (t.natural === 'cliff') out.push({ k: 'cliff', id: w.id, g: w.g });
      else if (/^(motorway|motorway_link|trunk|trunk_link)$/.test(t.highway || '') && !(t.bridge && t.bridge !== 'no')) out.push({ k: 'road', id: w.id, g: w.g });
    }
    for (const w of dng || []) if (K.danger(w.t)) out.push({ k: 'danger', id: w.id, g: w.g, ring: true });
    [...(land || []).filter(u => u.k === 'closed'), ...(fire || []).map(u => ({ r: u.r, k: 'fire' }))].forEach((u, i) => { for (const r of u.r) { const g = []; for (let j = 0; j < r.length; j += 2) g.push({ lat: r[j + 1] / 1e5, lon: r[j] / 1e5 }); g.push(g[0]); out.push({ k: u.k, id: `l${i}`, g, ring: true }); } });
    return out;
  }

  /**
   * The way of least walking time from a to b, over open ground and along trails, joined wherever that is quicker.
   * h(lat, lon): meters or NaN; ways: OpenStreetMap lines; W: walls(). Trails may cross water (that is what bridges are for) but not a danger area.
   * {line: [{lat, lon, w, path}], sec, m, free (meters off the trails), cell} or {fail: 'far' | 'heights' | 'in' | 'none', k}; from, to: the kind of closed ground an end lies in
   */
  function route(a, b, h, ways, W, o = {}) {
    const span = K.dist(a, b), P = plane({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }), A = P.to(a), B = P.to(b);
    if (span > (o.max || 15000)) return { fail: 'far' }; if (span < 1) return { fail: 'none' };
    const pad = Math.max(800, span * .3), lo = o.box ? P.to({ lat: o.box[0], lon: o.box[1] }) : [-Infinity, -Infinity], hi = o.box ? P.to({ lat: o.box[2], lon: o.box[3] }) : [Infinity, Infinity]; // what lies outside the box was not read, so no way goes there
    const x0 = Math.max(lo[0], Math.min(A[0], B[0]) - pad), y0 = Math.max(lo[1], Math.min(A[1], B[1]) - pad), wide = Math.min(hi[0], Math.max(A[0], B[0]) + pad) - x0, tall = Math.min(hi[1], Math.max(A[1], B[1]) + pad) - y0; if ([A, B].some(p => p[0] < x0 || p[1] < y0 || p[0] > x0 + wide || p[1] > y0 + tall)) return { fail: 'none' };
    // The ground is laid out in squares, small ones for a short way and larger for a long one, so that the phone can count them all
    const cell = Math.max(15, Math.sqrt(wide * tall / (o.cells || 40000))), nx = Math.max(2, Math.floor(wide / cell) + 1), ny = Math.max(2, Math.floor(tall / cell) + 1);
    const H = new Float32Array(nx * ny); let known = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = P.from(x0 + i * cell, y0 + j * cell), v = h(p.lat, p.lon); H[j * nx + i] = v; if (Number.isFinite(v)) known++; }
    if (known < nx * ny * .5) return { fail: 'heights' };
    // steep ground, whichever way one walks over it
    const bad = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, e = H[q]; if (!Number.isFinite(e)) { bad[q] = 1; continue; } const l = H[i ? q - 1 : q], r = H[i < nx - 1 ? q + 1 : q], d = H[j ? q - nx : q], u = H[j < ny - 1 ? q + nx : q]; if (Math.hypot((r - l) / ((i && i < nx - 1 ? 2 : 1) * cell), (u - d) / ((j && j < ny - 1 ? 2 : 1) * cell)) > STEEP) bad[q] = 1; }

    // walls in a grid of squares, so that a step asks only of those beside it
    const S = Math.max(cell * 2, 60), box = new Map(), seg = [], put = (x, y, s) => { const k = `${x},${y}`; let l = box.get(k); if (!l) box.set(k, l = []); l.push(s); };
    // Is a point inside an area (a lake, a building)? A ray to the side crosses its edge an odd number of times.
    const inside = (p, l) => { let on = false; for (const w of l) for (let i = 1; i < w.G.length; i++) { const [x1, y1] = w.G[i - 1], [x2, y2] = w.G[i]; if ((y1 > p[1]) !== (y2 > p[1]) && p[0] < x1 + (p[1] - y1) / (y2 - y1) * (x2 - x1)) on = !on; } return on; };
    const rings = new Map(); const all = (W || []).map(w => ({ ...w, G: w.g.map(P.to) })); for (const w of all) if (w.ring) { const k = `${w.k}:${w.id}`; if (!rings.has(k)) rings.set(k, []); rings.get(k).push(w); }
    const skip = new Set(); let inB = null, inA = null;
    for (const [k, l] of rings) { const p = inside(A, l), q = inside(B, l); if (p && q) skip.add(k); else if (q) { if (l[0].k === 'water') return { fail: 'in', k: 'water' }; inB = l[0].k; skip.add(k); } else if (p) { inA = l[0].k; skip.add(k); } } // from inside one may walk out; an end inside is reached, and told of
    for (const w of all) { if (w.ring && skip.has(`${w.k}:${w.id}`)) continue; for (let i = 1; i < w.G.length; i++) { const p = w.G[i - 1], q = w.G[i], s = { p, q, k: w.k }; if (Math.max(p[0], q[0]) < x0 || Math.min(p[0], q[0]) > x0 + wide || Math.max(p[1], q[1]) < y0 || Math.min(p[1], q[1]) > y0 + tall) continue; seg.push(s);
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (S / 2))); let was = ''; for (let t = 0; t <= n; t++) { const x = Math.floor((p[0] + (q[0] - p[0]) * t / n) / S), y = Math.floor((p[1] + (q[1] - p[1]) * t / n) / S), k = `${x},${y}`; if (k !== was) put(x, y, s); was = k; } } }
    // On which side of the line p-q the point r lies
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    // Do the line p-q and an edge cross each other?
    const meet = (p, q, s) => { const c = side(p, q, s.p), d = side(p, q, s.q), e = side(s.p, s.q, p), f = side(s.p, s.q, q); return (c > 0) !== (d > 0) && (e > 0) !== (f > 0); };
    // Is the step from p to q shut by a cliff, a river or a fence?
    const shut = (p, q, only) => { if (!seg.length) return false; const X0 = Math.floor(Math.min(p[0], q[0]) / S) - 1, X1 = Math.floor(Math.max(p[0], q[0]) / S) + 1, Y0 = Math.floor(Math.min(p[1], q[1]) / S) - 1, Y1 = Math.floor(Math.max(p[1], q[1]) / S) + 1; for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const l = box.get(`${x},${y}`); if (l) for (const s of l) if ((!only || s.k === only) && meet(p, q, s)) return true; } return false; };
    // The height at a point, blended from the four corners of its square
    const hAt = p => { const x = (p[0] - x0) / cell, y = (p[1] - y0) / cell, i = Math.max(0, Math.min(nx - 2, Math.floor(x))), j = Math.max(0, Math.min(ny - 2, Math.floor(y))), u = x - i, v = y - j, q = j * nx + i; return (H[q] * (1 - u) + H[q + 1] * u) * (1 - v) + (H[q + nx] * (1 - u) + H[q + nx + 1] * u) * v; };
    // Seconds for a step, by its length and its slope; endless where a height is not known, so that no way is laid over it
    const pace = (d, e0, e1, path) => { const s = (e1 - e0) / d; return Number.isFinite(s) ? d / (K.walk(s, path) / 3.6) : Infinity; };
    /** seconds straight over open ground, looked at every cell; Infinity when a wall or a slope is in the way */
    const open = (p, q) => { if (shut(p, q)) return Infinity; const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / cell)); let e = hAt(p), t = 0; for (let k = 1; k <= n; k++) { const r = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], f = hAt(r), i = Math.round((r[0] - x0) / cell), j = Math.round((r[1] - y0) / cell); if (Math.abs(f - e) / Math.max(.01, d / n) > STEEP || k < n && bad[j * nx + i]) return Infinity; t += pace(d / n, e, f, false); e = f; } return t; };

    // the places: the squares of the grid, then the points of the trails, then the two ends
    const at = [], links = []; let N = nx * ny; const add = p => { at.push(p); links.push([]); return N + at.length - 1; };
    // Joins two points of a path, both ways
    const link = (p, q, s, t, w) => { links[p - N].push([q, s, w]); links[q - N].push([p, t, w]); };
    // The paths near by, joined to the squares, so that a way can leave a path and come back to it
    const G = K.net(ways || []), id = new Map(), inBox = p => p[0] >= x0 && p[0] <= x0 + (nx - 1) * cell && p[1] >= y0 && p[1] <= y0 + (ny - 1) * cell;
    // Ties a point of a path to the open ground beside it, unless the ground there cannot be walked
    const joins = new Map(), join = (n, p) => { const i = Math.floor((p[0] - x0) / cell), j = Math.floor((p[1] - y0) / cell); for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const I = i + u, J = j + v; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const c = J * nx + I, q = [x0 + I * cell, y0 + J * cell]; if (bad[c]) continue; const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > .01 && shut(p, q)) continue; const e = hAt(p), out = d < .01 ? .01 : pace(d, e, H[c], false), back = d < .01 ? .01 : pace(d, H[c], e, false); if (!Number.isFinite(out + back)) continue; links[n - N].push([c, out, null]); if (!joins.has(c)) joins.set(c, []); joins.get(c).push([n, back, null]); } };
    // The number of a point of a path; it is made when it is first met
    const nodeOf = q => { let n = id.get(q); if (n == null) { const p = P.to(q); n = add(p); id.set(q, n); join(n, p); } return n; };
    const tr = []; for (const [p, q, w] of G.segs) { const a1 = P.to(p), b1 = P.to(q); if (!inBox(a1) || !inBox(b1)) continue; if (shut(a1, b1, 'danger') || shut(a1, b1, 'fire')) continue; const n = Math.max(1, Math.ceil(K.dist(p, q) / (cell * 2))); let was = nodeOf(p), wp = a1; for (let k = 1; k <= n; k++) { const r = k === n ? b1 : [a1[0] + (b1[0] - a1[0]) * k / n, a1[1] + (b1[1] - a1[1]) * k / n]; let m; if (k === n) m = nodeOf(q); else { m = add(r); join(m, r); } const d = Math.hypot(r[0] - wp[0], r[1] - wp[1]), e = hAt(wp), f = hAt(r); if (d > .01) { link(was, m, pace(d, e, f, true), pace(d, f, e, true), w); tr.push([was, m, w, wp, r]); } was = m; wp = r; } }
    const s = add(A), t = add(B); join(s, A); join(t, B);
    for (const [n, p] of [[s, A], [t, B]]) for (const [i, j, w, u, v] of tr) { const X = v[0] - u[0], Y = v[1] - u[1], c = Math.max(0, Math.min(1, ((p[0] - u[0]) * X + (p[1] - u[1]) * Y) / (X * X + Y * Y))), q = [u[0] + X * c, u[1] + Y * c], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > cell * 1.5 || d > .5 && shut(p, q)) continue; const m = add(q), e = hAt(p), f = hAt(q); if (d < .5) link(n, m, .01, .01, w); else link(n, m, pace(d, e, f, false), pace(d, f, e, false), null); for (const [k, z] of [[i, u], [j, v]]) { const l = Math.hypot(z[0] - q[0], z[1] - q[1]), g = hAt(z); link(m, k, l < .01 ? .01 : pace(l, f, g, true), l < .01 ? .01 : pace(l, g, f, true), w); } }
    { const d = open(A, B), e = open(B, A); if (Number.isFinite(d) && Number.isFinite(e)) link(s, t, d, e, null); }

    // A*: nobody walks faster than 6 km/h on Tobler's curve, so the straight line at that speed never promises too much
    const V = 6 / 3.6, M = N + at.length, T = new Float64Array(M).fill(Infinity), from = new Int32Array(M).fill(-1), via = new Array(at.length ? M : 0), done = new Uint8Array(M), xy = n => n < N ? [x0 + n % nx * cell, y0 + Math.floor(n / nx) * cell] : at[n - N], left = n => { const p = xy(n); return Math.hypot(p[0] - B[0], p[1] - B[1]) / V; };
    // The points still to be looked at, the most promising on top (a heap)
    const heap = [], push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
    // Takes the most promising one off the top
    const pop = () => { const top = heap[0], x = heap.pop(); if (heap.length) { heap[0] = x; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top[1]; };
    // From every square one can step in sixteen directions, so that a slanting way does not come out as a staircase
    const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]].map(([i, j]) => [i, j, Math.hypot(i, j) * cell]);
    // A quicker way to a point was found: it is written down, and the point is looked at again
    const relax = (n, m, sec, w) => { const v = T[n] + sec; if (v < T[m]) { T[m] = v; from[m] = n; via[m] = w; push(m, v + left(m)); } };
    T[s] = 0; push(s, left(s));
    while (heap.length) {
      const n = pop(); if (done[n]) continue; done[n] = 1; if (n === t) break;
      if (n >= N) { for (const [m, sec, w] of links[n - N]) relax(n, m, sec, w); continue; }
      const i = n % nx, j = (n - i) / nx, p = [x0 + i * cell, y0 + j * cell];
      for (const [u, v, d] of DIR) { const I = i + u, J = j + v; if (I < 0 || J < 0 || I >= nx || J >= ny) continue; const m = J * nx + I; if (done[m] || bad[m] || Math.abs(H[m] - H[n]) / d > STEEP) continue; const sec = pace(d, H[n], H[m], false); if (T[n] + sec >= T[m] || shut(p, [p[0] + u * cell, p[1] + v * cell])) continue; relax(n, m, sec, null); }
      for (const [m, sec, w] of joins.get(n) || []) relax(n, m, sec, w);
    }
    if (from[t] < 0) return { fail: 'none' };
    const raw = []; for (let n = t; n >= 0; n = from[n]) raw.unshift({ p: xy(n), w: via[n] || null, t: T[n] });
    // the grid makes steps: over open ground a corner is cut where that is no slower
    const out = [raw[0]]; for (let i = 0; i < raw.length - 1;) { let k = i + 1; if (!raw[k].w) { let e = k; while (e + 1 < raw.length && !raw[e + 1].w) e++; for (let z = e; z > i + 1; z--) if (open(raw[i].p, raw[z].p) <= (raw[z].t - raw[i].t) * 1.001) { k = z; break; } } out.push(raw[k]); i = k; }
    // The way as a line on the earth, its length, and how much of it goes over open ground
    let m = 0, free = 0; const line = out.map((q, i) => { if (i) { const d = Math.hypot(q.p[0] - out[i - 1].p[0], q.p[1] - out[i - 1].p[1]); m += d; if (!q.w) free += d; } return { ...P.from(...q.p), w: q.w, path: !!q.w }; });
    Object.assign(line[0], { lat: a.lat, lon: a.lon }); Object.assign(line[line.length - 1], { lat: b.lat, lon: b.lon });
    return { line, sec: T[t], m, free, cell, from: inA, to: inB };
  }
  /** The same as directions: each straight piece over open ground stands by itself, since there is no trail to follow. */
  function steps(line) {
    const out = []; let run = [], back = null; const flush = () => { if (run.length > 1) { const l = K.steps(run); if (l.length) { if (back != null) l[0].turn = K.turn(back, l[0].dir); out.push(...l); back = K.bearing(run[run.length - 2], run[run.length - 1]); } } run = []; };
    line.forEach((q, i) => { if (!i) { run = [q]; return; } const a = line[i - 1]; if (q.w) { if (!run.length) run = [{ ...a, w: null }]; run.push(q); return; } flush(); const m = K.dist(a, q); if (m < .5) return; const dir = K.bearing(a, q); out.push({ name: '', kind: 'open', m, turn: back == null ? null : K.turn(back, dir), dir, lat: a.lat, lon: a.lon }); back = dir; });
    flush(); return out;
  }
  /** The heights that such a search reads: points over its whole box, `step` meters apart. */
  function ground(a, b, step = 900) { const P = plane({ lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }), A = P.to(a), B = P.to(b), pad = Math.max(800, K.dist(a, b) * .3) + 60, out = []; for (let y = Math.min(A[1], B[1]) - pad; ; y += step) { const Y = Math.min(y, Math.max(A[1], B[1]) + pad); for (let x = Math.min(A[0], B[0]) - pad; ; x += step) { const X = Math.min(x, Math.max(A[0], B[0]) + pad); out.push(P.from(X, Y)); if (X !== x || X === Math.max(A[0], B[0]) + pad) break; } if (Y !== y || Y === Math.max(A[1], B[1]) + pad) break; } return out; }

  /**
   * One's own place from true bearings to landmarks that stand on the map (resection). marks: [{lat, lon, brg}], two or more.
   * {lat, lon, cut (degrees between the two bearings that cross best), per (meters off for each degree of error in the bearings), miss (degrees that the bearings disagree by, from three on)} or null when they do not cross.
   */
  function resect(marks) {
    if (!marks || marks.length < 2) return null; const P = plane(marks[0]), L = marks.map(m => ({ q: P.to(m), a: m.brg * D }));
    let cut = 0; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) { let d = Math.abs(marks[i].brg - marks[j].brg) % 180; d = Math.min(d, 180 - d); cut = Math.max(cut, d); } if (cut < 5) return null;
    const solve = (ls, wt) => { let a = 0, b = 0, c = 0, u = 0, v = 0; ls.forEach(({ q, a: t }, i) => { const n = [Math.cos(t), -Math.sin(t)], k = wt ? wt[i] : 1, e = n[0] * q[0] + n[1] * q[1]; a += k * n[0] * n[0]; b += k * n[0] * n[1]; c += k * n[1] * n[1]; u += k * n[0] * e; v += k * n[1] * e; }); const z = a * c - b * b; return Math.abs(z) < 1e-18 ? null : [(c * u - b * v) / z, (a * v - b * u) / z]; };
    // a bearing to a far landmark says less in meters: each counts by one over its distance squared
    const best = ls => { let p = solve(ls); for (let k = 0; p && k < 8; k++) p = solve(ls, ls.map(({ q }) => 1 / Math.max(25, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2))); return p; };
    const p = best(L); if (!p) return null;
    let miss = 0; for (const { q, a } of L) { const to = Math.atan2(q[0] - p[0], q[1] - p[1]), d = Math.abs(((to - a) / D + 540) % 360 - 180); if (d > 90) return null; miss = Math.max(miss, d); }
    let per = 0; for (let m = 0; m < 1 << L.length; m++) { const r = best(L.map((l, i) => ({ q: l.q, a: l.a + (m >> i & 1 ? 1 : -1) * D }))); if (r) per = Math.max(per, Math.hypot(r[0] - p[0], r[1] - p[1])); }
    return { ...P.from(...p), cut, per, miss: L.length > 2 ? miss : null };
  }

  /**
   * Whether the bare ground hides one place from another. eye, top: meters above the ground at each end. The earth's curve and the ordinary bending of light are counted (7/6 of the earth's radius).
   * {seen, close (the heights may be so far off that it is the other way), m, clear (meters by which the line passes over the tightest place, minus when it is hidden), at: {lat, lon, m}, need (meters over the ground at the far end from which it would be seen), gap} or null with no heights at the ends.
   */
  // By how much the heights may be off between two places: 10 m in 90 of 100, the goal that NASA set for the heights of SRTM, which most of the world's tiles come from. Near either end the two are off together,
  // so there less is taken: in proportion up to 500 m, a figure of our own. Where a country has better heights this is careful and not wrong.
  const OFF = 10, TOGETHER = 500;
  function sight(a, b, h, o = {}) {
    const eye = o.eye ?? 1.7, top = o.top ?? 0, m = K.dist(a, b), n = Math.max(2, Math.ceil(m / (o.step || 30))), R2 = 2 * R * 7 / 6, drop = d => d * d / R2;
    const e0 = h(a.lat, a.lon) + eye, g1 = h(b.lat, b.lon); if (!Number.isFinite(e0) || !Number.isFinite(g1)) return null; const e1 = g1 + top - drop(m); let clear = Infinity, at = null, need = 0, gap = 0, least = Infinity, most = Infinity; const pts = [];
    for (let k = 0; k <= n; k++) { const u = k / n, p = { lat: a.lat + (b.lat - a.lat) * u, lon: a.lon + (b.lon - a.lon) * u, m: m * u }, e = h(p.lat, p.lon), v = Number.isFinite(e) ? e - drop(p.m) : null; pts.push({ m: p.m, e: v }); if (!k || k === n) continue; if (v == null) { gap += m / n; continue; } const c = e0 + (e1 - e0) * u - v; const off = OFF * Math.min(1, Math.min(p.m, m - p.m) / TOGETHER); least = Math.min(least, c - off); most = Math.min(most, c + off); if (c < clear) { clear = c; at = p; } need = Math.max(need, e0 + (v - e0) / u + drop(m) - g1); }
    return { seen: clear > 0, close: clear > 0 ? least <= 0 : most > 0, m, clear, at, need: Math.max(0, need), gap, pts, e0, e1 };
  }

  /** Whether an aircraft circles: pts [{t (ms), lat, lon, dir}] of the last minutes. A turn and a half, all one way in sum, within `far` meters of the middle. {lat, lon, r, turns, since} or null. */
  function circles(pts, o = {}) {
    const far = o.far || 3500, l = pts.filter(p => Number.isFinite(p.dir)); if (l.length < 6) return null; let sum = 0, best = null;
    for (let i = l.length - 1; i > 0; i--) { const d = ((l[i].dir - l[i - 1].dir + 540) % 360) - 180; if (l[i].t - l[i - 1].t > 60000) break; sum += d; if (Math.abs(sum) < 540) continue; const s = l.slice(i - 1), c = { lat: s.reduce((a, p) => a + p.lat, 0) / s.length, lon: s.reduce((a, p) => a + p.lon, 0) / s.length }, r = Math.max(...s.map(p => K.dist(c, p))); if (r <= far) best = { ...c, r, turns: Math.abs(sum) / 360, since: s[0].t }; else break; }
    return best;
  }
  return { walls, route, steps, ground, resect, sight, circles };
});
