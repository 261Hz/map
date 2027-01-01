/*
 * Places shared between phones that are on the same Wi-Fi or on the hotspot of one of them: no internet, no server, no account.
 * Each packet is closed with a key made from a word that the group agrees on (PBKDF2, then AES-GCM), so that others on the same Wi-Fi see that something is sent and not what. Whoever knows the word sees everything.
 * Tested in tests/team.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMTeam on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMTeam = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Every packet of ours begins with these four signs; the second pair is the version
  const MARK = [0x50, 0x4d, 0x30, 0x31], OLD = 600000, C = () => globalThis.crypto;
  // Bytes to text for the plugin, and back
  const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // The key of a word. 300,000 rounds make guessing slow; a short word can still be guessed
  async function key(word) { const k = await C().subtle.importKey('raw', new TextEncoder().encode(word.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']); return C().subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('paper-map-team-1'), iterations: 300000 }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  // Closes a message. A packet stays under 1200 bytes, which every Wi-Fi carries in one piece
  async function seal(k, msg) { const iv = C().getRandomValues(new Uint8Array(12)), body = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(msg)))), u = new Uint8Array([...MARK, ...iv, ...body]); if (u.length > 1200) throw new Error('long'); return b64(u); }
  // Opens one: the message, or null when it is not ours, of another group, or was changed on the way
  async function open(k, s) { try { const u = un64(s); if (u.length < 33 || MARK.some((m, i) => u[i] !== m)) return null; return JSON.parse(new TextDecoder().decode(await C().subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(4, 16) }, k, u.subarray(16)))); } catch (e) { return null; } }

  // A short text from outside, without signs that break a line, and a number within bounds
  const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n), num = (v, a, z) => (Number.isFinite(v) && v >= a && v <= z ? v : null);
  /**
   * Who is in the group, and what came. hear(msg, now) takes an opened message; `me` is one's own number, whose packets come back too.
   * who: {id: {id, name, lat, lon, acc, by, t: when it was measured by the sender's clock, at: when it came}}. marks: places that were sent and are not yet taken.
   */
  function group(me) {
    const who = new Map(), marks = new Map();
    return {
      who, marks,
      hear(m, now) {
        const id = text(m?.id, 24); if (!id || id === me || !Number.isFinite(m.t) || Math.abs(now - m.t) > OLD) return ''; const name = text(m.name, 24) || id.slice(0, 4), lat = num(m.lat, -90, 90), lon = num(m.lon, -180, 180), was = who.get(id);
        if (m.k === 'at' && lat != null && lon != null) { if (was && was.t >= m.t) return ''; who.set(id, { id, name, lat, lon, acc: num(m.acc, 0, 1e6), by: text(m.by, 8), t: m.t, at: now }); return 'at'; }
        if (m.k === 'mark' && lat != null && lon != null) { const k = `${id}:${text(m.mid, 24)}`; if (marks.has(k)) return ''; marks.set(k, { key: k, from: name, name: text(m.what, 60), lat, lon, at: now }); return 'mark'; }
        if (m.k === 'bye') { return who.delete(id) ? 'bye' : ''; } return '';
      },
      // Forgets who was not heard of for half an hour
      tidy(now) { for (const [k, q] of who) if (now - q.at > 1800000) who.delete(k); }
    };
  }
  return { key, seal, open, group };
});
