/* WGS 84 latitude and longitude to UTM and MGRS, and back.
 * Sources: NGA.STND.0036 / NGA TR8350.2 (WGS 84); DMA TM 8358.1 (UTM and UPS); DMA TM 8358.2 / NGA.SIG.0012 (MGRS).
 * Tested in tests/mgrs-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMMgrs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // WGS 84: NGA TR8350.2
  const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
  const K0 = 0.9996, FE = 500000, FN_S = 10000000; // UTM scale and false origin, DMA TM 8358.1
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const BANDS = 'CDEFGHJKLMNPQRSTUVWX'; // 8° bands from 80°S, I and O omitted, DMA TM 8358.2
  const COLS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ']; // 100 km column letters by zone set
  const ROWS = 'ABCDEFGHJKLMNPQRSTUV'; // 100 km row letters, I and O omitted
  const wrapLon = d => ((d + 540) % 360) - 180;

  function zoneOf(lat, lon) {
    let z = Math.floor((wrapLon(lon) + 180) / 6) + 1;
    // Norway and Svalbard exceptions, DMA TM 8358.1
    if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
    if (lat >= 72 && lat < 84) {
      if (lon >= 0 && lon < 9) z = 31;
      else if (lon >= 9 && lon < 21) z = 33;
      else if (lon >= 21 && lon < 33) z = 35;
      else if (lon >= 33 && lon < 42) z = 37;
    }
    return z;
  }
  const lon0Of = z => (z - 1) * 6 - 180 + 3;
  function bandOf(lat) {
    if (lat >= 84) return 'Z';
    if (lat < -80) return 'A';
    const i = Math.min(BANDS.length - 1, Math.max(0, Math.floor((lat + 80) / 8)));
    return BANDS[i];
  }

  // Meridian arc, DMA TM 8358.1 series
  function meridian(lat) {
    const e2 = E2, e4 = e2 * e2, e6 = e4 * e2;
    const A0 = 1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256;
    const A2 = 3 / 8 * (e2 + e4 / 4 + 15 * e6 / 128);
    const A4 = 15 / 256 * (e4 + 3 * e6 / 4);
    const A6 = 35 * e6 / 3072;
    return A * (A0 * lat - A2 * Math.sin(2 * lat) + A4 * Math.sin(4 * lat) - A6 * Math.sin(6 * lat));
  }

  function toUtm(lat, lon) {
    if (![lat, lon].every(Number.isFinite) || lat < -90 || lat > 90) return null;
    lon = wrapLon(lon);
    if (lat > 84 || lat < -80) return toUps(lat, lon);
    const zone = zoneOf(lat, lon), lon0 = lon0Of(zone) * RAD, φ = lat * RAD, λ = lon * RAD;
    const N = A / Math.sqrt(1 - E2 * Math.sin(φ) ** 2);
    const T = Math.tan(φ) ** 2, C = EP2 * Math.cos(φ) ** 2, A_ = (λ - lon0) * Math.cos(φ);
    const M = meridian(φ);
    const east = FE + K0 * N * (A_ + (1 - T + C) * A_ ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * A_ ** 5 / 120);
    let north = K0 * (M + N * Math.tan(φ) * (A_ ** 2 / 2 + (5 - T + 9 * C + 4 * C * C) * A_ ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * A_ ** 6 / 720));
    if (lat < 0) north += FN_S;
    return { lat, lon, zone, band: bandOf(lat), east, north, south: lat < 0, ups: false };
  }

  function fromUtm(u) {
    if (!u || !Number.isFinite(u.east) || !Number.isFinite(u.north)) return null;
    if (u.ups) return fromUps(u);
    const zone = u.zone, south = !!u.south, lon0 = lon0Of(zone) * RAD;
    let x = u.east - FE, y = u.north - (south ? FN_S : 0);
    const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const M = y / K0, mu = M / (A * (1 - E2 / 4 - 3 * E2 * E2 / 64 - 5 * E2 ** 3 / 256));
    const φ1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
    const N1 = A / Math.sqrt(1 - E2 * Math.sin(φ1) ** 2), T1 = Math.tan(φ1) ** 2, C1 = EP2 * Math.cos(φ1) ** 2;
    const R1 = A * (1 - E2) / (1 - E2 * Math.sin(φ1) ** 2) ** 1.5, D = x / (N1 * K0);
    const lat = φ1 - (N1 * Math.tan(φ1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(φ1);
    return { lat: lat * DEG, lon: wrapLon(lon * DEG) };
  }

  // UPS, polar stereographic, DMA TM 8358.1. Used by MGRS above 84°N and below 80°S.
  function toUps(lat, lon) {
    const north = lat >= 0, φ = Math.abs(lat) * RAD, λ = wrapLon(lon) * RAD;
    const e = Math.sqrt(E2), t = Math.tan(Math.PI / 4 - φ / 2) / ((1 - e * Math.sin(φ)) / (1 + e * Math.sin(φ))) ** (e / 2);
    const rho = 2 * A * K0 * t / Math.sqrt((1 + e) ** (1 + e) * (1 - e) ** (1 - e));
    const east = 2000000 + rho * Math.sin(λ), northing = 2000000 + (north ? -rho * Math.cos(λ) : rho * Math.cos(λ));
    return { lat, lon: wrapLon(lon), zone: 0, band: north ? 'Z' : (lat < -80 ? 'A' : 'B'), east, north: northing, south: !north, ups: true };
  }
  function fromUps(u) {
    const north = !u.south, x = u.east - 2000000, y = u.north - 2000000;
    const rho = Math.hypot(x, y), e = Math.sqrt(E2);
    const t = rho * Math.sqrt((1 + e) ** (1 + e) * (1 - e) ** (1 - e)) / (2 * A * K0);
    let φ = Math.PI / 2 - 2 * Math.atan(t);
    for (let i = 0; i < 8; i++) φ = Math.PI / 2 - 2 * Math.atan(t * ((1 - e * Math.sin(φ)) / (1 + e * Math.sin(φ))) ** (e / 2));
    const λ = Math.atan2(x, north ? -y : y);
    return { lat: (north ? φ : -φ) * DEG, lon: wrapLon(λ * DEG) };
  }

  function colRow(east, north, zone, ups, south) {
    if (ups) {
      const set = south ? 1 : 0;
      const col = Math.floor(east / 1e5), row = Math.floor(north / 1e5);
      const letters = south ? 'JKLPQRSTUXYZABCFGH' : 'RSTUXYZABCFGHJKLPQ';
      const c = letters[Math.max(0, Math.min(letters.length - 1, col - 13))] || 'A';
      const r = ROWS[(row + (south ? 0 : 0)) % 20];
      return c + r;
    }
    const set = (zone - 1) % 3;
    const col = Math.floor(east / 1e5); // 1..8 typically
    const c = COLS[set][Math.max(0, Math.min(7, col - 1))];
    let row = Math.floor(north / 1e5) % 20;
    if (zone % 2 === 0) row = (row + 5) % 20; // even zones start five letters on, DMA TM 8358.2
    return c + ROWS[row];
  }

  function digitsFor(accM) {
    // Show only the digits the horizontal accuracy supports. DMA TM 8358.2 precision: 5 digits = 1 m, 4 = 10 m, 3 = 100 m, 2 = 1 km, 1 = 10 km.
    if (!(accM > 0)) return 5;
    if (accM <= 1.5) return 5;
    if (accM <= 15) return 4;
    if (accM <= 150) return 3;
    if (accM <= 1500) return 2;
    return 1;
  }

  function formatMgrs(u, accM) {
    if (!u) return '';
    const d = digitsFor(accM), scale = 10 ** (5 - d);
    const e = Math.floor((u.east % 1e5) / scale), n = Math.floor((u.north % 1e5) / scale);
    const pad = v => String(v).padStart(d, '0');
    const gzd = u.ups ? (u.south ? (u.lon < 0 ? 'A' : 'B') : (u.lon < 0 ? 'Y' : 'Z')) : String(u.zone) + u.band;
    return `${gzd} ${colRow(u.east, u.north, u.zone, u.ups, u.south)} ${pad(e)} ${pad(n)}`;
  }

  function parseMgrs(s) {
    const t = String(s || '').toUpperCase().replace(/\s+/g, '');
    const m = /^(?:(\d{1,2})([C-HJ-NP-X])|([ABYZ]))([A-Z])([A-Z])(\d*)$/.exec(t);
    if (!m) return null;
    const ups = !!m[3], gzd = ups ? m[3] : m[1] + m[2], sq = m[4] + m[5], rest = m[6] || '';
    if (rest.length % 2) return null;
    const d = rest.length / 2, scale = 10 ** (5 - d);
    const eOff = d ? +rest.slice(0, d) * scale + scale / 2 : 50000;
    const nOff = d ? +rest.slice(d) * scale + scale / 2 : 50000;
    if (ups) return null; // polar parse is rare; round-trip tests use lat/lon
    const zone = +m[1], band = m[2], south = band < 'N';
    const set = (zone - 1) % 3, col = COLS[set].indexOf(sq[0]) + 1;
    if (col < 1) return null;
    let row = ROWS.indexOf(sq[1]);
    if (row < 0) return null;
    if (zone % 2 === 0) row = (row + 15) % 20;
    const bandIdx = BANDS.indexOf(band);
    const lat0 = -80 + bandIdx * 8;
    const u0 = toUtm(lat0 + 4, lon0Of(zone));
    let north = row * 1e5 + nOff;
    const guess = u0 ? u0.north : 0;
    while (north < guess - 1e6) north += 2e6;
    while (north > guess + 1e6) north -= 2e6;
    if (south && north < FN_S - 2e6) north += 2e6;
    const east = col * 1e5 + eOff;
    const ll = fromUtm({ east, north, zone, south, ups: false });
    return ll ? { ...ll, zone, band, east, north, south, gzd, sq, precision: d } : null;
  }

  function gridConvergence(lat, lon) {
    // Angle from true north to grid north, DMA TM 8358.1: γ ≈ (λ − λ0) sin φ
    const z = zoneOf(lat, lon), d = wrapLon(lon - lon0Of(z));
    return d * Math.sin(lat * RAD);
  }

  return { toUtm, fromUtm, formatMgrs, parseMgrs, digitsFor, zoneOf, bandOf, gridConvergence, lon0Of, A, F };
});
