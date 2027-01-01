/*
 * The way back by counting: how many steps one went in each direction, and what was passed on the way, turned round.
 * It needs no GPS: the phone's step sensor counts, the compass gives the direction, and a tap counts anything else (fences, streams, bridges, floors).
 * What was not known is told: steps without a direction, as with the phone asleep, make a piece of their own. Tested in tests/retrace.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMRetrace on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMRetrace = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, TURN = 35, HOLD = 6, full = a => (a % 360 + 360) % 360, off = (a, b) => Math.abs((a - b + 540) % 360 - 180);
  /**
   * The counter. legs: [{n: steps, az: middle direction or null, x, y: for the middle, got: [{k: what, i: which one, at: after how many steps of this leg}]}].
   * kept: what save() gave, to go on after the app was closed.
   */
  function counter(kept) {
    const s = kept?.legs ? kept : { legs: [], tally: {}, steps: 0, t: null }; let wait = []; // the last steps that point elsewhere: a turn only when enough of them agree
    const last = () => s.legs[s.legs.length - 1], open = az => { const l = { n: 0, az: null, x: 0, y: 0, got: [] }; s.legs.push(l); if (az == null) l.blind = true; return l; };
    const put = (l, az) => { l.n++; if (az != null) { l.x += Math.sin(az * D); l.y += Math.cos(az * D); l.az = full(Math.atan2(l.x, l.y) / D); } };
    return {
      state: s,
      /** A step in a direction (true north), or null when it is not known */
      step(az) {
        s.steps++; if (!Number.isFinite(az)) { for (const q of wait) put(last(), q); wait = []; const l = last(); put(l?.blind ? l : open(null), null); return; } let l = last(); if (!l || l.blind) { put(open(az), az); return; }
        if (off(az, l.az) <= TURN) { for (const q of wait) put(l, q); wait = []; put(l, az); return; }
        wait.push(az); if (wait.length < HOLD) return; const x = wait.reduce((a, q) => a + Math.sin(q * D), 0), y = wait.reduce((a, q) => a + Math.cos(q * D), 0); if (Math.hypot(x, y) < HOLD * .8) { put(l, wait.shift()); return; } l = open(full(Math.atan2(x, y) / D)); for (const q of wait) put(l, q); wait = [];
      },
      /** Steps that were counted without the app seeing each of them */
      missed(k) { if (!(k > 0)) return; for (const q of wait) put(last(), q); wait = []; const l = last(), b = l?.blind ? l : open(null); b.n += k; s.steps += k; },
      /** One more of something */
      count(k) { s.tally[k] = (s.tally[k] || 0) + 1; const l = last() || open(null); l.got.push({ k, i: s.tally[k], at: l.n + wait.length }); return s.tally[k]; },
      /** Takes the last one back */
      uncount(k) { for (let i = s.legs.length - 1; i >= 0; i--) { const g = s.legs[i].got; for (let j = g.length - 1; j >= 0; j--) if (g[j].k === k) { g.splice(j, 1); if (!--s.tally[k]) delete s.tally[k]; return; } } },
      /** The legs as they stand now, with the steps that still wait */
      legs: () => s.legs.map((l, i) => ({ ...l, n: l.n + (i === s.legs.length - 1 ? wait.length : 0), got: l.got.slice() }))
    };
  }
  /** The same way turned round: the last leg first, each in the opposite direction, and what was passed counted down. Short pieces of one or two steps are laid to the next. */
  function back(legs) { const l = []; for (const q of legs) { if (q.n + q.got.length === 0) continue; const p = l[l.length - 1]; if (p && q.n < 3 && !q.got.length) { p.n += q.n; continue; } l.push({ ...q, got: q.got.slice() }); } return l.reverse().map(q => ({ n: q.n, az: q.az == null ? null : full(q.az + 180), blind: !!q.blind, got: q.got.slice().reverse().map(g => ({ k: g.k, i: g.i, at: q.n - g.at })) })); }
  /** Where one is on the way back, after so many steps: {i: which leg, left: steps in it, all: steps to the start, next: what comes next in this leg, turn: degrees to turn at its end, right above 0} or null at the start */
  function along(way, steps) { let s = steps; for (let i = 0; i < way.length; i++) { if (s < way[i].n) { const w = way[i], n = way[i + 1]; return { i, left: w.n - s, all: way.slice(i + 1).reduce((a, q) => a + q.n, w.n - s), next: w.got.find(g => g.at >= s) || null, turn: n && n.az != null && w.az != null ? (n.az - w.az + 540) % 360 - 180 : null }; } s -= way[i].n; } return null; }
  return { counter, back, along };
});
