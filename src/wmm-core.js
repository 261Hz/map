/* World Magnetic Model 2025: declination, inclination and field strength.
 * Coefficients: NOAA NCEI WMM.COF, epoch 2025.0, released 17 Dec 2024, valid through 2029.
 * Algorithm: spherical harmonics of the WMM Technical Report (NGA / NOAA NCEI). Public domain US Government work.
 * Tested against the official WMM2025 test values in tests/wmm-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMWmm = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const EPOCH = 2025.0, NMAX = 12;
  // n m g h gdot hdot, from the official WMM.COF
  const COF = `1 0 -29351.8 0.0 12.0 0.0
1 1 -1410.8 4545.4 9.7 -21.5
2 0 -2556.6 0.0 -11.6 0.0
2 1 2951.1 -3133.6 -5.2 -27.7
2 2 1649.3 -815.1 -8.0 -12.1
3 0 1361.0 0.0 -1.3 0.0
3 1 -2404.1 -56.6 -4.2 4.0
3 2 1243.8 237.5 0.4 -0.3
3 3 453.6 -549.5 -15.6 -4.1
4 0 895.0 0.0 -1.6 0.0
4 1 799.5 278.6 -2.4 -1.1
4 2 55.7 -133.9 -6.0 4.1
4 3 -281.1 212.0 5.6 1.6
4 4 12.1 -375.6 -7.0 -4.4
5 0 -233.2 0.0 0.6 0.0
5 1 368.9 45.4 1.4 -0.5
5 2 187.2 220.2 0.0 2.2
5 3 -138.7 -122.9 0.6 0.4
5 4 -142.0 43.0 2.2 1.7
5 5 20.9 106.1 0.9 1.9
6 0 64.4 0.0 -0.2 0.0
6 1 63.8 -18.4 -0.4 0.3
6 2 76.9 16.8 0.9 -1.6
6 3 -115.7 48.8 1.2 -0.4
6 4 -40.9 -59.8 -0.9 0.9
6 5 14.9 10.9 0.3 0.7
6 6 -60.7 72.7 0.9 0.9
7 0 79.5 0.0 0.0 0.0
7 1 -77.0 -48.9 -0.1 0.6
7 2 -8.8 -14.4 -0.1 0.5
7 3 59.3 -1.0 0.5 -0.8
7 4 15.8 23.4 -0.1 0.0
7 5 2.5 -7.4 -0.8 -1.0
7 6 -11.1 -25.1 -0.8 0.6
7 7 14.2 -2.3 0.8 -0.2
8 0 23.2 0.0 -0.1 0.0
8 1 10.8 7.1 0.2 -0.2
8 2 -17.5 -12.6 0.0 0.5
8 3 2.0 11.4 0.5 -0.4
8 4 -21.7 -9.7 -0.1 0.4
8 5 16.9 12.7 0.3 -0.5
8 6 15.0 0.7 0.2 -0.6
8 7 -16.8 -5.2 0.0 0.3
8 8 0.9 3.9 0.2 0.2
9 0 4.6 0.0 0.0 0.0
9 1 7.8 -24.8 -0.1 -0.3
9 2 3.0 12.2 0.1 0.3
9 3 -0.2 8.3 0.3 -0.3
9 4 -2.5 -3.3 -0.3 0.3
9 5 -13.1 -5.2 0.0 0.2
9 6 2.4 7.2 0.3 -0.1
9 7 8.6 -0.6 -0.1 -0.2
9 8 -8.7 0.8 0.1 0.4
9 9 -12.9 10.0 -0.1 0.1
10 0 -1.3 0.0 0.1 0.0
10 1 -6.4 3.3 0.0 0.0
10 2 0.2 0.0 0.1 0.0
10 3 2.0 2.4 0.1 -0.2
10 4 -1.0 5.3 0.0 0.1
10 5 -0.6 -9.1 -0.3 -0.1
10 6 -0.9 0.4 0.0 0.1
10 7 1.5 -4.2 -0.1 0.0
10 8 0.9 -3.8 -0.1 -0.1
10 9 -2.7 0.9 0.0 0.2
10 10 -3.9 -9.1 0.0 0.0
11 0 2.9 0.0 0.0 0.0
11 1 -1.5 0.0 0.0 0.0
11 2 -2.5 2.9 0.0 0.1
11 3 2.4 -0.6 0.0 0.0
11 4 -0.6 0.2 0.0 0.1
11 5 -0.1 0.5 -0.1 0.0
11 6 -0.6 -0.3 0.0 0.0
11 7 -0.1 -1.2 0.0 0.1
11 8 1.1 -1.7 -0.1 0.0
11 9 -1.0 -2.9 -0.1 0.0
11 10 -0.2 -1.8 -0.1 0.0
11 11 2.6 -2.3 -0.1 0.0
12 0 -2.0 0.0 0.0 0.0
12 1 -0.2 -1.3 0.0 0.0
12 2 0.3 0.7 0.0 0.0
12 3 1.2 1.0 0.0 -0.1
12 4 -1.3 -1.4 0.0 0.1
12 5 0.6 0.0 0.0 0.0
12 6 0.6 0.6 0.1 0.0
12 7 0.5 -0.1 0.0 0.0
12 8 -0.1 0.8 0.0 0.0
12 9 -0.4 0.1 0.0 0.0
12 10 -0.2 -1.0 -0.1 0.0
12 11 -1.3 0.1 0.0 0.0
12 12 -0.7 0.2 -0.1 -0.1`;
  const G = [], H = [], GD = [], HD = [];
  for (let n = 0; n <= NMAX; n++) { G[n] = []; H[n] = []; GD[n] = []; HD[n] = []; for (let m = 0; m <= n; m++) G[n][m] = H[n][m] = GD[n][m] = HD[n][m] = 0; }
  for (const line of COF.split('\n')) { const p = line.trim().split(/\s+/).map(Number); G[p[0]][p[1]] = p[2]; H[p[0]][p[1]] = p[3]; GD[p[0]][p[1]] = p[4]; HD[p[0]][p[1]] = p[5]; }

  const A = 6378.137, B = 6356.7523142, RE = 6371.2; // WGS 84 km, WMM reference radius km
  const RAD = Math.PI / 180;

  function yearOf(ms) {
    const d = new Date(ms), y = d.getUTCFullYear();
    const start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
    return y + (ms - start) / (end - start);
  }

  // NOAA geomagc: convert Schmidt coefficients to un-normalised, then recurse Legendre functions.
  // Algorithm as published in the WMM software (public domain US Government work).
  const C = [], CD = [], SN = [], K = [];
  for (let i = 0; i <= NMAX; i++) { C[i] = []; CD[i] = []; SN[i] = []; K[i] = []; for (let j = 0; j <= NMAX; j++) C[i][j] = CD[i][j] = SN[i][j] = K[i][j] = 0; }
  for (let n = 1; n <= NMAX; n++) for (let m = 0; m <= n; m++) {
    C[m][n] = G[n][m]; CD[m][n] = GD[n][m];
    if (m) { C[n][m - 1] = H[n][m]; CD[n][m - 1] = HD[n][m]; }
  }
  SN[0][0] = 1;
  for (let n = 1; n <= NMAX; n++) {
    SN[0][n] = SN[0][n - 1] * (2 * n - 1) / n;
    let j = 2;
    for (let m = 0; m <= n; m++) {
      K[m][n] = (((n - 1) * (n - 1)) - (m * m)) / ((2 * n - 1) * (2 * n - 3) || 1);
      if (m > 0) {
        SN[m][n] = SN[m - 1][n] * Math.sqrt(((n - m + 1) * j) / (n + m));
        j = 1;
        C[n][m - 1] *= SN[m][n]; CD[n][m - 1] *= SN[m][n];
      }
      C[m][n] *= SN[m][n]; CD[m][n] *= SN[m][n];
    }
  }
  K[1][1] = 0;

  function field(lat, lon, hKm, year) {
    const dt = (year ?? yearOf(Date.now())) - EPOCH;
    const alt = hKm || 0;
    const rlat = lat * RAD, rlon = lon * RAD;
    const srlat = Math.sin(rlat), crlat = Math.cos(rlat), srlat2 = srlat * srlat, crlat2 = crlat * crlat;
    const a2 = A * A, b2 = B * B, c2 = a2 - b2, a4 = a2 * a2, b4 = b2 * b2, c4 = a4 - b4;
    const q = Math.sqrt(a2 - c2 * srlat2), q1 = alt * q;
    const q2 = ((q1 + a2) / (q1 + b2)) ** 2;
    const ct = srlat / Math.sqrt(q2 * crlat2 + srlat2), st = Math.sqrt(Math.max(0, 1 - ct * ct));
    const r = Math.sqrt(alt * alt + 2 * q1 + (a4 - c4 * srlat2) / (q * q));
    const d = Math.sqrt(a2 * crlat2 + b2 * srlat2);
    const ca = (alt + d) / r, sa = c2 * crlat * srlat / (r * d);
    const sp = [0, Math.sin(rlon)], cp = [1, Math.cos(rlon)];
    for (let m = 2; m <= NMAX; m++) { sp[m] = sp[1] * cp[m - 1] + cp[1] * sp[m - 1]; cp[m] = cp[1] * cp[m - 1] - sp[1] * sp[m - 1]; }
    const P = [], DP = [], PP = [1];
    for (let i = 0; i <= NMAX; i++) { P[i] = []; DP[i] = []; for (let j = 0; j <= NMAX; j++) P[i][j] = DP[i][j] = 0; }
    P[0][0] = 1;
    let ar = (RE / r) ** 2, br = 0, bt = 0, bp = 0, bpp = 0;
    for (let n = 1; n <= NMAX; n++) {
      ar *= RE / r;
      for (let m = 0; m <= n; m++) {
        if (n === m) { P[m][n] = st * P[m - 1][n - 1]; DP[m][n] = st * DP[m - 1][n - 1] + ct * P[m - 1][n - 1]; }
        else if (n === 1 && m === 0) { P[m][n] = ct * P[m][n - 1]; DP[m][n] = ct * DP[m][n - 1] - st * P[m][n - 1]; }
        else if (n > 1 && n !== m) {
          if (m > n - 2) { P[m][n - 2] = 0; DP[m][n - 2] = 0; }
          P[m][n] = ct * P[m][n - 1] - K[m][n] * P[m][n - 2];
          DP[m][n] = ct * DP[m][n - 1] - st * P[m][n - 1] - K[m][n] * DP[m][n - 2];
        }
        const tcg = C[m][n] + dt * CD[m][n], tch = m ? C[n][m - 1] + dt * CD[n][m - 1] : 0;
        const temp1 = m === 0 ? tcg * cp[m] : tcg * cp[m] + tch * sp[m];
        const temp2 = m === 0 ? tcg * sp[m] : tcg * sp[m] - tch * cp[m];
        const par = ar * P[m][n];
        bt -= ar * temp1 * DP[m][n];
        bp += m * temp2 * par;
        br += (n + 1) * temp1 * par;
        if (st === 0 && m === 1) {
          PP[n] = n === 1 ? PP[n - 1] : ct * PP[n - 1] - K[m][n] * PP[n - 2];
          bpp += m * temp2 * ar * PP[n];
        }
      }
    }
    bp = st === 0 ? bpp : bp / st;
    const X = -bt * ca - br * sa, Y = bp, Z = bt * sa - br * ca;
    const Hor = Math.hypot(X, Y), F = Math.hypot(Hor, Z);
    return { X, Y, Z, H: Hor, F, D: Math.atan2(Y, X) / RAD, I: Math.atan2(Z, Hor) / RAD, year: year ?? yearOf(Date.now()) };
  }

  function declination(lat, lon, hM, ms) {
    const f = field(lat, lon, (hM || 0) / 1000, yearOf(ms ?? Date.now()));
    return f.D;
  }

  return { field, declination, yearOf, EPOCH, NMAX };
});
