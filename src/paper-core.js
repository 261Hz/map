/*
 * A picture of a map (a photographed paper map, a plan, a sketch) laid on the map by places that are known in both.
 * Two places give its turn and its size; three or more also how it is stretched, as when it was photographed at a slant, and how well they agree. A strong slant or a fold is beyond this: more places near one another then help only there.
 * Reckoned in the flat meters of the web map. Tested in tests/paper.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMPaper on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMPaper = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Degrees to the flat meters of the web map, and back
  const R = 6378137, D = Math.PI / 180, flat = (lat, lon) => [lon * D * R, Math.asinh(Math.tan(lat * D)) * R], round = (x, y) => ({ lat: Math.atan(Math.sinh(y / R)) / D, lon: x / R / D });

  /** How the picture lies. pins: [{px, py, lat, lon}]. {m: [a, b, c, d, e, f] with X = a·px + c·py + e and Y = b·px + d·py + f, errs: meters on the ground at each pin, worst}. null with fewer than two, or when they lie on one line or one spot */
  function lay(pins) {
    // The pins counted from their middle, in both measures
    const n = pins.length; if (n < 2) return null; const W = pins.map(p => flat(p.lat, p.lon)), mean = f => pins.reduce((s, _, i) => s + f(i), 0) / n, px = mean(i => pins[i].px), py = mean(i => pins[i].py), wx = mean(i => W[i][0]), wy = mean(i => W[i][1]);
    // The least sum of squares: with three pins that do not lie in a line the picture may also be stretched
    let m; const P = pins.map((p, i) => [p.px - px, p.py - py, W[i][0] - wx, W[i][1] - wy]), sum = f => P.reduce((s, q) => s + f(q), 0), xx = sum(q => q[0] * q[0]), yy = sum(q => q[1] * q[1]), xy = sum(q => q[0] * q[1]), det = xx * yy - xy * xy;
    if (n >= 3 && det > 1e-4 * (xx + yy) ** 2) { const s = k => [sum(q => q[0] * q[k]), sum(q => q[1] * q[k])], [ax, ay] = s(2), [bx, by] = s(3); m = [(ax * yy - ay * xy) / det, (bx * yy - by * xy) / det, (ay * xx - ax * xy) / det, (by * xx - bx * xy) / det]; }
    else { // turned and sized only. In the picture down is plus, on the map up is
      const l = xx + yy; if (l < 1) return null; const a = sum(q => q[0] * q[2] - q[1] * q[3]) / l, b = sum(q => q[0] * q[3] + q[1] * q[2]) / l; if (Math.hypot(a, b) < 1e-9) return null; m = [a, b, b, -a]; }
    m = [...m, wx - m[0] * px - m[2] * py, wy - m[1] * px - m[3] * py]; if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 1e-12) return null;
    // How far each pin is from where it should be, on the ground
    const errs = pins.map((p, i) => Math.hypot(m[0] * p.px + m[2] * p.py + m[4] - W[i][0], m[1] * p.px + m[3] * p.py + m[5] - W[i][1]) * Math.cos(p.lat * D)); return { m, errs, worst: Math.max(...errs), checked: n > 3 || n === 3 && det <= 1e-4 * (xx + yy) ** 2 };
  }
  // Where a spot of the picture lies on the earth
  const where = (m, px, py) => round(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]);
  return { lay, where, flat };
});
