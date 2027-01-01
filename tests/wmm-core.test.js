'use strict';
const assert = require('node:assert/strict'), W = require('../src/wmm-core.js');
const near = (x, y, e, m) => assert.ok(Math.abs(x - y) <= e, `${m}: ${x} vs ${y}`);

// Official WMM2025 test values, NOAA NCEI, WMM2025_TEST_VALUES.txt
const rows = [
  [2025.0, 0, 80, 0, 6521.6, 145.9, 54791.5, 1.28],
  [2025.0, 0, 0, 120, 39677.8, -109.6, -10580.2, -0.16],
  [2025.0, 0, -80, 240, 6117.5, 15751.9, -52022.5, 68.78],
  [2025.0, 100, 80, 0, 6216.0, 92.4, 52598.8, 0.85],
  [2027.5, 0, 80, 0, 6500.8, 294.5, 54869.4, 2.59],
  [2027.5, 100, -80, 240, 5984.0, 14760.1, -49317.7, 67.93]
];
for (const [year, h, lat, lon, X, Y, Z, D] of rows) {
  const f = W.field(lat, lon, h, year);
  near(f.X, X, 2, `X ${year} ${lat}`);
  near(f.Y, Y, 2, `Y ${year} ${lat}`);
  near(f.Z, Z, 2, `Z ${year} ${lat}`);
  near(f.D, D, 0.05, `D ${year} ${lat}`);
}

// Test place, December 2026: the app already records about 12.5° W from WMM2025
{ const d = W.declination(42.68, -74.14, 20, Date.UTC(2026, 11, 15)); assert.ok(d < -10 && d > -15, 'Test place declination west: ' + d); }

console.log('all wmm-core checks passed');
