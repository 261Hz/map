/*
 * A copy of what you made on the map: tracks, marks, routes, settings. It is one file of plain text (JSON) that you keep yourself.
 * It moves your things to a new phone. Maps saved for use with no signal are not in it, since they can be fetched again.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMBackup on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMBackup = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KIND = 'map-backup', VERSION = 1;
  // Everything the map keeps begins with this
  const OURS = 'pm-travel-';
  // The key of the user's own TomTom account. It is a secret, and a copy may be sent to others, so it stays behind.
  const SECRET = /-tt$|tomtom/i;

  // Is this one of the map's own things, and fit to be copied?
  const mine = key => key.startsWith(OURS) && !SECRET.test(key);

  /*
   * Makes the copy. `store` works like localStorage. `state` is the app's settings, of which only the places are taken.
   * Returns the text of the file.
   */
  function write(store, state, now) {
    const items = {};
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (mine(key)) items[key] = store.getItem(key);
    }
    return JSON.stringify({ kind: KIND, version: VERSION, at: new Date(now).toISOString(), items, places: state?.places || [] });
  }

  /*
   * Reads a copy and says what is in it, before anything is changed. Throws an error with one of these words, which the page explains:
   * 'not-json' (not such a file at all), 'not-ours' (another kind of file), 'newer' (made by a later version of the app).
   */
  function read(text) {
    let file;
    try { file = JSON.parse(text); } catch (e) { throw new Error('not-json'); }
    if (!file || file.kind !== KIND || typeof file.items !== 'object' || !file.items) throw new Error('not-ours');
    if (!(file.version <= VERSION)) throw new Error('newer');
    // A copy made by an earlier build has two other letters in front of its keys. Only our own keys, and only text: a file from elsewhere can put nothing else into the app
    const items = Object.fromEntries(Object.entries(file.items).map(([key, value]) => [key.replace(/^[a-z]{2}-travel-/, OURS), value]).filter(([key, value]) => mine(key) && typeof value === 'string'));
    // A place needs a name and two numbers
    const places = (Array.isArray(file.places) ? file.places : []).filter(p => p && p.name && Number.isFinite(p.lat ?? p.alat) && Number.isFinite(p.lon ?? p.alon))
      .map(p => ({ name: String(p.name), lat: p.lat ?? p.alat, lon: p.lon ?? p.alon }));
    // How many marks and track points it holds, so that the user can see whether it is the right file
    const list = (key, pick) => { try { const v = pick(JSON.parse(items[key])); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
    return { at: Date.parse(file.at) || null, items, places, marks: list(OURS + 'wpts', v => v), points: list(OURS + 'track', v => v?.pts ?? v) };
  }

  /*
   * Puts a copy that `read` has read into the phone. The marks are joined with those already there; anything else in the file takes the place of what was there.
   * Everything is written, or nothing: when the phone has no room in the middle, what was there before is put back.
   */
  function restore(copy, store) {
    const was = new Map(), key = OURS + 'wpts', next = { ...copy.items };
    try {
      const old = JSON.parse(store.getItem(key) || '[]'), add = JSON.parse(next[key] || '[]'), seen = new Set(old.map(w => w.id));
      if (Array.isArray(old) && Array.isArray(add)) next[key] = JSON.stringify([...old, ...add.filter(w => !seen.has(w.id))]);
    } catch (e) { /* the marks here, or in the file, cannot be read: then those of the file are used as they are */ }
    try {
      for (const [k, v] of Object.entries(next)) { was.set(k, store.getItem(k)); store.setItem(k, v); }
    } catch (e) {
      for (const [k, v] of was) { if (v === null) store.removeItem(k); else store.setItem(k, v); }
      throw new Error('no-room');
    }
    return Object.keys(next).length;
  }

  return { write, read, restore, mine };
});
