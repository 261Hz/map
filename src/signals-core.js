/*
 * Where Wi-Fi access points, Bluetooth beacons and cell sites are, by what the phone hears of them from several places; and where the phone is, by those whose place is known.
 * Three kinds of distance:
 *   measured: Wi-Fi round-trip time, and the timing advance of the cell site in use. Three places or more make a position, as satellites do.
 *   by strength: how far a sender of ordinary power stands, by the loss of a signal indoors (Recommendation ITU-R P.1238-3: 20 log f + N log d - 28, N 28 in a home). It is a rough figure, told with its bounds,
 *     and grows better as the phone learns from senders whose distance it measured or whose place it found. A beacon says its own power.
 *   worked out: from many places the strength falls off about one point.
 *     Its power and how fast it falls are found together with the place. The only bound set from outside is that rate: 1.6 to 6, the range measured in and between buildings
 *     (T. S. Rappaport, Wireless Communications, table of path loss exponents).
 * Every position has the radius in which it lies 95 times of 100, by the spread of the readings themselves. When the readings do not settle it, there is no position.
 * Left without a position: addresses that change, which are mostly people's phones, and names that end in _nomap, whose owners ask not to be mapped.
 * Readings stay in the memory of the page. The places that were found are kept on the phone (save, load), so that they can tell a position later.
 * Tested in tests/signals.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSignals on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./travel-core.js'));
  else root.PMSignals = make(root.PMTravel);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const D = Math.PI / 180, R = 6371000, C = 299792458;
  const TA = { lte: 16 / (15000 * 2048) * C / 2, gsm: 48 / 13e6 * C / 2 }; // meters to one step of timing advance: 78 and 554, from the units of 3GPP 36.213 and 45.010
  const FRESH = 15000;           // ms for which a distance is the present one
  const CHI = 5.991;             // 95 of 100, for two unknowns
  const MIN = 8, REACH = 250, RATE = [1.6, 6]; // readings of strength at least; meters around them that are searched; the rates above

  const LOSS = 28, SHADOW = 8, POWER = 20, SPREAD = 10; // ITU-R P.1238-3: N and the scatter in dB for homes; and the power of a sender in dBm until it is known better (100 mW, Europe's limit at 2.4 GHz), which may well be some dB off
  const UNTOLD = -59, LOOSE = 12;  // a Bluetooth sender that does not say how strong it is: dBm at a meter of an ordinary one, and a scatter that holds phones in pockets and strong car sets; our own figures, as in around-core.js
  const HEARD = 40000;           // ms for which a strength is the present one: Android looks for Wi-Fi every half minute
  const LEARN = 5;               // so many known senders at least, before their strength corrects that of the others

  // The strength one meter away, in dBm, of a sender with that power
  const atOne = (mhz, power) => power - (20 * Math.log10(mhz) - 28);
  /*
   * How far a sender stands by its strength: {m, lo, hi}, where it lies between lo and hi 68 times of 100. p1: strength at one meter; sd: scatter in dB; n: how fast it falls
   */
  const byLevel = (dbm, p1, sd, n = LOSS / 10) => { const m = 10 ** ((p1 - dbm) / (10 * n)), f = 10 ** (sd / (10 * n)); return { m, lo: m / f, hi: m * f }; };

  // An address that its owner lets change: the second-lowest bit of the first number is set
  const changes = mac => !!(parseInt(String(mac).slice(0, 2), 16) & 2);
  // A name whose owner asks not to be mapped
  const optOut = name => /_nomap$|_optout/i.test(name || '');
  // Flat meters about a place, east and north, and back
  const flat = o => { const c = Math.cos(o.lat * D); return { to: p => [(p.lon - o.lon) * D * R * c, (p.lat - o.lat) * D * R], from: ([x, y]) => ({ lat: o.lat + y / R / D, lon: o.lon + x / R / c / D }) }; };

  /*
   * A position from distances. obs: [{lat, lon, acc, d, sd}], in meters. {lat, lon, err} | {two: [a, b]} when the places lie in a line, so that both sides fit | null
   */
  function fromRanges(obs) {
    if (obs.length < 3) return null; const F = flat(obs[0]), q = obs.map(o => { const [x, y] = F.to(o); return { x, y, d: o.d, w: 1 / (o.sd ** 2 + ((o.acc || 0) / 1.515) ** 2 + .01) }; }); // 1.515: from the circle of 68 to one direction
    const cost = (x, y) => q.reduce((s, o) => s + o.w * (Math.hypot(x - o.x, y - o.y) - o.d) ** 2, 0), found = [];
    // from two dozen places around, down to the nearest hollow
    for (let i = 0; i < 24; i++) {
      let x = q[0].x + q[0].d * Math.sin(i * 15 * D), y = q[0].y + q[0].d * Math.cos(i * 15 * D), c = cost(x, y), lam = 1e-3, H = null;
      for (let n = 0; n < 60; n++) {
        let a = 0, b = 0, e = 0, g = 0, h = 0; for (const o of q) { const r = Math.hypot(x - o.x, y - o.y) || 1e-6, u = (x - o.x) / r, v = (y - o.y) / r, z = r - o.d; a += o.w * u * u; b += o.w * u * v; e += o.w * v * v; g += o.w * u * z; h += o.w * v * z; }
        H = [a, b, e]; const A = a * (1 + lam) + 1e-12, E = e * (1 + lam) + 1e-12, det = A * E - b * b; if (!(det > 0)) break; const dx = -(E * g - b * h) / det, dy = -(A * h - b * g) / det, k = cost(x + dx, y + dy);
        if (k <= c) { x += dx; y += dy; c = k; lam = Math.max(1e-9, lam / 5); if (Math.hypot(dx, dy) < .01) break; } else { lam *= 8; if (lam > 1e9) break; }
      }
      if (H && !found.some(f => Math.hypot(f.x - x, f.y - y) < 1)) found.push({ x, y, c, H });
    }
    if (!found.length) return null; found.sort((a, b) => a.c - b.c); const f = found[0], [a, b, e] = f.H, det = a * e - b * b; if (!(det > 0)) return null;
    // the longest half of the ellipse of error, wider when the distances disagree with one another
    const big = (a + e + Math.sqrt((a - e) ** 2 + 4 * b * b)) / 2 / det, loose = Math.max(1, f.c / Math.max(1, q.length - 2)), err = Math.sqrt(CHI * big * loose), put = o => F.from([o.x, o.y]);
    const other = found.slice(1).find(o => o.c < f.c + CHI * loose && Math.hypot(o.x - f.x, o.y - f.y) > Math.max(5, err / 2)), far = q.map(o => o.d).sort((m, n) => m - n)[q.length >> 1];
    if (other) return { two: [put(f), put(other)] }; return err > Math.max(far, 30) ? null : { ...put(f), err };
  }

  /*
   * A position from strengths alone. obs: [{lat, lon, dbm}]. {lat, lon, err, rate} or null. At each point of a net the best line of strength against the logarithm of the distance is drawn;
   * the point where it fits best is the place, and all points that fit nearly as well are its error.
   */
  function fromLevels(obs) {
    const N = obs.length; if (N < MIN) return null; const mid = { lat: obs.reduce((s, o) => s + o.lat, 0) / N, lon: obs.reduce((s, o) => s + o.lon, 0) / N }, F = flat(mid), q = obs.map(o => { const [x, y] = F.to(o); return [x, y, o.dbm]; }), my = q.reduce((s, o) => s + o[2], 0) / N;
    const miss = (x, y) => {
      let sx = 0; const l = q.map(o => { const v = -10 * Math.log10(Math.max(1, Math.hypot(o[0] - x, o[1] - y))); sx += v; return v; }), mx = sx / N; let xx = 0, xy = 0; for (let i = 0; i < N; i++) { xx += (l[i] - mx) ** 2; xy += (l[i] - mx) * (q[i][2] - my); }
      const n = Math.max(RATE[0], Math.min(RATE[1], xx ? xy / xx : 0)); let s = 0; for (let i = 0; i < N; i++) s += (q[i][2] - my - n * (l[i] - mx)) ** 2; return [s, n];
    };
    const net = []; let best = null; for (let x = -REACH; x <= REACH; x += 10) for (let y = -REACH; y <= REACH; y += 10) { const [s, n] = miss(x, y), e = { x, y, s, n }; net.push(e); if (!best || s < best.s) best = e; }
    const at = best; for (let x = at.x - 10; x <= at.x + 10; x += 2) for (let y = at.y - 10; y <= at.y + 10; y += 2) { const [s, n] = miss(x, y); if (s < best.s) best = { x, y, s, n }; }
    // F with 2 and N-4 degrees of freedom has this short form; half a dB for the whole numbers in which strength is told
    const top = Math.max(best.s, (N - 4) / 12) * .05 ** (-2 / (N - 4)), near = net.filter(e => e.s <= top); if (near.some(e => Math.abs(e.x) >= REACH || Math.abs(e.y) >= REACH)) return null; // it may be farther than was looked
    const err = near.reduce((m, e) => Math.max(m, Math.hypot(e.x - best.x, e.y - best.y)), 0) + 7, wide = Math.max(...q.map(o => Math.hypot(o[0], o[1])));
    return err > Math.max(30, wide * 1.5) ? null : { ...F.from([best.x, best.y]), err, rate: best.n, p1: my + best.n * q.reduce((s, o) => s + 10 * Math.log10(Math.max(1, Math.hypot(o[0] - best.x, o[1] - best.y))), 0) / N };
  }

  /*
   * The likeliest place from distances to known senders. l: [{lat, lon, acc, d, sd | f, hi}]: a measured distance errs by sd meters, one by strength by the factor e^f; acc: how well the sender's own place is known.
   * Every point of a net round the nearest sender is weighed by how well all the distances fit it. The place is the middle of that weight, and its error the circle that holds 95 of 100 of it.
   * A distance that is far off counts for little (Student's t with 4 degrees of freedom), so that one sender that was moved does not carry the place away.
   */
  function likely(l) {
    const F = flat(l[0]), q = l.map(o => { const [x, y] = F.to(o); return { ...o, x, y }; });
    const look = (cx, cy, half) => {
      const N = 40, h = half / N, net = []; let top = -Infinity; for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
        const x = cx + i * h, y = cy + j * h; let s = 0; for (const o of q) { const r = Math.max(.5, Math.hypot(x - o.x, y - o.y)), z = o.f ? Math.log(r / o.d) / Math.hypot(o.f, Math.min(1.5, o.acc / r)) : (r - o.d) / Math.hypot(o.sd, o.acc); s -= 2.5 * Math.log1p(z * z / 4); } net.push([x, y, s]); if (s > top) top = s;
      }
      let W = 0, X = 0, Y = 0; for (const p of net) { p[2] = Math.exp(p[2] - top); W += p[2]; X += p[2] * p[0]; Y += p[2] * p[1]; } X /= W; Y /= W; const by = net.map(p => [Math.hypot(p[0] - X, p[1] - Y), p[2]]).sort((a, b) => a[0] - b[0]); let sum = 0, err = 0; for (const [d, w] of by) { sum += w; err = d; if (sum >= .95 * W) break; } return { X, Y, err: err + h };
    };
    const wide = Math.max(20, l[0].hi + 2 * l[0].acc), a = look(0, 0, wide), b = look(a.X, a.Y, Math.min(wide, a.err * 1.6)); return { ...F.from([b.X, b.Y]), err: b.err };
  }

  // Everything that is heard
  function book() {
    const all = new Map();
    const get = (id, kind) => { let e = all.get(id); if (!e) all.set(id, e = { id, kind, name: '', dbm: null, t: 0, range: null, lev: [], rng: [], fit: null, dirty: false }); return e; };
    // A reading joins the one before it when the phone has hardly moved, so that standing still is not many places
    const put = (l, o, step, mix) => { const p = l[l.length - 1]; if (p && K.meters(p, o) < step) { const n = p.n + 1; mix(p, o, n); p.n = Math.min(n, 20); } else { l.push({ ...o, n: 1 }); if (l.length > 80) l.shift(); } };
    // Whether a position may be worked out for it
    const mayFind = e => e.kind === 'cell' || (e.kind === 'bt' ? !!e.fixed : !changes(e.id)) && !optOut(e.name);
    // The strength at one meter of a sender whose place or distance is known, by what was heard of it
    const powerOf = e => { if (e.fit?.p1 != null) return { p1: e.fit.p1, n: e.fit.rate }; const at = e.fit && !e.fit.two ? e.fit : e.saved; if (e.saved?.p1 != null) return { p1: e.saved.p1, n: e.saved.rate || LOSS / 10 }; if (at && e.lev.length >= 3) return { p1: e.lev.reduce((s, o) => s + o.dbm + LOSS * Math.log10(Math.max(1, K.meters(o, at))), 0) / e.lev.length, n: LOSS / 10 }; if (e.kind === 'wifi' && e.range && Math.abs(e.range.t - e.t) < FRESH && e.range.m > 1 && e.dbm != null) return { p1: e.dbm + LOSS * Math.log10(e.range.m), n: LOSS / 10 }; return null; };
    // What this phone hears at one meter of an ordinary access point, learned from those that are known; per band, since antennas differ
    const usual = mhz => { const l = []; for (const e of all.values()) if (e.kind === 'wifi' && e.mhz && (e.mhz > 4000) === (mhz > 4000)) { const p = powerOf(e); if (p) l.push(p.p1); } if (l.length < LEARN) return { p1: atOne(mhz, POWER), sd: SPREAD, n: 0 }; l.sort((a, b) => a - b); const mid = l[l.length >> 1], off = l.map(v => Math.abs(v - mid)).sort((a, b) => a - b)[l.length >> 1] * 1.4826; return { p1: mid, sd: Math.max(SHADOW, Math.hypot(SHADOW, off)), n: l.length }; };
    // The distance by strength of one sender, or null when nothing tells its power
    const levelOf = e => { if (e.dbm == null || e.kind === 'cell') return null; const own = powerOf(e); if (own) return { ...byLevel(e.dbm, own.p1, SHADOW, own.n), own: true }; if (e.kind === 'bt') return e.one != null ? byLevel(e.dbm, e.one, SHADOW) : e.power != null ? byLevel(e.dbm, atOne(2440, e.power), SPREAD) : { ...byLevel(e.dbm, UNTOLD, LOOSE, 2.7), guess: true }; const u = usual(e.mhz || 2440); return { ...byLevel(e.dbm, u.p1, u.sd), of: u.n }; };
    return {
      // Wi-Fi that was heard. pos: where the phone was, {lat, lon, acc}, or null when that is not known from the GPS
      wifi(list, pos) {
        for (const q of list) {
          const e = get(q.id, 'wifi'); if (q.t <= e.t) continue; Object.assign(e, { name: q.name, dbm: q.dbm, mhz: q.mhz, can: !!q.can, t: q.t, changes: changes(q.id), out: optOut(q.name) });
          if (pos && mayFind(e) && Math.abs(q.t - pos.t) < 4000) { put(e.lev, { lat: pos.lat, lon: pos.lon, dbm: q.dbm }, Math.max(4, pos.acc || 0), (p, o, n) => { p.dbm += (o.dbm - p.dbm) / n; }); e.dirty = true; }
        }
      },
      // Bluetooth that was heard: [{id, name, dbm, t, one: strength at a meter as a beacon says it, power: what it sends with, fixed: whether its number stays the same}]
      bt(list, pos) {
        for (const q of list) {
          const e = get(q.id, 'bt'); if (q.t <= e.t) continue; Object.assign(e, { name: q.name || e.name, dbm: q.dbm, t: q.t, one: q.one ?? null, power: q.power ?? null, fixed: !!q.fixed, beacon: q.beacon || '', out: optOut(q.name) });
          if (pos && mayFind(e) && Math.abs(q.t - pos.t) < 4000) { put(e.lev, { lat: pos.lat, lon: pos.lon, dbm: q.dbm }, Math.max(4, pos.acc || 0), (p, o, n) => { p.dbm += (o.dbm - p.dbm) / n; }); e.dirty = true; }
        }
      },
      // Distances that were measured by Wi-Fi: [{id, m, sd, t, lat, lon, unc}]
      ranges(list, pos) {
        for (const q of list) {
          const e = all.get(q.id); if (!e || !Number.isFinite(q.m)) continue; e.range = { m: Math.max(0, q.m), sd: q.sd, t: q.t }; if (Number.isFinite(q.lat) && Number.isFinite(q.lon) && mayFind(e)) e.told = { lat: q.lat, lon: q.lon, err: q.unc };
          if (pos && mayFind(e) && Math.abs(q.t - pos.t) < 2000) { put(e.rng, { lat: pos.lat, lon: pos.lon, acc: pos.acc, d: e.range.m, sd: Math.max(.3, q.sd || 0) }, Math.max(2, (pos.acc || 0) / 2), (p, o, n) => { p.d += (o.d - p.d) / n; }); e.dirty = true; }
        }
      },
      // Cells: [{k, cell, pci, ch, ta, dbm, used, name, t}]. The cells of one 4G site are one: the last 8 bits of the number are the sector.
      cells(list, pos) {
        const best = new Map();
        for (const q of list) {
          const site = q.k === 'lte' && q.cell != null ? Math.floor(q.cell / 256) : null, id = `${q.k}:${q.name || ''}:${site != null ? `s${site}` : q.cell ?? `${q.pci ?? '?'}@${q.ch ?? '?'}`}`, e = get(id, 'cell'), p = best.get(id); if (!p || q.used || (q.dbm ?? -999) > (p.dbm ?? -999) && !p.used) best.set(id, q);
          if (best.get(id) === q) Object.assign(e, { name: q.name || e.name, dbm: q.dbm ?? null, k: q.k, mcc: q.mcc, mnc: q.mnc, lac: q.lac, site, cell: q.cell, pci: q.pci, used: !!q.used }); if (q.t > e.t) e.t = q.t;
          if (q.ta != null && TA[q.k]) {
            const d = q.ta * TA[q.k], sd = TA[q.k] / Math.sqrt(12); if (e.range && e.range.t >= q.t) continue; e.range = { m: d, sd, t: q.t, step: TA[q.k] }; // a step is as wide as that: anywhere in it is alike
            if (pos && Math.abs(q.t - pos.t) < 4000) { put(e.rng, { lat: pos.lat, lon: pos.lon, acc: pos.acc, d, sd }, TA[q.k] / 2, (p, o, n) => { p.d += (o.d - p.d) / n; }); e.dirty = true; }
          }
        }
      },
      // Where it is: {lat, lon, err, how: 'told' | 'range' | 'level'}, {two, how}, or null
      place(id) {
        const e = all.get(id); if (!e || !mayFind(e)) return null; if (!e.dirty) return e.fit || e.saved || null; e.dirty = false; const r = fromRanges(e.rng), l = !r || r.two ? (e.kind !== 'cell' ? fromLevels(e.lev) : null) : null;
        // of two sides that fit, the strength may tell which
        if (r?.two && l) { const [a, b] = r.two.map(p => K.meters(p, l)); if (Math.min(a, b) <= l.err && Math.max(a, b) > l.err) return (e.fit = { ...r.two[a < b ? 0 : 1], err: l.err, how: 'level' }); }
        e.fit = r ? { ...r, how: 'range' } : l ? { ...l, how: 'level' } : null;
        // a place kept from another day stays until a better one is found, or one that lies elsewhere
        if (e.saved && e.fit && !e.fit.two && K.meters(e.saved, e.fit) > e.saved.err + e.fit.err) e.saved = null; return e.saved && !(e.fit && !e.fit.two && e.fit.err <= e.saved.err) ? e.saved : e.fit;
      },
      /*
       * What is heard now, strongest first, with the distance from a place: d: {m, err, how: 'measured' | 'level' | 'range' | 'told' | 'power'} or null (power: by strength alone, with lo and hi and no err), az from true north or null, at: its position
       */
      list(pos, now, keep = 70000) {
        const out = []; for (const [id, e] of all) {
          if (now - e.t > keep) continue; const at = this.place(id) || (e.told ? { ...e.told, how: 'told' } : null), live = e.range && now - e.range.t < FRESH, sure = at && !at.two && pos;
          const d = live ? { m: e.range.m, err: e.range.step ? e.range.step : 2 * Math.max(.3, e.range.sd || 0), how: 'measured' } : sure ? { m: K.meters(pos, at), err: Number.isFinite(at.err) ? at.err + (pos.acc || 0) : null, how: at.how } : (q => (q ? { ...q, how: 'power' } : null))(now - e.t < HEARD ? levelOf(e) : null);
          out.push({ ...e, at, d, az: sure && K.meters(pos, at) > (at.err ?? 0) ? K.bearingTo(pos, at) : null, places: Math.max(e.lev.length, e.rng.length) });
        }
        return out.sort((a, b) => (b.used ? 1 : 0) - (a.used ? 1 : 0) || (b.dbm ?? -999) - (a.dbm ?? -999));
      },
      /*
       * Where the phone is, by the senders whose place is known and what is heard of them now: {lat, lon, err, n, used: [ids]} or null.
       * With one sender it is only near it; with three or more the distances cross.
       */
      locate(now) {
        const l = []; for (const [id, e] of all) {
          if (now - Math.max(e.t, e.range?.t || 0) > HEARD) continue; const at = this.place(id); if (!at || at.two || !Number.isFinite(at.err)) continue;
          const live = e.range && now - e.range.t < FRESH ? { d: e.range.m, sd: Math.max(.5, e.range.sd || 0) } : null, v = live ? null : levelOf(e); if (!live && !v) continue;
          l.push({ id, lat: at.lat, lon: at.lon, acc: at.err / 1.62, d: live ? live.d : v.m, sd: live ? live.sd : 0, f: live ? 0 : Math.log(v.hi / v.m), hi: live ? live.d + 2 * live.sd : v.hi ** 2 / v.m }); // 1.62: from 95 of 100 to 68; hi: 95 of 100
        }
        if (!l.length) return null; l.sort((a, b) => a.hi - b.hi); const use = l.slice(0, 24), r = likely(use); return { ...r, n: use.length, used: use.map(o => o.id) };
      },
      // The present distance of one, for the ring on the map: {m, how} or null
      ring(id, now) { const e = all.get(id); if (!e) return null; if (e.range && now - e.range.t < FRESH) return { m: e.range.m, how: 'measured' }; const v = now - e.t < HEARD ? levelOf(e) : null; return v ? { m: v.m, how: 'power' } : null; },
      // The places that were found, to be kept, the newest first; and the same read back
      save(most = 3000) { const out = []; for (const [id, e] of all) { const at = this.place(id); if (at && !at.two && Number.isFinite(at.err)) { const p = powerOf(e); out.push({ id, kind: e.kind, name: e.name, lat: +at.lat.toFixed(6), lon: +at.lon.toFixed(6), err: Math.round(at.err), how: at.how, ...(p ? { p1: +p.p1.toFixed(1), rate: +p.n.toFixed(2) } : {}), t: Math.max(e.t, at.t || 0), ...(e.fixed ? { fixed: true } : {}) }); } } return out.sort((a, b) => b.t - a.t).slice(0, most); },
      load(l) { for (const q of Array.isArray(l) ? l : []) if (q && typeof q.id === 'string' && Number.isFinite(q.lat) && Number.isFinite(q.lon) && Number.isFinite(q.err)) { const e = get(q.id, q.kind || 'wifi'); e.name ||= q.name || ''; if (q.fixed) e.fixed = true; if (!e.saved) e.saved = { lat: q.lat, lon: q.lon, err: q.err, how: q.how, p1: q.p1 ?? null, rate: q.rate ?? null, t: q.t || 0 }; } },
      size: () => all.size, clear() { all.clear(); }
    };
  }
  return { book, fromRanges, fromLevels, changes, optOut, byLevel, atOne, TA, MIN };
});
