/*
 * How much passes on the road, from what cars send out by themselves: Wi-Fi of the car's own hotspot, and the sensors in its tires.
 * It counts and does not follow. A name that was heard lives only until the end of the minute in which it was heard; then all of them are thrown away and the next minute begins from nothing. What stays is a number for each minute.
 * So the same car in two minutes is counted twice, and nobody can be known again. That is on purpose.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMPass = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 6e4, KEEP = 60;
  /** A counter. looks: how many times a minute one looks (for Wi-Fi), or 0 where things are heard one by one (tires). */
  function counter({ looks = 0 } = {}) {
    let m = null, names = new Map(), n = 0; const out = [];
    const close = () => { if (m == null) return; const l = [...names.values()]; if (n) out.push(looks ? { t: m * MIN, n: l.length, stay: l.filter(q => q >= n && n > 1).length, looks: n } : { t: m * MIN, n: l.length, looks: n }); while (out.length > KEEP) out.shift(); names = new Map(); n = 0; };
    const turn = now => { const k = Math.floor(now / MIN); if (k === m) return; close(); m = k; };
    return {
      /** the names heard at one moment */
      hear(l, now) { turn(now); n++; for (const k of new Set(l)) names.set(k, (names.get(k) || 0) + 1); },
      tick(now) { turn(now); if (!n && !looks) n = 1; },
      now: () => ({ n: names.size, looks: n }), list: () => out.slice(), stop() { close(); m = null; names = new Map(); n = 0; }, held: () => names.size };
  }
  /** What goes by in a minute: for Wi-Fi, those that were not there at every look (what stands at the road, or in your own car, is); for tires, four to a car as a rule. A minute with one look only tells nothing of what stays. */
  const passed = (q, tires) => tires ? q.n / 4 : q.looks > 1 ? q.n - q.stay : null;
  /** Now beside the last half hour: {now, usual, k: 'more' | 'less' | 'same'} out of whole minutes, or null while fewer than eight are there */
  function trend(l, tires) { const v = l.map(q => passed(q, tires)).filter(x => x != null); if (v.length < 8) return null; const a = v.slice(-3), b = v.slice(-30, -3).sort((x, y) => x - y), now = a.reduce((s, x) => s + x, 0) / a.length, usual = b[b.length >> 1]; return { now, usual, k: now > usual * 1.5 + 1 ? 'more' : now < usual * .6 - .5 ? 'less' : 'same' }; }
  /** One message of rtl_433 -> {k: a name for this minute only, kPa, C} if it is a tire's, or null */
  function tire(q) { if (!q || typeof q !== 'object' || !(/TPMS/i.test(q.type || '') || /TPMS/i.test(q.model || '')) || q.id == null) return null; const n = v => typeof v === 'number' && isFinite(v) ? v : null, p = n(q.pressure_kPa) ?? (n(q.pressure_PSI) != null ? q.pressure_PSI * 6.894757 : n(q.pressure_bar) != null ? q.pressure_bar * 100 : null), c = n(q.temperature_C) ?? (n(q.temperature_F) != null ? (q.temperature_F - 32) / 1.8 : null); return { k: `${q.model}|${q.id}`, kPa: p > 40 && p < 1200 ? p : null, C: c > -50 && c < 130 ? c : null }; }
  return { counter, passed, trend, tire, MIN };
});
