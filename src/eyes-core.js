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
  const KIND = { 0: ['person', 1.68, .13], 1: ['bike', 1.05, .12], 2: ['car', 1.58, .17], 3: ['motor', 1.15, .15], 5: ['bus', 3.1, .3], 7: ['truck', 2.8, .8], 9: ['light', .95, .2], 11: ['stop', .76, .1] }; // a housing with three lamps, and the plate of a stop sign
  const same = (a, b) => a === b || ['car', 'truck', 'bus'].includes(a) && ['car', 'truck', 'bus'].includes(b); // one and the same van is called a car now and a truck then
  /** How the picture is laid into the square: scale */
  const fit = (w, h) => Math.min(SIDE / w, SIDE / h);
  const over = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / (a.w * a.h + b.w * b.h - i); };
  /** The detector's numbers to boxes in the picture: [{kind, p, x, y, w, h}]. d: Float32Array of 3549 x 85 */
  function read(d, w, h, least = FAINT, reg = null) {
    const R = reg || { x: 0, y: 0, w, h }, r = fit(R.w, R.h), out = []; let i = 0; for (const s of [8, 16, 32]) { const n = SIDE / s; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 85) {
      if (d[i + 4] < least) continue; let k = -1, p = 0; for (const c in KIND) { const v = d[i + 5 + +c]; if (v > p) { p = v; k = c; } } p *= d[i + 4]; if (p < least) continue; const bw = Math.exp(d[i + 2]) * s / r, bh = Math.exp(d[i + 3]) * s / r; out.push({ kind: KIND[k][0], p, x: R.x + (d[i] + x) * s / r - bw / 2, y: R.y + (d[i + 1] + y) * s / r - bh / 2, w: bw, h: bh }); } }
    // what the edge of a part cuts through is left to the whole picture
    return thin(reg ? out.filter(b => (b.x > R.x + 3 || R.x <= 0) && (b.y > R.y + 3 || R.y <= 0) && (b.x + b.w < R.x + R.w - 3 || R.x + R.w >= w) && (b.y + b.h < R.y + R.h - 3 || R.y + R.h >= h)) : out);
  }
  /** The part that is looked at again, twice as fine: the middle half in breadth, from the top to a little under the middle. Lights and far cars are only a few pixels high in the whole */
  const part = (w, h) => (w >= h ? { x: w / 4, y: 0, w: w / 2, h: h * .62 } : { x: 0, y: h * .2, w, h: h * .4 });
  /**
   * Which lamp of a traffic light is lit: {c: 'red' | 'yellow' | 'green' | null, p}. px: the box in RGBA. By the color of the glow, since the lamp itself is often burnt out to white, and by where in the housing it is brightest.
   * Green is said only when color and place agree. On 1484 photographs (MIT's course on self-driving cars, as used by Udacity) none of 904 reds was taken for green; 7 of 536 greens were taken for red, and 148 were left open.
   */
  function lamp(px, w, h) {
    const wide = w >= h * 1.3, tall = h >= w * 1.3, n = w * h, L = new Float32Array(n); let mx = 0; for (let i = 0; i < n; i++) { L[i] = Math.max(px[4 * i], px[4 * i + 1], px[4 * i + 2]); if (L[i] > mx) mx = L[i]; } if (mx < 60) return { c: null, p: 0 };
    const vote = [0, 0, 0], pos = [0, 0, 0], cnt = [0, 0, 0]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!wide && Math.min(x / w, 1 - (x + 1) / w) < .15) continue; const i = y * w + x, r = px[4 * i], g = px[4 * i + 1], b = px[4 * i + 2], v = L[i], lo = Math.min(r, g, b), s = v ? (v - lo) / v : 0, k = Math.min(2, Math.floor((wide ? x / w : y / h) * 3)); pos[k] += v; cnt[k]++; if (v < mx * .45 || s < .22) continue;
      const d = v - lo, H = ((v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360, q = s * v * v; if (H < 16 || H > 335) vote[0] += q; else if (H >= 22 && H < 65) vote[1] += q; else if (H >= 95 && H < 205) vote[2] += q; }
    const a = pos.map((v, i) => v / (cnt[i] || 1)), base = Math.min(...a), sp = a.reduce((q, v) => q + v - base, 0) || 1, sv = vote.reduce((q, v) => q + v, 0) || 1, W = tall || wide ? .45 : .25, sc = [0, 1, 2].map(i => (1 - W) * vote[i] / sv + W * (a[i] - base) / sp), o = [0, 1, 2].sort((x, y) => sc[y] - sc[x]), gap = sc[o[0]] - sc[o[1]];
    if (gap < .12 || o[0] === 2 && (a[0] >= a[2] - 2 || gap < .3 || vote[0] > .12 * sv)) return { c: null, p: 0 }; return { c: ['red', 'yellow', 'green'][o[0]], p: gap };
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
        const took = new Set(); for (const [, q, b] of pairs.sort((a, c) => a[0] - c[0])) { if (took.has(q) || !free.has(b)) continue; took.add(q); free.delete(b); q.b = b; q.n++; q.t = t; q.votes[b.kind] = (q.votes[b.kind] || 0) + b.p; if (b.kind === 'light') { (q.lamps ||= []).push([t, b.lamp || null]); while (t - q.lamps[0][0] > 1500) q.lamps.shift(); } if (!far(b, o.F, o.W, o.H).cut) q.h.push([t, 1 / b.h]); while (q.h.length && t - q.h[0][0] > 1600) q.h.shift(); }
        for (const b of free) if (b.p >= SURE) l.push({ id: ++no, b, n: 1, t, from: t, votes: { [b.kind]: b.p }, ...(b.kind === 'light' ? { lamps: [[t, b.lamp || null]] } : {}), h: far(b, o.F, o.W, o.H).cut ? [] : [[t, 1 / b.h]] }); l = l.filter(q => t - q.t <= 700);
        return l.filter(q => q.n >= 2 && t - q.t <= 450).map(q => tell(q, t, o)).sort((a, b) => a.d.m - b.d.m);
      }, clear() { l = []; }
    };
  }
  // The color that most of the last second and a half shows, three pictures at least; a lone red among greens is enough to say nothing
  function lit(l) { const n = {}; for (const [, c] of l) if (c) n[c] = (n[c] || 0) + 1; const o = Object.entries(n).sort((a, b) => b[1] - a[1]); return !o.length || o[0][1] < 3 || o[1] && o[1][1] > o[0][1] / 4 || o[0][0] === 'green' && n.red ? null : o[0][0]; }
  /** What is said of one: {id, kind, d, az, near: {v, lo, hi} speed toward you in m/s or null, sec: {m, lo} until it is here, way: 'comes' | 'goes' | 'stands' | null} */
  function tell(q, t, o) {
    const kind = Object.entries(q.votes).sort((a, b) => b[1] - a[1])[0][0], b = { ...q.b, kind }, d = far(b, o.F, o.W, o.H, o.Fe), r = { id: q.id, kind, p: q.b.p, d, az: aside(b, o.F, o.W), box: q.b, near: null, sec: null, way: null, ...(kind === 'light' ? { lamp: lit(q.lamps || []) } : {}) }, h = q.h, n = h.length; if (n < 5 || h[n - 1][0] - h[0][0] < 700) return r;
    // One part in height is proportional to the distance, and that runs in a straight line at a steady speed. A tall box tells it better than a low one
    let w = 0, mt = 0, mu = 0; for (const [s, u] of h) { const k = u ** -4; w += k; mt += k * s; mu += k * u; } mt /= w; mu /= w; let xx = 0, xy = 0, rr = 0; for (const [s, u] of h) { const k = u ** -4 / w, x = (s - mt) / 1000; xx += k * x * x; xy += k * x * (u - mu); } const g = xy / xx, end = mu + g * (h[n - 1][0] - mt) / 1000; if (!(end > 0)) return r;
    for (const [s, u] of h) rr += u ** -4 / w * ((u - mu - g * (s - mt) / 1000) / (u * u)) ** 2; const px = Math.max(1.2, Math.sqrt(rr * n / (n - 2))), se = 1.8 * px * mu * mu / Math.sqrt(n * xx), G = -g / end, e = se / end; // px: how many pixels the boxes err; 1.8: those of pictures that follow one another err alike
    r.near = { v: G * d.m, lo: (G - e) * (G - e > 0 ? d.lo : d.hi), hi: (G + e) * (G + e > 0 ? d.hi : d.lo) }; if (G > 2.5 * e && G > .05) r.sec = { m: 1 / G, lo: 1 / (G + e) };
    if (kind === 'light' || kind === 'stop') return r; if (Number.isFinite(o.own)) { const a = o.own - r.near.hi, z = o.own - r.near.lo; r.way = z < -2 ? 'comes' : a > 2 ? 'goes' : a > -2.5 && z < 2.5 ? 'stands' : null; } return r;
  }
  return { SIDE, KIND, part, lamp, lit, fit, read, thin, far, aside, lens, follow, over };
});
