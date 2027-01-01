/* Sharing between phones: closed, opened, and what is believed. */
const assert = require('node:assert'), T = require('../src/team-core.js');
(async () => {
  const a = await T.key('blue river 7'), b = await T.key(' blue river 7 '), c = await T.key('other'), now = Date.now(), m = { k: 'at', id: 'A', name: 'Dan', lat: 41, lon: -74, acc: 5, t: now }, s = await T.seal(a, m);
  assert.deepEqual(await T.open(b, s), m, 'the same word'); assert.equal(await T.open(c, s), null, 'another group'); assert.ok(!atob(s).includes('Dan')); assert.notEqual(await T.seal(a, m), s, 'never twice the same'); assert.equal(await T.open(a, 'AAAA'), null); assert.equal(await T.open(a, '!'), null);
  const u = Buffer.from(s, 'base64'); u[30] ^= 1; assert.equal(await T.open(a, u.toString('base64')), null, 'changed on the way'); await assert.rejects(T.seal(a, { x: 'y'.repeat(1300) }), /long/);
  const g = T.group('ME'); assert.equal(g.hear(m, now), 'at'); assert.equal(g.hear(m, now), '', 'the same again'); assert.equal(g.hear({ ...m, id: 'ME' }, now), '', 'my own'); assert.equal(g.hear({ ...m, t: now - 7e5 }, now), '', 'old'); assert.equal(g.hear({ ...m, lat: 100, t: now + 1 }, now), ''); assert.equal(g.hear(null, now), '');
  assert.equal(g.hear({ k: 'mark', id: 'A', name: 'Dan', mid: '1', what: 'Water\n\u202ehere', lat: 1, lon: 2, t: now }, now), 'mark'); assert.equal([...g.marks.values()][0].name, 'Water  here'); assert.equal(g.hear({ k: 'mark', id: 'A', mid: '1', lat: 1, lon: 2, t: now }, now), '', 'sent three times, kept once');
  g.tidy(now + 2e6); assert.equal(g.who.size, 0); g.hear({ ...m, t: now + 5 }, now); assert.equal(g.hear({ k: 'bye', id: 'A', t: now }, now), 'bye'); console.log('team: ok');
})().catch(e => { console.error(e); process.exit(1); });
