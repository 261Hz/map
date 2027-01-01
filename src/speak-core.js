/*
 * A route told by direction and distance, leg after leg, in words that can be read over a radio.
 * After US Army FM 3-25.26, Map Reading and Land Navigation (2001, approved for public release), chapter 11: legs between checkpoints, a feature that runs beside the way (handrail),
 * one that lies across it behind the checkpoint (catching feature), and the digits one by one with the sounds of the international radio alphabet.
 * Only what the map holds is told. Tested in tests/speak.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSpeak on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./travel-core.js'), require('./route-core.js'), require('./card-core.js'));
  else root.PMSpeak = make(root.PMTravel, root.PMRoute, root.PMCard);
})(typeof self !== 'undefined' ? self : this, function (T, K, C) {
  'use strict';
  // The digits in plain English and as they sound on the radio, and the alphabet (ICAO and NATO)
  const PLAIN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], RADIO = ['zero', 'wun', 'too', 'tree', 'fower', 'fife', 'six', 'seven', 'ait', 'niner'];
  // The words for the letters
  const ALPHA = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'.split(' ');
  // Signs one by one: digits, letters, and "decimal" for a point
  const spell = (s, radio) => [...String(s).toUpperCase()].map(c => (/\d/.test(c) ? (radio ? RADIO : PLAIN)[c] : /[A-Z]/.test(c) ? ALPHA[c.charCodeAt(0) - 65] : c === '.' ? 'decimal' : c === '-' ? 'minus' : c === '+' ? 'plus' : c === ',' ? ',' : '')).filter(Boolean).join(' ').replaceAll(' ,', ',');
  // A direction: always three digits, or four in mils
  const azimuth = (v, mils, radio) => spell(mils ? String(Math.round(v * 6400 / 360) % 6400).padStart(4, '0') : String(Math.round(v) % 360).padStart(3, '0'), radio);
  // A distance, rounded as it can be walked: to 10 m, or beyond a kilometer to 100 m. Whole thousands are said as thousands
  function distance(m, radio) { if (m >= 1000) { const k = (Math.round(m / 100) / 10).toFixed(1).replace(/\.0$/, ''); return `${spell(k, radio)} kilometers`; } return `${spell(Math.max(10, Math.round(m / 10) * 10), radio)} meters`; }

  // The line made of few straight legs, none of which leaves the way by more than `off` meters (Douglas and Peucker). Gives the places in the line that stay.
  function checkpoints(line, off) {
    const keep = new Set([0, line.length - 1]), work = [[0, line.length - 1]];
    while (work.length) {
      const [a, z] = work.pop(), kx = 111195 * Math.cos(line[a].lat * Math.PI / 180), X = i => (line[i].lon - line[a].lon) * kx, Y = i => (line[i].lat - line[a].lat) * 111195, x = X(z), y = Y(z), l = x * x + y * y; let far = off, at = -1;
      for (let i = a + 1; i < z; i++) { const u = l ? Math.max(0, Math.min(1, (X(i) * x + Y(i) * y) / l)) : 0, d = Math.hypot(X(i) - x * u, Y(i) - y * u); if (d > far) { far = d; at = i; } } if (at > 0) { keep.add(at); work.push([a, at], [at, z]); }
    }
    return [...keep].sort((a, b) => a - b);
  }

  // The lines on the map by which one can find oneself: what each is. null for the rest
  function feature(t) {
    if (/^(river|stream|canal|tidal_channel)$/.test(t.waterway || '') && !/^(yes|culvert)$/.test(t.tunnel || '')) return t.waterway === 'stream' ? 'stream' : t.waterway === 'canal' ? 'canal' : 'river';
    if (t.natural === 'cliff') return 'cliff'; if (t.natural === 'water') return 'shore'; if (/^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)$/.test(t.highway || '')) return 'road'; if (t.highway === 'track') return 'track'; return null;
  }
  // Meters along from a to b where the two pieces cross, or null. All in meters on a flat sheet
  function cut(a, b, p, q) { const x = b[0] - a[0], y = b[1] - a[1], u = q[0] - p[0], v = q[1] - p[1], d = x * v - y * u; if (Math.abs(d) < 1e-9) return null; const s = ((p[0] - a[0]) * v - (p[1] - a[1]) * u) / d, r = ((p[0] - a[0]) * y - (p[1] - a[1]) * x) / d; return s >= 0 && s <= 1 && r >= 0 && r <= 1 ? s * Math.hypot(x, y) : null; }

  /**
   * The legs of a route. line: its points; ways: the lines of the map round it, or null; norths(p): {decl, conv} there; secs(m): seconds from the start to a distance; ele(p): height or NaN.
   * {m, from, to, az: {mag, grid, true}, sec, climb, over: [{k, name, m}], rail: {k, name, side} | null, stop: {k, name, m} | null}
   */
  function legs(line, { ways, norths = () => ({}), secs, ele, off = 25 } = {}) {
    if (!line || line.length < 2) return []; const at = checkpoints(line, off), cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + K.dist(line[i - 1], line[i]));
    const marks = (ways || []).map(w => ({ k: feature(w.t), name: w.t.name || w.t.ref || '', g: w.g })).filter(w => w.k);
    return at.slice(1).map((z, n) => {
      const a = at[n], A = line[a], B = line[z], kx = 111195 * Math.cos(A.lat * Math.PI / 180), P = p => [(p.lon - A.lon) * kx, (p.lat - A.lat) * 111195], b = P(B), L = Math.hypot(...b) || 1, ux = b[0] / L, uy = b[1] / L, t = T.bearingTo(A, B), nn = norths(A) || {};
      const near = marks.map(w => ({ ...w, p: w.g.map(P) })).filter(w => { const xs = w.p.map(q => q[0]), ys = w.p.map(q => q[1]); return Math.max(...xs) > Math.min(0, b[0]) - 320 && Math.min(...xs) < Math.max(0, b[0]) + 320 && Math.max(...ys) > Math.min(0, b[1]) - 320 && Math.min(...ys) < Math.max(0, b[1]) + 320; });
      // What the way itself crosses between the two checkpoints
      const over = []; for (const w of near) for (let i = a + 1; i <= z; i++) for (let j = 1; j < w.p.length; j++) { const s = cut(P(line[i - 1]), P(line[i]), w.p[j - 1], w.p[j]); if (s != null) { const m = cum[i - 1] + s - cum[a]; if (m > 8 && m < cum[z] - cum[a] - 8 && !over.some(q => Math.abs(q.m - m) < 25 && (q.k === w.k || q.name === w.name))) over.push({ k: w.k, name: w.name, m }); } } over.sort((x, y) => x.m - y.m);
      // What lies across the line within 300 m behind the checkpoint: whoever meets it has gone too far
      let stop = null; const e = [b[0] + ux * 300, b[1] + uy * 300], s0 = [b[0] + ux * 15, b[1] + uy * 15]; for (const w of near) for (let j = 1; j < w.p.length; j++) { const s = cut(s0, e, w.p[j - 1], w.p[j]); if (s != null && (!stop || s + 15 < stop.m)) stop = { k: w.k, name: w.name, m: s + 15 }; }
      // What runs beside the leg on one side, 5 to 80 m away, for more than half of it. The way one walks on is not beside oneself
      let rail = null; if (L >= 150) { const N = 12, by = new Map(); for (let q = 0; q <= N; q++) { const x = b[0] * q / N, y = b[1] * q / N, hit = new Map(); for (const w of near) for (let j = 1; j < w.p.length; j++) { const [x1, y1] = w.p[j - 1], [x2, y2] = w.p[j], l = (x2 - x1) ** 2 + (y2 - y1) ** 2, u = l ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l)) : 0, dx = x1 + (x2 - x1) * u - x, dy = y1 + (y2 - y1) * u - y, d = Math.hypot(dx, dy), side = ux * dy - uy * dx > 0 ? 'left' : 'right', k = `${w.k}|${w.name}|${side}`; if (d < (hit.get(k) ?? 1e9)) hit.set(k, d); } for (const [k, d] of hit) if (d >= 5 && d <= 80) by.set(k, (by.get(k) || 0) + 1); } const best = [...by].sort((x, y) => y[1] - x[1])[0]; if (best && best[1] > N * .6) { const [k, name, side] = best[0].split('|'); rail = { k, name, side }; } }
      const h0 = ele ? ele(A) : NaN, h1 = ele ? ele(B) : NaN;
      return { m: cum[z] - cum[a], straight: L, from: A, to: B, az: { true: t, mag: C.from(t, 'mag', nn), grid: C.from(t, 'grid', nn) }, sec: secs ? secs(cum[z]) - secs(cum[a]) : null, climb: Number.isFinite(h0) && Number.isFinite(h1) ? h1 - h0 : null, over: over.slice(0, 6), rail, stop };
    });
  }

  // The features in words
  const NAME = { stream: 'stream', canal: 'canal', river: 'river', cliff: 'cliff', shore: 'shoreline', road: 'road', track: 'dirt road' }, called = q => `${NAME[q.k]}${q.name ? ` ${q.name}` : ''}`;
  /** One leg as it is said. n: its number from 1; o: {north: 'mag' | 'grid' | 'true', mils, radio, grid: the grid of its end} */
  function say(l, n, o = {}) {
    const north = Number.isFinite(l.az[o.north]) ? o.north : 'true', word = { mag: 'magnetic', grid: 'grid', true: 'true' }[north], s = [`Leg ${spell(n, o.radio)}`, `Azimuth ${azimuth(l.az[north], o.mils, o.radio)} ${o.mils ? 'mils ' : 'degrees '}${word}`, distance(l.m, o.radio)];
    if (l.sec) s.push(`About ${Math.max(1, Math.round(l.sec / 60))} minutes`); if (Math.abs(l.climb) >= 10) s.push(`${l.climb > 0 ? 'Up' : 'Down'} ${spell(Math.round(Math.abs(l.climb) / 5) * 5, o.radio)} meters`); if (l.rail) s.push(`${called(l.rail)} on your ${l.rail.side}`);
    for (const q of l.over) s.push(`Cross ${called(q)} at ${distance(q.m, o.radio)}`); if (l.stop) s.push(`If you reach ${called(l.stop)}, you have gone ${distance(l.stop.m, o.radio)} too far`); if (o.grid) s.push(`End at grid ${spell(o.grid, o.radio)}`); return `${s.map(q => q[0].toUpperCase() + q.slice(1)).join('. ')}.`;
  }
  return { spell, azimuth, distance, checkpoints, feature, legs, say };
});
