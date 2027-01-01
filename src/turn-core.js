/*
 * The test by turning round: someone holds the phone to the chest and turns once about himself. The body shades what lies behind it, so each true satellite grows weakest when one's back is to it, one after another, as they stand round the sky.
 * False signals come from one transmitter: then all of them grow weak at the same moment, whatever the sky should look like. The same turn gives the direction of that transmitter.
 * It needs some eight satellites of middling height and a slow, whole turn. Tested in tests/turn.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTurn on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMTurn = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  // How well some directions agree, 0 to 1, and their middle
  const round = l => { let x = 0, y = 0, w = 0; for (const [a, k] of l) { x += k * Math.cos(a * D); y += k * Math.sin(a * D); w += k; } return { r: w ? Math.hypot(x, y) / w : 0, a: (Math.atan2(y, x) / D + 360) % 360 }; };
  /** add(heading of the phone's back, which faces away from the body, from north; the satellites just then [{c, id, mhz, az, el, cn0}]); turned(): how much of the round was seen, 0 to 1; read(): what came of it */
  function test() {
    const S = new Map(), seen = new Set(); let n = 0;
    return {
      add(h, sats) { if (!Number.isFinite(h)) return; n++; seen.add(Math.floor(((h % 360) + 360) % 360 / 15)); for (const s of sats || []) { if (!(s.cn0 > 0) || !(s.el >= 10 && s.el <= 65) || !Number.isFinite(s.az)) continue; const k = `${s.c}:${s.id}:${Math.round((s.mhz || 0) / 50)}`; if (!S.has(k)) S.set(k, { az: s.az, l: [] }); const q = S.get(k); q.az = s.az; q.l.push([h, s.cn0]); } },
      turned: () => seen.size / 24, count: () => n,
      /**
       * {word: 'true' | 'one' | 'unsure', sats: how many could be judged, own: how well each is strongest when one faces it, same: how well all are strongest at the same moment, dir: where the one transmitter stands, from north}
       * Each satellite's strength is laid on a wave of one period for the turn: a + b·cos(h) + c·sin(h). Its crest is the direction from which the signal comes.
       */
      read() {
        const own = [], same = []; for (const q of S.values()) { if (q.l.length < 24) continue; // the strength in sectors first, so that a slow part of the turn does not count more
          const B = Array.from({ length: 24 }, () => []); for (const [h, c] of q.l) B[Math.floor(((h % 360) + 360) % 360 / 15)].push(c); const P = B.map((b, i) => (b.length ? [(i * 15 + 7.5) * D, b.reduce((x, y) => x + y, 0) / b.length] : null)).filter(Boolean); if (P.length < 18) continue;
          const m = P.reduce((x, p) => x + p[1], 0) / P.length; let a = 0, b = 0, ss = 0; for (const [h, c] of P) { a += (c - m) * Math.cos(h); b += (c - m) * Math.sin(h); ss += (c - m) ** 2; } a *= 2 / P.length; b *= 2 / P.length; const amp = Math.hypot(a, b), fit = ss ? P.length * amp * amp / 2 / ss : 0; if (amp < 1.5 || fit < .35) continue; // the body did not shade it clearly
          const crest = Math.atan2(b, a) / D; own.push([wrap(crest - q.az), fit]); same.push([crest, fit]); }
        const n2 = own.length, o = round(own), s = round(same), spread = round([...S.values()].map(q => [q.az, 1])).r; // satellites that all stand on one side prove nothing
        const word = n2 < 5 || seen.size < 20 || spread > .6 ? 'unsure' : o.r > .6 && Math.abs(wrap(o.a)) < 45 && o.r > s.r + .2 ? 'true' : s.r > .85 && s.r > o.r + .25 ? 'one' : 'unsure'; return { word, sats: n2, own: o.r, same: s.r, dir: s.a };
      }
    };
  }
  return { test };
});
