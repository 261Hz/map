/*
 * A hard turn drawn large: the roads that meet there, in their true shape and direction, with the way one takes laid over them. Road navigation calls it a junction view.
 * The directions are those of the map; only the width of the roads is exaggerated. It is made only where a plain arrow may mislead: two ways on the same side, a sharp turn, many roads, a roundabout, or two turns in a row.
 * Roads that only pass over or under and do not join are left out. No network here. Tested in tests/bend.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMBend on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js')); else root.PMBend = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  // Our own limits, in degrees and meters: two roads on the same side, a sharp turn, and a second turn that follows at once
  const SAME = 50, SHARP = 110, SOON = 60;
  // The roads of a car and the ways of everyone else, and how thick each is drawn: 3 great, 2 common, 1 small
  const BIG = /^(motorway|trunk|primary|secondary)(_link)?$/, MID = /^(tertiary|unclassified|residential|living_street|road|pedestrian)(_link)?$/, NOT = /^(construction|proposed|abandoned|razed|platform|raceway|elevator|corridor)$/;
  const thick = t => (BIG.test(t.highway) ? 3 : MID.test(t.highway) ? 2 : 1), forCar = t => (BIG.test(t.highway) || MID.test(t.highway) && t.highway !== 'pedestrian' || t.highway === 'service' || t.highway === 'track') && !/^(no|private)$/.test(t.motor_vehicle || t.vehicle || t.access || '');
  // The place in a line that is so many meters before or after its i-th point
  function along(line, i, m) { const s = m < 0 ? -1 : 1; let left = Math.abs(m), j = i; while (line[j + s]) { const d = K.dist(line[j], line[j + s]); if (d >= left) { const u = d ? left / d : 0; return { lat: line[j].lat + (line[j + s].lat - line[j].lat) * u, lon: line[j].lon + (line[j + s].lon - line[j].lon) * u }; } left -= d; j += s; } return line[j]; }
  // The part of a piece that lies in a circle round the middle, or null
  function clip(a, b, r) { const dx = b[0] - a[0], dy = b[1] - a[1], A = dx * dx + dy * dy, B = 2 * (a[0] * dx + a[1] * dy), C = a[0] * a[0] + a[1] * a[1] - r * r, D = B * B - 4 * A * C; if (!A || D <= 0) return null; const q = Math.sqrt(D), u = Math.max(0, (-B - q) / (2 * A)), v = Math.min(1, (-B + q) / (2 * A)); return u < v ? [[a[0] + dx * u, a[1] + dy * u], [a[0] + dx * v, a[1] + dy * v]] : null; }

  /** The place of a turn in the line of a route: the point nearest to it, about so many meters from the start. -1 when it is not on the line */
  function where(line, p, m) { let best = -1, least = Infinity, s = 0; for (let i = 0; i < line.length; i++) { if (i) s += K.dist(line[i - 1], line[i]); const d = K.dist(line[i], p); if (d < 4 && Math.abs(s - m) < least) { least = Math.abs(s - m); best = i; } } return best; }
  /**
   * The picture of a turn. ways: {t, g, n} round it; line: the route; i: the turn's place in it; o: {car, ring: on a roundabout, next: meters to the next turn, when that is one}.
   * {why: 'ring' | 'sharp' | 'fork' | 'many' | 'twice' | '' (an arrow is enough), r: meters from the middle to the edge, roads: [{k: thickness, a, b}], path: [[x, y], …], exits}. In meters, x to the right and y ahead, as one comes to the turn.
   */
  function view(ways, line, i, { car = false, ring = false, next = Infinity } = {}) {
    if (!line[i] || i < 1 || !line[i + 1]) return null; const O = line[i], dirIn = K.bearing(along(line, i, -20), O), dirOut = K.bearing(O, along(line, i, 15)), turn = K.turn(dirIn, dirOut), twice = next < SOON, span = ring || twice ? Math.min(next, 90) : 0, mid = span ? along(line, i, span / 2) : O, r = Math.max(38, Math.min(110, span * .6 + 26));
    const P = K.plane(mid), c = Math.cos(dirIn * Math.PI / 180), s = Math.sin(dirIn * Math.PI / 180), to = p => { const [x, y] = P.to(p); return [x * c - y * s, x * s + y * c]; };
    // the route inside the circle
    const part = [along(line, i, -2 * r), ...line.filter((p, j) => K.dist(p, mid) < 2 * r && Math.abs(j - i) < 200), along(line, i, 2 * r + span)], cut = []; for (let j = 1; j < part.length; j++) { const q = clip(to(part[j - 1]), to(part[j]), r); if (!q) continue; const z = cut[cut.length - 1]; if (z && Math.hypot(z[0] - q[0][0], z[1] - q[0][1]) > .5) break; if (!z) cut.push(q[0]); cut.push(q[1]); } // it left the circle: where the route comes back later is not drawn
    // the roads that hang together with it
    const key = p => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`, name = (w, j) => String(w.n?.[j] ?? key(w.g[j])), N = new Map(), segs = []; for (const w of ways || []) { const h = w.t?.highway; if (!h || NOT.test(h) || w.t.area === 'yes' || car && !forCar(w.t)) continue; for (let j = 1; j < w.g.length; j++) { if (K.dist(w.g[j], mid) > 3 * r && K.dist(w.g[j - 1], mid) > 3 * r) continue; const q = { w, j, a: name(w, j - 1), b: name(w, j), A: w.g[j - 1], B: w.g[j] }; segs.push(q); for (const [k, v] of [[q.a, q.A], [q.b, q.B]]) { if (!N.has(k)) N.set(k, { p: v, l: [] }); N.get(k).l.push(q); } } }
    const near = p => { let b = null, d0 = 2.5; for (const [k, v] of N) { const d = K.dist(v.p, p); if (d < d0) { d0 = d; b = k; } } return b; }, seen = new Set(), todo = [...new Set(line.filter(p => K.dist(p, mid) < r).map(near).filter(Boolean))], got = new Set(todo), roads = []; while (todo.length) for (const q of N.get(todo.pop()).l) { if (seen.has(q)) continue; seen.add(q); const e = clip(to(q.A), to(q.B), r); if (!e) continue; roads.push({ k: thick(q.w.t), a: e[0], b: e[1] }); for (const k of [q.a, q.b]) if (!got.has(k) && K.dist(N.get(k).p, mid) < r) { got.add(k); todo.push(k); } }
    // the directions in which one can leave the corner itself, each road once; a driveway does not count
    const at = near(O), exits = []; if (at) for (const q of N.get(at).l) { if (car && /^(service|track)$/.test(q.w.t.highway)) continue; const g = q.w.g, back = q.b === at, far = along(g, back ? q.j : q.j - 1, back ? -15 : 15), d = K.bearing(O, far); if (!exits.some(x => Math.abs(K.turn(x, d)) < 12)) exits.push(d); }
    const home = (dirIn + 180) % 360, rest = exits.filter(d => Math.abs(K.turn(d, home)) > 25 && Math.abs(K.turn(d, dirOut)) > 14), why = ring ? 'ring' : Math.abs(turn) >= SHARP ? 'sharp' : rest.some(d => Math.abs(K.turn(d, dirOut)) < SAME) ? 'fork' : exits.length >= 5 ? 'many' : twice && Math.abs(turn) >= 20 ? 'twice' : '';
    return { why, r, turn, exits: exits.length, roads, path: cut };
  }
  /** Paints it on a square of so many dots. The way one takes is bright, with an arrow at its end; one comes from below */
  function paint(g, v, size) {
    const m = size / 2, z = (m - 12) / v.r, X = p => [m + p[0] * z, m - p[1] * z], W = { 3: 17, 2: 13, 1: 7 }, line = l => { g.beginPath(); l.forEach((p, i) => { const [x, y] = X(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }; g.clearRect(0, 0, size, size); g.fillStyle = 'rgba(14,14,13,.94)'; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, size, size, 16); else g.rect(0, 0, size, size); g.fill();
    g.save(); g.beginPath(); g.rect(4, 4, size - 8, size - 8); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round'; for (const [c, more] of [['#0e0e0d', 4], ['#77766f', 0]]) for (const k of [1, 2, 3]) { g.strokeStyle = c; g.lineWidth = W[k] + more; for (const q of v.roads) if (q.k === k) line([q.a, q.b]); }
    const p = v.path; if (p.length > 1) { const e = X(p[p.length - 1]); let j = p.length - 2; while (j > 0 && Math.hypot(X(p[j])[0] - e[0], X(p[j])[1] - e[1]) < 14) j--; const b = X(p[j]), a = Math.atan2(e[1] - b[1], e[0] - b[0]); for (const [c, w] of [['#ffffff', 11], ['#a8106b', 7]]) { g.strokeStyle = c; g.lineWidth = w; line(p); } g.translate(e[0], e[1]); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-10, -13); g.lineTo(-10, 13); g.closePath(); g.fillStyle = '#a8106b'; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.fill(); g.stroke(); } g.restore();
  }
  return { view, where, paint, SOON };
});
