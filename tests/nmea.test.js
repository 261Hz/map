/* Lines of an outside receiver. */
const assert = require('node:assert'), N = require('../src/nmea-core.js'), sum = s => { let c = 0; for (const x of s) c ^= x.charCodeAt(0); return `$${s}*${c.toString(16).toUpperCase().padStart(2, '0')}\r\n`; };
// The example that is printed in every description of GGA
assert.ok(N.line('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47')); assert.equal(N.line('$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.5,M,46.9,M,,*47'), null, 'one sign is wrong');
const r = N.reader(), a = sum('GNGGA,123519.00,4807.038,S,01131.000,W,4,18,0.6,545.4,M,46.9,M,,') + sum('GNRMC,123519.00,A,4807.038,S,01131.000,W,10.0,084.4,230394,,,R') + sum('GNGST,123519.00,0.1,,,,0.012,0.009,0.020'), b = sum('GNGGA,123520.00,4807.100,S,01131.000,W,1,9,2.0,540,M,46.9,M,,');
// Broken in the middle of a line, and whole only when the next second begins
assert.deepEqual(r.feed(a.slice(0, 50), 1), []); assert.deepEqual(r.feed(a.slice(50), 2), []); const [q] = r.feed(b, 3);
assert.ok(Math.abs(q.lat + 48.1173) < 1e-6 && Math.abs(q.lon + 11.516667) < 1e-5); assert.ok(Math.abs(q.alt - 592.3) < 1e-9 && q.msl === 545.4 && q.kind === 'rtk' && q.sats === 18 && q.accBy === 'receiver' && Math.abs(q.acc - .015) < 1e-9 && Math.abs(q.speed - 5.14444) < 1e-4 && q.bearing === 84.4);
const z = r.flush(4); assert.ok(z.acc === 10 && z.accBy === 'dop' && z.speed === null);
// No position yet, and lines that are not for us
const n = N.reader(); n.feed(sum('GPGGA,1,,,,,0,00,,,M,,M,,') + 'garbage\n$GPGGA,1*00\n' + sum('GPGSV,1,1,00'), 1); assert.equal(n.flush(1), null); assert.equal(n.state.bad, 1); console.log('nmea: ok');
