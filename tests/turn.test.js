/* The test by turning round (src/turn-core.js). */
const a = require('node:assert'), T = require('../src/turn-core.js'), D = Math.PI / 180; let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 - .5, sky = [[10, 30], [60, 45], [100, 20], [150, 60], [200, 35], [240, 15], [290, 50], [330, 25], [80, 80]];
// strength: what comes from behind the body is some 8 dB weaker; from: where a signal really comes from
const play = (from, amp = 4, to = 360) => { const t = T.test(); for (let h = 0; h < to; h += 3) t.add(h, sky.map(([az, el], i) => ({ c: 1, id: i, mhz: 1575.42, az, el, cn0: 36 + amp * Math.cos((h - from(az)) * D) + rnd() * 3 }))); return t; };
let r = play(az => az).read(); a.strictEqual(r.word, 'true', JSON.stringify(r)); a.strictEqual(r.sats, 8, 'not the one overhead'); r = play(() => 215).read(); a.strictEqual(r.word, 'one'); a.ok(Math.abs(r.dir - 215) < 6, JSON.stringify(r));
a.strictEqual(play(az => az, .5).read().word, 'unsure', 'the body shaded nothing'); a.strictEqual(play(() => 215, 4, 200).read().word, 'unsure', 'not a whole turn'); a.ok(play(az => az, 4, 180).turned() === .5);
console.log('turn ok');
