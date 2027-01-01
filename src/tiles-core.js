/* Reads building footprints and heights out of an Overture Maps vector-tile archive (PMTiles v3 holding Mapbox Vector Tiles)
 * with a few partial downloads, and merges them with OpenStreetMap's. Tested in tests/tiles-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  class Buf { constructor(u8) { this.u = u8; this.p = 0; }
    vi() { let r = 0, m = 1, b; do { if (this.p >= this.u.length) throw new Error('tile data ends early'); b = this.u[this.p++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; } }
  // The beginning of a PMTiles file: where its list and its tiles lie, and how they are packed
  function header(u8) {
    if (new TextDecoder().decode(u8.subarray(0, 7)) !== 'PMTiles' || u8[7] !== 3) throw new Error('not a PMTiles v3 archive');
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = o => Number(v.getBigUint64(o, true));
    return { root: n(8), rootLen: n(16), leaf: n(40), data: n(56), dirComp: u8[97], tileComp: u8[98], type: u8[99], minZoom: u8[100], maxZoom: u8[101] };
  }
  // The list of tiles: for each one its number, how many in a row are the same, and where it lies
  function directory(u8) {
    const b = new Buf(u8), n = b.vi(), e = []; let id = 0; for (let i = 0; i < n; i++) { id += b.vi(); e.push({ id, run: 0, len: 0, off: 0 }); }
    for (const x of e) x.run = b.vi(); for (const x of e) x.len = b.vi(); for (let i = 0; i < n; i++) { const o = b.vi(); e[i].off = o === 0 && i ? e[i - 1].off + e[i - 1].len : o - 1; } return e;
  }
  // Finds a tile in the list by halving. The answer may also be a further list, in which one has to go on looking.
  function find(dir, id) { let lo = 0, hi = dir.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (dir[m].id === id) return dir[m]; if (dir[m].id < id) lo = m + 1; else hi = m - 1; } const e = dir[hi]; return e && (e.run === 0 || id - e.id < e.run) ? e : null; }
  // Hilbert-curve number of a tile, counted from zoom 0
  function tileId(z, x, y) { let acc = (Math.pow(4, z) - 1) / 3, d = 0; for (let s = Math.pow(2, z) / 2; s >= 1; s /= 2) { const rx = Math.floor(x / s) % 2, ry = Math.floor(y / s) % 2; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = s - 1 - (x % s); y = s - 1 - (y % s); } else { x %= s; y %= s; } const t = x; x = y; y = t; } else { x %= s; y %= s; } } return acc + d; }
  // Unpacks gzip, by what the browser already has
  async function gunzip(u8, comp) { if (comp === 1 || comp === 0) return u8; if (comp !== 2) throw new Error('unknown tile compression'); return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  // range(offset, length) -> Uint8Array
  async function open(range) { const h = header(await range(0, 127)), cache = new Map(), dirAt = async (o, l) => { const k = o + ':' + l; if (!cache.has(k)) cache.set(k, directory(await gunzip(await range(o, l), h.dirComp))); return cache.get(k); };
    return { header: h, async tile(z, x, y) { const id = tileId(z, x, y); let o = h.root, l = h.rootLen; for (let k = 0; k < 4; k++) { const e = find(await dirAt(o, l), id); if (!e) return null; if (e.run > 0) return gunzip(await range(h.data + e.off, e.len), h.tileComp); o = h.leaf + e.off; l = e.len; } return null; } }; }
  // Mapbox Vector Tile -> [{props, rings}] of one layer; ring points in tile units with extent
  function layer(u8, want) {
    const msg = (u, f) => { const b = new Buf(u); while (b.p < u.length) { const k = b.vi(), t = k & 7, n = Math.floor(k / 8); let v; if (t === 0) v = b.vi(); else if (t === 2) { const l = b.vi(); v = u.subarray(b.p, b.p + l); b.p += l; } else if (t === 5) { v = new DataView(u.buffer, u.byteOffset + b.p, 4).getFloat32(0, true); b.p += 4; } else if (t === 1) { v = new DataView(u.buffer, u.byteOffset + b.p, 8).getFloat64(0, true); b.p += 8; } else throw new Error('bad tile'); f(n, v); } };
    const dec = new TextDecoder(), pack = u => { const b = new Buf(u), o = []; while (b.p < u.length) o.push(b.vi()); return o; }, zz = v => (v % 2 ? -(v + 1) / 2 : v / 2);
    let out = null; msg(u8, (n, L) => { if (n !== 3) return; let name = '', extent = 4096; const keys = [], vals = [], feats = [];
      msg(L, (k, v) => { if (k === 1) name = dec.decode(v); else if (k === 2) feats.push(v); else if (k === 3) keys.push(dec.decode(v)); else if (k === 4) { let x = null; msg(v, (q, w) => { x = q === 1 ? dec.decode(w) : q === 6 ? zz(w) : q === 7 ? !!w : w; }); vals.push(x); } else if (k === 5) extent = v; });
      if (name !== want) return; out = { extent, features: feats.map(f => { let tags = [], geom = [], type = 0; msg(f, (k, v) => { if (k === 2) tags = pack(v); else if (k === 3) type = v; else if (k === 4) geom = pack(v); }); const props = {}; for (let i = 0; i < tags.length; i += 2) props[keys[tags[i]]] = vals[tags[i + 1]];
        const rings = []; let x = 0, y = 0, r = null; for (let i = 0; i < geom.length;) { const c = geom[i] & 7, n_ = geom[i] >> 3; i++; if (c === 7) { if (r) r.push([...r[0]]); continue; } for (let k = 0; k < n_; k++) { x += zz(geom[i++]); y += zz(geom[i++]); if (c === 1) { r = [[x, y]]; rings.push(r); } else r.push([x, y]); } } return { type, props, rings }; }) }; });
    return out || { extent: 4096, features: [] };
  }
  // The area of an outline; its sign tells an outer edge from a hole
  const area = r => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; };
  // The tile over a point, with the place inside it as a fraction
  const tileXY = (lat, lon, z) => { const n = 2 ** z, s = lat * Math.PI / 180; return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n]; };
  // The corner of a tile, as latitude and longitude
  const latLon = (x, y, z) => { const n = 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180]; };
  // Buildings from an opened archive within R meters of a place: [{h, est, pts:[[lat, lon], ...]}]; est when only floors are known.
  // Projection error bound: toFixed(6) <= 0.11 m, spherical degree factors (110500/111300) < 0.5% for local search radius.
  async function buildings(pm, lat, lon, R) {
    const z = Math.min(14, pm.header.maxZoom), dLat = R / 110500, dLon = Math.min(180, R / (111300 * Math.max(0.01, Math.cos(lat * Math.PI / 180)))), [x0, y0] = tileXY(lat + dLat, lon - dLon, z), [x1, y1] = tileXY(lat - dLat, lon + dLon, z), out = [], seen = new Set();
    for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) {
      const u = await pm.tile(z, tx, ty); if (!u) continue; const L = layer(u, 'building');
      for (const f of L.features) { if (f.type !== 3 || f.props.is_underground === true) continue; let h = +f.props.height, est = false; if (!(h > 0)) { h = +f.props.num_floors > 0 ? +f.props.num_floors * 3.1 : null; est = true; }
        f.rings.forEach((r, i) => { if (r.length < 4 || area(r) <= 0) return; const pts = r.map(q => latLon(tx + q[0] / L.extent, ty + q[1] / L.extent, z).map(v => +v.toFixed(6))); if (!pts.some(q => Math.abs(q[0] - lat) < dLat && Math.abs(q[1] - lon) < dLon)) return; const id = `${f.props.id || pts[0]}:${i}`; if (seen.has(id)) return; seen.add(id); out.push({ h, est, pts }); }); }
    }
    return out;
  }
  // Does a point lie inside an outline?
  const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][0] > p[0]) !== (P[j][0] > p[0]) && p[1] < (P[j][1] - P[i][1]) * (p[0] - P[i][0]) / (P[j][0] - P[i][0]) + P[i][1]) c = !c; return c; };
  // The middle of an outline's corners
  const mid = P => { let y = 0, x = 0; const n = P.length - 1 || 1; for (let i = 0; i < n; i++) { y += P[i][0]; x += P[i][1]; } return [y / n, x / n]; };
  // OpenStreetMap stays first: Overture only gives a height where OSM has none, and adds buildings OSM lacks.
  function merge(osm, extra) {
    const out = osm.map(b => ({ ...b })), boxes = out.map(b => [Math.min(...b.pts.map(q => q[0])), Math.min(...b.pts.map(q => q[1])), Math.max(...b.pts.map(q => q[0])), Math.max(...b.pts.map(q => q[1]))]); let heights = 0, added = 0;
    for (const e of extra) { const c = mid(e.pts); let hit = false;
      out.forEach((b, i) => { if (i >= osm.length) return; const o = mid(b.pts), B = boxes[i]; if (!((c[0] >= B[0] && c[0] <= B[2] && c[1] >= B[1] && c[1] <= B[3] && inside(c, b.pts)) || inside(o, e.pts))) return; hit = true; if (b.est && !b.x && e.h && !e.est) { b.h = e.h; b.est = false; b.x = 1; heights++; } });
      if (!hit) { const hasH = e.h != null && e.h > 0; out.push({ h: hasH ? e.h : null, est: e.est, unavailable: !hasH, pts: e.pts, name: '', x: 1 }); added++; } }
    return { blds: out, heights, added };
  }
  return { header, directory, tileId, open, layer, buildings, merge };
});
