// A copy of the user's things: what goes into it, what is refused, and that a full phone loses nothing
const assert = require('node:assert'), B = require('../src/backup-core.js');
// Something that works like localStorage
const phone = (o = {}) => { const m = new Map(Object.entries(o)); return { get length() { return m.size; }, key: i => [...m.keys()][i], getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => m.delete(k), all: () => Object.fromEntries(m) }; };
const mark = (id, name) => ({ id, name, lat: 41, lon: -74 }), WPTS = 'pm-travel-wpts', TRACK = 'pm-travel-track';
const from = phone({ [WPTS]: JSON.stringify([mark('a', 'Spring'), mark('b', 'Gate')]), [TRACK]: JSON.stringify([{ t: 1 }, { t: 2 }, { t: 3 }]), 'pm-tomtom': 'SECRET', 'pm-511': 'SECRET', 'pm-state': '{}' });
const text = B.write(from, { places: [{ name: 'Home', lat: 40.6, lon: -73.9 }, { name: 'Work', alat: 40.7, alon: -73.8 }, { name: 'broken' }] }, 0);
assert(!text.includes('SECRET') && !text.includes('pm-state'), 'no keys and no settings of the app');
{ const old = B.read(text.replaceAll('pm-travel-', 'xy-travel-')); assert.strictEqual(old.marks, 2, 'a copy of an earlier build opens'); assert(Object.keys(old.items).every(k => k.startsWith('pm-travel-'))); }
const c = B.read(text); assert.strictEqual(c.marks, 2); assert.strictEqual(c.points, 3); assert.deepStrictEqual(c.places, [{ name: 'Home', lat: 40.6, lon: -73.9 }, { name: 'Work', lat: 40.7, lon: -73.8 }]);
// marks are joined, one that is in both stands once; the track is replaced
const to = phone({ [WPTS]: JSON.stringify([mark('b', 'My gate'), mark('z', 'Mine')]), [TRACK]: '[]', other: 'x' }); B.restore(c, to);
assert.deepStrictEqual(JSON.parse(to.getItem(WPTS)).map(w => w.name), ['My gate', 'Mine', 'Spring']); assert.strictEqual(JSON.parse(to.getItem(TRACK)).length, 3); assert.strictEqual(to.getItem('other'), 'x');
// what is not such a file
for (const [t, why] of [['{"kind":"map-ba', 'not-json'], ['{"a":1}', 'not-ours'], ['null', 'not-ours'], [JSON.stringify({ kind: 'map-backup', version: 9, items: {} }), 'newer']]) assert.throws(() => B.read(t), new RegExp(`^Error: ${why}$`));
// a file cannot write anything but the map's own things
assert.deepStrictEqual(Object.keys(B.read(JSON.stringify({ kind: 'map-backup', version: 1, items: { 'pm-state': 'x', 'pm-travel-tt': 'x', 'pm-travel-face': 'two', 'pm-travel-mil': 5 } })).items), ['pm-travel-face']);
// no room in the middle: all is as it was
{
  const was = { [WPTS]: JSON.stringify([mark('q', 'Old')]) }, full = phone(was), write = full.setItem; let n = 0;
  full.setItem = (k, v) => { if (++n === 2) throw new Error('QuotaExceededError'); write(k, v); }; // the second thing no longer fits
  assert.throws(() => B.restore(c, full), /no-room/); assert.deepStrictEqual(full.all(), was);
}
console.log('backup: all checks passed');
