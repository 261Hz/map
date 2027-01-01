/*
 * The route card: a way on foot by compass and distance, leg after leg, as land navigation is taught.
 * Method: US Army FM 3-25.26, Map Reading and Land Navigation (2001, approved for public release), chapters 5 and 6: azimuths from three norths, back azimuth, polar coordinates, pace count.
 * All here is geometry; nothing is measured and nothing is guessed. What is not known comes back as null.
 * Tested in tests/card.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMCard on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./travel-core.js'));
  else root.PMCard = make(root.PMTravel);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  // Degrees to radians, the radius of the earth in meters, and an angle brought into 0 to 360
  const D = Math.PI / 180, R = 6371000, turn = a => ((a % 360) + 360) % 360;
  // The norths from which an azimuth can be counted
  const NORTHS = ['mag', 'grid', 'true'];

  // From true north to one of the three. decl: magnetic from true, conv: grid from true, east above zero. null when that angle is not known.
  function from(az, north, { decl, conv } = {}) { const d = north === 'mag' ? decl : north === 'grid' ? conv : 0; return Number.isFinite(az) && Number.isFinite(d) ? turn(az - d) : null; }
  // And back to true north
  function toTrue(az, north, { decl, conv } = {}) { const d = north === 'mag' ? decl : north === 'grid' ? conv : 0; return Number.isFinite(az) && Number.isFinite(d) ? turn(az + d) : null; }
  // The way back: half a turn
  const back = az => (Number.isFinite(az) ? turn(az + 180) : null);

  // The place at so many meters from another, by an azimuth from true north (polar coordinates), over the same round earth on which the distances are measured
  function polar(p, az, m) {
    if (![p?.lat, p?.lon, az, m].every(Number.isFinite) || m < 0) return null;
    const a = az * D, c = m / R, u = p.lat * D, lat = Math.asin(Math.sin(u) * Math.cos(c) + Math.cos(u) * Math.sin(c) * Math.cos(a));
    const lon = p.lon * D + Math.atan2(Math.sin(a) * Math.sin(c) * Math.cos(u), Math.cos(c) - Math.sin(u) * Math.sin(lat));
    return { lat: lat / D, lon: ((lon / D + 540) % 360) - 180 };
  }

  /*
   * The legs of a card. pts: the places in order, the first being where one sets out; norths(p): {decl, conv} at a place; pace: paces to 100 meters, counted by the walker, or nothing.
   * Each leg: {from, to, m, az: {mag, grid, true}, back: the same three, paces, sum: meters from the beginning to its end}
   */
  function legs(pts, norths, pace) {
    let sum = 0;
    return (pts || []).slice(1).map((to, i) => {
      const a = pts[i], m = K.meters(a, to), t = m > 0 ? K.bearingTo(a, to) : null, n = norths(a) || {}, all = v => Object.fromEntries(NORTHS.map(k => [k, from(v, k, n)]));
      sum += m;
      return { from: a, to, m, az: all(t), back: all(back(t)), paces: pace > 0 ? Math.round(m * pace / 100) : null, sum };
    });
  }

  // A pace count that a walker could have: from very long steps to very short ones, each foot counted or every other one
  const paceOf = v => { const n = Number(v); return n >= 40 && n <= 200 ? n : null; };
  return { NORTHS, from, toTrue, back, polar, legs, paceOf };
});
