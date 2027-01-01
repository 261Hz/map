/*
 * Finding oneself by a junction: the directions in which the roads leave it are looked for among all junctions of a part of the map.
 * Many junctions in the world look alike, so what comes out is a list, with how well each one fits, and never one place alone.
 * Works on the roads that are on the phone, with no signal. Tested in tests/junction.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMJunction on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'));
  else root.PMJunction = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  // Roads that anyone sees, and small ways that one may overlook or leave out
  const ROAD = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)(_link)?$/, SMALL = /^(service|track|path|footway|cycleway|bridleway|steps)$/;
  // The smallest turn between two directions, -180 to 180
  const turn = (a, b) => ((b - a + 540) % 360 + 360) % 360 - 180;

  // The direction in which a line leaves its i-th point, taken 25 m along it, where the eye takes it too
  function leaving(g, i, step) {
    let m = 0, j = i; while (g[j + step]) { const d = K.dist(g[j], g[j + step]); if (m + d >= 25) { const u = (25 - m) / d, a = g[j], b = g[j + step]; return K.bearing(g[i], { lat: a.lat + (b.lat - a.lat) * u, lon: a.lon + (b.lon - a.lon) * u }); } m += d; j += step; } return j === i ? null : K.bearing(g[i], g[j]);
  }
  /** The junctions of some lines of OpenStreetMap: [{lat, lon, arms: [{dir, small, name}], round, names}]. Three roads or more meet there; a dead end or a bend is none. */
  function junctions(ways) {
    const at = new Map();
    for (const w of ways || []) {
      const h = w.t?.highway || '', road = ROAD.test(h); if (!road && !SMALL.test(h) || !w.n || w.n.length !== w.g.length) continue; const name = [w.t.name, w.t['name:en'], w.t.ref].filter(Boolean).join(' ');
      w.n.forEach((id, i) => { const q = at.get(id) || { lat: w.g[i].lat, lon: w.g[i].lon, arms: [], round: false }; for (const s of [-1, 1]) { const dir = leaving(w.g, i, s); if (dir != null) q.arms.push({ dir, small: !road, name }); } if (w.t.junction === 'roundabout') q.round = true; at.set(id, q); });
    }
    return [...at.values()].filter(q => q.arms.length >= 3).map(q => ({ ...q, names: [...new Set(q.arms.map(a => a.name).filter(Boolean))] }));
  }

  // The cheapest way to give each direction that was seen an arm of its own, all turned by `off`. Returns the squares of the errors, or null when one of them has no arm within `most`.
  function fit(seen, arms, off, most) {
    let best = null; const used = new Array(arms.length).fill(false), pick = [];
    (function go(i, sum) { if (best && sum >= best.sum) return; if (i === seen.length) { best = { sum, pick: pick.slice() }; return; } for (let a = 0; a < arms.length; a++) { if (used[a]) continue; const e = turn(seen[i] + off, arms[a].dir); if (Math.abs(e) > most) continue; used[a] = true; pick[i] = a; go(i + 1, sum + e * e); used[a] = false; } })(0, 0); return best;
  }
  /**
   * Which junctions fit. seen: the directions from true north, at least two; opt: {compass: how far the compass may be off as a whole (180: not to be believed at all), each: how far one direction may be off besides, name: part of a street's name or number, round: a roundabout}.
   * [{lat, lon, err: degrees on the average, off: by how much the compass would have been wrong, missed: larger roads there that were not seen, names}], the best first.
   */
  function find(list, seen, { compass = 20, each = 15, name = '', round = false } = {}) {
    if (!seen || seen.length < 2) return []; const out = [], low = name.trim().toLowerCase();
    for (const q of list) {
      if (q.arms.length < seen.length || round && !q.round || low && !q.names.some(n => n.toLowerCase().includes(low))) continue; let best = null;
      // Every arm is tried for the first direction, and then the turn of them all is made better by the mean error
      for (const a of q.arms) {
        let off = turn(seen[0], a.dir); if (Math.abs(off) > compass + each) continue; off = Math.max(-compass, Math.min(compass, off)); let f = fit(seen, q.arms, off, each * 1.5); if (!f) continue;
        for (let k = 0; k < 3; k++) { const mean = seen.reduce((s, d, i) => s + turn(d + off, q.arms[f.pick[i]].dir), 0) / seen.length, next = Math.max(-compass, Math.min(compass, off + mean)), g = fit(seen, q.arms, next, each * 1.5); if (!g || g.sum >= f.sum) break; f = g; off = next; }
        if (!best || f.sum < best.sum) best = { ...f, off };
      }
      if (!best) continue; const err = Math.sqrt(best.sum / seen.length); if (err > each) continue; const missed = q.arms.filter((a, i) => !a.small && !best.pick.includes(i)).length, took = best.pick.filter(i => q.arms[i].small).length;
      if (missed > 1) continue; out.push({ lat: q.lat, lon: q.lon, err, off: best.off, missed, names: q.names, round: q.round, worse: err + 12 * missed + 2 * took + .5 * q.arms.filter((x, i) => x.small && !best.pick.includes(i)).length + Math.abs(best.off) / (compass > 90 ? 1e9 : 8) });
    }
    return out.sort((a, b) => a.worse - b.worse);
  }
  // How many fit about as well as the first: within four degrees of it
  const alike = l => (l.length ? l.filter(q => q.worse <= l[0].worse + 4).length : 0);
  return { junctions, find, alike, turn };
});
