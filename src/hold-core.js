/*
 * Small failures of the GPS, which the large comparisons of trust-core.js let pass: a leap of some hundred meters between tall houses, a position that stands still while one moves, a height that the ground does not have, satellites heard through a hill.
 * And a practice: the same failures put in on purpose, with a clock that tells how soon the app noticed, or that it did not.
 * The limits are our own and are named here. All of it only tells; none of it moves the map by itself. Tested in tests/hold.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMHold on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'), require('./card-core.js')); else root.PMHold = make(root.PMRoute, root.PMCard);
})(typeof self !== 'undefined' ? self : this, function (K, C) {
  'use strict';
  const SPAN = 20000;  // ms that are looked at together
  const SPARE = 40;    // meters that a position may be off over its own errors, before anything is said
  const STILL = 8;     // positions alike to the last digit, while the speed says that one moves

  /*
   * Listens to the positions. The receiver tells two things that come about in different ways: where it is, and how fast it goes (by the Doppler shift). Over some seconds they must agree.
   * add(fix): null, or {k: 'leap', m: meters that the speed does not explain} | {k: 'stuck', s: seconds}
   */
  function watch() {
    let l = [];
    return {
      add(f) {
        const last = l[l.length - 1]; if (last && (f.t <= last.t || f.t - last.t > 5000)) l = f.t <= last.t && last.t - f.t < 1000 ? l : []; // after a pause nothing can be compared
        if (last && f.t <= last.t && l.length) return null; if (!Number.isFinite(f.speed) || !Number.isFinite(f.acc)) { l = []; return null; } l.push({ lat: f.lat, lon: f.lon, acc: f.acc, speed: f.speed, sacc: Number.isFinite(f.sacc) ? f.sacc : 1, t: f.t }); while (l.length > 2 && f.t - l[0].t > SPAN) l.shift();
        // from each earlier position to this one: how far it is, against how far one can have gone
        let go = 0, most = 0; for (let i = l.length - 1; i > 0; i--) { const a = l[i - 1], b = l[i]; go += (Math.max(a.speed, b.speed) + 2 * Math.max(a.sacc, b.sacc)) * (b.t - a.t) / 1000; most = Math.max(most, K.dist(a, f) - go - 2 * (a.acc + f.acc) - SPARE); } if (most > 0) return { k: 'leap', m: most + SPARE };
        const s = l.slice(-STILL); if (s.length === STILL && s.every(q => q.lat === f.lat && q.lon === f.lon && q.speed - q.sacc > .7)) return { k: 'stuck', s: (f.t - s[0].t) / 1000 }; return null;
      },
      clear() { l = []; }
    };
  }

  /** The height of the GPS against the ground there: {off: meters over the ground, minus under it, room: what both may be off by, ok} or null. alt: over the sea, not over the ellipsoid. One may stand on a tower or in an airplane, so only under the ground is called wrong. */
  function height(alt, vacc, ground, err = 15) { if (![alt, vacc, ground].every(Number.isFinite)) return null; const off = alt - ground, room = 2 * vacc + err; return { off, room, ok: off > -room }; }

  /**
   * Satellites that are heard well though the ground stands before them. sats: [{c, id, az, el, cn0, used}]; h(lat, lon): heights; e: the height of the ground here.
   * [{c, id, az, el, hill: degrees to which the ground rises there, cn0}]. A hill must stand `over` degrees above the satellite: the edge of a hill bends the signal, and the heights are rough.
   */
  function behind(p, sats, h, { far = 12000, over = 3, loud = 30 } = {}) {
    const e = h(p.lat, p.lon), out = [], seen = new Set(), R2 = 2 * 6371000 * 7 / 6; if (!Number.isFinite(e)) return null;
    for (const s of sats || []) { const k = `${s.c}:${s.id}`; if (seen.has(k) || !(s.cn0 >= loud) || !Number.isFinite(s.az) || !(s.el > 0 && s.el < 60)) continue; seen.add(k); let hill = -90; for (let m = 60; m <= far; m *= 1.06) { const q = C.polar(p, s.az, m), g = h(q.lat, q.lon); if (Number.isFinite(g)) hill = Math.max(hill, Math.atan((g - m * m / R2 - e - 1.5) / m) * 180 / Math.PI); } if (hill > s.el + over) out.push({ c: s.c, id: s.id, az: s.az, el: s.el, hill, cn0: s.cn0 }); }
    return out;
  }

  /*
   * The practice. kind: 'leap' (200 m to the side), 'far' (5 km), 'drift' (2 m/s more and more to the side), 'stuck' (the same position again and again), 'lost' (none at all).
   * It begins `wait` ms after it is set, so that the app has true positions first. put(fix): the position as the app shall get it, or null for none. noticed(t): the app said something. state(t): {kind, on, off: meters that it is off now, after: seconds until the app noticed, or null}
   */
  function practice(kind, t0, { wait = 15000, side = 90 } = {}) {
    let hold = null, after = null, off = 0; const from = t0 + wait;
    return {
      kind, from,
      put(f) {
        if (f.t < from) { hold = f; return f; } if (kind === 'lost') return null; if (kind === 'stuck') { const q = hold || (hold = f); off = K.dist(q, f); return { ...f, lat: q.lat, lon: q.lon }; }
        off = kind === 'leap' ? 200 : kind === 'far' ? 5000 : 2 * (f.t - from) / 1000; return { ...f, ...C.polar(f, side, off) };
      },
      noticed(t) { if (after == null && t >= from) after = (t - from) / 1000; },
      state: t => ({ kind, on: t >= from, off: t >= from ? off : 0, after })
    };
  }
  return { watch, height, behind, practice };
});
