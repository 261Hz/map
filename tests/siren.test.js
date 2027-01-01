// A siren told from other sounds. The sounds are made here; the trial on real recordings is described in siren-core.js
const a = require('node:assert/strict'), S = require('../src/siren-core.js'); let s = 3; const rnd = () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const play = (hz, sec, noise = .02, vol = () => 1) => { const n = sec * S.RATE, x = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / S.RATE; p += 2 * Math.PI * hz(t) / S.RATE; x[i] = vol(t) * (.3 * Math.sin(p) + .1 * Math.sin(2 * p)) + noise * (2 * rnd() - 1); } return x; };
const told = x => { const E = S.ear(); let r = null, on = false; for (let i = 0; i < x.length; i += 4096) { r = E.hear(x.subarray(i, i + 4096), i / 16); on ||= r.on; } return { on, last: r }; };
const wail = t => 1000 + 450 * Math.sin(2 * Math.PI * t / 4.5), yelp = t => 1000 + 350 * Math.sin(2 * Math.PI * t / 1.2);
a.ok(told(play(wail, 8)).on, 'wail'); a.ok(told(play(yelp, 8)).on, 'yelp'); a.ok(told(play(wail, 8, .2)).on, 'in noise');
a.ok(!told(play(() => 440 * 2, 8)).on, 'a horn that stands still'); a.ok(!told(play(() => 1, 8, .5)).on, 'noise'); a.ok(!told(new Float32Array(8 * S.RATE)).on, 'silence'); { let f = 900; a.ok(!told(play(() => (f = Math.max(500, Math.min(1700, f * (1 + .01 * (rnd() - .5))))), 8)).on, 'a pitch that trembles'); }
a.equal(told(play(wail, 14, .005, t => .02 + t / 14)).last.loud, 'up'); a.equal(told(play(wail, 14, .005, t => 1.03 - t / 14)).last.loud, 'down');
{ const E = S.ear(), x = play(wail, 8); for (let i = 0; i < x.length; i += 4096) E.hear(x.subarray(i, i + 4096), i / 16); a.ok(E.now(8000).on && !E.now(20000).on); }
console.log('siren: all checks passed');
