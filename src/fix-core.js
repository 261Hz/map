/*
 * The position worked out here from the raw distances to the satellites, by least squares, and what each satellite says by itself.
 * Three things go in: the distances and the time from the phone's receiver (TravelGnssPlugin.java), and the orbits of the satellites, which BKG, Germany's mapping agency,
 * gathers from stations around the world every quarter of an hour (RINEX 3 navigation file, https://igs.bkg.bund.de/root_ftp/IGS/BRDC/).
 * Orbits and clocks: IS-GPS-200, tables 20-III and 20-IV; Galileo OS SIS ICD, 5.1; BeiDou B1I ICD, 5.2.4. The ionosphere: Klobuchar's model with the numbers that GPS sends. The troposphere: Saastamoinen's for a standard atmosphere.
 * The first frequency of GPS, Galileo and BeiDou's moving satellites, and the second (L5, E5a) of GPS and Galileo. Each system has a clock of its own in the sum for each frequency.
 * BeiDou's second frequency is left out: the delay of each satellite on it is not among the numbers in the file. That of GPS is not either (ISC, IS-GPS-705), so its L5 counts for less.
 * Tested in tests/fix.test.js against recordings of real receivers whose place is known.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMFix on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./crossing-core.js'));
  else root.PMFix = make(root.PMCrossing);
})(typeof self !== 'undefined' ? self : this, function (X) {
  'use strict';
  const C = 299792458, D = Math.PI / 180, A = 6378137, E2 = 6.69437999014e-3, WEEK = 604800, EPOCH = Date.UTC(1980, 0, 6) / 1000;
  // Android's numbers of the systems, with the letter in the file, the gravity of the earth and its turning as each system's document gives them
  const SYS = { 1: { l: 'G', mu: 3.986005e14, om: 7.2921151467e-5 }, 6: { l: 'E', mu: 3.986004418e14, om: 7.2921151467e-5 }, 5: { l: 'C', mu: 3.986004418e14, om: 7.292115e-5 } };
  const SECOND = 1176.45, MORE = (1575.42 / SECOND) ** 2; // the second frequency in MHz, and how many times more the ionosphere delays it than the first
  const LETTER = { G: 1, E: 6, C: 5 }, HOLDS = { 1: 7200, 6: 7200, 5: 3600 }; // for how many seconds before and after its hour an orbit is used

  // ---------- the file of orbits ----------
  // The name of today's file, by the time of day in UTC
  function fileUrl(ms) { const d = new Date(ms), y = d.getUTCFullYear(), n = String(Math.floor((ms - Date.UTC(y, 0, 1)) / 864e5) + 1).padStart(3, '0'); return `https://igs.bkg.bund.de/root_ftp/IGS/BRDC/${y}/${n}/BRDC00WRD_S_${y}${n}0000_01D_MN.rnx.gz`; }
  // Reads the file: {eph: Map of system:number to its orbits, ion: the 8 numbers for the ionosphere or null}
  function parse(text) {
    const lines = text.split(/\r?\n/), eph = new Map(), num = s => { const v = Number(s.trim().replace(/[Dd]/, 'E')); return s.trim() ? v : NaN; }; let i = 0; const ion = {};
    for (; i < lines.length && !/END OF HEADER/.test(lines[i]); i++) if (/IONOSPHERIC CORR/.test(lines[i])) ion[lines[i].slice(0, 4)] ||= [0, 1, 2, 3].map(k => num(lines[i].slice(5 + k * 12, 17 + k * 12)));
    for (i++; i < lines.length; i++) {
      const h = lines[i], c = LETTER[h[0]]; if (!c || !/^[GEC][ \d]\d \d{4}/.test(h)) continue; const v = [23, 42, 61].map(k => num(h.slice(k, k + 19)));
      for (let r = 1; r <= 7; r++) for (let k = 0; k < 4; k++) v.push(num((lines[i + r] || '').slice(4 + k * 19, 23 + k * 19))); i += 7;
      const t = h.slice(4, 23).trim().split(/ +/).map(Number), toc = Date.UTC(t[0], t[1] - 1, t[2], t[3], t[4], t[5]) / 1000 - EPOCH;
      const e = { c, id: Number(h.slice(1, 3)), toc, af0: v[0], af1: v[1], af2: v[2], crs: v[4], dn: v[5], m0: v[6], cuc: v[7], e: v[8], cus: v[9], sqa: v[10], tow: v[11], cic: v[12], om0: v[13], cis: v[14], i0: v[15], crc: v[16], w: v[17], omd: v[18], idot: v[19], src: v[20], week: v[21], health: v[24], tgd: v[25], tgd2: v[26] };
      if (c === 5) { e.toe = (e.week + 1356) * WEEK + e.tow + 14; e.toc += 14; if (e.id <= 5 || e.id >= 59) continue; } // BeiDou counts from 2006 and is 14 s behind; those that stand still over the equator go by other sums
      else { e.toe = e.week * WEEK + e.tow; if (c === 6 && !(e.src & 1)) continue; if (c === 6) { e.far = (MORE - 1) * e.tgd; e.tgd = e.tgd2; } } // Galileo: the message of the first frequency, with its own delay
      if (![e.toe, e.sqa, e.e, e.m0, e.af0].every(Number.isFinite) || e.health !== 0) continue; const k = `${c}:${e.id}`; if (!eph.has(k)) eph.set(k, []); eph.get(k).push(e);
    }
    return { eph, ion: ion['GPSA'] && ion['GPSB'] ? [...ion['GPSA'], ...ion['GPSB']] : null };
  }
  // The orbit nearest to a time, or null when none holds then. t: seconds since GPS began
  function orbit(eph, c, id, t) { let b = null; for (const e of eph.get(`${c}:${id}`) || []) if (Math.abs(t - e.toe) <= HOLDS[c] && (!b || Math.abs(t - e.toe) < Math.abs(t - b.toe))) b = e; return b; }

  // Where a satellite is at a time, in meters from the middle of the earth, and how far its clock is off, in seconds
  function where(e, t) {
    const S = SYS[e.c], a = e.sqa ** 2, k = t - e.toe, M = e.m0 + (Math.sqrt(S.mu / a ** 3) + e.dn) * k; let E = M; for (let i = 0; i < 12; i++) E = M + e.e * Math.sin(E);
    const v = Math.atan2(Math.sqrt(1 - e.e ** 2) * Math.sin(E), Math.cos(E) - e.e), p = v + e.w, s = Math.sin(2 * p), q = Math.cos(2 * p);
    const u = p + e.cus * s + e.cuc * q, r = a * (1 - e.e * Math.cos(E)) + e.crs * s + e.crc * q, i = e.i0 + e.idot * k + e.cis * s + e.cic * q, tow = e.c === 5 ? e.tow : e.toe % WEEK, om = e.om0 + (e.omd - S.om) * k - S.om * tow;
    const x = r * Math.cos(u), y = r * Math.sin(u), d = t - e.toc; return { p: [x * Math.cos(om) - y * Math.cos(i) * Math.sin(om), x * Math.sin(om) + y * Math.cos(i) * Math.cos(om), y * Math.sin(i)], dt: e.af0 + e.af1 * d + e.af2 * d * d - 2 * Math.sqrt(S.mu) / C ** 2 * e.e * e.sqa * Math.sin(E) - e.tgd };
  }

  // ---------- places ----------
  // From latitude, longitude and height over the ellipsoid to meters from the middle of the earth, and back
  function xyz(lat, lon, h) { const s = Math.sin(lat * D), c = Math.cos(lat * D), N = A / Math.sqrt(1 - E2 * s * s); return [(N + h) * c * Math.cos(lon * D), (N + h) * c * Math.sin(lon * D), (N * (1 - E2) + h) * s]; }
  // From the middle of the earth in meters to degrees and height, the way back from xyz
  function geo([x, y, z]) { const p = Math.hypot(x, y); let f = Math.atan2(z, p * (1 - E2)), h = 0; for (let i = 0; i < 8; i++) { const N = A / Math.sqrt(1 - E2 * Math.sin(f) ** 2); h = p / Math.cos(f) - N; f = Math.atan2(z, p * (1 - E2 * N / (N + h))); } return { lat: f / D, lon: Math.atan2(y, x) / D, alt: h }; }
  // East, north and up at a place, of an arrow in meters
  function enu(g, [x, y, z]) { const s = Math.sin(g.lat * D), c = Math.cos(g.lat * D), S = Math.sin(g.lon * D), K = Math.cos(g.lon * D); return [-S * x + K * y, -s * K * x - s * S * y + c * z, c * K * x + c * S * y + s * z]; }

  // ---------- the air ----------
  // Meters that the ionosphere adds on the frequency of GPS. n: the 8 numbers; el, az in degrees; tow: the second of the week
  function iono(n, g, az, el, tow) {
    if (!n) return 0; const E = el / 180, psi = .0137 / (E + .11) - .022, f = Math.max(-.416, Math.min(.416, g.lat / 180 + psi * Math.cos(az * D))), l = g.lon / 180 + psi * Math.sin(az * D) / Math.cos(f * Math.PI), m = f + .064 * Math.cos((l - 1.617) * Math.PI);
    const t = ((43200 * l + tow) % 86400 + 86400) % 86400, F = 1 + 16 * (.53 - E) ** 3, sum = k => n[k] + m * (n[k + 1] + m * (n[k + 2] + m * n[k + 3])), amp = Math.max(0, sum(0)), per = Math.max(72000, sum(4)), x = 2 * Math.PI * (t - 50400) / per; return C * F * (5e-9 + (Math.abs(x) < 1.57 ? amp * (1 - x * x / 2 + x ** 4 / 24) : 0));
  }
  // Meters that the troposphere adds
  function tropo(g, el) { const h = Math.max(0, Math.min(9000, g.alt)), p = 1013.25 * (1 - 2.2557e-5 * h) ** 5.2568, T = 15 - 6.5e-3 * h + 273.16, e = 6.108 * .5 * Math.exp((17.15 * T - 4684) / (T - 38.45)), z = (90 - el) * D; return (.0022768 * p / (1 - .00266 * Math.cos(2 * g.lat * D) - 2.8e-7 * h) + .002277 * (1255 / T + .05) * e) / Math.cos(z); }

  /*
   * The position. obs: [{c, id, range, unc, cn0, mhz}] in meters; t: when they were received, seconds since GPS began; nav: from parse; near: about where, {lat, lon, alt}.
   * {lat, lon, alt, acc, n, rms, sats: [{c, id, az, el, off, out, shift}]} or {why: 'few' | 'orbits' | 'wild'}.
   *   oval: {a, b, dir}: half the length and half the width of the error, in meters, and where its long axis points
   *   off: how many meters the measured distance differs from that to the position found
   *   out: left out of the sum, since it did not agree with the others
   *   shift: how far from the position, toward the satellite, the line lies on which the phone stands by that one satellite, at the same height and clock
   */
  function solve(obs, t, nav, near) {
    const use = []; let bare = 0; const seen = new Set(), second = o => Math.abs(o.mhz - SECOND) < 1 && o.c !== 5;
    for (const o of obs || []) {
      if (!SYS[o.c] || !Number.isFinite(o.range) || o.mhz && !second(o) && (o.mhz < 1550 || o.mhz > 1580) || o.c === 5 && o.mhz > 1565 || o.unc > 60 || o.cn0 < 18) continue; const two = second(o), one = `${o.c}:${o.id}:${two}`; if (seen.has(one)) continue;
      const e = orbit(nav.eph, o.c, o.id, t); if (!e) { bare++; continue; } seen.add(one); let s = t - o.range / C; s -= where(e, s).dt + e.tgd; const w = where(e, s); if (two) w.dt -= e.far || 0; use.push({ ...o, ...w, s, two, ck: `${o.c}${two ? 'b' : 'a'}`, om: SYS[o.c].om }); // the clock of the satellite says when it sent; the delay of the group is in the distance and not in the time
    }
    if (use.length < 3 + new Set(use.map(o => o.ck)).size) return { why: bare > use.length ? 'orbits' : 'few' };
    // The sum; then, while the distances disagree by more than they should, again without the one whose leaving helps most (as receivers do: fault detection and exclusion)
    const out = new Set(); let r = sum(use, nav, near, out);
    // When the place to begin from may be wrong, as when another app has set it, the sum begins under the middle of the satellites instead
    if (r.why || r.chi > 3) { const q = sum(use, nav, null, out); if (!q.why && (r.why || q.chi < r.chi)) r = q; } if (r.why) return r;
    while (r.chi > 3 && r.spare >= 2 && out.size < use.length / 3) {
      let best = null; for (const o of use) if (!out.has(o)) { const q = sum(use, nav, r, new Set([...out, o])); if (!q.why && (!best || q.chi < best.q.chi)) best = { o, q }; }
      if (!best || best.q.chi > r.chi / 2) break; out.add(best.o); r = best.q;
    }
    delete r.chi; delete r.spare; return r;
  }
  // The place on the ground that lies under the middle of the satellites heard
  function under(use) { const m = [0, 1, 2].map(i => use.reduce((s, o) => s + o.p[i], 0)), d = Math.hypot(...m) || 1; return m.map(v => v / d * A); }
  // One sum over the satellites that are not in `out`. Those in it are followed all the same, so that it can be shown how far off they are.
  function sum(use, nav, near, out) {
    let sys = [], P = near ? xyz(near.lat, near.lon, near.alt || 0) : under(use), clk = {}, Q = null, rows = [];
    for (let turn = 0; turn < 18; turn++) {
      const g = geo(P), far = turn < 6; rows = []; // until the place is about right, neither the air nor the horizon is reckoned
      for (const o of use) {
        const d0 = Math.hypot(...o.p.map((v, i) => v - P[i])), th = o.om * d0 / C, q = [o.p[0] * Math.cos(th) + o.p[1] * Math.sin(th), -o.p[0] * Math.sin(th) + o.p[1] * Math.cos(th), o.p[2]]; // the earth turned while the signal was on its way
        const v = q.map((x, i) => x - P[i]), d = Math.hypot(...v), n = enu(g, v), el = Math.asin(n[2] / d) / D, az = (Math.atan2(n[0], n[1]) / D + 360) % 360; let air = 0; if (!far) { if (el < 7) continue; air = tropo(g, el) + iono(nav.ion, g, az, el, o.s % WEEK) * (o.two ? MORE : 1); }
        const sd = Math.hypot(o.unc || 3, 1.5 / Math.sin(Math.max(7, el) * D), o.two && o.c === 1 ? 2 : 0); rows.push({ o, u: v.map(x => x / d), az, el, y: o.range + C * o.dt - air - d - (clk[o.ck] || 0), w: out.has(o) ? 0 : 1 / sd ** 2 });
      }
      sys = [...new Set(rows.filter(r => r.w).map(r => r.o.ck))]; const N = 3 + sys.length, on = rows.filter(r => r.w); if (on.length < N) return { why: 'few' };
      const H = r => [...r.u.map(x => -x), ...sys.map(c => +(c === r.o.ck))], M = Array.from({ length: N }, () => Array(N).fill(0)), b = Array(N).fill(0);
      // those that stand far off the others count less (Huber), once the sum has settled
      const mid = on.map(r => Math.abs(r.y)).sort((x, y) => x - y)[on.length >> 1], lim = turn > 7 ? Math.max(8, 3 * mid) : Infinity;
      for (const r of on) { const h = H(r), w = r.w * Math.min(1, lim / Math.abs(r.y)); r.k = w; for (let i = 0; i < N; i++) { b[i] += w * h[i] * r.y; for (let j = 0; j < N; j++) M[i][j] += w * h[i] * h[j]; } }
      Q = inverse(M); if (!Q) return { why: 'few' }; const x = Q.map(r => r.reduce((s, v, i) => s + v * b[i], 0)); P = P.map((v, i) => v + x[i]); sys.forEach((c, i) => { clk[c] = (clk[c] || 0) + x[3 + i]; });
      if (turn > 9 && Math.hypot(x[0], x[1], x[2]) < .01) break;
    }
    const g = geo(P), on = rows.filter(r => r.w), N = 3 + sys.length, spare = on.length - N, chi = on.reduce((s, r) => s + r.k * r.y * r.y, 0) / Math.max(1, spare), rms = Math.sqrt(on.reduce((s, r) => s + r.y * r.y, 0) / on.length); if (!(g.alt > -1000 && g.alt < 20000)) return { why: 'wild' };
    // the error in the two directions of the ground: what the spread of the satellites makes of the disagreement among them
    // Twice the figure of the sum: the sum takes the errors for chance, but those of reflections and of the air pull many satellites the same way. On a phone's own recording of December 2026 the sum said 4 m and the distance from the reference was 10 m
    const e = enu(g, [Q[0][0], Q[1][0], Q[2][0]]), n = enu(g, [Q[0][1], Q[1][1], Q[2][1]]), u = enu(g, [Q[0][2], Q[1][2], Q[2][2]]), E = enu(g, [e[0], n[0], u[0]]), F = enu(g, [e[1], n[1], u[1]]), acc = spare > 0 ? 2 * Math.sqrt((E[0] + F[1]) * Math.max(1, chi)) : null;
    // The shape of that error on the ground: an oval that holds the place 68 of 100 times, long where the satellites leave it open. dir: the direction of its long axis
    const k = 2 * Math.sqrt(Math.max(1, chi) * -2 * Math.log(.32)), mean = (E[0] + F[1]) / 2, gap = Math.hypot((E[0] - F[1]) / 2, E[1]), oval = spare > 0 ? { a: k * Math.sqrt(mean + gap), b: k * Math.sqrt(Math.max(0, mean - gap)), dir: (Math.atan2(2 * E[1], F[1] - E[0]) / 2 / D + 180) % 180 } : null;
    // each satellite once: by its first frequency, or by the second where the first is not in the sum
    const seen = new Set(), each = rows.filter(r => r.o.ck in clk).sort((a, b) => out.has(a.o) - out.has(b.o) || a.o.two - b.o.two).filter(r => { const k = `${r.o.c}:${r.o.id}`; return !seen.has(k) && seen.add(k); });
    return { ...g, acc, oval, n: new Set(on.map(r => `${r.o.c}:${r.o.id}`)).size, two: on.filter(r => r.o.two).length, rms, chi, spare, sats: each.map(r => ({ c: r.o.c, id: r.o.id, az: r.az, el: r.el, off: r.y, out: out.has(r.o), shift: r.el < 80 ? -r.y / Math.cos(r.el * D) : null })) };
  }
  // The inverse of the sums, with its rows brought to one size first, since clocks and places differ
  function inverse(M) { const s = M.map((r, i) => 1 / Math.sqrt(r[i] || 1)), I = X.invert(M.map((r, i) => r.map((v, j) => v * s[i] * s[j]))); return I && I.map((r, i) => r.map((v, j) => v * s[i] * s[j])); }
  return { fileUrl, parse, orbit, where, xyz, geo, enu, solve, EPOCH, SYS };
});
