/*
 * Galileo's signed messages (OSNMA): proof that the orbits and clocks that the phone heard were written by Galileo's own operators, and by nobody else.
 * How it goes, by the OSNMA Signal-in-Space ICD 1.1 and the Galileo Open Service ICD 2.1:
 *   Each satellite sends a page every two seconds. Forty bits of it belong to OSNMA: eight of a slow part (keys and signatures) and 32 of a fast part (tags). Fifteen pages, 30 seconds, make one message.
 *   The slow part, in blocks gathered from all satellites, brings the root key with a signature (ECDSA). The public key for it comes the same way, and is itself proved by a hash tree whose root, published by the European Union, stands below.
 *   The fast part brings tags, each made from a satellite's orbit and clock with a key that is made public only 30 seconds later. Each key, hashed again and again, must lead back to the signed root key.
 * What it does not prove: GPS, GLONASS and BeiDou are not signed by it, and someone who records the real signals and sends them out again later passes this check. For that the time in the signal is held against the phone's own.
 * The layout was checked against the open library galileo-osnma by Daniel Estevez (MIT), whose recorded messages also serve as tests: tests/osnma.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMOsnma on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('node:crypto').webcrypto); else root.PMOsnma = make(root.crypto);
})(typeof self !== 'undefined' ? self : this, function (crypto) {
  'use strict';
  const S = () => crypto.subtle, WEEK = 604800;
  const hex = s => Uint8Array.from(s.replace(/\s+/g, '').match(/../g) || [], x => parseInt(x, 16)), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
  const bit = (u, i) => u[i >> 3] >> (7 - (i & 7)) & 1;
  // n bits from place i as a number, up to 48 of them
  const num = (u, i, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 2 + bit(u, i + k); return v; };
  // Copies n bits from one list of bytes to a place in another
  const put = (to, at, from, i, n) => { for (let k = 0; k < n; k++) { const m = 128 >> ((at + k) & 7); if (bit(from, i + k)) to[(at + k) >> 3] |= m; else to[(at + k) >> 3] &= ~m; } };
  const sha = async u => new Uint8Array(await S().digest('SHA-256', u));
  // The time as the signal writes it: 12 bits of week and 20 of seconds
  const stamp = t => { const w = Math.floor(t / WEEK) % 4096, s = t % WEEK; return Uint8Array.of(w >> 4, (w & 15) << 4 | s >> 16, s >> 8 & 255, s & 255); };

  // The root of the hash tree, and the public keys 1 and 2 as they were broadcast with their proofs (Dec 2023). A later key comes from the satellites and is proved by the same root.
  const ROOT = hex('0E63F552C8021709043C239032EFFE941BF22C8389032F5F2701E0FBC80148B8');
  const COMMON = '316fa9285f5a1e44042413bdaf18aa3cf684723397d7b8325aeca1ebca9f0f649905424cbe482a1a32b01064f85d0c36df038e52ce128e7ec5f323e165b182a71537bdb010972eb4a3b90baacd14941ef40da2cb2b82d378b315c008decefd8e';
  const KEYS = [hex(`7001631bdced79d4317bc2870ee3895bd59cf2b6ea516fabbfdf1d739626146ffe${COMMON}110374a925cfa0ff1805e5c5a58fdba31bf0145d5b5be2f062d3f8bb2ee98f0f6db0e823c5e75e78`), hex(`71e5530a33d5cb60c95016b8aec74593dbcdf2711d399ea24869173ca229379a15${COMMON}12033578e5c711a9c3bddd1ca4ee85f7c51b367897cb40b88568a0c897da30efb7c324e0222c9080`)];

  /** One page as Android gives it: 228 bits, the even half and then the odd one. {word: 16 bytes, os: 5 bytes} or null when it is an alert page or its check sum is wrong. */
  function page(u) {
    if (!u || u.length < 29 || bit(u, 0) !== 0 || bit(u, 114) !== 1 || bit(u, 1) || bit(u, 115)) return null;
    let c = 0; for (let i = 0; i < 196; i++) { c ^= bit(u, i) << 23; c = c & 0x800000 ? (c << 1 ^ 0x864cfb) & 0xffffff : c << 1 & 0xffffff; } // CRC-24Q, over all that stands before it
    if (c !== num(u, 196, 24)) return null;
    const word = new Uint8Array(16), os = new Uint8Array(5); put(word, 0, u, 2, 112); put(word, 112, u, 116, 16); put(os, 0, u, 132, 40); return { word, os };
  }
  /** The time at which a page began, where its word tells it: seconds since the start of Galileo time, or only of the week ({tow}); else null */
  function timeOf(w) {
    const k = num(w, 0, 6); if (k === 5) return { t: num(w, 73, 12) * WEEK + num(w, 85, 20) }; if (k === 0 && num(w, 6, 2) === 2) return { t: num(w, 96, 12) * WEEK + num(w, 108, 20) }; if (k === 6) return { tow: num(w, 105, 20) }; return null;
  }

  // ---------- keys ----------
  const CURVE = { 'P-256': { n: 32, p: 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n, b: 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn }, 'P-521': { n: 66, p: 2n ** 521n - 1n, b: 0x051953eb9618e1c9a1f929a21a0b68540eea2da725b99b315f3b8b489918ef109e156193951ec7e937b1652c0bd3bb1bf073573df883d2c34f1ef451fd46b503f00n } };
  const big = u => u.reduce((v, x) => v * 256n + BigInt(x), 0n), bytes = (v, n) => { const o = new Uint8Array(n); for (let i = n - 1; i >= 0; i--) { o[i] = Number(v & 255n); v >>= 8n; } return o; };
  const pow = (b, e, m) => { let r = 1n; b %= m; while (e) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
  /** A public key that was sent as half a point, made whole for the browser's own check of signatures */
  async function openKey(z, name) {
    const C = CURVE[name], x = big(z.subarray(1)), y2 = (x * x * x - 3n * x + C.b) % C.p; let y = pow((y2 + C.p) % C.p, (C.p + 1n) / 4n, C.p); if (z[0] !== 2 && z[0] !== 3 || (y * y - y2) % C.p) throw new Error('not a point of the curve'); if (Number(y & 1n) !== (z[0] & 1)) y = C.p - y;
    return S().importKey('raw', join(Uint8Array.of(4), bytes(x, C.n), bytes(y, C.n)), { name: 'ECDSA', namedCurve: name }, false, ['verify']);
  }
  /** A message with a public key: {id, name, key} when its proof leads to the root, {alert: true} for the message that says to stop using the service, or null */
  async function publicKey(d, root = ROOT) {
    const nb = d[0] >> 4, type = d[129] >> 4, id = d[129] & 15; if (nb < 7 || nb > 10 || d.length < (nb + 6) * 13) return null; const size = type === 1 ? 33 : type === 3 ? 67 : type === 4 ? (nb + 6) * 13 - 130 : 0; if (!size) return null;
    let h = await sha(d.subarray(129, 130 + size)), m = d[0] & 15; for (let i = 0; i < 4; i++) { const q = d.subarray(1 + 32 * i, 33 + 32 * i); h = await sha(m & 1 ? join(q, h) : join(h, q)); m >>= 1; }
    if (!same(h, root)) return null; if (type === 4) return { alert: true }; const name = type === 1 ? 'P-256' : 'P-521'; return { id, name, key: await openKey(d.subarray(130, 130 + size), name) };
  }
  const KEYLEN = [12, 13, 14, 15, 16, 20, 24, 28, 32], TAGLEN = { 5: 20, 6: 24, 7: 28, 8: 32, 9: 40 };
  /** The message with the root key: {pkid, chain, key, t, len, tag, table, alpha, hash, mac, kind, msg, sig} or null */
  function rootKey(nma, d) {
    const nb = d[0] >> 4; if (nb < 1 || nb > 8 || d.length < (nb + 6) * 13) return null; const len = KEYLEN[d[2] >> 4], tag = TAGLEN[d[2] & 15], rest = (nb + 6) * 13 - 13 - len; if (!len || !tag) return null;
    const pad = n => (13 - (len + n) % 13) % 13, n = rest === 64 + pad(64) ? 64 : rest === 132 + pad(132) ? 132 : 0; if (!n) return null;
    return { pkid: d[0] & 15, chain: d[1] >> 6, hash: d[1] >> 2 & 3, mac: d[1] & 3, len, tag, table: d[3], t: num(d, 36, 12) * WEEK + d[6] * 3600 - 30, alpha: d.slice(7, 13), key: d.slice(13, 13 + len), msg: join(Uint8Array.of(nma), d.subarray(1, 13 + len)), sig: d.slice(13 + len, 13 + len + n), pad: d.slice(13 + len + n, (nb + 6) * 13), name: n === 64 ? 'P-256' : 'P-521' };
  }
  /** Is that root key signed by this public key? */
  async function signed(r, pub) { const h = await sha(join(r.msg, r.sig)); return same(r.pad, h.slice(0, r.pad.length)) && r.name === pub.name && S().verify({ name: 'ECDSA', hash: r.name === 'P-256' ? 'SHA-256' : 'SHA-512' }, pub.key, r.sig, r.msg); }
  // The key of half a minute earlier, made from a key of the time t
  const before = async (key, t, c) => (await sha(join(key, stamp(t - 30), c.alpha))).slice(0, c.len);
  /** Does a key of the time t lead back to one that is known, {key, t}? At most some two days of half minutes are gone back. */
  async function follows(key, t, known, c) { let n = (t - known.t) / 30; if (n < 1 || n > 6000) return false; for (; n > 0; n--) { key = await before(key, t, c); t -= 30; } return same(key, known.key); }
  const hmac = async (key, m) => new Uint8Array(await S().sign('HMAC', await S().importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), m));

  // ---------- tags ----------
  // Which tag stands where, for both halves of a minute (ICD 1.1, annex C): kind of data, S for the satellite itself, E for another; F is free. The first tag is always the satellite's own.
  const TABLE = { 27: ['0E 0E 0E 12S 0E', '0E 0E 4S 12S 0E'], 28: ['0E 0E 0E 0S 0E 0E 12S 0E 0E', '0E 0E 0S 0E 0E 4S 12S 0E 0E'], 31: ['0E 0E 12S 0E', '0E 0E 12S 4S'], 33: ['0E 4S 0E 12S 0E', '0E 0E 12S 0E 12E'], 34: ['F 4S F 12S 0E', 'F 0E 12S 0E 12E'], 35: ['F 4S F 12S F', 'F F 12S F F'], 36: ['F 4S F 12S', 'F 0E 12S 12E'], 37: ['0E 4S 0E 12S', '0E 0E 12S 12E'], 38: ['F 4S F 12S', 'F F 12S F'], 39: ['F 4S F', 'F 0E 12S'], 40: ['0E 4S 12S', '0E 0E 12E'], 41: ['F 4S F', 'F F 12S'] };
  /** The fast part of one satellite's half minute: {tags: [{tag, prn, kind, cop}], key}, where the first tag has prn null, its own */
  function tags(m, c) {
    const w = c.tag + 16, n = Math.floor((480 - c.len * 8) / w), l = []; for (let i = 0; i < n; i++) { const tag = new Uint8Array(Math.ceil(c.tag / 8)); put(tag, 0, m, i * w, c.tag); l.push(i ? { tag, prn: num(m, i * w + c.tag, 8), kind: num(m, i * w + c.tag + 8, 4), cop: num(m, i * w + c.tag + 12, 4), info: [num(m, i * w + c.tag, 8), num(m, i * w + c.tag + 8, 8)] } : { tag, prn: null, kind: 0, seq: num(m, c.tag, 12), cop: num(m, c.tag + 12, 4) }); }
    const key = new Uint8Array(c.len); put(key, 0, m, n * w, c.len * 8); return { l, key };
  }
  /** Do the tags stand in the order that the table asks for, and does their own seal hold? key: that of half a minute later */
  async function ordered(q, prn, t, c, key) {
    const row = TABLE[c.table]?.[t / 30 % 2]?.split(' '); if (!row || row.length !== q.l.length - 1) return false; const free = [];
    for (let i = 1; i < q.l.length; i++) { const s = row[i - 1], g = q.l[i]; if (s === 'F') { free.push(...g.info); continue; } if (g.kind !== parseInt(s, 10) || s.endsWith('S') && g.prn !== prn || g.prn < 1 || g.prn > 36) return false; }
    const h = await hmac(key, join(Uint8Array.of(prn), stamp(t), Uint8Array.from(free))); return num(h, 0, 12) === q.l[0].seq;
  }
  /** Does a tag fit the data? i: its place; prn: whose page it came in; d: whose data it is for; data: 549 bits; status: the two bits that tell how the service stands */
  async function fits(g, i, prn, t, status, data, c, key) {
    const body = new Uint8Array(69); put(body, 0, Uint8Array.of(status << 6), 0, 2); put(body, 2, data, 0, 549);
    const h = await hmac(key, join(i ? Uint8Array.of(g.prn, prn) : Uint8Array.of(prn), stamp(t), Uint8Array.of(i + 1), body)); for (let k = 0; k < c.tag; k++) if (bit(h, k) !== bit(g.tag, k)) return false; return true;
  }
  const PLACE = { 1: [0, 120], 2: [120, 120], 3: [240, 122], 4: [362, 120], 5: [482, 67] }; // where the words 1 to 5 stand among the 549 bits

  /**
   * Listens to all the satellites. feed(prn, bytes, at): a page as it came and the phone's clock then, in milliseconds since 1970. What it knows is in state():
   * {pages, sats: [{prn, ok, bad, at}], key: 'none' | 'root' | 'live', status: 'test' | 'on' | 'off' | '', pkid, blocks: [have, of], off: seconds by which the signal's time differs from the phone's, or null, why}
   */
  function listener(o = {}) {
    const root = o.root || ROOT, pubs = new Map(), SUB = new Map(), NAV = new Map(), MACK = new Map(), R = new Map(); let base = null, ticks = [], dsm = null, chain = null, known = null, live = false, status = 0, off = null, why = '', pages = 0, pkid = 0, alerted = false, work = Promise.resolve();
    const ready = Promise.all((o.keys || KEYS).map(async d => { const k = await publicKey(d, root); if (k?.key) pubs.set(k.id, k); }));
    // The time of a page: from the phone's clock, set right by those pages that tell their own time. All satellites send in step, so that one telling is good for all.
    const when = at => (base == null ? null : Math.round((at / 1000 + base) / 2) * 2);
    async function slow(hk, t) {
      const id = hk[1] >> 4, n = hk[1] & 15; if (!dsm || dsm.id !== id || dsm.nma !== hk[0]) dsm = { id, nma: hk[0], b: [], done: false }; if (dsm.done) return; dsm.b[n] = hk.slice(2); if (!dsm.b[0]) return;
      const nb = (dsm.b[0][0] >> 4) + 6; if (nb > 16 || nb < 7) { dsm = null; return; } dsm.of = nb; for (let i = 0; i < nb; i++) if (!dsm.b[i]) return; dsm.done = true; const d = join(...dsm.b.slice(0, nb));
      if (id > 11) { const k = await publicKey(d, root); if (k?.alert) { alerted = true; known = null; why = 'alert'; } else if (k) pubs.set(k.id, k); return; }
      const r = rootKey(dsm.nma, d); if (!r) { why = 'form'; return; } pkid = r.pkid; if (r.hash || r.mac) { why = 'kind'; return; } const pub = pubs.get(r.pkid); if (!pub) { why = 'key'; return; } if (!await signed(r, pub)) { why = 'sign'; return; }
      status = dsm.nma >> 6; why = status === 3 ? 'off' : ''; if (dsm.nma >> 4 & 3) { if (r.chain !== (dsm.nma >> 4 & 3)) return; } else if (r.chain) return; // a chain that is only announced is not in force yet
      if (!chain || chain.chain !== r.chain || !same(chain.alpha, r.alpha)) { chain = r; known = { key: r.key, t: r.t }; live = false; }
    }
    // A new key opens the tags of the half minute before
    async function check(key, t) {
      for (const [prn, q] of MACK.get(t - 30) || []) { const m = tags(q.m, chain); if (!await ordered(m, prn, t - 30, chain, key)) continue;
        for (const [i, g] of m.l.entries()) { if (g.kind !== 0 || !g.cop) continue; const who = i ? g.prn : prn, data = dataOf(who, t - 60, g.cop); if (!data) continue; const ok = await fits(g, i, prn, t - 30, q.status, data, chain, key), s = R.get(who) || { prn: who, ok: 0, bad: 0, at: 0 }; s[ok ? 'ok' : 'bad']++; if (ok) s.at = t; else s.badAt = t; R.set(who, s); } }
    }
    // The orbit and clock of a satellite as they stood in the half minute t, when its words are not older than the tag allows
    function dataOf(prn, t, cop) { const n = NAV.get(prn), d = new Uint8Array(69); if (!n) return null; for (const k of [1, 2, 3, 4, 5]) { const q = n[k]?.filter(x => x.t <= t).pop(); if (!q || (t - q.t) / 30 + 1 > cop) return null; put(d, PLACE[k][0], q.w, 6, PLACE[k][1]); } return d; }
    async function one(prn, u, at) {
      await ready; const p = page(u); if (!p) return; pages++; const k = num(p.word, 0, 6), q = timeOf(p.word);
      if (q) { let t = q.t; if (t == null && base != null) { const g = at / 1000 + base, w = Math.floor(g / WEEK); t = [w - 1, w, w + 1].map(x => x * WEEK + q.tow).sort((a, b) => Math.abs(a - g) - Math.abs(b - g))[0]; } if (t != null) { ticks.push(t - at / 1000); if (ticks.length > 15) ticks.shift(); const s = [...ticks].sort((a, b) => a - b); base = s[s.length >> 1]; off = base - GAL; } }
      const t = when(at); if (t == null) return; const sub = Math.floor(t / 30) * 30, i = t % 30 / 2;
      if (PLACE[k]) { const n = NAV.get(prn) || {}; (n[k] ||= []).push({ t: sub, w: p.word }); if (n[k].length > 30) n[k].shift(); NAV.set(prn, n); }
      let s = SUB.get(prn); if (!s || s.t !== sub) { s = { t: sub, got: 0, hk: new Uint8Array(15), m: new Uint8Array(60) }; SUB.set(prn, s); } if (!(s.got & 1 << i)) { s.got |= 1 << i; s.hk[i] = p.os[0]; s.m.set(p.os.subarray(1), i * 4); }
      if (s.got !== 0x7fff || s.m.every(x => !x) || alerted) return; s.got |= 1 << 15; // a satellite that does not carry OSNMA now sends zeros
      if (!MACK.has(sub)) { MACK.set(sub, new Map()); for (const x of MACK.keys()) if (x < sub - 120) MACK.delete(x); } MACK.get(sub).set(prn, { m: s.m, status: s.hk[0] >> 6 }); await slow(s.hk, sub);
      if (!chain || !known || status === 3) return; const key = tags(s.m, chain).key; if (sub <= known.t) return; if (await follows(key, sub, known, chain)) { known = { key, t: sub }; live = true; why = ''; await check(key, sub); } else if (!live) why = 'chain';
    }
    return {
      feed: (prn, u, at) => (work = work.then(() => one(prn, u, at)).catch(e => { why = e.message; })), idle: () => work,
      state: () => ({ pages, sats: [...R.values()].map(s => ({ ...s })).sort((a, b) => a.prn - b.prn), key: live ? 'live' : known ? 'root' : 'none', status: ['', 'test', 'on', 'off'][status], pkid, blocks: dsm && !known ? [dsm.b.filter(Boolean).length, dsm.of || 0] : null, off, why, now: known?.t ?? null })
    };
  }
  // Galileo time began 13 seconds before midnight of August 22, 1999 (UTC), and has gone on without the leap seconds since: 18 more by now than UTC counted from there, 5 of them since that day
  const GAL = -(Date.UTC(1999, 7, 22) / 1000 - 13) + 5;
  /** In one word: 'signed' when satellites proved themselves in the last five minutes; 'forged' when a tag did not fit as well; 'late' when the time in the signal is off by more than half a minute; 'wait' */
  function verdict(s) {
    const near = x => x && s.now != null && s.now - x < 300, good = s.sats.filter(q => near(q.at)).length, bad = s.sats.filter(q => near(q.badAt) && !(q.at > q.badAt)).length;
    return { good, bad, word: s.why === 'alert' || s.status === 'off' ? 'off' : bad && !good || bad > 1 ? 'forged' : good && s.off != null && Math.abs(s.off) > 30 ? 'late' : good ? 'signed' : 'wait' };
  }
  return { page, timeOf, publicKey, rootKey, signed, follows, before, tags, ordered, fits, listener, verdict, KEYS, ROOT, GAL, hex, put, num, stamp, join, PLACE };
});
