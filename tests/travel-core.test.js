'use strict';
const assert = require('node:assert/strict'), T = require('../src/travel-core.js');
assert.equal(T.bandOf(1575.42, 1), 'L1');
assert.equal(T.bandOf(1176.45, 1), 'L5');
assert.equal(T.bandOf(1575.42, 6), 'E1');
assert.equal(T.bandOf(1176.45, 6), 'E5a');
assert.equal(T.bandOf(1561.098, 5), 'B1');
assert.equal(T.bandOf(1575.42, 5), 'B1C');
assert.equal(T.bandOf(1176.45, 5), 'B2a');
assert.equal(T.bandOf(1602, 3), 'G1');
assert.equal(T.CONSTEL[1], 'GPS');

{ const a = T.honestAcc({ acc: 4 }, { residualM: 8 }); assert.equal(a.m, 8, 'never better than the residual'); }
{ const a = T.honestAcc({ acc: 12 }, null); assert.equal(a.m, 12); }
{ const a = T.honestAcc({ acc: 3 }, null); assert.equal(a.m, 3, 'no hardcoded phone floor'); }
{ const a = T.honestAcc(null, null); assert.equal(a.m, null); }
assert.equal(T.decimalsFor(8), 5);
assert.match(T.formatLatLon(42.6782, -74.1442, 8), /42.67820/);
assert.equal(T.formatDMS(42.6782, true), '42°40′41.5″ N');
assert.equal(T.formatDuration(3725000), '1h 02m');
assert.equal(Math.round(T.bearingTo({ lat: 40, lon: -74 }, { lat: 41, lon: -74 })), 0);
assert.equal(Math.round(T.bearingTo({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })), 90);

{ const rec = T.recorder(); rec.add({ lat: 42.68, lon: -74.14, t: 1, acc: 8, alt: 10, speed: 1.5 }); rec.add({ lat: 42.68, lon: -74.14, t: 100, acc: 8 }); assert.equal(rec.pts.length, 1, 'standing still'); rec.add({ lat: 42.681, lon: -74.14, t: 5000, acc: 8, alt: 15, speed: 2.0 }); assert.equal(rec.pts.length, 2); assert.ok(T.trackLength(rec.pts) > 50);
  const st = T.trackStats(rec.pts, 10000); assert.equal(st.points, 2); assert.equal(st.ascentM, 5); assert.equal(st.maxSpeedMs, 2.0); assert.equal(st.lastAgeMs, 5000); }

{ const summerNoon = T.sunAlt(42.68, -74.14, Date.UTC(2026, 5, 21, 16, 56)); assert.ok(summerNoon > 65 && summerNoon < 76, 'sunAlt fallback: ' + summerNoon); }

assert.equal(T.depthColor(10), '#f0efea');
assert.equal(T.depthColor(-20), '#2a3344');


// Sunset and sunrise by the sun's height: in the Catskills on the shortest day at about 16:26 and 7:20, and none near the pole
{ const d = Date.UTC(2026, 11, 21), h = (s, up) => (T.sunCross(42.68, -74.14, T.EDGE, up, d + s * 3600000, d + (s + 12) * 3600000) - d) / 3600000; assert.ok(Math.abs(h(15, false) - 21.43) < .06, 'sunset ' + h(15, false)); assert.ok(Math.abs(h(6, true) - 12.36) < .06, 'sunrise ' + h(6, true)); assert.equal(T.sunCross(80, 0, T.EDGE, true, d, d + 864e5), null); }

assert.equal(T.residualOf([{ residual: 3 }, { residual: 8 }, { residual: 9 }]), 8);
assert.equal(T.residualOf([]), null);

{ const sum = T.gnssSummary(
    [{ c: 1, id: 12, az: 90, el: 45, cn0: 36, used: true, mhz: 1575.42 }, { c: 1, id: 12, az: 90, el: 45, cn0: 32, used: true, mhz: 1176.45 }, { c: 6, id: 5, az: 200, el: 20, cn0: 22, used: false, mhz: 1575.42 }],
    { clock: { biasNs: 100 }, meas: [{ c: 1, id: 12, mhz: 1176.45, state: 9, adrState: 1 }] },
    [{ c: 1, id: 12, type: 1 }]
  );
  assert.equal(sum.totalSats, 3); assert.equal(sum.usedSats, 2); assert.equal(sum.dualSvCount, 1); assert.equal(sum.l5MeasCount, 1); }
assert.deepEqual(T.decodeGnssState(9), ['CODE', 'TOW']);
assert.deepEqual(T.decodeAdrState(5), ['VALID', 'SLIP']);
assert.ok(Math.abs(T.magneticAnomalyPct(55, 50) - 10) < 1e-6);

{ const gpx = T.waypointsToGpx('<gpx></gpx>', [{ name: 'Water', sym: 'water', lat: 42.68, lon: -74.14, ele: 25, t: 1700000000000 }]);
  const w = T.readWaypointsGpx(gpx); assert.equal(w.length, 1); assert.equal(w[0].name, 'Water'); assert.equal(w[0].sym, 'water'); }

// Plausibility / GNSS fix integrity checks
{
  const a = { lat: 42.68, lon: -74.14, t: 1000000, acc: 5 };
  const okStep = T.assessFix(a, { lat: 42.68005, lon: -74.14, t: 1005000, acc: 5 }, { mode: 'walk', maxAccM: 25 });
  assert.equal(okStep.ok, true);
  const jump = T.assessFix(a, { lat: 40.70, lon: -74.14, t: 1002000, acc: 5 }, { mode: 'hike', maxAccM: 25 });
  assert.equal(jump.suspect, true);
  assert.ok(jump.reasons.includes('speed_jump'));
  const gated = T.assessFix(a, { lat: 42.68001, lon: -74.14, t: 1005000, acc: 40 }, { mode: 'walk', maxAccM: 20 });
  assert.equal(gated.suspect, true);
  assert.ok(gated.reasons.includes('accuracy_gate'));
  const hdg = T.assessFix(a, { lat: 42.68001, lon: -74.14, t: 1005000, acc: 5, speed: 4, bearing: 180 }, { mode: 'hike', headingDeg: 10, headingErr: 8 });
  assert.equal(hdg.suspect, true);
  assert.ok(hdg.reasons.includes('heading_mismatch'));
  const noisyHdg = T.assessFix(a, { lat: 42.68001, lon: -74.14, t: 1005000, acc: 5, speed: 4, bearing: 180, bacc: 90 }, { mode: 'hike', headingDeg: 10, headingErr: 8 });
  assert.ok(!noisyHdg.reasons.includes('heading_mismatch'));
  const rec = T.recorder();
  rec.add({ lat: 42.68, lon: -74.14, t: 1000000, acc: 5, speed: 0.1, bearing: 132.16, bacc: 6.91 });
  assert.equal(rec.pts[0].course, null);
  assert.equal(rec.pts[0].bacc, null);
  assert.equal(T.trackStats(rec.pts).bearingDeg, null);
}

// Return guide & fitView
{
  const pts = [
    { lat: 42.6800, lon: -74.1500, t: 1000 },
    { lat: 42.6850, lon: -74.1500, t: 60000 }
  ];
  const here = { lat: 42.6850, lon: -74.1450, t: 120000, speed: 1.5 };
  const g = T.returnGuide(pts, here, { headingDeg: 90, mode: 'walk' });
  assert.equal(g.ok, true);
  assert.equal(g.fromTrack, true);
  assert.ok(g.directM > 500 && g.directM < 850);
  assert.ok(g.directBearing > 200 && g.directBearing < 245, 'bearing points SW back to start');
  assert.ok(g.trailM > g.directM, 'trail backtrack distance >= direct distance');
  assert.ok(g.turnDeg > 100 && g.turnDeg < 160, 'facing east turns right toward SW start');
  assert.equal(g.etaSource, 'live');
  assert.ok(Number.isFinite(g.directEtaSec) && g.directEtaSec > 0);
  assert.equal(g.backPath[0].lat, here.lat);
  assert.equal(g.backPath[g.backPath.length - 1].lat, pts[0].lat);
  const gOrigin = T.returnGuide([], { lat: here.lat, lon: here.lon }, { origin: { lat: 42.6800, lon: -74.1500 }, mode: 'walk' });
  assert.equal(gOrigin.ok, true);
  assert.equal(gOrigin.fromTrack, false);
  assert.equal(gOrigin.etaSource, null);
  assert.equal(gOrigin.directEtaSec, null);
  const fv = T.fitView([...pts, here], 390, 620);
  assert.ok(fv && fv.zoom >= 12 && fv.zoom <= 16);
}

console.log('all travel-core checks passed');
{ // traffic: a road is told only when it was measured, and not when the answer is for a road far off
  const T = require('../src/travel-core.js'), A = require('node:assert'), p = {lat:52.4107, lon:4.8424}, c = [[52.40476, 4.844318], [52.411312, 4.841], [52.413, 4.84]].map(([latitude, longitude]) => ({latitude, longitude}));
  const q = T.trafRead({flowSegmentData:{currentSpeed:41, freeFlowSpeed:70, confidence:.59, roadClosure:false, coordinates:{coordinate:c}}}, p); A.ok(Math.abs(q.v - 41/3.6) < 1e-9 && Math.abs(q.free - 70/3.6) < 1e-9 && q.sure === .59 && !q.shut && q.far < 80, JSON.stringify(q));
  A.strictEqual(T.trafRead({error:'no segment'}, p), null); A.strictEqual(T.trafRead({flowSegmentData:{freeFlowSpeed:70}}, p), null); A.ok(T.trafRead({flowSegmentData:{currentSpeed:0, roadClosure:true}}, p).shut); A.ok(T.trafRead({flowSegmentData:{currentSpeed:41, coordinates:{coordinate:c}}}, {lat:52.5, lon:4.84}).far > 5000);
  A.ok(/key=a%26b&s=5$/.test(T.trafTile(12, 1, 2, 'a&b', 5)));
}
