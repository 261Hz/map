/*
 * Plans of buildings, from OpenStreetMap's indoor mapping (Simple Indoor Tagging), anywhere in the world where someone drew one; and the floor one is on, by the air pressure.
 * The height of a floor is never assumed: it comes from the building's own numbers on the map, or from two floors that the user named. Tested in tests/indoor.test.js.
 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./out-core.js')); else root.PMIndoor = make(root.PMOut); })(typeof self !== 'undefined' ? self : this, function (O) {
  'use strict';
  /** The question for a box [south, west, north, east] */
  const query = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:40];(way["indoor"]${q};relation["indoor"]${q};way["building"]["building:levels"]${q};way["highway"~"^(steps|elevator|corridor)$"]["level"]${q};node["highway"="elevator"]${q};node["entrance"]${q};node["door"]["level"]${q};);out tags geom;`; };
  /** The floors that a thing is on: "2", "0;1", "-1-2" and "0.5" as numbers; [] when it is not told */
  function levels(s) { const out = new Set(); for (const p of String(s ?? '').split(';')) { const m = /^\s*(-?\d+(?:\.\d+)?)(?:\s*-\s*(-?\d+(?:\.\d+)?))?\s*$/.exec(p); if (!m) continue; const a = +m[1], b = m[2] == null ? a : +m[2]; if (b < a || b - a > 200) continue; for (let v = a; v <= b + 1e-9; v++) out.add(Math.round(v * 100) / 100); } return [...out]; }
  const num = s => { const m = /^\s*(\d+(?:\.\d+)?)\s*(m|ft|')?\s*$/.exec(String(s ?? '')); return m ? +m[1] * (m[2] && m[2] !== 'm' ? .3048 : 1) : null; };
  /** {parts: [{id, k: room | hall | area | wall | steps | lift | door | in, name, at: floors, g: rings, lat, lon}], houses: [{name, n: floors over the ground, high: meters, g}], floors: all that are named, from below} */
  function read(els) {
    const parts = [], houses = []; for (const e of els || []) {
      const t = e.tags || {}, g = e.type === 'node' ? [[{ lat: e.lat, lon: e.lon }]] : e.type === 'way' ? [(e.geometry || []).filter(Boolean)] : (e.members || []).filter(m => m.type === 'way' && m.geometry && m.role !== 'inner').map(m => m.geometry.filter(Boolean)), all = g.flat(); if (!all.length || !all.every(p => Number.isFinite(p.lat) && Number.isFinite(p.lon))) continue;
      if (t.building && !t.indoor) { const n = num(t['building:levels']); if (n) houses.push({ name: t.name || '', n, high: num(t.height), g: g[0] }); continue; }
      const k = t.highway === 'steps' || t.stairs === 'yes' ? 'steps' : t.highway === 'elevator' ? 'lift' : { room: 'room', corridor: 'hall', area: 'area', wall: 'wall', door: 'door' }[t.indoor] || (t.entrance ? 'in' : t.door ? 'door' : t.highway === 'corridor' ? 'hall' : t.indoor === 'yes' ? 'area' : null); if (!k) continue;
      const la = all.map(p => p.lat), lo = all.map(p => p.lon), what = t.shop || t.amenity || t.room || t.office || ''; parts.push({ id: `${e.type[0]}${e.id}`, k, name: [t.ref, t.name].filter((x, i, l) => x && l.indexOf(x) === i).join(' '), what: what === 'yes' ? '' : what.replace(/_/g, ' '), at: levels(t.level ?? t.repeat_on), g: g.map(r => r.map(p => ({ lat: p.lat, lon: p.lon }))), lat: (Math.min(...la) + Math.max(...la)) / 2, lon: (Math.min(...lo) + Math.max(...lo)) / 2 });
    }
    return { parts, houses, floors: [...new Set(parts.filter(p => p.k !== 'in').flatMap(p => p.at))].sort((a, b) => a - b) };
  }
  // Does a ring hold a point?
  const holds = (r, p) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i].lat > p.lat) !== (r[j].lat > p.lat) && p.lon < (r[j].lon - r[i].lon) * (p.lat - r[i].lat) / (r[j].lat - r[i].lat) + r[i].lon) c = !c; return c; };
  /** Meters from one floor to the next in the building about a place, by its own height and number of floors on the map, or null. The roof makes it somewhat too much. */
  function storey(houses, p) { const h = houses.find(q => q.g.length > 3 && holds(q.g, p)); return h && h.high && h.n ? h.high / h.n : null; }
  /** Rooms whose number or name has the word, those that begin with it first */
  function look(parts, w) { w = w.trim().toLowerCase(); if (!w) return []; return parts.filter(p => p.name || p.what).map(p => ({ p, k: [p.name, p.what].map(s => s.toLowerCase()).reduce((a, s) => Math.min(a, s === w ? 0 : s.startsWith(w) ? 1 : s.split(/\s+/).some(x => x.startsWith(w)) ? 2 : s.includes(w) ? 3 : 9), 9) })).filter(q => q.k < 9).sort((a, b) => a.k - b.k || a.p.name.localeCompare(b.p.name)).map(q => q.p); }
  /**
   * The floor by the pressure. set: [{f: a floor that the user named, p: hPa there, t}], the newest last; step: meters a floor by the map, or null. Gives {up: meters since the last named floor, f: the floor, or null when the height of one is not known, rough: between two floors, step, by: 'you' | 'map', old: ms}.
   * Two named floors within twenty minutes measure the step themselves. Weather moves the pressure by some 8 m for each hPa, so what was set long ago is told as old.
   */
  function floor(set, p, now, step = null, floors = []) {
    const z = set[set.length - 1]; if (!z || !(p > 0)) return null; const up = O.risen(p, z.p), two = [...set].reverse().find(q => q.f !== z.f && Math.abs(q.t - z.t) < 1200000); let s = step, by = step ? 'map' : null; if (two) { const m = O.risen(z.p, two.p) / (z.f - two.f); if (m > 2 && m < 12) { s = m; by = 'you'; } }
    if (!s) return { up, f: Math.abs(up) < 1 ? z.f : null, rough: false, step: null, by: null, old: now - z.t }; const e = z.f + up / s, l = floors.length ? floors : [Math.round(e)], f = l.reduce((a, q) => (Math.abs(q - e) < Math.abs(a - e) ? q : a), l[0]); return { up, f, rough: Math.abs(e - f) > .35, step: s, by, old: now - z.t };
  }
  return { query, levels, read, storey, look, floor };
});
