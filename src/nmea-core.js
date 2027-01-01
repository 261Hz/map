/*
 * What an outside GPS receiver says, line by line (NMEA 0183): GGA place and height, RMC speed and direction, GST its own estimate of its error, GSA how the satellites stand.
 * A line whose checksum is wrong is thrown away. Tested in tests/nmea.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMNmea on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMNmea = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // A number, or null where the receiver left the field empty
  const num = s => (s === '' || s == null || !Number.isFinite(Number(s)) ? null : Number(s));
  // "4807.038" and "N" as degrees
  const deg = (v, d) => { const m = /^(\d+)(\d\d(?:\.\d+)?)$/.exec(v || ''); if (!m) return null; const x = Number(m[1]) + Number(m[2]) / 60; return d === 'S' || d === 'W' ? -x : x; };
  // The fields of a line whose checksum is right, or null
  function line(s) { const m = /^\$([^*]+)\*([0-9A-F]{2})\s*$/i.exec(s.trim()); if (!m) return null; let c = 0; for (const ch of m[1]) c ^= ch.charCodeAt(0); return c === parseInt(m[2], 16) ? m[1].split(',') : null; }
  // What the number in GGA means
  const KIND = { 1: 'gps', 2: 'dgps', 4: 'rtk', 5: 'float' };
  /** Gathers lines into positions. feed(text, now) takes pieces as they come, also broken in the middle of a line, and gives the positions that became whole. */
  function reader() {
    let rest = '', cur = {}, was = null; const S = { lines: 0, bad: 0 };
    // The position gathered so far, when there is a place in it. Without the receiver's own error, GGA's dilution times five meters, as for a plain receiver, and marked so
    const done = now => { const c = cur; cur = {}; if (c.lat == null || !c.kind) return null; const own = c.sla != null ? Math.hypot(c.sla, c.slo) : null; return { lat: c.lat, lon: c.lon, alt: c.msl != null && c.geoid != null ? c.msl + c.geoid : null, msl: c.msl ?? null, acc: own ?? (c.hdop != null ? c.hdop * 5 : null), accBy: own != null ? 'receiver' : 'dop', vacc: c.sal ?? null, speed: c.kn != null ? c.kn * .514444 : null, bearing: c.dir ?? null, t: now, sats: c.sats ?? null, kind: c.kind }; };
    return {
      state: S,
      feed(text, now) {
        const out = [], all = (rest + text).split(/\r?\n/); rest = all.pop().slice(-200);
        for (const s of all) {
          if (!s.startsWith('$')) continue; const f = line(s); if (!f) { S.bad++; continue; } S.lines++; const k = f[0].slice(-3); if (!/^(GGA|RMC|GST|GSA)$/.test(k)) continue;
          // A new second: what was gathered of the one before is whole
          if (k !== 'GSA' && f[1]) { if (was != null && f[1] !== was) { const q = done(now); if (q) out.push(q); } was = f[1]; }
          if (k === 'GGA') Object.assign(cur, { lat: deg(f[2], f[3]), lon: deg(f[4], f[5]), kind: KIND[f[6]] || (Number(f[6]) ? 'other' : ''), sats: num(f[7]), hdop: num(f[8]), msl: num(f[9]), geoid: num(f[11]) });
          if (k === 'RMC' && f[2] === 'A') { Object.assign(cur, { kn: num(f[7]), dir: num(f[8]) }); if (cur.lat == null) Object.assign(cur, { lat: deg(f[3], f[4]), lon: deg(f[5], f[6]), kind: 'gps' }); }
          if (k === 'GST') Object.assign(cur, { sla: num(f[6]), slo: num(f[7]), sal: num(f[8]) });
        }
        return out;
      },
      flush: now => done(now)
    };
  }
  return { reader, line };
});
