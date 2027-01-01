/*
 * Recordings of a GPS receiver, played through the same checks that run while one walks: what would this app have noticed, and how soon?
 * Read are the text files of Google's GnssLogger (Android), NMEA lines, and u-blox' own messages (UBX: NAV-PVT, NAV-SAT, NAV-STATUS, MON-RF). Recordings made while GPS was jammed or faked on purpose are public, as from Jammertest in Norway.
 * Nothing in them is believed to be one's own place. Tested in tests/replay.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMReplay on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./hold-core.js'), require('./trust-core.js'), require('./route-core.js')); else root.PMReplay = make(root.PMHold, root.PMTrust, root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (H, T, K) {
  'use strict';
  const n = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v)), mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  // ---------- GnssLogger ----------
  function logger(text) {
    const head = {}, fixes = [], at = new Map(); const pick = (r, h, ...names) => { for (const k of names) { const i = h.indexOf(k); if (i >= 0) return r[i]; } return null; };
    for (const line of text.split(/\r?\n/)) {
      if (line[0] === '#') { const q = line.slice(1).trim().split(','); if (/^(Raw|Fix)$/.test(q[0]) && q.length > 5) head[q[0]] = q.map(x => x.trim().toLowerCase().replace(/^\(utc\)/, '')); continue; }
      const r = line.split(','), h = head[r[0]]; if (!h) continue;
      if (r[0] === 'Fix') { if (!/gps|gnss/i.test(pick(r, h, 'provider') || '')) continue; const f = { t: n(pick(r, h, 'unixtimemillis', 'timeinms')), lat: n(pick(r, h, 'latitudedegrees', 'latitude')), lon: n(pick(r, h, 'longitudedegrees', 'longitude')), alt: n(pick(r, h, 'altitudemeters', 'altitude')), speed: n(pick(r, h, 'speedmps', 'speed')), acc: n(pick(r, h, 'accuracymeters', 'accuracy')), sacc: n(pick(r, h, 'speedaccuracymps')) }; if (f.t && f.lat != null && f.lon != null) fixes.push(f); }
      else if (r[0] === 'Raw') { const t = n(pick(r, h, 'utctimemillis')) ?? n(pick(r, h, 'elapsedrealtimemillis')), c = n(pick(r, h, 'cn0dbhz')); if (!t || c == null) continue; if (!at.has(t)) at.set(t, { c: [], a: [] }); at.get(t).c.push(c); const a = n(pick(r, h, 'agcdb')); if (a != null) at.get(t).a.push(a); }
    }
    return { fixes, radio: [...at].map(([t, q]) => ({ t, cn0: mean(q.c), agc: mean(q.a), n: q.c.length })), told: [] };
  }
  // ---------- NMEA ----------
  function nmea(text) {
    const fixes = [], radio = []; let day = null, cur = null, sv = [], alt = null; const deg = (v, h) => { const q = n(v); if (q == null) return null; const d = Math.floor(q / 100); return (d + (q - d * 100) / 60) * (/[SW]/.test(h) ? -1 : 1); };
    for (const line of text.split(/\r?\n/)) {
      const i = line.indexOf('$'); if (i < 0) continue; const s = line.slice(i + 1).split('*'), q = s[0].split(','), k = q[0].slice(-3); if (s[1] && [...s[0]].reduce((a, c) => a ^ c.charCodeAt(0), 0) !== parseInt(s[1], 16)) continue;
      if (k === 'GSV') { for (let j = 4; j + 3 < q.length; j += 4) if (n(q[j + 3])) sv.push(n(q[j + 3])); } else if (k === 'GGA') alt = n(q[9]);
      else if (k === 'RMC') { if (/^\d{6}$/.test(q[9] || '')) day = Date.UTC(2000 + +q[9].slice(4), +q[9].slice(2, 4) - 1, +q[9].slice(0, 2)); if (day == null || !/^\d{6}/.test(q[1])) continue; const t = day + (+q[1].slice(0, 2) * 3600 + +q[1].slice(2, 4) * 60 + parseFloat(q[1].slice(4))) * 1000; if (sv.length) { radio.push({ t, cn0: mean(sv), agc: null, n: sv.length }); sv = []; } const lat = deg(q[3], q[4]), lon = deg(q[5], q[6]); if (q[2] === 'A' && lat != null && lon != null) fixes.push({ t, lat, lon, alt, speed: n(q[7]) == null ? null : n(q[7]) * .514444, acc: null, sacc: null }); }
    }
    return { fixes, radio, told: [] };
  }
  // ---------- u-blox ----------
  function ubx(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength), fixes = [], radio = [], told = []; let t = null, agc = null, good = 0; const say = (k, on) => { const last = told.filter(x => x.k === k).pop(); if (t && (last ? last.on !== on : on)) told.push({ t, k, on }); };
    for (let i = 0; i + 8 <= u.length; i++) {
      if (u[i] !== 0xb5 || u[i + 1] !== 0x62) continue; const len = v.getUint16(i + 4, true), p = i + 6; if (p + len + 2 > u.length) continue; let a = 0, b = 0; for (let k = i + 2; k < p + len; k++) { a = a + u[k] & 255; b = b + a & 255; } if (a !== u[p + len] || b !== u[p + len + 1]) continue; good++;
      const id = u[i + 2] << 8 | u[i + 3];
      if (id === 0x0107 && len >= 84) { const ok = u[p + 11] & 1 && u[p + 11] & 2; if (ok) t = Date.UTC(v.getUint16(p + 4, true), u[p + 6] - 1, u[p + 7], u[p + 8], u[p + 9], u[p + 10]) + Math.round(v.getInt32(p + 16, true) / 1e6); if (ok && u[p + 21] & 1 && u[p + 20] >= 2) fixes.push({ t, lat: v.getInt32(p + 28, true) / 1e7, lon: v.getInt32(p + 24, true) / 1e7, alt: v.getInt32(p + 36, true) / 1e3, speed: v.getInt32(p + 60, true) / 1e3, acc: v.getUint32(p + 40, true) / 1e3, sacc: v.getUint32(p + 68, true) / 1e3 }); }
      else if (id === 0x0135 && len >= 8) { const l = []; for (let k = 0; k < u[p + 5] && p + 8 + 12 * k + 2 < p + len; k++) if (u[p + 8 + 12 * k + 2]) l.push(u[p + 8 + 12 * k + 2]); if (t && l.length) radio.push({ t, cn0: mean(l), agc, n: l.length }); }
      else if (id === 0x0a38 && len >= 4) { const l = [], jam = []; for (let k = 0; k < u[p + 1] && 4 + 24 * (k + 1) <= len; k++) { const q = p + 4 + 24 * k, c = v.getUint16(q + 14, true); if (c) l.push(20 * Math.log10(c / 8191)); jam.push(u[q + 1] & 3); } agc = mean(l); if (jam.length) say('jam', Math.max(...jam) >= 2); }
      else if (id === 0x0103 && len >= 16) { const s = u[p + 7] >> 3 & 3; if (s) say('spoof', s >= 2); }
      i = p + len + 1;
    }
    return { fixes, radio, told, good };
  }
  /** A file as it is: {kind: 'logger' | 'nmea' | 'ubx', fixes: [{t, lat, lon, alt, speed, acc, sacc}], radio: [{t, cn0, agc, n}], told: [{t, k, on}] what the receiver said itself} or null when it is none of these */
  function read(u) {
    const q = ubx(u); if (q.good > 3) return { kind: 'ubx', ...q }; const s = new TextDecoder().decode(u), l = /^# *(Raw|Fix),/m.test(s) ? { kind: 'logger', ...logger(s) } : /\$G[A-Z]RMC,/.test(s) ? { kind: 'nmea', ...nmea(s) } : null; if (!l || !l.fixes.length && !l.radio.length) return null;
    l.fixes.sort((a, b) => a.t - b.t); l.radio.sort((a, b) => a.t - b.t); return l;
  }
  /**
   * Plays it. {from, to, n, span: meters across, events: [{t, k: 'leap' | 'stuck' | 'jump' | 'jam' | 'spoof' | 'gap' | 'weak' | 'told-jam' | 'told-spoof', end: when it was over, v}]}
   * 'weak': the mean strength fell by 8 dB and more under what it was over the minute before. 'gap': no position for more than ten seconds.
   */
  function play(rec) {
    const ev = [], w = H.watch(), air = T.radio(), open = {}, on = (k, t, v) => { if (open[k]) { open[k].end = t; if (v > (open[k].v || 0)) open[k].v = v; } else { open[k] = { t, k, end: t, v }; ev.push(open[k]); } }, off = k => { delete open[k]; };
    const all = [...rec.fixes.map(f => ({ t: f.t, f })), ...rec.radio.map(r => ({ t: r.t, r }))].sort((a, b) => a.t - b.t); let last = null, seen = null, before = [];
    for (const { t, f, r } of all) {
      if (f) { if (seen && t - seen.t > 10000) ev.push({ t: seen.t, k: 'gap', end: t, v: (t - seen.t) / 1000 }); seen = f;
        const q = f.acc != null && f.speed != null ? w.add(f) : null; for (const k of ['leap', 'stuck']) if (q?.k === k) on(k, t, q.m || q.s); else if (open[k] && t - open[k].end > 20000) off(k);
        if (last && T.jumped(last, f)) on('jump', t, K.dist(last, f)); else { if (open.jump && t - open.jump.end > 1500) off('jump'); last = f; } if (open.jump && t - open.jump.t > 300000) { last = f; off('jump'); } }
      else { if (r.agc != null) { air.add(r.agc, r.cn0); const q = air.now(); for (const k of ['jam', 'spoof']) if (q?.k === k) on(k, t, Math.abs(q.agc - q.was)); else off(k); }
        before = before.filter(x => t - x.t < 60000); if (before.length >= 20) { const m = mean(before.map(x => x.cn0)); if (m - r.cn0 >= 8) { on('weak', t, m - r.cn0); continue; } } off('weak'); before.push(r); }
    }
    for (const q of rec.told) if (q.on) { const e = rec.told.find(x => x.k === q.k && x.t > q.t && !x.on); ev.push({ t: q.t, k: `told-${q.k}`, end: e ? e.t : all.length ? all[all.length - 1].t : q.t }); }
    const a = all[0]?.t ?? null, b = all.length ? all[all.length - 1].t : null, F = rec.fixes; let span = 0; if (F.length) { const la = F.map(x => x.lat), lo = F.map(x => x.lon), lim = l => l.reduce((m, x) => [Math.min(m[0], x), Math.max(m[1], x)], [1e9, -1e9]), A = lim(la), O = lim(lo); span = K.dist({ lat: A[0], lon: O[0] }, { lat: A[1], lon: O[1] }); }
    return { from: a, to: b, n: F.length, span, events: ev.sort((x, y) => x.t - y.t) };
  }
  return { read, play };
});
