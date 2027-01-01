/* Galileo's signed messages (src/osnma-core.js). The recorded messages are those that the satellites sent on March 7, 2022 and in December 2023, from the tests of galileo-osnma by Daniel Estevez (MIT or Apache-2.0). */
const a = require('node:assert'), O = require('../src/osnma-core.js'), h = O.hex, crypto = require('node:crypto').webcrypto, W = 604800;
(async () => {
  // both public keys are proved by the root of the European Union's tree, and one wrong bit is found
  const k1 = await O.publicKey(O.KEYS[0]), k2 = await O.publicKey(O.KEYS[1]); a.deepStrictEqual([k1.id, k2.id, k1.name], [1, 2, 'P-256']); const bad = O.KEYS[0].slice(); bad[40] ^= 1; a.strictEqual(await O.publicKey(bad), null);
  // the root key of 2022
  const d = h('22504921049821 25d3964da3a2 841e1de4d458c0e9842476e004666cf3 7958de285197a26353f1a4c66d7e3d291853ba5a13c9c3484a267770112a13383ea52d3a019d5b6e1dd187b9453cdf06ca7f34ea1497525aaf18f1f9f1fccb12 29897735c021b0417393b5'), r = O.rootKey(0x52, d);
  a.deepStrictEqual([r.pkid, r.chain, r.hash, r.mac, r.len, r.tag, r.table, r.t, r.name], [2, 1, 0, 0, 16, 40, 0x21, 1176 * W + 0x21 * 3600 - 30, 'P-256']); a.strictEqual(r.pad.length, 11);
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', O.join(r.msg, r.sig))); a.deepStrictEqual([...sum.slice(0, 11)], [...r.pad], 'the filling of the message fits'); a.strictEqual(await O.signed(r, k1), false, 'another key did not sign it');
  // each key leads back to the one before, and all of them to the signed root
  const T = s => 1176 * W + s, K = h('1958e7766fb408cbd6a8defce4c7d566'); a.ok(await O.follows(h('9542aad47abf39bafe566861afe880b2'), T(120960), { key: h('42b419da6ada1c0a3d6f56a5e5dc59a7'), t: T(120930) }, r)); a.ok(await O.follows(h('42b419da6ada1c0a3d6f56a5e5dc59a7'), T(120930), { key: r.key, t: r.t }, r)); a.ok(await O.follows(K, T(121080), { key: r.key, t: r.t }, r)); a.ok(!await O.follows(K, T(121110), { key: r.key, t: r.t }, r));
  // the tag of satellite 21 for its own orbit and clock
  const nav = h('1207d0ec19902e001fe106aa04ed971211f0561f49eace67884d1857819f123ff037489342c3c296c765c3831ac48540017ffd87d0fe85ee31fff6200c680bfe4800501400'), g = { tag: h('8f54588871') }; a.ok(await O.fits(g, 0, 21, T(121050), 1, nav, r, K)); const moved = nav.slice(); moved[20] ^= 4; a.ok(!await O.fits(g, 0, 21, T(121050), 1, moved, r, K), 'an orbit that was changed is found'); a.ok(!await O.fits(g, 0, 20, T(121050), 1, nav, r, K));
  // the order of the tags, of both years
  const m22 = O.tags(h('7eff9e16a5ddf004f03c9b6b1b074d492edd670b0260ef9b833613c094a872a7f612058f2ef763240ec5ca400fadf112479f05449a25d82e80c80000'), r); a.strictEqual(m22.l.length, 6); a.ok(await O.ordered(m22, 19, T(121050), r, K)); a.ok(!await O.ordered(m22, 18, T(121050), r, K));
  const c23 = { ...r, table: 34, alpha: h('e409305bb856') }, m23 = O.tags(h('8836afa35bebb132bf2f08e9240f0ad4c04fa2080f1d02fb7f5303c1d4a6c53b4a050f82b1534cfe08cfb32cdf025f50cf3904d27826303910bf0000'), c23); a.ok(await O.ordered(m23, 3, 1268 * W + 208890, c23, h('334fd3e568c04e2a44dba78a0301c34a')), 'with free places');

  // A whole broadcast, made here with keys of our own: two satellites for some minutes, page by page as Android gives them
  const sha = async u => new Uint8Array(await crypto.subtle.digest('SHA-256', u)), pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)), half = O.join(Uint8Array.of(2 + (raw[64] & 1)), raw.slice(1, 33));
  const nodes = [1, 2, 3, 4].map(i => new Uint8Array(32).fill(i)), leaf = O.join(Uint8Array.of(0x13), half); let root = await sha(leaf); for (const n of nodes) root = await sha(O.join(root, n)); const pkr = O.join(Uint8Array.of(0x70), ...nodes, leaf, new Uint8Array(6)); a.strictEqual((await O.publicKey(pkr, root)).id, 3);
  const t0 = 1420 * W + 36000, c = { len: 16, tag: 40, table: 0x21, alpha: h('0102030405060708'.slice(0, 12)) }, keys = new Map(); let key = new Uint8Array(16).fill(7); for (let t = t0 + 900; t >= t0 - 30; t -= 30) { keys.set(t, key); key = await O.before(key, t, c); }
  const head = O.join(Uint8Array.of(0x23, 0, 0x49, 0x21, 1420 >> 8, 1420 & 255, 10), c.alpha, keys.get(t0 - 30)), nma = 0x82, sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, O.join(Uint8Array.of(nma), head.slice(1)))), fill = (await sha(O.join(Uint8Array.of(nma), head.slice(1), sig))).slice(0, 11), kroot = O.join(head, sig, fill); a.strictEqual(kroot.length, 104);
  const mac = async (k, m) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), m));
  const word = (k, prn, t) => { const w = new Uint8Array(16).fill(prn * 7 + k); O.put(w, 0, Uint8Array.of(k << 2), 0, 6); if (k === 5) { const s = O.stamp(t); O.put(w, 73, s, 0, 32); } return w; }, ORDER = [2, 4, 6, 7, 8, 17, 19, 16, 0, 0, 1, 3, 5, 0, 0];
  const nav0 = (prn, sub) => { const q = new Uint8Array(69); for (const k of [1, 2, 3, 4, 5]) O.put(q, O.PLACE[k][0], word(k, prn, sub + 24), 6, O.PLACE[k][1]); return q; };
  const crc = u => { let x = 0; for (let i = 0; i < 196; i++) { x ^= O.num(u, i, 1) << 23; x = x & 0x800000 ? (x << 1 ^ 0x864cfb) & 0xffffff : x << 1 & 0xffffff; } return x; }, page = (w, os) => { const u = new Uint8Array(29); O.put(u, 2, w, 0, 112); O.put(u, 114, Uint8Array.of(128), 0, 2); O.put(u, 116, w, 112, 16); O.put(u, 132, os, 0, 40); const x = crc(u); O.put(u, 196, Uint8Array.of(x >> 16, x >> 8 & 255, x & 255), 0, 24); return u; };
  const sats = [11, 24], ROWS = { 0: [[0, 1], [4, 0], [0, 1], [12, 0], [0, 1]], 1: [[0, 1], [0, 1], [12, 0], [0, 1], [12, 1]] };
  async function mack(prn, t) { // each tag for the data of the half minute before
    const k = keys.get(t + 30), m = new Uint8Array(60), other = sats.find(x => x !== prn), tag = async (i, who) => { const b = new Uint8Array(69); O.put(b, 0, Uint8Array.of(0x80), 0, 2); O.put(b, 2, nav0(who, t - 30), 0, 549); return mac(k, O.join(i ? Uint8Array.of(who, prn) : Uint8Array.of(prn), O.stamp(t), Uint8Array.of(i + 1), b)); };
    O.put(m, 0, await tag(0, prn), 0, 40); const s = await mac(k, O.join(Uint8Array.of(prn), O.stamp(t))); O.put(m, 40, s, 0, 12); O.put(m, 52, Uint8Array.of(0x10), 0, 4); const row = ROWS[t / 30 % 2]; for (let i = 1; i < 6; i++) { const [kind, far] = row[i - 1], who = far ? other : prn; O.put(m, i * 56, await tag(i, who), 0, 40); O.put(m, i * 56 + 40, Uint8Array.of(who, kind << 4 | 1), 0, 16); } O.put(m, 336, keys.get(t), 0, 128); return m;
  }
  async function play(L, { lie = 0, late = 0, until = 240 } = {}) {
    for (let t = t0; t < t0 + until; t += 30) { const M = new Map(); for (const s of sats) M.set(s, await mack(s, t)); const n = (t - t0) / 30;
      for (let i = 0; i < 15; i++) for (const [j, s] of sats.entries()) { const b = (n * 2 + j) % 8, hk = O.join(Uint8Array.of(nma, 0x20 | b), kroot.slice(b * 13, b * 13 + 13)), w = word(ORDER[i], s, t + 2 * i); if (s === lie && ORDER[i] === 3) w[6] ^= 1; L.feed(s, page(w, O.join(hk.slice(i, i + 1), M.get(s).slice(i * 4, i * 4 + 4))), (t + 2 * i - O.GAL + late) * 1000 + 300 + j * 250); } }
    await L.idle(); return L.state();
  }
  const mine = { root, keys: [pkr] }; let s = await play(O.listener(mine)), v = O.verdict(s); a.strictEqual(s.key, 'live', JSON.stringify(s)); a.strictEqual(s.status, 'on'); a.strictEqual(s.pkid, 3); a.deepStrictEqual([v.word, v.good, v.bad], ['signed', 2, 0]); a.ok(s.sats.every(q => q.ok > 2 && !q.bad), JSON.stringify(s.sats)); a.ok(Math.abs(s.off) < 1, `time ${s.off}`);
  s = await play(O.listener(mine), { lie: 24 }); v = O.verdict(s); a.ok(s.sats.find(q => q.prn === 24).bad > 2 && !s.sats.find(q => q.prn === 24).ok, 'the false orbit of one satellite is found'); a.strictEqual(s.sats.find(q => q.prn === 11).bad, 0);
  s = await play(O.listener(mine), { late: 90 }); a.strictEqual(O.verdict(s).word, 'late', 'recorded and sent again a minute and a half later');
  s = await play(O.listener({ root: O.ROOT })); a.deepStrictEqual([s.key, s.why, O.verdict(s).word], ['none', 'key', 'wait'], 'a broadcast with a key that is not proved is not believed');
  const p = page(word(1, 11, t0), new Uint8Array(5)); a.ok(O.page(p)); p[9] ^= 2; a.strictEqual(O.page(p), null, 'a page that was heard wrongly'); a.strictEqual(O.page(new Uint8Array(3)), null);
  console.log('osnma ok');
})().catch(e => { console.error(e); process.exit(1); });
