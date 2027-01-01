/*
 * A siren in the sound that the microphone hears. One loud, pure pitch between 450 and 1900 Hz that glides for seconds without trembling: wind, voices and animals tremble, horns and bells stand still.
 * Tried on ESC-50 (K. J. Piczak, 2000 real recordings of five seconds): with limits found on other recordings than those judged, 16 of 40 sirens were told and 4 of 1960 other sounds taken for one. It misses more than half of such short pieces, and two-tone horns nearly always. Tested in tests/siren.test.js.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMSiren = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RATE = 16000, N = 1024, HOP = 512, DT = HOP / RATE, KEEP = 156, HZ = RATE / N, LO = 29, HI = 122; // five seconds of frames; the band from 450 to 1900 Hz
  const win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1))), COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
  const med = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
  // The strength of each pitch in one frame
  function power(x, at) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0, j = 0; i < N; i++) { re[j] = x[at + i] * win[i]; let m = N >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1; } j |= m; }
    for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, st = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const c = COS[k * st], d = SIN[k * st], a = i + k, b = a + h, r = re[b] * c - im[b] * d, q = re[b] * d + im[b] * c; re[b] = re[a] - r; im[b] = im[a] - q; re[a] += r; im[a] += q; } } const P = new Float64Array(N / 2 + 1); for (let i = 0; i <= N / 2; i++) P[i] = re[i] ** 2 + im[i] ** 2; return P; }
  const sum = (P, a, b) => { let s = 0; for (let i = Math.max(0, a); i < Math.min(P.length, b); i++) s += P[i]; return s; };
  /** One frame: {f: the loudest pitch of the band, h: what part of the sound it and its overtones are, s: dB over the middle of the band, e: loudness, b: loudness of that pitch} */
  function frame(x, at) { const P = power(x, at); let k = LO; for (let i = LO; i < HI; i++) if (P[i] > P[k]) k = i; const l = i => Math.log(P[i] + 1e-20), a = l(k - 1), c = l(k), d = l(k + 1), off = .5 * (a - d) / (a - 2 * c + d + 1e-12), tot = sum(P, 13, 384) + 1e-20, near = sum(P, k - 3, k + 4); let har = 0; for (const m of [2, 3]) if (m * k + 4 < P.length) har += sum(P, m * k - 3, m * k + 4); return { f: Math.max(1, (k + (Number.isFinite(off) ? off : 0)) * HZ), h: (near + har) / tot, s: 10 * Math.log10(P[k] / (med(P.subarray(LO, HI)) + 1e-20) + 1e-20), e: sum(P, 0, P.length), b: near }; }
  const even = l => l.map((_, i) => { let s = 0; for (let k = -2; k <= 2; k++) s += l[Math.max(0, Math.min(l.length - 1, i + k))]; return s / 5; });
  // Trembling: how far each pitch lies from the bend that fits the five about it, so that a quick even swing (the American "yelp") is not taken for it
  const shake = l => l.slice(2, -2).map((_, i) => Math.abs(l[i + 2] - (-3 * (l[i] + l[i + 4]) + 12 * (l[i + 1] + l[i + 3]) + 17 * l[i + 2]) / 35));
  /** What five seconds of frames hold: {yes, cov, big, long, rough, glide, pure} or null */
  function judge(F) {
    const top = Math.max(...F.map(q => q.e)) * 1e-5, runs = []; let cur = [], gap = 0; for (let i = 0; i < F.length; i++) { const q = F[i], on = q.h > .2 && q.s > 15 && q.e > top; if (on && (!cur.length || Math.abs(Math.log(q.f / F[cur[cur.length - 1]].f)) < .09 * (1 + gap))) { cur.push(i); gap = 0; } else if (cur.length && ++gap > 2) { runs.push(cur); cur = on ? [i] : []; gap = 0; } } if (cur.length) runs.push(cur);
    const R = runs.filter(r => r.length * DT > .25); if (!R.length) return null; const P = R.map(r => r.map(i => Math.log2(F[i].f))), E = P.map(even), cov = R.reduce((s, r) => s + r.length, 0) / F.length, big = Math.max(...P.map(p => Math.max(...p) - Math.min(...p))), long = Math.max(...R.map(r => r.length)) * DT, rough = med(P.flatMap(shake)), g = E.flatMap(p => p.map((_, j) => Math.abs(j === 0 ? p[1] - p[0] : j === p.length - 1 ? p[j] - p[j - 1] : (p[j + 1] - p[j - 1]) / 2) / DT)), glide = g.filter(v => v > .12).length / g.length, pure = med(R.flat().map(i => F[i].h));
    return { yes: cov > .3 && big > .3 && long > 1.9 && rough < .0025 && pure > .5 && glide > .1, cov, big, long, rough, glide, pure };
  }
  /** hear(samples at 16,000 a second, t in ms) gives {on, since, loud: 'up' | 'down' | null}; on holds six seconds after the last one was told */
  function ear() {
    let rest = new Float32Array(0), F = [], n = 0, last = -1e9, since = 0, lev = []; return {
      hear(x, t) { const b = new Float32Array(rest.length + x.length); b.set(rest); b.set(x, rest.length); let at = 0; for (; at + N <= b.length; at += HOP) { F.push(frame(b, at)); n++; if (F.length > KEEP) F.shift(); if (n % 31 === 0 && F.length >= 94) { const j = judge(F); if (j?.yes) { if (t - last > 6000) { since = t; lev = []; } last = t; } if (t - last < 6000) { lev.push([t, 10 * Math.log10(med(F.slice(-62).map(q => q.b)) + 1e-12)]); while (lev.length && t - lev[0][0] > 12000) lev.shift(); } } } rest = b.slice(at); return this.now(t); },
      now(t) { const on = t - last < 6000; let loud = null; if (on && lev.length >= 5) { const k = lev.length >> 1, a = med(lev.slice(0, k).map(q => q[1])), z = med(lev.slice(k).map(q => q[1])); if (Math.abs(z - a) > 4) loud = z > a ? 'up' : 'down'; } return { on, since, loud }; }, clear() { rest = new Float32Array(0); F = []; n = 0; last = -1e9; lev = []; }
    };
  }
  return { RATE, KEEP, frame, judge, ear };
});
