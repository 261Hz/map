/*
 * The newest clear picture from space: Sentinel-2 of the European Union, ten meters a dot, every place some twice a week. Served with no key by Microsoft's Planetary Computer.
 * First it is asked which passes there were over a place and how cloudy each was; then the squares of the chosen pass are fetched like those of any map.
 * Asked on Jan 1, 2027: the list and a square answered, with a pass two days old. Tested in tests/fresh.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMFresh on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMFresh = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const API = 'https://planetarycomputer.microsoft.com/api', MIN = 8, TOP = 14;
  const CLEAR = 20; // percent of cloud over the whole square of 110 km, up to which a pass counts as clear
  /** The question: every pass over a box of half a degree round a place in the last 90 days, newest first. The place is rounded to a tenth of a degree. */
  const askUrl = (p, now = Date.now()) => { const a = +p.lat.toFixed(1), o = +p.lon.toFixed(1); return `${API}/stac/v1/search?collections=sentinel-2-l2a&bbox=${[o - .25, a - .25, o + .25, a + .25].map(v => v.toFixed(2)).join(',')}&datetime=${new Date(now - 90 * 864e5).toISOString().slice(0, 10)}/..&limit=250&sortby=-datetime&fields=id,geometry,properties.datetime,properties.eo:cloud_cover`; };
  /** The passes: [{id, day, cloud, ring: [lon, lat, ...]}], newest first. One that was worked over again counts once. */
  function read(j) {
    const out = [], seen = new Set();
    for (const f of Array.isArray(j?.features) ? j.features : []) {
      const q = f.properties || {}, g = f.geometry, rings = g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(c => c[0]) : [], t = Date.parse(q.datetime), c = q['eo:cloud_cover'];
      if (!/^S2[A-Z]_MSIL2A_\d{8}T\d{6}_R\d{3}_T\w{5}_\d{8}T\d{6}$/.test(f.id) || !rings.length || !Number.isFinite(t) || !Number.isFinite(c)) continue;
      const k = f.id.slice(0, 44); if (seen.has(k)) continue; seen.add(k); out.push({ id: f.id, day: new Date(t).toISOString().slice(0, 10), t, cloud: c, rings: rings.map(r => r.flat()) });
    }
    return out.sort((a, b) => b.t - a.t);
  }
  /** Is a place inside an outline of [lon, lat, lon, lat, ...]? */
  function inside(r, lat, lon) { let yes = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > lat) !== (r[j + 1] > lat) && lon < (r[j] - r[i]) * (lat - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) yes = !yes; return yes; }
  const holds = (s, lat, lon) => s.rings.some(r => inside(r, lat, lon));
  /** The days on which a place was seen: [{day, cloud}], newest first */
  function days(l, p) { const m = new Map(); for (const s of l) if (holds(s, p.lat, p.lon)) { const q = m.get(s.day); if (!q || s.cloud < q.cloud) m.set(s.day, { day: s.day, cloud: s.cloud }); } return [...m.values()]; }
  /** The day that is shown when none was chosen: the newest clear one, or else the one with the least cloud; null when there was no pass */
  function best(l, p) { const d = days(l, p); return d.find(q => q.cloud <= CLEAR) || d.slice().sort((a, b) => a.cloud - b.cloud)[0] || null; }
  /** The pass from which a square is taken: of the chosen day, or where that day did not reach, the newest clear one that does */
  function pass(l, day, lat, lon) { const h = l.filter(s => holds(s, lat, lon)); return h.find(s => s.day === day) || h.find(s => s.cloud <= CLEAR) || h[0] || null; }
  // Ways to look at it. Leaves throw back near infrared (band 8), which no eye sees, and water swallows it; short infrared (band 12) shows what is dry, bare or burned.
  const V = (...b) => `${b.map(x => `&assets=${x}`).join('')}${b.map(x => `&asset_bidx=${x}%7C1`).join('')}&rescale=1000,4500`, VIEWS = { eye: '&assets=visual&asset_bidx=visual%7C1%2C2%2C3', plants: V('B08', 'B04', 'B03'), dry: V('B12', 'B8A', 'B04') };
  /** The address of a square. {lat, lon} is its middle. Null where no pass reached, and farther out than the server draws */
  function url(l, day, z, x, y, view = 'eye') {
    if (!l || z < MIN || z > TOP) return null; const n = 2 ** z, lon = (x + .5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / n))) * 180 / Math.PI, s = pass(l, day, lat, lon);
    return s && `${API}/data/v1/item/tiles/WebMercatorQuad/${z}/${x}/${y}@1x?collection=sentinel-2-l2a&item=${s.id}${VIEWS[view] || VIEWS.eye}&nodata=0&format=png`;
  }
  return { askUrl, read, days, best, pass, url, VIEWS, MIN, TOP, CLEAR };
});
