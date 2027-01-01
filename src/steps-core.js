/*
 * A position by steps (pedestrian dead reckoning): from the last known place, each step goes on by one step length in the direction of the phone.
 * The length of a step is never assumed. It is measured against the GPS on a straight walk, or it comes from the walker's own pace count.
 * The error grows with every step: by the error of the compass, by that of the step length, and by a whole step for each one that had no direction.
 * What is not known here: whether the phone points the way one walks. The page says so.
 * Tested in tests/steps.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSteps on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./travel-core.js'), require('./card-core.js'));
  else root.PMSteps = make(root.PMTravel, root.PMCard);
})(typeof self !== 'undefined' ? self : this, function (K, C) {
  'use strict';
  const D = Math.PI / 180;
  const RIDE = 3;             // m/s: faster than a walk, so the last place was left on wheels
  const WALK = 100;           // meters of straight walk that make a measurement
  const STRAIGHT = .95;       // how straight: the way as the crow flies over the way walked
  const STEP = [.3, 1.2];     // meters: outside this it was not a walk
  const LATE = 3000;          // ms: a direction older than this is not the direction of the step

  // The step length from a pace count. A pace is two steps; a count may be one off.
  const ofPace = pace => (pace > 0 ? { len: 100 / pace / 2, rel: 1 / pace, by: 'pace' } : null);

  // The position by steps: turns of the body and steps come in, and the way walked since the start comes out
  function walker() {
    let from = null, len = null, run = null, e = 0, n = 0, steps = 0, blind = 0, off = 0, open = false, line = [];
    const zero = () => { e = n = steps = blind = off = 0; open = false; line = []; };
    const heads = []; // the directions of the last seconds: {t, h, err}
    // The direction at a time, or null
    const headAt = t => { let best = null; for (const q of heads) if (!best || Math.abs(q.t - t) < Math.abs(best.t - t)) best = q; return best && Math.abs(best.t - t) <= LATE ? best : null; };
    const w = {
      // The direction of the phone, from true north, with its error in degrees or null
      head(t, h, err) { if (!Number.isFinite(h)) return; if (heads.length && t < heads[heads.length - 1].t) heads.length = 0; /* the clock was set back */ const last = heads[heads.length - 1]; if (last && t - last.t < 100) return; heads.push({ t, h, err: Number.isFinite(err) ? err : null }); while (heads.length > 60) heads.shift(); },
      // The step length: {len, rel, by} or null
      use(l) { len = l && l.len > 0 ? l : null; },
      // A place that is known: from the GPS, or set by the user. The way begins again there.
      set(p, by = 'gps') { from = { lat: p.lat, lon: p.lon, alt: p.alt ?? null, acc: Number.isFinite(p.acc) ? p.acc : null, t: p.t, by, ride: p.speed > RIDE }; zero(); },
      // A step at a time. Those before the known place are in it already.
      step(t) {
        const q = headAt(t); if (run) { if (q) { run.e += Math.sin(q.h * D); run.n += Math.cos(q.h * D); run.k++; } else run = null; }
        if (!from || t <= from.t) return; steps++; if (!q) { blind++; return; }
        e += Math.sin(q.h * D); n += Math.cos(q.h * D); if (q.err == null) open = true; else off += Math.sin(Math.min(90, q.err) * D); line.push([e, n]); if (line.length > 4000) line = line.filter((_, i) => i % 2 || i === line.length - 1);
      },
      // Steps that were counted and could not be followed, as with the screen off
      missed(k) { if (from && k > 0) { steps += k; blind += k; } run = null; },
      /*
       * Measures the step length: called with each good position of the GPS. Answers {len, rel, by: 'gps'} when a straight walk was long enough, else null.
       * The turns of the phone are taken from the way walked, so a compass that is off by the same angle all along does no harm.
       */
      measure(p) {
        if (!(p.acc > 0) || p.speed > RIDE || run && p.t - run.p.t > 600000) { run = null; return null; }
        if (!run) { run = { p, e: 0, n: 0, k: 0 }; return null; } const d = K.meters(run.p, p); if (d < WALK) return null;
        const q = run, r = Math.hypot(q.e, q.n), rel = (q.p.acc + p.acc) / d; run = { p, e: 0, n: 0, k: 0 }; if (!r || r / q.k < STRAIGHT || rel > .15 || d / r < STEP[0] || d / r > STEP[1]) return null;
        return { len: d / r, rel, by: 'gps', t: p.t };
      },
      /*
       * Where that leads: {lat, lon, acc: meters, or null when an error is not known, steps, blind, m: meters as the crow flies, t, by, from, line: the way as places} or null
       * when there is no beginning, no step length, or the beginning was on wheels.
       */
      at() {
        if (!from || from.ride || !len) return null; const go = (x, y) => C.polar(from, (Math.atan2(x, y) / D + 360) % 360, Math.hypot(x, y) * len.len), p = steps > blind ? go(e, n) : from, m = Math.hypot(e, n) * len.len;
        return { lat: p.lat, lon: p.lon, acc: open || from.acc == null ? null : from.acc + len.len * off + m * len.rel + blind * len.len * (1 + len.rel), steps, blind, m, t: from.t, by: from.by, from, line: line.map(q => go(...q)) };
      },
      from: () => from, steps: () => steps, len: () => len
    };
    return w;
  }

  /**
   * The same walk, kept on the trails: someone who walks on a trail cannot be beside it, so that the error of the compass does not grow from step to step.
   * line: the way by steps, from the beginning on [{lat, lon}]; ways: [{g: [{lat, lon}], name}] whose shared points are their junctions; acc: meters by which the beginning may be off.
   * {lat, lon, name, fork: at a junction two trails fitted nearly alike, so that it may be the other one, off: meters to the place by steps alone} or null when the beginning is not at a trail, or the walk left it.
   */
  function onWays(line, ways, { acc = 10 } = {}) {
    if (!line || line.length < 2) return null; const k0 = Math.cos(line[0].lat * D) * 111195, X = p => [(p.lon - line[0].lon) * k0, (p.lat - line[0].lat) * 111195], back = q => ({ lat: line[0].lat + q[1] / 111195, lon: line[0].lon + q[0] / k0 });
    const key = p => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`, J = new Map(), W = ways.filter(w => w.g?.length > 1).map(w => ({ name: w.name || '', p: w.g.map(X), k: w.g.map(key) })); W.forEach((w, i) => w.k.forEach((k, j) => { if (!J.has(k)) J.set(k, []); J.get(k).push([i, j]); }));
    const L = line.map(X); let at = null; const room = Math.max(15, acc + 10); // where it began: the nearest trail
    W.forEach((w, i) => { for (let j = 1; j < w.p.length; j++) { const a = w.p[j - 1], b = w.p[j], x = b[0] - a[0], y = b[1] - a[1], m2 = x * x + y * y; if (!m2) continue; const u = Math.max(0, Math.min(1, ((L[0][0] - a[0]) * x + (L[0][1] - a[1]) * y) / m2)), d = Math.hypot(a[0] + x * u - L[0][0], a[1] + y * u - L[0][1]); if (d < room && (!at || d < at.d)) at = { i, j, m: u * Math.sqrt(m2), d }; } }); if (!at) return null;
    const ang = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); let fork = false, bad = 0;
    for (let s = 1; s < L.length; s++) {
      let go = Math.hypot(L[s][0] - L[s - 1][0], L[s][1] - L[s - 1][1]); if (!go) continue; const e = Math.min(L.length - 1, s + 9), h = ang(L[s - 1], L[s]), soon = ang(L[s - 1], L[e]); // at a junction the next ten steps tell, not one
      for (let turn = 0; go > 1e-6 && turn < 50; turn++) {
        const w = W[at.i], a = w.p[at.j - 1], b = w.p[at.j], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = off(h, ang(a, b)) <= Math.PI / 2 ? 1 : -1, room_ = dir > 0 ? len - at.m : at.m;
        if (go <= room_) { at.m += dir * go; go = 0; const d = off(h, ang(a, b)); bad = Math.min(d, Math.PI - d) > 1.1 ? bad + 1 : Math.max(0, bad - 1); if (bad > 15) return null; break; }
        go -= room_; const n = dir > 0 ? at.j : at.j - 1, opts = []; for (const [i, j] of J.get(w.k[n])) { if (j < W[i].p.length - 1) opts.push({ i, j: j + 1, m: 0, h: ang(W[i].p[j], W[i].p[j + 1]) }); if (j > 0) opts.push({ i, j, m: Math.hypot(W[i].p[j][0] - W[i].p[j - 1][0], W[i].p[j][1] - W[i].p[j - 1][1]), h: ang(W[i].p[j], W[i].p[j - 1]) }); }
        opts.sort((p, q) => off(p.h, soon) - off(q.h, soon)); const t = opts[0]; if (!t || opts.length === 1 && off(t.h, soon) > Math.PI / 2) { if (++bad > 15) return null; at.m = dir > 0 ? len : 0; break; } // the trail ends here
        if (opts.length > 2 && off(opts[1].h, soon) - off(t.h, soon) < .45) fork = true; at = { i: t.i, j: t.j, m: t.m, d: 0 };
      }
    }
    const w = W[at.i], a = w.p[at.j - 1], b = w.p[at.j], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [a[0] + (b[0] - a[0]) * at.m / len, a[1] + (b[1] - a[1]) * at.m / len], z = L[L.length - 1]; return { ...back(q), name: w.name, fork, off: Math.hypot(q[0] - z[0], q[1] - z[1]) };
  }
  return { walker, ofPace, onWays, RIDE };
});
