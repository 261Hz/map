/*
 * Narrow ways between houses, which most maps do not draw: found from the outlines of the buildings alone. Along each wall it is measured how far off the next building stands; where that stays between a shoulder's width and a lane's for some meters, there is a gap that a person may fit through.
 * What is not known here: fences, gates, steps, and whether one may go there. The sheet says so. Tested in tests/gaps.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMGaps on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js')); else root.PMGaps = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const NARROW = .8, WIDE = 5, LONG = 6; // meters: the least and the greatest width, and the least length
  const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][0] > p[0]) !== (P[j][0] > p[0]) && p[1] < (P[j][1] - P[i][1]) * (p[0] - P[i][0]) / (P[j][0] - P[i][0]) + P[i][1]) c = !c; return c; };
  /**
   * blds: [{pts: [[lat, lon], ...]}]; c: the middle; ways: the lines of the map, [{g: [{lat, lon}], t}], of which those that are walked tell whether a gap is drawn already; far: meters round the middle.
   * [{line: [{lat, lon}, ...], m: its length, w: its narrowest width, drawn: a way of the map runs in it, open: how many of its two ends are not shut by a house, far: meters from the middle}], the nearest first
   */
  function gaps(blds, c, ways = [], { far = 400, wide = WIDE } = {}) {
    const pl = K.plane(c), B = [], grid = new Map(), C = 12, key = (x, y) => `${Math.floor(x / C)},${Math.floor(y / C)}`, edges = [];
    for (const b of blds) { const P = b.pts.map(q => pl.to({ lat: q[0], lon: q[1] })); if (P.length < 4 || !P.some(q => Math.hypot(...q) < far + 60)) continue; const id = B.length; let a = 0; for (let i = 1; i < P.length; i++) a += P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1]; if (a < 0) P.reverse(); B.push(P); // now every outline runs the same way round, and outward is to the right of each wall
      for (let i = 1; i < P.length; i++) { const e = { id, a: P[i - 1], b: P[i] }; e.m = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); if (e.m < .3) continue; edges.push(e); const n = Math.ceil(e.m / (C / 2)), got = new Set(); for (let k = 0; k <= n; k++) { const q = key(e.a[0] + (e.b[0] - e.a[0]) * k / n, e.a[1] + (e.b[1] - e.a[1]) * k / n); if (!got.has(q)) { got.add(q); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(e); } } } }
    const about = (x, y) => { const s = new Set(), i = Math.floor(x / C), j = Math.floor(y / C); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const e of grid.get(`${i + p},${j + q}`) || []) s.add(e); return s; };
    // How far a ray goes until it meets a wall, and whose
    const hit = (o, d) => { let best = null; for (const e of about(o[0], o[1])) { const ux = e.b[0] - e.a[0], uy = e.b[1] - e.a[1], det = d[0] * uy - d[1] * ux; if (Math.abs(det) < 1e-9) continue; const wx = e.a[0] - o[0], wy = e.a[1] - o[1], t = (wx * uy - wy * ux) / det, s = (wx * d[1] - wy * d[0]) / det; if (t > .05 && s >= 0 && s <= 1 && (!best || t < best.t)) best = { t, e }; } return best; };
    let runs = [];
    for (const e of edges) { const ux = (e.b[0] - e.a[0]) / e.m, uy = (e.b[1] - e.a[1]) / e.m, d = [uy, -ux]; let run = null; const end = () => { if (run && run.p.length > 1) runs.push(run); run = null; };
      for (let s = .5; s < e.m; s += 1) { const o = [e.a[0] + ux * s, e.a[1] + uy * s], h = hit(o, d); if (!h || h.e.id <= e.id || h.t < NARROW || h.t > wide) { end(); continue; } /* each pair of houses is looked at from one of them only */ const q = [o[0] + d[0] * h.t / 2, o[1] + d[1] * h.t / 2]; if (run && run.other !== h.e.id) end(); run ||= { p: [], w: 99, other: h.e.id }; run.p.push(q); run.w = Math.min(run.w, h.t); } end(); }
    // Pieces whose ends meet are one way: past the next house, and round a corner
    const len = p => p.slice(1).reduce((m, q, i) => m + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 4.5;
    const turn = (a, b) => { const u = a[a.length - 1], v = a[a.length - 2], x = b[0], y = b[1], d = Math.atan2(y[1] - x[1], y[0] - x[0]) - Math.atan2(u[1] - v[1], u[0] - v[0]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }, back = l => l.slice().reverse();
    for (;;) { // the straightest joining first, so that at a crossing of two gaps each goes on as it went
      let best = null; for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) { const A = runs[i].p, B2 = runs[j].p; if (!near(A[0], B2[0]) && !near(A[0], B2[B2.length - 1]) && !near(A[A.length - 1], B2[0]) && !near(A[A.length - 1], B2[B2.length - 1])) continue; for (const [a, b] of [[A, B2], [back(A), B2], [A, back(B2)], [back(A), back(B2)]]) if (near(a[a.length - 1], b[0])) { const q = turn(a, b); if (q < 2 && (!best || q < best.q)) best = { q, i, j, p: [...a, ...b] }; } }
      if (!best) break; runs[best.i] = { p: best.p, w: Math.min(runs[best.i].w, runs[best.j].w) }; runs.splice(best.j, 1);
    }
    const walks = ways.filter(w => K.isWalk(w.t)).map(w => w.g.map(pl.to)), onWay = q => walks.some(g => g.some((b, i) => { if (!i) return false; const a = g[i - 1], x = b[0] - a[0], y = b[1] - a[1], L = x * x + y * y || 1, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / L)); return Math.hypot(a[0] + x * u - q[0], a[1] + y * u - q[1]) < 3; }));
    const open = p => [[p[1], p[0]], [p[p.length - 2], p[p.length - 1]]].filter(([a, b]) => { const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [b[0] + (b[0] - a[0]) / m * 3, b[1] + (b[1] - a[1]) / m * 3]; return !B.some(P => inside(q, P)); }).length;
    return runs.map(r => ({ r, m: len(r.p) + 1, far: Math.min(...r.p.map(q => Math.hypot(...q))) })).filter(q => q.m >= LONG && q.far <= far).map(q => ({ line: q.r.p.map(pl.from), m: q.m, w: q.r.w, far: q.far, open: open(q.r.p), drawn: q.r.p.filter(onWay).length > q.r.p.length / 2 })).sort((a, b) => a.far - b.far);
  }
  return { gaps, NARROW, WIDE, LONG };
});
