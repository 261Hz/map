/*
 * A map that is drawn on the phone from numbers, not from pictures: roads, trails, water, woods, houses and names of the whole world in squares of some ten to a hundred kilobytes, so that a whole region fits on the phone and stays sharp at every zoom.
 * The squares are those of OpenFreeMap (OpenMapTiles' layout, data of OpenStreetMap), as far in as zoom 14; closer than that, the same square is drawn larger. Mapbox Vector Tiles are read by src/tiles-core.js.
 * Here is which line gets which color and width, and where the names stand. Tested in tests/vector.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMVector on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./tiles-core.js')); else root.PMVector = make(root.PMTiles);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const INDEX = 'https://tiles.openfreemap.org/planet', TOP = 14, BY = 'OpenFreeMap, © OpenMapTiles, data from OpenStreetMap';
  const AREAS = ['landcover', 'landuse', 'park', 'water', 'aeroway', 'building'], LINES = ['waterway', 'transportation', 'boundary'], NAMES = ['place', 'water_name', 'mountain_peak', 'poi', 'transportation_name', 'housenumber'];
  /** One square as it came, opened: every layer as [{type, props, rings}], places as fractions of the square */
  function open(u8) { const o = {}; for (const k of [...AREAS, ...LINES, ...NAMES]) { const L = M.layer(u8, k), e = L.extent; o[k] = L.features.map(f => ({ type: f.type, p: f.props, g: f.rings.map(r => r.map(q => [q[0] / e, q[1] / e])) })); } return o; }

  const INK = { land: '#f3f0e8', wood: '#cfe0c0', grass: '#e1ead2', wet: '#d5e3dd', sand: '#efe6c8', rock: '#e2ddd3', ice: '#eef5f8', farm: '#ece9d6', town: '#e9e5dd', park: '#d9e8cb', water: '#a5c8e1', house: '#d6cdbf', line: '#8fb6d3' };
  const cover = p => ({ wood: INK.wood, grass: INK.grass, wetland: INK.wet, sand: INK.sand, rock: INK.rock, ice: INK.ice, farmland: INK.farm })[p.class], use = p => (/^(residential|commercial|industrial|retail|suburb|quarter|neighbourhood)$/.test(p.class) ? INK.town : /^(cemetery|pitch|playground|stadium|zoo|theme_park)$/.test(p.class) ? INK.grass : /^(military|quarry)$/.test(p.class) ? '#e6d9d3' : null);
  // Roads by their class: color, color of the edge, and width in points at zoom 14. Twice as wide for each zoom closer up to 18, and never thinner than a hair.
  const ROAD = { motorway: ['#e9a06b', '#b4683a', 3.4], trunk: ['#edb57c', '#b98046', 3], primary: ['#f5d089', '#bd9a50', 2.7], secondary: ['#faeaae', '#bfae72', 2.3], tertiary: ['#ffffff', '#b3aa9a', 2], minor: ['#ffffff', '#bdb5a6', 1.5], service: ['#ffffff', '#c9c2b5', .9], raceway: ['#ffffff', '#bdb5a6', 1.5], busway: ['#ffffff', '#bdb5a6', 1.5] };
  const wide = (w, z) => Math.max(.5, w * 2 ** ((Math.min(18, z) - 14) * (z < 14 ? .45 : .72)));
  /**
   * Draws one square into g, `size` points wide. d: the opened square; z: the zoom it is drawn for; cut: {x, y, k}: of the square only the part x, y of 2^k by 2^k is wanted.
   */
  function paint(g, d, z, size, cut = { x: 0, y: 0, k: 0 }) {
    const s = size * 2 ** cut.k, X = v => v * s - cut.x * size, Y = v => v * s - cut.y * size, road = f => !f.p.subclass || f.p.class !== 'rail';
    const trace = f => { for (const r of f.g) { let on = false; for (const q of r) { const x = X(q[0]), y = Y(q[1]); if (on) g.lineTo(x, y); else { g.moveTo(x, y); on = true; } } } };
    const near = f => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const r of f.g) for (const q of r) { const x = X(q[0]), y = Y(q[1]); if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return c > -40 && a < size + 40 && e > -40 && b < size + 40; };
    const fill = (l, color) => { for (const f of l) { const c = color(f.p); if (!c || f.type !== 3 || !near(f)) continue; g.fillStyle = c; g.beginPath(); trace(f); g.fill('evenodd'); } };
    const line = (l, color, w, dash = []) => { const q = l.filter(f => f.type === 2 && near(f)); if (!q.length) return; g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); for (const f of q) trace(f); g.stroke(); };
    g.save(); g.fillStyle = INK.land; g.fillRect(0, 0, size, size); g.lineJoin = 'round'; g.lineCap = 'butt';
    fill(d.landuse, use); fill(d.landcover, cover); fill(d.park, () => INK.park); fill(d.water, () => INK.water); line(d.waterway.filter(f => f.p.brunnel !== 'tunnel'), INK.line, wide(1.1, z)); fill(d.aeroway, () => '#dcd8d4');
    if (z >= 14) { g.strokeStyle = '#b9ad9b'; g.lineWidth = .6; g.setLineDash([]); for (const f of d.building) if (f.type === 3 && near(f)) { g.fillStyle = INK.house; g.beginPath(); trace(f); g.fill('evenodd'); if (z >= 16) g.stroke(); } }
    const R = d.transportation.filter(road), by = c => R.filter(f => f.p.class === c), T = Object.keys(ROAD).filter(c => z >= ({ service: 14, minor: 12, tertiary: 10 })[c] || !({ service: 14, minor: 12, tertiary: 10 })[c]).reverse();
    g.lineCap = 'round'; for (const c of T) line(by(c), ROAD[c][1], wide(ROAD[c][2], z) + 1.2); for (const c of T) line(by(c), ROAD[c][0], wide(ROAD[c][2], z)); g.lineCap = 'butt';
    line(R.filter(f => f.p.class === 'rail' || f.p.class === 'transit'), '#7c766d', wide(.9, z), [6, 3]); line(by('ferry'), '#5b8fb3', 1, [5, 4]);
    if (z >= 13) { line(by('track'), '#8a5a2b', wide(.9, z), [7, 3]); const foot = by('path'); line(foot.filter(f => f.p.subclass !== 'steps'), '#8a2f1d', wide(.75, z), [3, 2.2]); line(foot.filter(f => f.p.subclass === 'steps'), '#8a2f1d', wide(1.4, z), [1, 1.6]); }
    line(d.boundary.filter(f => f.p.admin_level <= 2 && !f.p.maritime), '#7a5c86', 1.6, [8, 3, 2, 3]); line(d.boundary.filter(f => f.p.admin_level > 2 && f.p.admin_level <= 4 && !f.p.maritime), '#a08bab', 1, [5, 3]); g.restore();
  }

  // A name in the language of the app, else in Latin letters, else as it is written there
  const named = (p, lang) => p[`name:${lang}`] || (lang === 'en' ? p.name_en : '') || p['name:latin'] || p.name || '';
  const SIZE = { country: [15, 0], state: [13, 1], province: [13, 1], city: [15, 2], town: [13, 3], village: [12, 5], hamlet: [11, 6], suburb: [11, 6], quarter: [11, 7], neighbourhood: [11, 7], isolated_dwelling: [10, 8], island: [12, 4] };
  /**
   * The names of a square for a zoom, the weightiest first: [{s: text, u, v: place as a fraction of the square, size, color, rank, turn: direction of a road in radians, len: its length as a fraction of the square}]
   */
  function names(d, z, lang) {
    const out = [], at = f => (f.g[0] || [])[0], put = (f, o) => { const q = o.at || at(f); if (q && o.s && q[0] >= 0 && q[0] < 1 && q[1] >= 0 && q[1] < 1) out.push({ u: q[0], v: q[1], turn: null, ...o }); };
    for (const f of d.place) { const q = SIZE[f.p.class]; if (q) put(f, { s: named(f.p, lang), size: q[0], color: '#2a2622', rank: q[1] + (f.p.rank || 0) / 100 }); }
    for (const f of d.water_name) if (f.type === 1) put(f, { s: named(f.p, lang), size: 12, color: '#2c6288', rank: 4 }); for (const f of d.mountain_peak) put(f, { s: named(f.p, lang) ? `▲ ${named(f.p, lang)}` : '', size: 11, color: '#6b4a24', rank: 5, ele: f.p.ele });
    if (z >= 12) for (const f of d.transportation_name) { if (f.type !== 2) continue; const r = f.g.reduce((a, b) => (b.length > a.length ? b : a), f.g[0] || []); if (r.length < 2) continue; let m = 0; for (let i = 1; i < r.length; i++) m += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); let w = m / 2, k = 1; while (k < r.length - 1 && w > Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1])) { w -= Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]); k++; } const a = r[k - 1], b = r[k], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; put(f, { at: [a[0] + (b[0] - a[0]) * w / h, a[1] + (b[1] - a[1]) * w / h], s: named(f.p, lang) || f.p.ref || '', size: 11, color: '#3b352e', rank: 6 + (/motorway|trunk|primary/.test(f.p.class) ? 0 : 2), turn: Math.atan2(b[1] - a[1], b[0] - a[0]), len: m }); }
    if (z >= 15) for (const f of d.poi) put(f, { s: named(f.p, lang), size: 10, color: '#6a4f8a', rank: 9 + Math.min(.99, (f.p.rank || 50) / 100) }); if (z >= 17) for (const f of d.housenumber) put(f, { s: String(f.p.housenumber || ''), size: 9, color: '#6d655a', rank: 11 });
    return out.sort((a, b) => a.rank - b.rank);
  }
  /** All the squares that a box needs, from the whole world down to zoom 14: ['z/x/y']. box: [south, west, north, east] */
  function squares(b, top = TOP) { const l = []; for (let z = 0; z <= top; z++) { const n = 2 ** z, X = lo => Math.min(n - 1, Math.max(0, Math.floor((lo + 180) / 360 * n))), Y = la => Math.min(n - 1, Math.max(0, Math.floor((1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n))); for (let x = X(b[1]); x <= X(b[3]); x++) for (let y = Y(b[2]); y <= Y(b[0]); y++) l.push(`${z}/${x}/${y}`); } return l; }

  // ---------- Overture: roads and addresses that OpenStreetMap may not have ----------
  const OVER = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/';
  /** The newest edition in the list that the store gives (XML) */
  const edition = xml => (String(xml).match(/tiles\/(\d{4}-\d\d-\d\d\.\d+)\//g) || []).sort().pop()?.slice(6, -1) || null;
  // A name, whichever way the edition writes it
  const word = p => { if (typeof p['@name'] === 'string') return p['@name']; try { const n = typeof p.names === 'string' ? JSON.parse(p.names) : p.names; return n?.primary || ''; } catch (e) { return ''; } };
  /** Roads of one square: [{name, kind, g: [[u, v], ...]}]; addresses: [{s: number, street, u, v}] */
  const overRoads = u8 => { const L = M.layer(u8, 'segment'); return L.features.filter(f => f.type === 2 && f.props.subtype !== 'rail' && f.props.subtype !== 'water').flatMap(f => f.rings.map(r => ({ name: word(f.props), kind: f.props.class || '', g: r.map(q => [q[0] / L.extent, q[1] / L.extent]) }))); };
  const overDoors = u8 => { const L = M.layer(u8, 'address'); return L.features.filter(f => f.type === 1 && f.props.number).map(f => ({ s: String(f.props.number), street: f.props.street || '', u: f.rings[0][0][0] / L.extent, v: f.rings[0][0][1] / L.extent })); };
  /** Those roads that lie nowhere along the map's own, and by how much: more than `off` of the square away at most of their points */
  function missing(mine, theirs, off = .004) {
    const C = 64, grid = new Map(), put = (x, y) => { const k = `${Math.floor(x * C)},${Math.floor(y * C)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y]); }, walk = (g, f) => { for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (off / 2))); for (let k = 0; k <= n; k++) f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); } };
    for (const g of mine) walk(g, put);
    return theirs.filter(r => { let n = 0, far = 0; walk(r.g, (x, y) => { n++; const cx = Math.floor(x * C), cy = Math.floor(y * C); let hit = false; for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) hit = (grid.get(`${cx + i},${cy + j}`) || []).some(q => Math.hypot(q[0] - x, q[1] - y) < off); if (!hit) far++; }); return n > 1 && far / n > .6; });
  }
  return { INDEX, TOP, BY, open, paint, names, named, squares, OVER, edition, overRoads, overDoors, missing };
});
