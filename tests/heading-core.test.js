const H = require('../src/heading-core.js'), assert = require('node:assert/strict'), near = (x, y, e, m) => assert.ok(Math.abs(x - y) <= e, `${m}: ${x} for ${y}`);
// Flinders Peak to Buninyong, the worked example of the Geocentric Datum of Australia Technical Manual: 306 52 05.37, 54,972.271 m
const dms = (d, m, s) => Math.sign(d)*(Math.abs(d) + m/60 + s/3600), g = H.geodesic(dms(-37, 57, 3.72030), dms(144, 25, 29.52440), dms(-37, 39, 10.15610), dms(143, 55, 35.38390));
near(g.az, dms(306, 52, 5.37), 0.01/3600*2, 'azimuth'); near(g.m, 54972.271, 0.002, 'distance');
// along a meridian: from the equator to the pole is a quarter of the earth, 10,001,965.729 m on WGS 84
near(H.rhumb(0, 0, 89.9999999, 0).m, 10001965.729, 0.5, 'quarter'); near(H.geodesic(0, 0, 90, 0).m, 10001965.729, 0.01, 'quarter by the geodesic');
// due east along a parallel keeps 90 degrees; over a short way both ways agree
near(H.rhumb(40, 0, 40, 10).az, 90, 1e-9, 'parallel'); { const p = H.geodesic(31.7, 35.2, 31.71, 35.21), q = H.rhumb(31.7, 35.2, 31.71, 35.21); near(p.az, q.az, 0.01, 'short'); near(p.m, q.m, 0.01, 'short m'); }
// the rule for the walk, on values whose answer is plain
const w = H.walk(); for (let i = 0; i < 12; i++) w.add({v:1.4, b:358 + i % 2*4, sb:4, h:340 + i % 2*4}); let r = w.read(); near(r.d, 18, 1e-9, 'turn, across north'); assert.ok(r.ok && r.err <= 4 && !r.bent);
assert.equal(w.add({v:0.3, b:10, h:10}), false); w.clear(); for (let i = 0; i < 12; i++) w.add({v:1.4, b:i*30, sb:4, h:0}); r = w.read(); assert.ok(r.bent && !r.ok, 'a circle is not a straight walk'); w.clear(); assert.equal(w.read().ok, false);
// New York, December 2026: about 51 microtesla dipping about 66 degrees (World Magnetic Model)
assert.equal(H.field(51, 66, 51, 66).bent, false); assert.equal(H.field(62, 66, 51, 66).bent, true); assert.equal(H.field(51, 50, 51, 66).bent, true); assert.equal(H.field(NaN, 1, 1, 1), null);
{ const b = H.blend(4, 2, 2); near(b.d, 2, 1e-12, 'halfway'); near(b.err, Math.SQRT2, 1e-12, 'surer together'); assert.equal(H.blend(40, 2, 2).d, 40); assert.equal(H.blend(4, 2, 0).d, 4); }
// a rotation is let through; a stretched one, a mirror image and nothing at all are not
{ const c = Math.cos(.7), s = Math.sin(.7), T = H.turn; if (!T([c, -s, 0, s, c, 0, 0, 0, 1]) || T([1, 0, 0, 0, 2, 0, 0, 0, 1]) || T([1, 0, 0, 0, 1, 0, 0, 0, -1]) || T(null) || T([1, 0, 0])) throw new Error('turn'); }
// the attitude at a given moment. A phone turning evenly by 90 degrees a second about the vertical: where it is at any moment is plain, and so is where it will be
{ const rot = (v, d) => H.spin([[1, 0, 0], [0, 1, 0], [0, 0, 1]], v, d*Math.PI/180), far = (P, Q) => H.between(P, Q).a*180/Math.PI, up = [0, 0, 1], l = [];
  for (let t = 0; t <= 320; t += 16) l.push({t, m:rot(up, 0.09*t)});
  near(H.speed(l), 90, 1e-6, 'speed'); near(far(H.at(l, 200), rot(up, 18)), 0, 1e-5, 'between two readings'); near(far(H.at(l, 350), rot(up, 31.5)), 0, 1e-5, '30 ms ahead'); near(far(H.at(l, 1000), rot(up, 36)), 0, 1e-5, 'never more than 80 ms ahead'); assert.equal(H.at(l, -5), null);
  // the same about a slanted axis, through a full circle
  const v = [2/3, -1/3, 2/3], k = []; for (let t = 0; t <= 2000; t += 16) k.push({t, m:rot(v, 0.2*t)}); near(far(H.at(k, 2010), rot(v, 402)), 0, 1e-5, 'slanted'); near(far(H.at(k, 1003), rot(v, 200.6)), 0, 1e-5, 'slanted, between'); assert.ok(H.turn(H.at(k, 2010).flat()));
  // standing still, and a gap in the readings: nothing is guessed
  const q = l.map(x => ({t:x.t, m:l[0].m})); near(H.speed(q), 0, 1e-9, 'still'); assert.deepEqual(H.at([l[0], {t:900, m:l[5].m}], 930), l[5].m); }
// Matrix heading extraction across flat, upright, rotated screen, and forward-tilted holds without gimbal flip
{
  // alpha = 315° (45° CW from north when flat), tested at pitch = 0, +45 (tilted toward viewer), +89 (upright), and -45 (tilted away)
  for (const beta of [0, 45, 89, -45]) {
    const m = H.fromEuler(315, beta, 0);
    near(H.heading(m, 0), 45, 0.2, `heading at pitch ${beta}`);
  }
  // Landscape 90° CCW puts +x_dev at screen top -> rotates 90° CW from physical top
  near(H.heading(H.fromEuler(0, 0, 0), 90), 90, 0.01, 'landscape 90 deg screen rotation');
  near(H.heading(H.fromEuler(0, 0, 0), 270), 270, 0.01, 'landscape 270 deg screen rotation');
}
console.log('all heading-core checks passed');

// The compass heading is where the top edge points, however the phone is tipped, until it stands up (Dec 30, 2026: `heading` read 5 degrees off NOAA's compass on the same phone, tipped 9 and raised 40 degrees)
{
  const a = require('node:assert/strict'), K = require('../src/heading-core.js'), off = (p, q) => Math.abs(((p - q + 540) % 360) - 180);
  for (const az of [0, 54, 324]) for (const b of [-30, 0, 20, 40, 55]) for (const g of [-30, -9, 0, 9, 30]) {
    const m = K.fromEuler(360 - az, b, g); a.ok(off(K.compass(m), az) < 1e-6, `${az} ${b} ${g}`); a.ok(off(K.compass(m.flat()), az) < 1e-6);
  }
  a.ok(off(K.heading(K.fromEuler(36, 40, -9)), 324) > 4.5);
  for (const b of [60, 75, 89, 90, 91, 100]) a.ok(off(K.compass(K.fromEuler(36, b, 0)), 324) < 1e-6, 'held up it goes on in the same direction');
  a.equal(K.compass([1, 2]), null);
  console.log('compass heading checks passed');
}

// A car that stops: the way it went is kept, whatever the compass says, and turns are followed by the gyroscope (Jan 1, 2027: the direction was right while moving and off at a stop)
{
  const a = require('node:assert/strict'), K = require('../src/heading-core.js'), flat = [0, 0, 1], off = (p, q) => Math.abs(((p - q + 540) % 360) - 180), g = (h, up = flat) => ({ h, up });
  const drive = () => { const r = K.rider(); for (let s = 0; s < 10; s++) r.move(350 + (s % 2 ? 1 : -1), g(20), s * 1000); return r; };
  a.ok(off(drive().at(g(20), 12000), 350) < 1, 'standing, as it went'); a.ok(off(drive().at(g(50), 12000), 20) < 1, 'a slow turn of 30 degrees to the right'); a.ok(off(drive().at(g(20), 200000), 350) < 1, 'a long light');
  a.equal(drive().at(g(20), 320000), null, 'not for ever'); a.equal(drive().at(null, 12000), null, 'no gyroscope any more'); a.equal(drive().at(g(20, [0, Math.sin(.5), Math.cos(.5)]), 12000), null, 'taken in the hand');
  { const r = drive(); for (let i = 0; i < 5; i++) r.step(); a.ok(r.at(g(20), 12000) != null); r.step(); a.equal(r.at(g(20), 12000), null, 'walked away'); }
  // in a bend the satellites come a second late: the angle stays that of the straight road
  { const r = drive(); for (let s = 1; s <= 4; s++) r.move(350 + (s - 1) * 20, g(20 + s * 20), 9000 + s * 1000); a.ok(off(r.at(g(100), 14000), 70) < 1); }
  { const r = K.rider(); a.equal(r.at(g(1), 0), null); r.move(120, null, 1000); a.equal(r.at(null, 5000), 120, 'without a gyroscope it stays'); }
  console.log('standing vehicle: ok');
}
