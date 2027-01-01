/*
 * Where in the world this is, and what that changes for someone who needs help: the country, its emergency numbers, and the ways of writing a place that its rescuers and its maps use.
 * All of it is worked out on the phone, with no signal. The borders come from country-coder (ISC license), the numbers from emergency-data.js.
 * Tested in tests/country.test.js against the PROJ library.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMCountry on the page
  if (typeof module === 'object' && module.exports) module.exports = make;
  else root.PMCountry = make(root.countryCoder, root.PM_ECC);
})(typeof self !== 'undefined' ? self : this, function (CC, ECC) {
  'use strict';
  // Degrees to radians, and the two measures of the ellipsoid WGS 84
  const D = Math.PI / 180, WGS = { a: 6378137, f: 1 / 298.257223563 };

  // Countries where the phone itself sends its place with an emergency call (Advanced Mobile Location), as listed in October 2024. part: only some of the call centers.
  const AML = new Set('AU AT BE BR BG HR CZ DK EE FI FR DE GR HU IS IE LV LT MY MX MD ME NL NZ MK NO PH PT RO SK SI ES SE CH AE GB US'.split(' ')), AML_PART = new Set(['MX', 'US', 'DE']);

  /** The country or territory at a place: {iso, left: drives on the left, mph, feet}. null over the open sea. */
  function at(lat, lon) {
    const p = [lon, lat], f = CC.feature(p, { level: 'territory' }) || CC.feature(p); if (!f) return null; const own = CC.feature(p), q = f.properties.iso1A2, iso = ECC[q] ? q : own?.properties.iso1A2; if (!iso) return null;
    return { iso, iso3: (CC.feature(iso) || own || f).properties.iso1A3 || '', left: CC.driveSide(p) === 'left', mph: CC.roadSpeedUnit(p) === 'mph', feet: CC.roadHeightUnit(p) === 'ft' };
  }
  // The services behind the letters in emergency-data.js
  const SERVICE = ['p', 'a', 'f', 'r', 'm'];
  /** The numbers of a country: [{n, for: ['p', 'a', …]}], and last the one to try when they do not answer, with an empty list. */
  function numbers(iso) {
    const c = ECC[iso]; if (!c) return [{ n: '112', for: [] }];
    const l = c[0].map(([n, s]) => ({ n, for: SERVICE.filter(k => s.includes(k)) })).filter(q => q.for.length); if (c[1] && !l.some(q => q.n === c[1])) l.push({ n: c[1], for: [] }); return l;
  }
  // Does the phone send its place by itself there? 'yes', 'part' or '' when it is not known to
  const sends = iso => (AML.has(iso) ? AML_PART.has(iso) ? 'part' : 'yes' : '');

  // ---------- ways of writing a place ----------
  // Degrees and minutes with two decimals, as search and rescue aircraft use them: 41° 14.25′ N
  function minutes(lat, lon) {
    const one = (v, p, m) => { const c = Math.round(Math.abs(v) * 6000), d = Math.floor(c / 6000); return `${d}° ${((c - d * 6000) / 100).toFixed(2).padStart(5, '0')}′ ${v < 0 ? m : p}`; }; return `${one(lat, 'N', 'S')}, ${one(lon, 'E', 'W')}`;
  }
  // A Plus Code of ten signs, about 14 meters (Open Location Code, Google, Apache License 2.0)
  function plus(lat, lon) {
    const A = '23456789CFGHJMPQRVWX'; let y = Math.min(Math.floor((Math.max(-90, Math.min(90, lat)) + 90) * 8000 + 1e-6), 180 * 8000 - 1), x = Math.floor((((lon + 180) % 360 + 360) % 360) * 8000 + 1e-6), s = '';
    for (let i = 0; i < 5; i++) { s = A[y % 20] + A[x % 20] + s; y = Math.floor(y / 20); x = Math.floor(x / 20); } return `${s.slice(0, 8)}+${s.slice(8)}`;
  }

  // A place on WGS 84 moved to another ellipsoid: three shifts in meters, three turns in seconds of arc (position vector), and a scale in millionths
  function shift(lat, lon, to, [dx, dy, dz, rx, ry, rz, s]) {
    const e2 = WGS.f * (2 - WGS.f), N = WGS.a / Math.sqrt(1 - e2 * Math.sin(lat * D) ** 2), x = N * Math.cos(lat * D) * Math.cos(lon * D), y = N * Math.cos(lat * D) * Math.sin(lon * D), z = N * (1 - e2) * Math.sin(lat * D), S = D / 3600, k = 1 + s * 1e-6;
    const X = dx + k * (x - rz * S * y + ry * S * z), Y = dy + k * (rz * S * x + y - rx * S * z), Z = dz + k * (-ry * S * x + rx * S * y + z), E2 = to.f * (2 - to.f), p = Math.hypot(X, Y); let u = Math.atan2(Z, p * (1 - E2));
    for (let i = 0; i < 6; i++) u = Math.atan2(Z + E2 * to.a / Math.sqrt(1 - E2 * Math.sin(u) ** 2) * Math.sin(u), p); return [u / D, Math.atan2(Y, X) / D];
  }
  // The transverse Mercator projection, by Krüger's series, which holds to a millimeter. g: {a, f, lat0, lon0, k, e, n}
  function mercator(lat, lon, g) {
    const n = g.f / (2 - g.f), A = g.a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], c = 2 * Math.sqrt(n) / (1 + n);
    const go = (la, lo) => { const s = Math.sin(la * D), t = Math.sinh(Math.atanh(s) - c * Math.atanh(c * s)), l = (lo - g.lon0) * D, xi = Math.atan2(t, Math.cos(l)), et = Math.asinh(Math.sin(l) / Math.hypot(t, Math.cos(l))); return [A * (et + al.reduce((q, a, i) => q + a * Math.cos(2 * (i + 1) * xi) * Math.sinh(2 * (i + 1) * et), 0)), A * (xi + al.reduce((q, a, i) => q + a * Math.sin(2 * (i + 1) * xi) * Math.cosh(2 * (i + 1) * et), 0))]; };
    const [x, y] = go(lat, lon), [, y0] = go(g.lat0, g.lon0); return [g.e + g.k * x, g.n + g.k * (y - y0)];
  }
  // The grid of the Ordnance Survey: its ellipsoid (Airy 1830), its projection, and the shift published for it, good to about five meters
  const OS = { a: 6377563.396, f: 1 / 299.3249646, lat0: 49, lon0: -2, k: .9996012717, e: 400000, n: -100000 }, OS_SHIFT = [-446.448, 125.157, -542.06, -.1502, -.247, -.8421, 20.4894];
  // Great Britain: two letters and five digits each way; null outside it
  function british(lat, lon) {
    const [e, n] = mercator(...shift(lat, lon, OS, OS_SHIFT), OS); if (!(e >= 0 && e < 700000 && n >= 0 && n < 1300000)) return null;
    const E = Math.floor(e / 100000), N = Math.floor(n / 100000); let a = 19 - N - (19 - N) % 5 + Math.floor((E + 10) / 5), b = (19 - N) * 5 % 25 + E % 5; if (a > 7) a++; if (b > 7) b++; // the letter I is not used
    const five = v => String(Math.floor(v % 100000)).padStart(5, '0'); return `${String.fromCharCode(65 + a, 65 + b)} ${five(e)} ${five(n)}`;
  }
  // The Israeli grid (ITM): GRS 80, with the shift in use for it, good to a few meters. Six digits each way
  const IL = { a: 6378137, f: 1 / 298.257222101, lat0: 31.7343936111111, lon0: 35.2045169444444, k: 1.0000067, e: 219529.584, n: 626907.39 };
  // East and north in meters, as they stand at the edge of an Israeli map
  const israeli = (lat, lon) => mercator(...shift(lat, lon, IL, [24.0024, 17.1032, 17.8444, .33077, 1.85269, -1.66969, -5.4248]), IL).map(v => String(Math.round(v)).padStart(6, '0')).join(' / ');
  // The Swiss grid (LV95), by swisstopo's own approximate formulas, good to about a meter
  function swiss(lat, lon) {
    const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000, e = 2600072.37 + 211455.93 * l - 10938.51 * l * p - .36 * l * p * p - 44.54 * l ** 3, n = 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3;
    return [e, n].map(v => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, ' ')).join(' / ');
  }
  // Maps made in mainland China stand some hundreds of meters beside the satellites' place, on purpose (GCJ-02). This is the formula that is commonly used for it; it agrees with their maps to some meters.
  function chinese(lat, lon) {
    const x = lon - 105, y = lat - 35, P = Math.PI, a = 6378245, ee = .00669342162296594323, w = (20 * Math.sin(6 * x * P) + 20 * Math.sin(2 * x * P)) * 2 / 3, r = Math.sqrt(Math.abs(x));
    let la = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * r + w + (20 * Math.sin(y * P) + 40 * Math.sin(y / 3 * P)) * 2 / 3 + (160 * Math.sin(y / 12 * P) + 320 * Math.sin(y * P / 30)) * 2 / 3;
    let lo = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * r + w + (20 * Math.sin(x * P) + 40 * Math.sin(x / 3 * P)) * 2 / 3 + (150 * Math.sin(x / 12 * P) + 300 * Math.sin(x / 30 * P)) * 2 / 3;
    const m = 1 - ee * Math.sin(lat * D) ** 2, q = Math.sqrt(m); la = la * 180 / (a * (1 - ee) / (m * q) * P); lo = lo * 180 / (a / q * Math.cos(lat * D) * P); return { lat: lat + la, lon: lon + lo };
  }
  /** The country's own way of writing a place: {k: 'os' | 'itm' | 'lv95' | 'gcj', s}, or null where the app knows none */
  function local(iso, lat, lon) {
    if (iso === 'GB' || iso === 'IM') { const s = british(lat, lon); return s && lon > -8 && !(lat < 55.4 && lat > 54 && lon < -5.3) ? { k: 'os', s } : null; } // Northern Ireland has the Irish grid
    if (iso === 'IL' || iso === 'PS') return { k: 'itm', s: israeli(lat, lon) }; if (iso === 'CH' || iso === 'LI') return { k: 'lv95', s: swiss(lat, lon) };
    if (iso === 'CN') { const q = chinese(lat, lon); return { k: 'gcj', s: `${q.lat.toFixed(5)}, ${q.lon.toFixed(5)}` }; } return null;
  }
  return { at, numbers, sends, minutes, plus, british, israeli, swiss, chinese, local };
});
