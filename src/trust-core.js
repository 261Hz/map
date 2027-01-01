/*
 * Can the GPS be believed? Where it is jammed the satellites are drowned; where it is spoofed a false signal puts the phone somewhere else, often many kilometers away.
 * The four comparisons are those of Spens, Lee, Nedelkov and Akos, "Detecting GNSS Jamming and Spoofing on Android Devices" (University of Colorado), and of Android's own page on the subject:
 *   the position against Wi-Fi and cell; the time against the phone's clock; a jump that nothing could make; the receiver's gain (AGC) with the strength of the satellites.
 * Neither source gives limits that fit every phone, so those here are our own, and wide: they are named below. A sign is told as what was measured, never as proof.
 * Tested in tests/trust.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTrust on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./travel-core.js'));
  else root.PMTrust = make(root.PMTravel);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  const FAST = 350;       // m/s, faster than any airliner over the ground
  const FAR = 2000;       // meters: a jump shorter than this may be an echo between buildings
  const ROOM = 500;       // meters that two honest sources may differ by, over three times their errors
  const DRIVE = 50;       // m/s, for the time that passed between two readings
  const FRESH = 60000;    // ms: older than this is not compared
  const CLOCK = 10;       // seconds between the GPS and the phone's clock. Android says one, against a time server; a phone's own clock may stray more
  const NOW = 10, BEFORE = 50, DROP = 3; // readings, as in Android's test, and dB
  const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

  // How far apart two positions may honestly be
  const room = (a, b) => 3 * ((a.acc || 0) + (b.acc || 0)) + ROOM + DRIVE * Math.abs(a.t - b.t) / 1000;
  // Whether two positions agree, or null when they cannot be compared
  const agree = (a, b) => (a && b && Math.abs(a.t - b.t) <= FRESH ? K.meters(a, b) <= room(a, b) : null);
  // Whether nothing could have gone from one to the other in the time between them
  function jumped(last, p) { if (!last || !p) return false; const d = K.meters(last, p), s = (p.t - last.t) / 1000; return s >= 0 && d > FAR + 3 * ((last.acc || 0) + (p.acc || 0)) && d > FAST * s; }

  /*
   * Listens to the receiver: once for each set of measurements, the mean gain and the mean strength. When the gain falls well under what this phone had just before, something strong is on the air.
   * now(): null, or {k: 'jam' (strength fell too) | 'spoof' (strength rose), agc, was, cn0, cn0Was}. What was before is kept until the gain returns, so that a long jamming does not become the usual.
   */
  function radio() {
    let l = [], held = null;
    return {
      add(agc, cn0) {
        if (!Number.isFinite(agc) || !Number.isFinite(cn0)) return; l.push([agc, cn0]); if (l.length > NOW + BEFORE) l.shift();
        const a = l.slice(-NOW), of = (q, i) => mean(q.map(x => x[i])); if (a.length < NOW) return;
        if (held) { held.agc = of(a, 0); held.cn0 = of(a, 1); if (held.agc > held.was - DROP / 2) { held = null; l = l.slice(-NOW); } return; }
        const b = l.slice(0, -NOW); if (b.length < BEFORE) return;
        const was = of(b, 0), cn0Was = of(b, 1), g = of(a, 0), c = of(a, 1), wild = 3 * Math.sqrt(mean(b.map(x => (x[0] - was) ** 2)));
        if (was - g < Math.max(DROP, wild) || Math.abs(c - cn0Was) < 1) return; // the gain is steady, or the satellites do not notice
        held = { k: c < cn0Was ? 'jam' : 'spoof', agc: g, was, cn0: c, cn0Was };
      },
      now: () => held && { ...held },
      ready: () => l.length >= NOW + BEFORE || !!held,
      clear() { l = []; }
    };
  }

  /*
   * mock: Android says that another app set the position. own: the position worked out from the raw distances to the satellites, which no app can set.
   * The verdict on a position. p: the phone's position now; net: Wi-Fi and cell; last: the last position that was believed; skew: seconds between the GPS and the phone's clock; air: what radio() says; was: the verdict before this one.
   * {k: 'ok' | 'doubt' (they disagree, and it is not known who is right) | 'bad' (do not go by it), apart: meters from Wi-Fi and cell or null, jump: true, late: seconds, air, mock, raw: meters from the raw position or null, use: 'net', 'own' or 'last' when bad}
   */
  function judge({ p, net, last, skew, air, was, mock, own }) {
    const out = { k: 'ok', apart: null, jump: false, late: Number.isFinite(skew) && Math.abs(skew) > CLOCK ? skew : 0, air: air || null, mock: !!mock, raw: null, use: '' }; if (!p) return out;
    // Another app sets Wi-Fi and cell too, so that those agree and prove nothing
    const plain = agree(p, own); if (plain !== null) out.raw = K.meters(p, own); if (mock) return { ...out, k: 'bad', use: own ? 'own' : 'last' }; if (plain === false) return { ...out, k: 'bad', use: 'own' };
    const same = agree(p, net), near = net && last ? K.meters(net, last) <= room(net, last) : false; if (net && same !== null) out.apart = K.meters(p, net);
    if (same === true) return out; // two that do not depend on one another say the same
    // a jump is remembered until the position comes back to where it was, or Wi-Fi and cell confirm it
    out.jump = jumped(last, p) || !!(was?.jump && last && K.meters(last, p) > FAR + 3 * ((last.acc || 0) + (p.acc || 0)));
    if (same === false) { const byLast = last && K.meters(last, p) <= room(last, p); if (byLast && !near && !out.late) return out; out.k = near || out.jump || out.late || out.air ? 'bad' : 'doubt'; out.use = out.k === 'bad' ? 'net' : ''; return out; }
    if (out.jump) { out.k = 'bad'; out.use = 'last'; } else if (out.late || out.air) out.k = 'doubt';
    return out;
  }
  return { agree, jumped, radio, judge, FRESH, CLOCK };
});
