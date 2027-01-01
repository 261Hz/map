/*
 * Searching for a person: how far someone can have gone, the lines that searchers walk, and how much of an area was already passed.
 * The three patterns (lines side by side, a square that grows, and sectors) are those of the International Aeronautical and Maritime Search and Rescue Manual, worked out here anew.
 * It gives geometry only. Where a lost person is likely to be is for a rescue service to judge. Tested in tests/search.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSearch on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'));
  else root.PMSearch = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const D = Math.PI / 180;
  // Puts a drawing in meters (right, forward) on the map round a middle, turned to az
  const lay = (c, az, l) => { const pl = K.plane(c), s = Math.sin(az * D), k = Math.cos(az * D); return l.map(([x, y]) => pl.from([x * k + y * s, y * k - x * s])); };
  // Lines side by side over an area `long` by `wide` meters, `gap` between them: for an open area with no better hint
  function lines(c, { long, wide, gap, az = 0 }) { const n = Math.max(1, Math.round(wide / gap)), out = []; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap, y = long / 2 * (i % 2 ? -1 : 1); out.push([x, -y], [x, y]); } return lay(c, az, out); }
  // A square that grows from the middle, each two legs longer by one gap: when the place is known well
  function square(c, { legs, gap, az = 0 }) { const out = [[0, 0]]; let x = 0, y = 0; for (let i = 0; i < legs; i++) { const m = gap * (Math.floor(i / 2) + 1), d = i % 4; if (d === 0) y += m; else if (d === 1) x += m; else if (d === 2) y -= m; else x -= m; out.push([x, y]); } return lay(c, az, out); }
  // Three times out, across and back through the middle, every turn 120 degrees to the right: for a small thing at a known place
  function sectors(c, { radius, az = 0 }) { const at = a => [radius * Math.sin(a * D), radius * Math.cos(a * D)]; return lay(c, az, [[0, 0], at(0), at(60), [0, 0], at(240), at(300), [0, 0], at(120), at(180), [0, 0]]); }
  // How far someone can have gone, in meters, at a pace in km/h
  const reach = (since, now, kmh) => Math.max(0, now - since) / 3600000 * kmh * 1000;
  // The part of the area that was passed within `side` meters of a track, and the cells that were not: the area is the box of the pattern and one side round it
  function passed(area, track, side) {
    if (track.length < 2 || area.length < 2) return null; const pl = K.plane(area[0]), a = area.map(pl.to), t = track.map(pl.to), x0 = Math.min(...a.map(p => p[0])) - side, x1 = Math.max(...a.map(p => p[0])) + side, y0 = Math.min(...a.map(p => p[1])) - side, y1 = Math.max(...a.map(p => p[1])) + side, d = Math.max(side / 3, (x1 - x0) / 120, (y1 - y0) / 120), hit = new Set();
    const nx = Math.ceil((x1 - x0) / d), ny = Math.ceil((y1 - y0) / d), mark = ([px, py]) => { const r = Math.ceil(side / d), cx = Math.floor((px - x0) / d), cy = Math.floor((py - y0) / d); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const X = cx + i, Y = cy + j; if (X >= 0 && Y >= 0 && X < nx && Y < ny && Math.hypot(x0 + (X + .5) * d - px, y0 + (Y + .5) * d - py) <= side) hit.add(Y * nx + X); } };
    for (let i = 1; i < t.length; i++) { const m = Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]), n = Math.max(1, Math.ceil(m / d)); if (track[i].gap) { mark(t[i]); continue; } for (let k = 0; k <= n; k++) mark([t[i - 1][0] + (t[i][0] - t[i - 1][0]) * k / n, t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k / n]); }
    return { part: hit.size / (nx * ny), m2: nx * ny * d * d };
  }
  return { lines, square, sectors, reach, passed };
});
