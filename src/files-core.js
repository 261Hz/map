/*
 * Map files of other programs, in and out: GPX, KML, KMZ (a zipped KML) and GeoJSON. Each becomes places and lines: {points: [{name, lat, lon, ele}], lines: [{name, pts: [{lat, lon, ele, t}], area}]}.
 * KML: OGC 12-007r2. GeoJSON: RFC 7946. What a file says of colors, pictures and links is not taken. Tested in tests/files.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMFiles on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMFiles = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Signs that mean something in XML, out and in
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), plain = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
  // A place on the earth, or null
  const spot = (lat, lon, ele) => (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, ...(Number.isFinite(ele) ? { ele } : {}) } : null);
  // The blocks of one kind, with any prefix before the name (<kml:Placemark>), and the first text of a kind
  const blocks = (s, n) => s.match(new RegExp(`<(?:\\w+:)?${n}[\\s>][\\s\\S]*?</(?:\\w+:)?${n}>`, 'gi')) || [], first = (s, n) => { const m = new RegExp(`<(?:\\w+:)?${n}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${n}>`, 'i').exec(s); return m ? plain(m[1]) : ''; };

  // KML: "longitude,latitude,height" parted by spaces
  const coords = s => s.trim().split(/\s+/).map(q => { const [o, a, e] = q.split(',').map(Number); return spot(a, o, e); }).filter(Boolean);
  // A KML file
  function kml(s) {
    const out = { points: [], lines: [] };
    for (const p of blocks(s, 'Placemark')) {
      const name = first(p, 'name'); for (const b of blocks(p, 'Point')) { const q = coords(first(b, 'coordinates'))[0]; if (q) out.points.push({ name, ...q }); }
      for (const b of blocks(p, 'LineString')) { const pts = coords(first(b, 'coordinates')); if (pts.length > 1) out.lines.push({ name, pts, area: false }); }
      for (const b of blocks(p, 'Polygon')) { const pts = coords(first(blocks(b, 'outerBoundaryIs')[0] || b, 'coordinates')); if (pts.length > 2) out.lines.push({ name, pts, area: true }); }
      // A track with times (Google's extension): "longitude latitude height", and as many <when>
      for (const b of blocks(p, 'Track')) { const t = blocks(b, 'when').map(q => Date.parse(plain(q.replace(/<[^>]+>/g, '')))), pts = blocks(b, 'coord').map((q, i) => { const [o, a, e] = plain(q.replace(/<[^>]+>/g, '')).split(/\s+/).map(Number), x = spot(a, o, e); return x && { ...x, ...(Number.isFinite(t[i]) ? { t: t[i] } : {}) }; }).filter(Boolean); if (pts.length > 1) out.lines.push({ name, pts, area: false }); }
    }
    return out;
  }
  // A GPX file: waypoints, tracks by their parts, and routes
  function gpx(s) {
    const out = { points: [], lines: [] }, at = (q, n) => Number(new RegExp(`\\b${n}\\s*=\\s*["']([^"']+)`).exec(q)?.[1] ?? NaN), one = q => { const e = first(q, 'ele'), t = Date.parse(first(q, 'time')), x = spot(at(q, 'lat'), at(q, 'lon'), e === '' ? NaN : Number(e)); return x && { ...x, ...(Number.isFinite(t) ? { t } : {}) }; };
    const all = (q, n) => q.match(new RegExp(`<${n}\\b[^>]*?/>|<${n}\\b[\\s\\S]*?</${n}>`, 'gi')) || []; for (const w of all(s, 'wpt')) { const q = one(w); if (q) out.points.push({ name: first(w, 'name'), ...q }); }
    for (const k of blocks(s, 'trk')) for (const g of blocks(k, 'trkseg')) { const pts = all(g, 'trkpt').map(one).filter(Boolean); if (pts.length > 1) out.lines.push({ name: first(k.split(/<trkseg/i)[0], 'name'), pts, area: false }); }
    for (const k of blocks(s, 'rte')) { const pts = all(k, 'rtept').map(one).filter(Boolean); if (pts.length > 1) out.lines.push({ name: first(k.split(/<rtept/i)[0], 'name'), pts, area: false }); } return out;
  }
  // A GeoJSON file: one thing, or a collection
  function geojson(s) {
    const out = { points: [], lines: [] }, j = JSON.parse(s), P = c => spot(Number(c?.[1]), Number(c?.[0]), c?.[2] == null ? NaN : Number(c[2])), L = (name, c, area) => { const pts = (c || []).map(P).filter(Boolean); if (pts.length > 1) out.lines.push({ name, pts, area }); };
    const shape = (g, name) => { if (!g) return; const c = g.coordinates; switch (g.type) { case 'Point': { const q = P(c); if (q) out.points.push({ name, ...q }); break; } case 'MultiPoint': for (const x of c) shape({ type: 'Point', coordinates: x }, name); break; case 'LineString': L(name, c, false); break; case 'MultiLineString': for (const x of c) L(name, x, false); break; case 'Polygon': L(name, c?.[0], true); break; case 'MultiPolygon': for (const x of c) L(name, x[0], true); break; case 'GeometryCollection': for (const x of g.geometries || []) shape(x, name); } };
    const thing = f => { if (f?.type === 'FeatureCollection') (f.features || []).forEach(thing); else if (f?.type === 'Feature') shape(f.geometry, String(f.properties?.name ?? f.properties?.title ?? '')); else shape(f, ''); }; thing(j); return out;
  }

  // The files inside a zip, by its directory at the end: [{name, get(): bytes}]. Only plain and deflated ones
  function zip(u) {
    const v = new DataView(u.buffer, u.byteOffset, u.byteLength); let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not-zip'); const out = []; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + n)); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      out.push({ name, get: async () => { const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(from, from + size); if (how === 0) return raw; if (how !== 8) throw new Error('not-zip'); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } });
    }
    return out;
  }
  /** Reads a file by what stands in it, and not by its name. bytes: Uint8Array. Throws 'unknown' when it is none of the four, and 'empty' when nothing on the earth is in it. */
  async function read(bytes) {
    let u = bytes; if (u[0] === 0x50 && u[1] === 0x4b) { const k = zip(u).filter(f => /\.kml$/i.test(f.name)), d = k.find(f => /^doc\.kml$/i.test(f.name)) || k[0]; if (!d) throw new Error('unknown'); u = await d.get(); }
    const s = new TextDecoder().decode(u).replace(/^\uFEFF/, ''), head = s.slice(0, 2000), x = /<(?:\w+:)?kml[\s>]/i.test(head) ? kml(s) : /<gpx[\s>]/i.test(head) ? gpx(s) : /^\s*[{[]/.test(s) ? geojson(s) : null; if (!x) throw new Error('unknown'); if (!x.points.length && !x.lines.length) throw new Error('empty'); return x;
  }

  // A number as short as it can be: seven decimals, a centimeter
  const n7 = v => String(+v.toFixed(7)), c3 = p => [+p.lon.toFixed(7), +p.lat.toFixed(7), ...(Number.isFinite(p.ele) ? [+p.ele.toFixed(1)] : [])];
  /** Writes places and lines as GeoJSON, KML or GPX. */
  function write(kind, d) {
    const P = d.points || [], L = (d.lines || []).filter(l => l.pts.length > 1);
    if (kind === 'geojson') return JSON.stringify({ type: 'FeatureCollection', features: [...P.map(p => ({ type: 'Feature', properties: { name: p.name || '' }, geometry: { type: 'Point', coordinates: c3(p) } })), ...L.map(l => ({ type: 'Feature', properties: { name: l.name || '' }, geometry: l.area ? { type: 'Polygon', coordinates: [l.pts.map(c3)] } : { type: 'LineString', coordinates: l.pts.map(c3) } }))] });
    if (kind === 'kml') { const c = l => l.map(p => c3(p).join(',')).join(' '); return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Paper Map</name>\n${P.map(p => `<Placemark><name>${esc(p.name)}</name><Point><coordinates>${c([p])}</coordinates></Point></Placemark>`).join('\n')}\n${L.map(l => `<Placemark><name>${esc(l.name)}</name>${l.area ? `<Polygon><outerBoundaryIs><LinearRing><coordinates>${c(l.pts)}</coordinates></LinearRing></outerBoundaryIs></Polygon>` : `<LineString><coordinates>${c(l.pts)}</coordinates></LineString>`}</Placemark>`).join('\n')}\n</Document></kml>\n`; }
    const q = (n, p) => `<${n} lat="${n7(p.lat)}" lon="${n7(p.lon)}">${Number.isFinite(p.ele) ? `<ele>${p.ele.toFixed(1)}</ele>` : ''}${Number.isFinite(p.t) ? `<time>${new Date(p.t).toISOString()}</time>` : ''}`; return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Paper Map" xmlns="http://www.topografix.com/GPX/1/1">\n${P.map(p => `${q('wpt', p)}<name>${esc(p.name)}</name></wpt>`).join('\n')}\n${L.map(l => `<trk><name>${esc(l.name)}</name><trkseg>${l.pts.map(p => `${q('trkpt', p)}</trkpt>`).join('')}</trkseg></trk>`).join('\n')}\n</gpx>\n`;
  }
  return { read, write, zip };
});
