/* Direction from a line of hills (src/ridge-core.js): hills made by a formula, seen by a camera that is reckoned the other way round. */
const a = require('node:assert'), R = require('../src/ridge-core.js'), K = require('../src/route-core.js'), p = { lat: 46, lon: 8 }, pl = K.plane(p), D = Math.PI / 180;
const h = (la, lo) => { const [x, y] = pl.to({ lat: la, lon: lo }), r = Math.hypot(x, y), t = Math.atan2(x, y); return r < 3000 ? 500 : 500 + Math.exp(-(((r - 9000) / 2500) ** 2)) * (900 + 400 * Math.sin(3 * t + 1) + 300 * Math.sin(7 * t) + 180 * Math.sin(17 * t + 2)); }, prof = R.profile(p, h); a.strictEqual(prof.el.length, 720); a.ok(Math.max(...prof.el) > 7 && Math.min(...prof.el) > -1);
// what a camera sees that points to az, with this width, tipped up and leaning
function shot(az, fov, pitch, roll, w = 160, hh = 220, noise = 0) {
  const F = .5 / Math.tan(fov / 2 * D), d = new Uint8ClampedArray(w * hh * 4), cr = Math.cos(roll * D), sr = Math.sin(roll * D), cp = Math.cos(pitch * D), sp = Math.sin(pitch * D); let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const u = (x + .5 - w / 2) / w, v = (hh / 2 - y) / w, A = u * cr + v * sr, B = v * cr - u * sr, z = F * cp - B * sp, up = F * sp + B * cp, q = ((az + Math.atan2(A, z) / D) / R.STEP % 720 + 720) % 720, e = Math.atan2(up, Math.hypot(A, z)) / D, sky = e > prof.el[Math.floor(q)], i = (y * w + x) * 4, n = rnd() * noise; d.set(sky ? [150 + y / 4 + n, 180 + y / 5 + n, 225 + n, 255] : [70 + n + 20 * Math.sin(x), 85 + n + 15 * Math.sin(y / 3), 60 + n, 255], i); }
  return { data: d, width: w, height: hh };
}
for (const [az, fov, pitch, roll] of [[40, 55, 2, 0], [200, 62, 6, 4], [355, 48, -2, -5]]) { const im = shot(az, fov, pitch, roll, 160, 220, 24), e = R.edge(im), m = R.match(e.y, 160, 220, prof, { pitch, roll }), off = Math.abs((m.az - az + 540) % 360 - 180); a.ok(off < 1.5 && m.sure, `${az}: ${JSON.stringify(m)}`); a.ok(Math.abs(m.fov - fov) <= 4, `width ${m.fov}`); a.ok(e.weak < .2); }
// flat land: nothing to hold on to, and it says so
const flat = R.profile(p, () => 500), im = shot(40, 55, 2, 0), e = R.edge(im); a.ok(!R.match(e.y, 160, 220, flat, { pitch: 2 }).sure); a.strictEqual(R.profile(p, () => NaN), null);
console.log('ridge ok');
