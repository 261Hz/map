/*
 * What can be seen from a place, over the ground around it. From the eye rays go out in all directions, and the ground that rises above all that lies before it is in sight.
 * The earth's curve and the usual bending of light are counted. Trees, houses and haze are not: the ground alone is known. Tested in tests/view.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMView on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMView = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const R = 6371000, D = Math.PI / 180, BEND = .13; // the part of the curve that light follows
  // The point that lies m meters from a place toward az, in degrees
  const go = (p, az, m) => { const a = p.lat * D, d = m / R, b = az * D, la = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b)); return { lat: la / D, lon: p.lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(la)) / D }; };
  // The points whose heights are needed, so that the host can fetch them: rings, a kilometer apart
  function needs(p, far) { const l = [p]; for (let m = Math.min(1000, far); m <= far; m += 1000) for (let a = 0, n = Math.max(8, Math.ceil(m / 250)); a < n; a++) l.push(go(p, a * 360 / n, m)); return l; }
  /**
   * h(lat, lon) gives the ground in meters, or NaN. eye: how high the eye is above the ground; thing: how high what is looked for stands.
   * Gives {seen: [[az, from, to], …] in meters, part: the share of the ground in sight, holes: whether heights were missing, rays}.
   */
  function seen(h, p, { eye = 1.7, thing = 0, far = 5000, rays = 360 } = {}) {
    const g = h(p.lat, p.lon); if (!Number.isFinite(g)) return null; const top = g + eye, step = Math.max(20, far / 250), out = []; let yes = 0, all = 0, holes = false;
    for (let i = 0; i < rays; i++) {
      const az = i * 360 / rays; let max = -Infinity, from = null;
      for (let m = step; m <= far + 1; m += step) {
        const q = go(p, az, m), e = h(q.lat, q.lon), low = m * m * (1 - BEND) / 2 / R; all += m; if (!Number.isFinite(e)) { holes = true; if (from != null) { out.push([az, from, m - step / 2]); from = null; } continue; }
        const ok = (e + thing - low - top) / m >= max; max = Math.max(max, (e - low - top) / m);
        if (ok) { yes += m; from ??= m - step / 2; } else if (from != null) { out.push([az, from, m - step / 2]); from = null; }
      }
      if (from != null) out.push([az, from, far]);
    }
    return { seen: out, part: yes / all, holes, rays, far, ground: g };
  }
  return { seen, needs, go };
});
