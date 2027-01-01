/* Hills from open terrain tiles ("Terrarium" PNGs, AWS Open Data): which tiles to read, heights out of their colors, and the
 * skyline the ground makes in 72 directions. No network here; tested in tests/dem-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMDem = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const rad = Math.PI / 180, R = 6371, NEAR = 11, FAR = 9, SPLIT = 6, MAX = 45; // detailed tiles to 6 km, coarser ones to 45 km
  const px = (lat, lon, z) => { const n = 256 * 2 ** z, s = Math.sin(Math.max(-85, Math.min(85, lat)) * rad); return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
  // The point that lies d kilometers from a place in the direction az (radians)
  const go = (lat, lon, az, d) => [lat + d / R * Math.cos(az) / rad, lon + d / R * Math.sin(az) / rad / Math.cos(lat * rad)];
  // The height tiles that cover a circle of km kilometers round a place, at one zoom
  function tiles(lat, lon, z, km) { const n = 2 ** z, [x0, y0] = px(...[go(lat, lon, 0, km)[0], go(lat, lon, -Math.PI / 2, km)[1]], z), [x1, y1] = px(...[go(lat, lon, Math.PI, km)[0], go(lat, lon, Math.PI / 2, km)[1]], z), out = []; for (let y = Math.max(0, Math.floor(y0 / 256)); y <= Math.min(n - 1, Math.floor(y1 / 256)); y++) for (let x = Math.floor(x0 / 256); x <= Math.floor(x1 / 256); x++) out.push([z, ((x % n) + n) % n, y]); return out; }
  // All the tiles a skyline needs: fine ones near by, coarse ones farther off
  const needed = (lat, lon) => [...tiles(lat, lon, NEAR, SPLIT), ...tiles(lat, lon, FAR, MAX)];
  // Heights in meters out of a picture: each one is written in the red, green and blue of a point (Terrarium)
  function decode(rgba) { const h = new Float32Array(rgba.length / 4); for (let i = 0; i < h.length; i++) h[i] = rgba[4 * i] * 256 + rgba[4 * i + 1] + rgba[4 * i + 2] / 256 - 32768; return h; }
  // get(z, x, y) -> heights of a 256 x 256 tile, or undefined. Height at a place, between the four nearest squares.
  function height(get, lat, lon, z) { const n = 2 ** z * 256, [X, Y] = px(lat, lon, z), x = X - 0.5, y = Y - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; let s = 0;
    for (const [i, j, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const a = (((x0 + i) % n) + n) % n, b = Math.max(0, Math.min(n - 1, y0 + j)), t = get(z, a >> 8, b >> 8); if (!t) return NaN; s += w * t[(b & 255) * 256 + (a & 255)]; } return s; }
  // Highest angle of the ground in each 5 degrees, looked at every degree; allows for the earth's curve and ordinary bending of light.
  function horizon(get, lat, lon, elev) {
    const g = height(get, lat, lon, NEAR); if (!Number.isFinite(g)) return null; const h0 = (elev > 0 ? Math.max(g, elev) : g) + 2, out = [], ds = []; for (let d = 0.3; d <= MAX; d *= 1.055) ds.push(d);
    for (let i = 0; i < 72; i++) { let mx = 0; for (let k = -2; k <= 2; k++) for (const d of ds) { const h = height(get, ...go(lat, lon, (i * 5 + k) * rad, d), d < SPLIT * 0.95 ? NEAR : FAR); if (!Number.isFinite(h)) continue; const v = Math.atan2(h - h0 - 0.87 * d * d / (2 * R) * 1000, d * 1000) / rad; if (v > mx) mx = v; } out.push(+mx.toFixed(1)); }
    return out;
  }
  return { needed, tiles, decode, height, horizon, px, NEAR, FAR };
});
