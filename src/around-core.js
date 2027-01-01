/*
 * What sends by Bluetooth and Wi-Fi close by: how far, whether it comes closer or goes away, how fast, and from which side. All of it is inferred from strength, and each figure is given with its bounds.
 *  - distance: from how strong it is; of a sender that does not tell its power the power is taken as unknown within some 10 dB, which makes the bounds wide;
 *  - speed: from how quickly the strength changes at that distance. It is the speed toward you or away, and holds your own walking too;
 *  - side: one turns round once, and the body shades each sender when it is behind. Only for what stands still meanwhile;
 *  - speed and way past two phones: the same sender is strongest at one and then at the other, and how far they stand apart is known.
 * Addresses are kept while they are heard and forty seconds more, in memory only. Tested in tests/around.test.js.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMAround = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, KEEP = 40000, SPAN = 8000, SLOW = 20000, ALIKE = Math.sqrt(3), N = [2, 3.5], MID = 2.7; // ALIKE: readings half alike from second to second widen the scatter of a slope; N: dB/10 for ten times as far, in the open and past walls and bodies
  const ONE = -59, LOOSE = 12; // dBm at a meter of an ordinary Bluetooth sender, and the scatter when its power is not told: antennas and pockets differ by that much
  const WITH = 250; // meters: twice what a phone's Bluetooth or a car's Wi-Fi reaches on a street, in front and behind
  // What a sender says it is: the group of its appearance, by Bluetooth's Assigned Numbers, 2.6
  const LOOK = { 1: 'phone', 2: 'computer', 3: 'watch', 5: 'screen', 7: 'glasses', 8: 'tag', 9: 'tag', 10: 'audio', 13: 'sport', 17: 'sport', 18: 'bike', 33: 'audio', 34: 'audio', 35: 'car', 37: 'audio' };
  const what = look => (look == null ? null : LOOK[look >> 6] || null);
  // The makers that are met most, by the same list; others are not named
  const MAKER = { 0x004C: 'Apple', 0x0075: 'Samsung', 0x00E0: 'Google', 0x0006: 'Microsoft', 0x022B: 'Tesla', 0x0087: 'Garmin' };
  /** Bounds of distance by strength, 68 of 100: {m, lo, hi, guess: true} for a sender that tells no power */
  const guess = dbm => { const m = 10 ** ((ONE - dbm) / (10 * MID)), f = 10 ** (LOOSE / (10 * MID)); return { m, lo: m / f, hi: m * f, guess: true }; };
  /** The slope of a strength: {b: dB a second, se, n, span: s, last} over the last eight seconds, or null */
  function slope(l, now, span = SPAN, age = 3500) {
    const q = l.filter(p => now - p[0] <= span); if (q.length < 4 || q[q.length - 1][0] - q[0][0] < 3000 || now - q[q.length - 1][0] > age) return null; const n = q.length, mt = q.reduce((a, p) => a + p[0], 0) / n, my = q.reduce((a, p) => a + p[1], 0) / n; let xx = 0, xy = 0, rr = 0;
    for (const [t, y] of q) { const x = (t - mt) / 1000; xx += x * x; xy += x * (y - my); } const b = xy / xx; for (const [t, y] of q) rr += (y - my - b * (t - mt) / 1000) ** 2; const sd = Math.max(1.5, Math.sqrt(rr / Math.max(1, n - 2))); return { b, se: ALIKE * sd / Math.sqrt(xx), n, span: (q[n - 1][0] - q[0][0]) / 1000, last: my + b * (q[n - 1][0] - mt) / 1000 };
  }
  /** Which way: 'closer' | 'away' when the slope stands out three times over and makes 9 dB, which is half or double the distance and more; else 'steady', or null when too little was heard */
  const trend = s => (!s ? null : Math.abs(s.b) > 3 * s.se && Math.abs(s.b) * s.span >= 9 ? s.b > 0 ? 'closer' : 'away' : 'steady');
  /** How fast toward or away: {lo, hi} in m/s, by slope and distance. dr/dt = r · b · ln 10 / (10 n) */
  function pace(s, d) { if (!s || !d) return null; const k = Math.LN10 / 10, b = Math.abs(s.b), lo = d.lo * Math.max(0, b - s.se) * k / N[1], hi = Math.min(60, d.hi * (b + s.se) * k / N[0]); return hi > lo ? { lo, hi } : null; }

  // Wi-Fi is looked for every four seconds at most, Bluetooth comes every second: the same number of readings needs a longer time
  const run = (e, now) => (e.kind === 'wifi' ? slope(e.l, now, SLOW, 9000) : slope(e.l, now));
  /*
   * What is said of one: the same way at two readings in a row, and one that comes is also louder than it was before these eight seconds. Without this, forty phones that lie still would give some hundred false calls in ten minutes (tests/around.test.js).
   */
  function said(e) {
    const now = e.l[e.l.length - 1][0], s = run(e, now), long = e.kind === 'wifi' ? SLOW : SPAN; let r = trend(s); if (r === 'closer' && e.l.some(p => now - p[0] > long && p[1] > s.last - 2)) r = 'steady'; const two = r === e.raw; e.raw = r; e.word = (r === 'closer' || r === 'away') && !two ? 'steady' : r;
  }

  function book() {
    const all = new Map(); return {
      /** list: [{id, t, dbm or mean, kind, name, look, co}] */
      hear(list, kind) { for (const q of list || []) { const y = Number.isFinite(q.mean) ? q.mean : q.dbm; if (!Number.isFinite(y) || !Number.isFinite(q.t)) continue; let e = all.get(q.id); if (!e) all.set(q.id, e = { id: q.id, kind, l: [], az: null }); e.name = q.name || e.name || ''; if (q.look != null) e.look = q.look; if (q.co != null) e.co = q.co; if (q.busy != null) e.busy = q.busy; if (!e.l.length || q.t > e.l[e.l.length - 1][0]) { e.l.push([q.t, y]); while (q.t - e.l[0][0] > KEEP) e.l.shift(); said(e); } } },
      /** What is here now. dist(id): bounds from elsewhere, {m, lo, hi}, or null. gone(t): meters in a straight line that one has come since t; what is still heard after WITH meters travels along, since no such sender reaches so far. Those that come closer stand first, then by distance */
      now(now, dist = () => null, gone = () => 0) {
        const out = []; for (const [id, e] of all) { const last = e.l[e.l.length - 1]; if (!last || now - last[0] > KEEP) { all.delete(id); continue; } const near = e.l.filter(p => last[0] - p[0] <= 3000), dbm = near.reduce((a, p) => a + p[1], 0) / near.length, d = dist(id) || guess(dbm), s = run(e, now), tr = s ? e.word : null;
          const along = gone(e.l[0][0]) > WITH && now - last[0] < 5000; out.push({ id, along, kind: e.kind, name: e.name, look: e.look ?? null, co: e.co ?? null, busy: e.busy ?? null, dbm, d, trend: along ? 'along' : tr, v: !along && (tr === 'closer' || tr === 'away') ? pace(s, d) : null, az: e.az && now - e.az.t < 120000 ? e.az : null, age: now - last[0] }); }
        const w = q => (q.trend === 'closer' ? 0 : 1); return out.sort((a, b) => w(a) - w(b) || a.d.m - b.d.m);
      },
      side(id, az, err, t) { const e = all.get(id); if (e) e.az = { a: az, err, t }; },
      series: id => all.get(id)?.l || [], ids: () => [...all.keys()], size: () => all.size, clear: () => all.clear()
    };
  }

  /**
   * Turning round with the phone at the chest: add(heading the way one faces, readings [{id, dbm}]), turned(): part of the round, read(): Map of id to {a: direction from north, err: degrees, amp: dB}.
   * Strength over the turn is laid on a wave of one period; its crest is where the sender stands. Only when the wave stands out from the scatter three times over.
   */
  function turn() {
    const S = new Map(), seen = new Set(); return {
      add(h, l) { if (!Number.isFinite(h)) return; seen.add(Math.floor(((h % 360) + 360) % 360 / 30)); for (const q of l || []) { const y = Number.isFinite(q.mean) ? q.mean : q.dbm; if (!Number.isFinite(y)) continue; if (!S.has(q.id)) S.set(q.id, []); S.get(q.id).push([h * D, y]); } }, turned: () => seen.size / 12,
      read() {
        const out = new Map(); for (const [id, l] of S) {
          const n = l.length; if (n < 12 || new Set(l.map(p => Math.floor(((p[0] / D % 360) + 360) % 360 / 45))).size < 7) continue; // least squares of a + b cos h + c sin h
          let c1 = 0, s1 = 0, cc = 0, ss = 0, cs = 0, y1 = 0, yc = 0, ys = 0; for (const [h, y] of l) { const c = Math.cos(h), s = Math.sin(h); c1 += c; s1 += s; cc += c * c; ss += s * s; cs += c * s; y1 += y; yc += y * c; ys += y * s; }
          const A = cc - c1 * c1 / n, B = cs - c1 * s1 / n, C = ss - s1 * s1 / n, p = yc - y1 * c1 / n, q = ys - y1 * s1 / n, det = A * C - B * B; if (det < 1) continue; const b = (p * C - q * B) / det, c = (q * A - p * B) / det, a = (y1 - b * c1 - c * s1) / n, amp = Math.hypot(b, c); let rr = 0; for (const [h, y] of l) rr += (y - a - b * Math.cos(h) - c * Math.sin(h)) ** 2;
          const se = ALIKE * Math.sqrt(rr / (n - 3)) * Math.sqrt(2 / n); if (amp < 2.5 || amp < 3 * se) continue; out.set(id, { a: (Math.atan2(c, b) / D + 360) % 360, err: Math.max(15, 2 * Math.atan(se / amp) / D), amp });
        } return out;
      }
    };
  }

  // ---------- past two phones ----------
  /**
   * The last moment when a sender was strongest, once it has clearly risen before and fallen after: {t, err: ms, dbm}, or null. Not being heard for three seconds while one listens counts as having fallen to `floor`, since a car is heard for a few seconds only.
   * o: {from, to: when one listened, drop: dB on each side}
   */
  function peak(l, o = {}) {
    const drop = o.drop ?? 12, floor = -97, q = []; if (l.length < 3) return null; if (Number.isFinite(o.from) && l[0][0] - o.from > 3000) q.push([l[0][0] - 1000, floor]); for (let i = 0; i < l.length; i++) { if (i && l[i][0] - l[i - 1][0] > 4000) q.push([l[i - 1][0] + 1000, floor], [l[i][0] - 1000, floor]); q.push(l[i]); } if (Number.isFinite(o.to) && o.to - l[l.length - 1][0] > 3000) q.push([l[l.length - 1][0] + 1000, floor]);
    const y = q.map((p, i) => { const w = q.slice(Math.max(0, i - 1), i + 2).filter(x => Math.abs(x[0] - p[0]) < 2500); return p[1] === floor ? floor : w.reduce((a, x) => a + x[1], 0) / w.length; }); let best = 0; for (let i = 1; i < y.length; i++) if (y[i] > y[best]) best = i;
    const low = (a, b) => Math.min(...y.slice(a, b), Infinity); if (!(y[best] - low(0, best) >= drop && y[best] - low(best + 1) >= drop)) return null; if (Number.isFinite(o.from) && Number.isFinite(o.to) && q.filter((p, k) => y[k] > y[best] - drop).length > (o.to - o.from) / 2000) return null; /* strong for over half of the time: it stands here, and its strength only wanders */ let i = best, j = best; while (i > 0 && y[i] > y[best] - 3) i--; while (j < y.length - 1 && y[j] > y[best] - 3) j++; // the middle between the two sides at 3 dB under the top is steadier than the top itself
    return { t: (q[i][0] + q[j][0]) / 2, err: Math.max(700, (q[j][0] - q[i][0]) / 4), dbm: y[best] };
  }
  /** One sender at two phones: {v, lo, hi: m/s, az: the way it went, sec} or {close: true} when the two moments are too near to tell, or null. a, b: {t, err} on one clock; A, B: {lat, lon, acc} */
  function past(a, b, A, B, clock = 0) {
    const k = 111194.93, x = (B.lon - A.lon) * k * Math.cos(A.lat * D), y = (B.lat - A.lat) * k, m = Math.hypot(x, y), off = Math.hypot(A.acc || 0, B.acc || 0); if (m < 15 || m < 2 * off) return null; const s = (b.t - a.t) / 1000, e = Math.hypot(a.err, b.err, clock) / 1000; if (Math.abs(s) > 120) return null; if (Math.abs(s) <= 1.5 * e) return { close: true, m };
    const az = (Math.atan2(x, y) / D + 360) % 360, q = Math.abs(s); return { v: m / q, lo: Math.max(0, m - off) / (q + e), hi: (m + off) / (q - e), az: s > 0 ? az : (az + 180) % 360, sec: q, m };
  }
  /** How far another phone's clock is from this one, in ms, by the least delay each way: {off, err} or null. mine: my time of arrival less their time of sending; theirs: the same seen from there */
  const clocks = (mine, theirs) => (Number.isFinite(mine) && Number.isFinite(theirs) ? { off: (theirs - mine) / 2, err: Math.abs(theirs + mine) / 2 } : null);
  // A short number for an address: two phones that hear the same one get the same, and the address itself is not sent
  const short = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };

  // ---------- does it work here? ----------
  /**
   * What a recording shows. log: {from, to, l: [[t, number of the sender, dBm]], marks: [{t, k: 'car' | 'walk'}]}. The same sums as in the list run over it again, second by second.
   * {n: marks, caught: called "closer" in the twelve seconds before, lead: middle of the seconds before, heard: some sender strongest within 4 s, calls, wrong: calls with no mark after them, min: minutes, by: the same for each kind}
   */
  function study(log) {
    const B = book(), calls = []; let i = 0; const open = new Map(), l = [...log.l].sort((a, b) => a[0] - b[0]); for (let t = log.from; t <= log.to; t += 1000) { while (i < l.length && l[i][0] <= t) { B.hear([{ id: l[i][1], t: l[i][0], dbm: l[i][2] }], 'bt'); i++; } for (const q of B.now(t)) { if (q.trend === 'closer') { if (!open.has(q.id) || t - open.get(q.id).z > 4000) { const c = { id: q.id, a: t, z: t }; open.set(q.id, c); calls.push(c); } else open.get(q.id).z = t; } } }
    const of = new Map(); for (const [t, id, y] of l) { if (!of.has(id)) of.set(id, []); of.get(id).push([t, y]); } const M = log.marks.map(m => { const c = calls.filter(q => m.t - q.a <= 12000 && m.t - q.a > 0).sort((a, b) => a.a - b.a)[0]; const heard = [...of.values()].some(s => { const p = peak(s.filter(x => Math.abs(x[0] - m.t) < 15000), { from: Math.max(log.from, m.t - 15000), to: Math.min(log.to, m.t + 15000), drop: 8 }); return p && Math.abs(p.t - m.t) < 4000; }); return { k: m.k, lead: c ? (m.t - c.a) / 1000 : null, heard }; });
    const sum = q => { const c = q.filter(m => m.lead != null).map(m => m.lead).sort((a, b) => a - b); return { n: q.length, caught: c.length, lead: c.length ? c[c.length >> 1] : null, heard: q.filter(m => m.heard).length }; }, wrong = calls.filter(c => !log.marks.some(m => m.t - c.a <= 12000 && m.t - c.a > -3000)).length;
    return { ...sum(M), calls: calls.length, wrong, min: (log.to - log.from) / 60000, senders: of.size, by: { car: sum(M.filter(m => m.k === 'car')), walk: sum(M.filter(m => m.k === 'walk')) } };
  }
  return { what, MAKER, guess, slope, trend, pace, book, turn, peak, past, clocks, short, study };
});
