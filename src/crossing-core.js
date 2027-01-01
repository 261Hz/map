/*
 * How distances to satellites become a place. Every satellite in use gives one measured distance, so you stand somewhere on a sphere round it;
 * where the spheres cross, there you are. Here is only the arithmetic: which satellites have a measured distance, and how good the crossing is.
 * Numbers in, numbers out; tested in tests/crossing.test.js. Terms as in IS-GPS-200 and the Navstar GPS user manual (dilution of precision).
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMCrossing on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMCrossing = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RAD = Math.PI / 180;

  /*
   * One row for each satellite, from the two lists that Android gives: where it stands (sats) and what was measured (meas).
   * km is the measured distance and unc its error in meters, both null when the phone gave none. Of two frequencies the more exact is taken.
   */
  function join(sats, meas) {
    const all = new Map();
    for (const s of sats || []) {
      if (!Number.isFinite(s.az) || !Number.isFinite(s.el) || s.el < 0 || s.el > 90) continue;
      const k = `${s.c}:${s.id}`, q = all.get(k) || { c: s.c, id: s.id, az: s.az, el: s.el, used: false, km: null, unc: null };
      q.used ||= !!s.used; all.set(k, q);
    }
    for (const m of meas || []) {
      const q = all.get(`${m.c}:${m.id}`);
      if (q && Number.isFinite(m.range) && (q.unc == null || m.rangeUnc < q.unc)) { q.km = m.range / 1000; q.unc = Number.isFinite(m.rangeUnc) ? m.rangeUnc : null; }
    }
    return [...all.values()];
  }

  // The inverse of a square matrix, or null when it has none
  function invert(A) {
    const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; // the largest first, against rounding
      if (Math.abs(M[p][i]) < 1e-9) return null;
      [M[i], M[p]] = [M[p], M[i]];
      const d = M[i][i]; for (let j = 0; j < 2 * n; j++) M[i][j] /= d;
      for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[i][j]; }
    }
    return M.map(r => r.slice(n));
  }

  /*
   * How well the satellites are spread over the sky: by how much an error in the distances grows in the position.
   * h: sideways, v: in height, p: both. Satellites close together cross at a flat angle, and the numbers rise.
   * Four satellites are needed, since the phone's clock is an unknown beside the three of the place. One clock is reckoned for all the systems.
   */
  function dop(sats) {
    if (sats.length < 4) return null;
    const N = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    for (const s of sats) {
      const e = s.el * RAD, a = s.az * RAD, row = [Math.cos(e) * Math.sin(a), Math.cos(e) * Math.cos(a), Math.sin(e), 1]; // east, north, up, clock
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) N[i][j] += row[i] * row[j];
    }
    const Q = invert(N); if (!Q) return null;
    const ee = Q[0][0], nn = Q[1][1], uu = Q[2][2];
    if (!(ee > 0 && nn > 0 && uu > 0)) return null;
    return { n: sats.length, h: Math.sqrt(ee + nn), v: Math.sqrt(uu), p: Math.sqrt(ee + nn + uu) };
  }

  return { join, dop, invert };
});
