/*
 * What the phone's camera sees on the road: cars, people, bicycles, buses. From the boxes of a detector (YOLOX-Nano, src/eyes/) to distance, side, speed and time, each with its bounds.
 *  - distance: how high it stands in the picture against how high such a thing really is. Cars differ by some 12 in 100 and so does the distance;
 *  - speed toward you: how fast it grows in the picture. The time until it reaches you follows from that alone, with no size and no lens known;
 *  - whether it drives your way or against you: that speed, less your own by GPS.
 * It sees only what the camera sees: nothing at the sides, behind, or round a corner. Tested in tests/eyes.test.js, also on a film of a real road.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMEyes = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, SURE = .35, FAINT = .15, SIDE = 416; // what the detector takes: a square of so many pixels
  // By the detector's numbers (COCO): the kind, and how high it is in meters with the scatter of that. Cars from low ones to SUVs; grown people; the last are so different that only wide bounds hold
  const KIND = { 0: ['person', 1.68, .13], 1: ['bike', 1.05, .12], 2: ['car', 1.58, .17], 3: ['motor', 1.15, .15], 5: ['bus', 3.1, .3], 7: ['truck', 2.8, .8] };
  const same = (a, b) => a === b || ['car', 'truck', 'bus'].includes(a) && ['car', 'truck', 'bus'].includes(b); // one and the same van is called a car now and a truck then
  /** How the picture is laid into the square: scale */
  const fit = (w, h) => Math.min(SIDE / w, SIDE / h);
  const over = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / (a.w * a.h + b.w * b.h - i); };
  /** The detector's numbers to boxes in the picture: [{kind, p, x, y, w, h}]. d: Float32Array of 3549 x 85 */
  function read(d, w, h, least = FAINT) {
    const r = fit(w, h), out = []; let i = 0; for (const s of [8, 16, 32]) { const n = SIDE / s; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 85) {
      if (d[i + 4] < least) continue; let k = -1, p = 0; for (const c in KIND) { const v = d[i + 5 + +c]; if (v > p) { p = v; k = c; } } p *= d[i + 4]; if (p < least) continue; const bw = Math.exp(d[i + 2]) * s / r, bh = Math.exp(d[i + 3]) * s / r; out.push({ kind: KIND[k][0], p, x: (d[i] + x) * s / r - bw / 2, y: (d[i + 1] + y) * s / r - bh / 2, w: bw, h: bh }); } }
    return thin(out);
  }
  /** Of boxes that lie over one another the surest stays */
  function thin(l) { const keep = []; for (const b of [...l].sort((a, c) => c.p - a.p)) if (!keep.some(k => same(k.kind, b.kind) && over(k, b) > .5)) keep.push(b); return keep; }
  const byName = Object.fromEntries(Object.values(KIND).map(q => [q[0], q]));
  /** Distance of a box: {m, lo, hi}, 68 of 100. F: the lens in pixels; Fe: its scatter as a part of it. A box that touches the edge is cut, so it is nearer than that: {hi only} */
  function far(b, F, W, H, Fe = .05) { const [, size, sd] = byName[b.kind], m = F * size / b.h, e = Math.hypot(sd / size, Fe, 2.5 / b.h), cut = b.y < 3 || b.y + b.h > H - 3; return { m, lo: cut ? 0 : m * (1 - e), hi: m * (1 + e), cut }; }
  /** From the middle of the picture, in degrees, to the right */
  const aside = (b, F, W) => Math.atan((b.x + b.w / 2 - W / 2) / F) / D;
  /** The lens in pixels: by what Android says of it (focal length and width of the sensor in mm), or an ordinary phone's with wide bounds */
  const lens = (q, W, H) => { const L = Math.max(W, H); return q?.f > 0 && q?.w > 0 ? { F: q.f / Math.max(q.w, q.h || 0) * L, e: .07 } : { F: .72 * L, e: .15, guess: true }; }; // .07: what steadying and cutting of the picture may take

  /** Follows each thing from picture to picture. A faint box (a wiper, glare, something before it) keeps alive what is known, and begins nothing new. step(boxes, t in ms, {W, H, F, Fe, own: own speed in m/s or null}) gives the list of what is there */
  function follow() {
    let l = [], no = 0; return {
      step(boxes, t, o) {
        const free = new Set(boxes), pairs = []; for (const q of l) for (const b of boxes) { if (!same(q.b.kind, b.kind)) continue; const dx = (b.x + b.w / 2 - q.b.x - q.b.w / 2) / Math.max(b.w, q.b.w), dy = (b.y + b.h / 2 - q.b.y - q.b.h / 2) / Math.max(b.h, q.b.h), g = Math.abs(Math.log(b.h / q.b.h)); const far1 = Math.hypot(dx, dy) + g + (b.p < SURE ? .3 : 0); if (far1 < .9) pairs.push([far1, q, b]); }
        const took = new Set(); for (const [, q, b] of pairs.sort((a, c) => a[0] - c[0])) { if (took.has(q) || !free.has(b)) continue; took.add(q); free.delete(b); q.b = b; q.n++; q.t = t; q.votes[b.kind] = (q.votes[b.kind] || 0) + b.p; if (!far(b, o.F, o.W, o.H).cut) q.h.push([t, 1 / b.h]); while (q.h.length && t - q.h[0][0] > 1600) q.h.shift(); }
        for (const b of free) if (b.p >= SURE) l.push({ id: ++no, b, n: 1, t, from: t, votes: { [b.kind]: b.p }, h: far(b, o.F, o.W, o.H).cut ? [] : [[t, 1 / b.h]] }); l = l.filter(q => t - q.t <= 700);
        return l.filter(q => q.n >= 2 && t - q.t <= 450).map(q => tell(q, t, o)).sort((a, b) => a.d.m - b.d.m);
      }, clear() { l = []; }
    };
  }
  /** What is said of one: {id, kind, d, az, near: {v, lo, hi} speed toward you in m/s or null, sec: {m, lo} until it is here, way: 'comes' | 'goes' | 'stands' | null} */
  function tell(q, t, o) {
    const kind = Object.entries(q.votes).sort((a, b) => b[1] - a[1])[0][0], b = { ...q.b, kind }, d = far(b, o.F, o.W, o.H, o.Fe), r = { id: q.id, kind, p: q.b.p, d, az: aside(b, o.F, o.W), box: q.b, near: null, sec: null, way: null }, h = q.h, n = h.length; if (n < 5 || h[n - 1][0] - h[0][0] < 700) return r;
    // One part in height is proportional to the distance, and that runs in a straight line at a steady speed. A tall box tells it better than a low one
    let w = 0, mt = 0, mu = 0; for (const [s, u] of h) { const k = u ** -4; w += k; mt += k * s; mu += k * u; } mt /= w; mu /= w; let xx = 0, xy = 0, rr = 0; for (const [s, u] of h) { const k = u ** -4 / w, x = (s - mt) / 1000; xx += k * x * x; xy += k * x * (u - mu); } const g = xy / xx, end = mu + g * (h[n - 1][0] - mt) / 1000; if (!(end > 0)) return r;
    for (const [s, u] of h) rr += u ** -4 / w * ((u - mu - g * (s - mt) / 1000) / (u * u)) ** 2; const px = Math.max(1.2, Math.sqrt(rr * n / (n - 2))), se = 1.8 * px * mu * mu / Math.sqrt(n * xx), G = -g / end, e = se / end; // px: how many pixels the boxes err; 1.8: those of pictures that follow one another err alike
    r.near = { v: G * d.m, lo: (G - e) * (G - e > 0 ? d.lo : d.hi), hi: (G + e) * (G + e > 0 ? d.hi : d.lo) }; if (G > 2.5 * e && G > .05) r.sec = { m: 1 / G, lo: 1 / (G + e) };
    if (Number.isFinite(o.own)) { const a = o.own - r.near.hi, z = o.own - r.near.lo; r.way = z < -2 ? 'comes' : a > 2 ? 'goes' : a > -2.5 && z < 2.5 ? 'stands' : null; } return r;
  }
  return { SIDE, KIND, fit, read, thin, far, aside, lens, follow, over };
});
