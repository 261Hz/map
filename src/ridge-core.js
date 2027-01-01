/*
 * Direction from a line of hills: the camera's picture gives the edge between sky and land, the heights of the ground give the edge that one should see from here in every direction, and the two are laid on one another. No magnet, no GPS direction, no sun.
 * It needs hills that stand out, clear air, and a place that is known to some hundred meters. Houses and trees near by stand before the hills and are not in the heights; then it says that it is not sure. Tested in tests/ridge.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMRidge on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./card-core.js')); else root.PMRidge = make(root.PMCard);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const D = Math.PI / 180, STEP = .5, N = 360 / STEP, R2 = 2 * 6371000 * 7 / 6; // light is bent by the air as though the earth were a sixth larger
  /** The edge of the land all round from a place, a value each half degree: degrees above level, and how far off that edge is. h: heights near by; far: coarser heights for what lies beyond 6 km. */
  function profile(p, h, far = h, { eye = 1.7, most = 40000 } = {}) {
    const e = h(p.lat, p.lon); if (!Number.isFinite(e)) return null; const el = new Float64Array(N), m = new Float64Array(N);
    for (let i = 0; i < N; i++) { let top = -90, at = 0; for (let d = 60; d <= most; d *= 1.03) { const q = C.polar(p, i * STEP, d), g = (d < 6000 ? h : far)(q.lat, q.lon); if (!Number.isFinite(g)) continue; const a = Math.atan2(g - e - eye - d * d / R2, d) / D; if (a > top) { top = a; at = d; } } el[i] = top; m[i] = at; }
    return { el, m };
  }
  /** The edge between sky and land in a picture. img: {data: RGBA, width, height}. One height for each column, in points from the top, as the line along which it turns darkest, without leaps; weak: how much of it is hardly an edge (0 to 1) */
  function edge(img) {
    const { data: d, width: w, height: h } = img, L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = .25 * d[i * 4] + .35 * d[i * 4 + 1] + .4 * d[i * 4 + 2]; // the sky is blue or white, so blue counts most
    const k = Math.max(2, Math.round(h / 60)), E = new Float32Array(w * h), sky = new Float32Array(w * h); for (let x = 0; x < w; x++) { let s = 0; const c = [0]; for (let y = 0; y < h; y++) c.push(s += L[y * w + x]); for (let y = k; y < h - k; y++) { E[y * w + x] = (c[y] - c[y - k] - c[y + k] + c[y]) / k; sky[y * w + x] = y > 2 * k ? Math.abs(c[y] / y - (c[y] - c[y - k]) / k) : 0; } }
    // the best line from left to right: a strong fall of light, an even sky above it, and small steps from column to column
    const S = new Float32Array(w * h).fill(-1e9), from = new Int8Array(w * h), J = 3; for (let y = k; y < h - k; y++) S[y * w] = E[y * w] - .6 * sky[y * w];
    for (let x = 1; x < w; x++) for (let y = k; y < h - k; y++) { let b = -1e9, j = 0; for (let s = -J; s <= J; s++) { const q = y + s; if (q < k || q >= h - k) continue; const v = S[q * w + x - 1] - Math.abs(s) * 2; if (v > b) { b = v; j = s; } } S[y * w + x] = b + E[y * w + x] - .6 * sky[y * w + x]; from[y * w + x] = j; }
    let y = k; for (let q = k; q < h - k; q++) if (S[q * w + w - 1] > S[y * w + w - 1]) y = q; const out = new Float32Array(w); let weak = 0; for (let x = w - 1; x >= 0; x--) { out[x] = y; if (E[y * w + x] < 14) weak++; if (x) y += from[y * w + x]; } return { y: out, weak: weak / w };
  }
  /**
   * Lays the edge in the picture upon that of the land. y: from edge(); w, h: the picture's size; prof: from profile(); pitch, roll: how the phone is held, in degrees, as its own level says: pitch up, roll clockwise.
   * {az: where the middle of the picture points, from true north, fov: the width of the picture in degrees, rms: degrees by which the lines miss one another, next: the same for the best other direction, relief: how much the line goes up and down, sure, near: how much of the edge is nearer than 300 m}
   */
  function match(y, w, h, prof, { pitch = 0, roll = 0, fovs = [30, 85] } = {}) {
    const P = []; const take = Math.max(1, Math.floor(w / 72)); for (let x = Math.floor(take / 2); x < w; x += take) P.push([(x + .5 - w / 2) / w, (h / 2 - y[x]) / w]);
    const cr = Math.cos(roll * D), sr = Math.sin(roll * D), cp = Math.cos(pitch * D), sp = Math.sin(pitch * D), best = new Float64Array(N).fill(99), fov = new Float64Array(N), tip = new Float64Array(N);
    for (let f = fovs[0]; f <= fovs[1]; f += 1) { const F = .5 / Math.tan(f / 2 * D), ray = P.map(([u, v]) => { const a = u * cr + v * sr, b = v * cr - u * sr, z = F * cp - b * sp, up = F * sp + b * cp; return [Math.atan2(a, z) / D, Math.atan2(up, Math.hypot(a, z)) / D]; });
      for (let i = 0; i < N; i++) { let s = 0, q = 0; const l = []; for (const [a, e] of ray) { const k = ((i + a / STEP) % N + N) % N, k0 = Math.floor(k), g = k - k0, v = prof.el[k0] * (1 - g) + prof.el[(k0 + 1) % N] * g; l.push(e - v); s += e - v; } const m = s / l.length; for (const v of l) q += Math.min(4, (v - m) ** 2); const r = Math.sqrt(q / l.length) + Math.max(0, Math.abs(m) - 2) * .1; if (r < best[i]) { best[i] = r; fov[i] = f; tip[i] = m; } } }
    let i = 0; for (let k = 1; k < N; k++) if (best[k] < best[i]) i = k; let j = -1; for (let k = 0; k < N; k++) { const d = Math.min(Math.abs(k - i), N - Math.abs(k - i)) * STEP; if (d > 12 && (j < 0 || best[k] < best[j])) j = k; }
    const F = .5 / Math.tan(fov[i] / 2 * D), el = P.map(([, v]) => Math.atan(v / F) / D), c = el.reduce((a, b) => a + b, 0) / el.length, relief = Math.sqrt(el.reduce((a, b) => a + (b - c) ** 2, 0) / el.length); let near = 0, n = 0; for (let k = -fov[i] / 2; k <= fov[i] / 2; k += STEP) { n++; if (prof.m[((i + Math.round(k / STEP)) % N + N) % N] < 300) near++; }
    // between two half degrees: the lowest point of a bow through three of them
    const a = best[(i + N - 1) % N], b = best[i], d = best[(i + 1) % N], t = a + d - 2 * b > 1e-9 ? Math.max(-.5, Math.min(.5, (a - d) / 2 / (a + d - 2 * b))) : 0;
    return { az: ((i + t) * STEP + 360) % 360, fov: fov[i], rms: b, next: best[j], tip: tip[i], relief, near: near / n, sure: relief > .6 && b < relief / 2 && best[j] > 1.6 * b && best[j] - b > .15 };
  }
  return { profile, edge, match, STEP };
});
