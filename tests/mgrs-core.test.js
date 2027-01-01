'use strict';
const assert = require('node:assert/strict'), M = require('../src/mgrs-core.js');
const near = (x, y, e, m) => assert.ok(Math.abs(x - y) <= e, `${m}: ${x} vs ${y}`);

// Round trip at a few places, including New York State, the equator, the southern hemisphere, Norway's zone exception, and a polar UPS point.
for (const [lat, lon, name] of [[42.6782, -74.1442, 'New York State'], [0, 0, 'null island'], [-33.8688, 151.2093, 'Sydney'], [60.0, 5.3, 'Norway'], [51.5, -0.12, 'London'], [35.2, 31.8, 'near Jerusalem'], [78, 15, 'Svalbard'], [85, 10, 'Arctic UPS'], [-82, 20, 'Antarctic UPS']]) {
  const u = M.toUtm(lat, lon);
  assert.ok(u, name);
  const b = M.fromUtm(u);
  near(b.lat, lat, 1e-6, name + ' lat');
  near(((b.lon - lon + 540) % 360) - 180, 0, 1e-6, name + ' lon');
}

{ const u = M.toUtm(42.6782, -74.1442); assert.equal(u.zone, 18); assert.equal(u.band, 'T');
  const s = M.formatMgrs(u, 8); assert.match(s, /^18T [A-Z]{2} \d{4} \d{4}$/, '8 m accuracy shows 10 m digits: ' + s);
  const s1 = M.formatMgrs(u, 1); assert.match(s1, /^18T [A-Z]{2} \d{5} \d{5}$/, s1); }

{ const u = M.toUtm(0, 0); near(u.east, 166021.443, 1, 'equator easting'); near(u.north, 0, 1, 'equator northing'); }

assert.equal(M.zoneOf(60, 5), 32, 'Norway zone 32');
assert.equal(M.digitsFor(8), 4);
assert.equal(M.digitsFor(0.8), 5);

{ const g = M.gridConvergence(42.68, -74.14); assert.ok(Math.abs(g) < 3, 'grid north near New York State is within a few degrees of true: ' + g); }

console.log('all mgrs-core checks passed');
