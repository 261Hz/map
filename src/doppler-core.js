/*
 * How fast something went by, from its sound alone.
 * What comes toward you sounds higher than it is, and what goes away lower: f' = f / (1 - (v/c)·cos a), a being the angle between its way and the line to you. The tone itself need not be known, only how it falls while it passes.
 * The sound is cut into short pictures of its pitches, on a scale where equal steps are equal ratios. There a pass by moves the whole picture down along one curve, set by three things: the speed, how near it came, and when.
 * For every such curve the pictures are shifted back by it and laid on one another. On the right curve the tones of the engine and the tires stand still and add up to sharp lines; on a wrong one they smear. The sharpest wins.
 * What it needs: one car at a time, a straight road, and a tone in its sound. A hiss with no tone in it gives no answer, and none is made up.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else { root.PMDoppler = f(); root.PMDoppler.src = f.toString(); } })(typeof self !== 'undefined' ? self : this, function () {
  const N = 2048, OCT = 96, F0 = 180, F1 = 3400, BINS = Math.floor(Math.log2(F1 / F0) * OCT), c = T => 331.3 * Math.sqrt(1 + T / 273.15), med = a => { const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
  function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let L = 2; L <= n; L <<= 1) { const a = -2 * Math.PI / L, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += L) { let r = 1, q = 0; for (let k = 0; k < L / 2; k++) { const A = i + k, B = A + L / 2, x = re[B] * r - im[B] * q, y = re[B] * q + im[B] * r; re[B] = re[A] - x; im[B] = im[A] - y; re[A] += x; im[A] += y; const z = r * wr - q * wi; q = r * wi + q * wr; r = z; } } } }
  // one picture of the pitches: loudness on the ratio scale, with the slow hills taken off, so that only the lines are left
  const win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
  function look(x, at, rate) {
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = (x[at + i] || 0) * win[i]; fft(re, im);
    let e = 0; const p = new Float64Array(N / 2); for (let i = 1; i < N / 2; i++) { p[i] = re[i] * re[i] + im[i] * im[i]; const f = i * rate / N; if (f > F0 && f < F1) e += p[i]; }
    const l = new Float64Array(BINS); for (let b = 0; b < BINS; b++) { const g = F0 * 2 ** (b / OCT) * N / rate, i = Math.floor(g), u = g - i; l[b] = Math.log((p[i] || 0) * (1 - u) + (p[i + 1] || 0) * u + 1e-12); }
    const W = 14, o = new Float32Array(BINS); let s = 0, n = 0; const cum = new Float64Array(BINS + 1); for (let b = 0; b < BINS; b++) cum[b + 1] = cum[b] + l[b]; for (let b = 0; b < BINS; b++) { const a = Math.max(0, b - W), z = Math.min(BINS, b + W + 1); o[b] = Math.max(-1.5, Math.min(4, l[b] - (cum[z] - cum[a]) / (z - a))); s += o[b] * o[b]; n++; }
    return { l: o, e };
  }
  /** x: the sound, rate: samples in a second. hop in seconds. -> {f: pictures, e: loudness, dt} */
  function pictures(x, rate, hop = .04) { const H = Math.round(hop * rate), f = [], e = []; for (let i = 0; i + N <= x.length; i += H) { const q = look(x, i, rate); f.push(q.l); e.push(q.e); } return { f, e, dt: H / rate, t0: N / 2 / rate }; }
  // when it was nearest: the middle of the loudest second
  function peak(e, dt) { const w = Math.max(1, Math.round(.35 / dt)); let m = -1, at = 0; for (let i = 0; i < e.length; i++) { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(e.length - 1, i + w); j++) { s += e[j]; n++; } if (s / n > m) { m = s / n; at = i; } } return { at, up: 10 * Math.log10(m / (med(e) + 1e-12)) }; }
  // how sharp the lines are when the pictures are laid on one another along a curve
  function sharp(P, a, b, curve) { const s = new Float32Array(BINS), n = new Uint16Array(BINS); for (let i = a; i < b; i++) { const d = curve(i), k = Math.floor(d), u = d - k, l = P.f[i]; const lo = Math.max(0, -k), hi = Math.min(BINS, BINS - 1 - k); for (let q = lo; q < hi; q++) { s[q] += l[q + k] * (1 - u) + l[q + k + 1] * u; n[q]++; } } let v = 0, m = 0; const half = (b - a) * .6; for (let q = 0; q < BINS; q++) if (n[q] >= half) { const y = s[q] / n[q]; v += y > 0 ? y * y : 0; m++; } return m ? v / m : 0; }
  /**
   * x: some seconds of sound with one passing in them, T: warmth of the air in Celsius.
   * -> {v: meters a second, lo, hi, d: how near it came in meters (rough), t: when, sure: how much sharper than the next best that is not its neighbour} or {why: 'short' | 'quiet' | 'tone' | 'edge'}
   */
  function speed(x, rate, T = 15, opt = {}) {
    const C = c(T), P = pictures(x, rate), n = P.f.length; if (n * P.dt < 2) return { why: 'short' }; const pk = peak(P.e, P.dt); if (pk.up < 4) return { why: 'quiet', up: pk.up };
    const half = Math.round((opt.half || 1.6) / P.dt), a = Math.max(0, pk.at - half), b = Math.min(n, pk.at + half); if (pk.at - a < .6 / P.dt || b - pk.at < .6 / P.dt) return { why: 'edge' };
    // How far the pitch is moved at each moment, in steps of the picture, when a car passes at speed v and distance d at the moment t0
    const shift = (v, d, t0) => i => { const s = v * (i - t0) * P.dt, m = v / C, cs = -s / Math.hypot(s, d); return -Math.log2(1 - m * cs) * OCT; };
    // the sound that is heard now left some time ago; for speeds on a road the curve is only moved a little by it, and t0 is sought anyway
    let best = null; const at = v => { let g = null; for (const d of [2, 3, 4.5, 7, 11, 17]) for (let k = -8; k <= 8; k += 2) { const t0 = pk.at + k, q = sharp(P, a, b, shift(v, d, t0)); if (!g || q > g.q) g = { q, v, d, t0 }; } return g; };
    const l = []; for (let v = 3; v <= 62; v += 1.25) { const g = at(v); l.push(g); if (!best || g.q > best.q) best = g; }
    // How sharp the picture is for a car that does not move, and for the best speed unlike the one found. The answer is sure only when it is clearly sharper than both.
    const still = sharp(P, a, b, () => 0), rival = Math.max(still, ...l.filter(g => Math.abs(g.v - best.v) > Math.max(5, best.v * .25)).map(g => g.q)), sure = best.q / (rival + 1e-9);
    if (best.v <= 3.1 || best.v >= 61 || sure < (opt.sure || 1.2)) return { why: 'tone', sure, v: best.v };
    for (const s of [.6, .3, .15]) for (let go = 0; go < 5; go++) { const from = best; for (const v of [from.v - s, from.v, from.v + s]) for (const d of [from.d * .8, from.d, from.d * 1.25]) for (const k of [-1, 0, 1]) { const t0 = from.t0 + k, q = sharp(P, a, b, shift(v, d, t0)); if (q > best.q) best = { q, v, d, t0 }; } if (best === from) break; }
    const near = l.filter(g => g.q > still + (best.q - still) * .8).map(g => g.v).concat(best.v); return { v: best.v, lo: Math.min(...near), hi: Math.max(...near), d: best.d, t: best.t0 * P.dt + P.t0, sure, up: pk.up };
  }
  return { speed, pictures, peak, c, F0, F1, OCT, BINS };
});
