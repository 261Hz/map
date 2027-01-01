/* Whose land: public land from PAD-US (USGS), and the lines between lots from the states that publish them.
 * Only outlines are asked for. Names, mailing addresses and values of private owners are never requested. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.PMLand = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PADUS = 'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/PADUS_Public_Access/FeatureServer/0/query';
  // Outer planning boundaries ("Proclamation") and designations lie over private land too, so they are left out; bases of the armed forces are known only from there and stay in.
  const WHERE = "Category IN ('Fee','Easement','Other','Unknown') OR MngNm_Desc='Department of Defense'";
  /** Each was asked for a real place on Dec 30, 2026 and answered. box: [south, west, north, east], wide enough for the state. */
  const STATES = [
    { id: 'NY', name: 'New York', he: 'ניו יורק', box: [40.47, -79.77, 45.02, -71.85], url: 'https://nysgeohub.ny.gov/arcgis/rest/services/Parcels/NYS_Tax_Parcels_Public/MapServer/1/query', src: 'NYS ITS Geospatial Services, ORPTS and the counties', part: true },
    { id: 'NJ', name: 'New Jersey', he: 'ניו ג׳רזי', box: [38.92, -75.57, 41.36, -73.88], url: 'https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0/query', src: 'NJ Office of GIS and the counties' },
    { id: 'CT', name: 'Connecticut', he: 'קונטיקט', box: [40.98, -73.73, 42.06, -71.78], url: 'https://services3.arcgis.com/3FL1kr7L4LvwA2Kb/arcgis/rest/services/Connecticut_CAMA_and_Parcel_Layer/FeatureServer/0/query', src: 'Connecticut GIS Office and the towns' },
    { id: 'PA', name: 'Pennsylvania', he: 'פנסילבניה', box: [39.71, -80.53, 42.28, -74.68], url: 'https://maps.pasda.psu.edu/server/rest/services/PA_Parcels/MapServer/1/query', src: 'PASDA, Penn State, and the counties', part: true },
    { id: 'VT', name: 'Vermont', he: 'ורמונט', box: [42.72, -73.44, 45.02, -71.46], url: 'https://services1.arcgis.com/BkFxaEFNwHqX3tAw/ArcGIS/rest/services/FS_VCGI_VTPARCELS_WM_NOCACHE_v2/FeatureServer/1/query', src: 'Vermont Center for Geographic Information' },
    { id: 'MD', name: 'Maryland', he: 'מרילנד', box: [37.88, -79.49, 39.73, -75.04], url: 'https://mdgeodata.md.gov/imap/rest/services/PlanningCadastre/MD_ParcelBoundaries/MapServer/0/query', src: 'Maryland Department of Planning, MD iMAP' },
    { id: 'WI', name: 'Wisconsin', he: 'ויסקונסין', box: [42.49, -92.9, 47.1, -86.8], url: 'https://dnrmaps.wi.gov/arcgis/rest/services/DW_Map_Dynamic/EN_County_Tax_Parcels_WTM_Ext_Dynamic_L16/MapServer/0/query', src: 'Wisconsin Statewide Parcel Map' },
    { id: 'MT', name: 'Montana', he: 'מונטנה', box: [44.35, -116.06, 49.01, -104.03], url: 'https://gisservice.mt.gov/ArcGIS/rest/services/msdi_cadastral_map_v1/MapServer/1/query', src: 'Montana State Library, Montana Cadastral' }
  ];
  // Do two boxes touch?
  const touches = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  // The states that have open lists of property lines and lie in this box
  const statesAt = b => STATES.filter(s => touches(s.box, b));

  // ---------- the map is asked for in fixed squares, so that a server learns the square and not where one stands ----------
  const SIZE = { land: 20, lots: 2, fire: 50 }; // hundredths of a degree
  const cellKey = (kind, lat, lon) => { const n = SIZE[kind]; return `${Math.floor(lat * 100 / n + 1e-9)}/${Math.floor(lon * 100 / n + 1e-9)}`; };
  // The box of one square, from its name
  const cellBox = (kind, key) => { const n = SIZE[kind], [i, j] = key.split('/').map(Number), f = v => +(v * n / 100).toFixed(2); return [f(i), f(j), f(i + 1), f(j + 1)]; };
  // The names of all squares that a box touches
  function cellsIn(kind, b) { const [i0, j0] = cellKey(kind, b[0], b[1]).split('/').map(Number), [i1, j1] = cellKey(kind, b[2] - 1e-6, b[3] - 1e-6).split('/').map(Number), out = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out.push(`${i}/${j}`); return out; }

  // A question's parts, joined for an address
  const q = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  // "Whatever touches this box", in the words of these servers
  const env = b => ({ geometry: `${b[1]},${b[0]},${b[3]},${b[2]}`, geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects' });
  // Where the public land of a square is asked for (PAD-US)
  const landUrl = (b, from = 0) => `${PADUS}?${q({ where: WHERE, ...env(b), outSR: 4326, outFields: 'OBJECTID,Unit_Nm,Pub_Access,Category,MngNm_Desc,MngTp_Desc', geometryPrecision: 5, maxAllowableOffset: 0.0001, resultOffset: from, resultRecordCount: 200, f: 'geojson' })}`;
  // Where the property lines of a square are asked for
  const lotsUrl = (s, b, from = 0) => `${s.url}?${q({ where: '1=1', ...env(b), outSR: 4326, outFields: 'OBJECTID', geometryPrecision: 5, maxAllowableOffset: 0.00002, resultOffset: from, resultRecordCount: 1000, f: 'geojson' })}`;
  // Wildfires burning now: the agencies' own perimeters (WFIGS, National Interagency Fire Center)
  const FIRES = 'https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query';
  // Where the wildfires that still burn are asked for
  const fireUrl = (b, from = 0) => `${FIRES}?${q({ where: 'attr_PercentContained IS NULL OR attr_PercentContained<100', ...env(b), outSR: 4326, outFields: 'OBJECTID,poly_IncidentName,attr_PercentContained,poly_DateCurrent', geometryPrecision: 5, maxAllowableOffset: 0.0003, resultOffset: from, resultRecordCount: 200, f: 'geojson' })}`;
  // A fire: its name, how much of it is held, when that was known, and its edge
  const fireOf = (f, b) => { const p = f.properties || {}, r = pack(f.geometry, b); return r.length ? { name: String(p.poly_IncidentName || '').trim(), pc: Number.isFinite(p.attr_PercentContained) ? p.attr_PercentContained : null, t: p.poly_DateCurrent || null, r } : null; };
  // Did the server cut its answer short, so that the rest must be asked for?
  const more = j => !!(j.exceededTransferLimit || j.properties?.exceededTransferLimit);

  // ---------- outlines ----------
  /** What of a ring lies in a box (Sutherland and Hodgman). Ring: [lon, lat, lon, lat, ...] in 1e-5 degree. */
  function clip(ring, b) {
    const e5 = v => Math.round(v * 1e5), sides = [[1, e5(b[0]), 1], [0, e5(b[1]), 1], [1, e5(b[2]), -1], [0, e5(b[3]), -1]]; let p = ring;
    for (const [ax, lim, s] of sides) {
      const out = [], n = p.length; if (!n) break;
      for (let i = 0; i < n; i += 2) {
        const a = [p[(i + n - 2) % n], p[(i + n - 1) % n]], c = [p[i], p[i + 1]], ia = (a[ax] - lim) * s >= 0, ic = (c[ax] - lim) * s >= 0;
        if (ia !== ic) { const u = (lim - a[ax]) / (c[ax] - a[ax]), x = [0, 0]; x[ax] = lim; x[1 - ax] = Math.round(a[1 - ax] + (c[1 - ax] - a[1 - ax]) * u); out.push(x[0], x[1]); }
        if (ic) out.push(c[0], c[1]);
      }
      p = out;
    }
    return p.length >= 6 ? p : null;
  }
  // The outlines of a shape, as whole numbers, which take a quarter of the room
  const rings = g => (g?.type === 'Polygon' ? g.coordinates : g?.type === 'MultiPolygon' ? g.coordinates.flat() : []).map(r => { const o = []; for (let i = 0; i < r.length - 1; i++) o.push(Math.round(r[i][0] * 1e5), Math.round(r[i][1] * 1e5)); return o; });
  // The outlines cut to the square, without those that lie wholly outside it
  const pack = (g, b) => rings(g).map(r => clip(r, b)).filter(Boolean).map(r => Int32Array.from(r));
  const ACCESS = { OA: 'open', RA: 'limited', XA: 'closed' };
  // A piece of public land: its name, who may enter, and who looks after it
  const landOf = (f, b) => { const p = f.properties || {}, r = pack(f.geometry, b); return r.length ? { id: p.OBJECTID ?? f.id, name: String(p.Unit_Nm || '').trim(), k: ACCESS[p.Pub_Access] || 'unknown', by: p.MngNm_Desc || '', priv: p.Category === 'Easement', r } : null; };
  // A property: its lines alone. Owners' names are not asked for.
  const lotOf = (f, b) => { const r = pack(f.geometry, b); return r.length ? { r } : null; };

  // Does a point lie inside a piece of land? Its holes are outlines too, and a point in a hole crosses an even number of edges.
  function within(u, lat, lon) {
    const x = lon * 1e5, y = lat * 1e5; let on = false;
    for (const r of u.r) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > y) !== (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on;
    return on;
  }
  const RANK = { closed: 0, limited: 1, unknown: 2, open: 3 };
  /** What lies at a point, the strictest first: where two records overlap, the one that forbids is not hidden behind the one that allows. */
  const at = (units, lat, lon) => units.filter(u => within(u, lat, lon)).sort((a, b) => RANK[a.k] - RANK[b.k] || a.priv - b.priv);

  /** The way, divided by whose land it is on. pts: [{lat, lon, m}]; look(lat, lon): units there, or null when that square was not read. */
  function along(pts, look) {
    const g = new Map(); let known = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], d = b.m - a.m, l = look((a.lat + b.lat) / 2, (a.lon + b.lon) / 2), u = l?.[0], k = l ? u ? `${u.k}|${u.priv}|${u.name}` : 'none' : 'unread';
      const h = g.get(k) || { u: u || null, none: k === 'none', unread: k === 'unread', m: 0, from: a.m }; h.m += d; g.set(k, h); if (l) known += d;
    }
    return { parts: [...g.values()].sort((a, b) => a.from - b.from), known };
  }

  /** A path for drawing, in pixels of zoom 14 from the corner of the square; the sides that lie on the square's own edge are not drawn. */
  function paths(units, b, P2 = Path2D) {
    const S = 256 * 2 ** 14, X = lo => (lo + 180) / 360 * S, Y = la => { const s = Math.sin(la * Math.PI / 180); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * S; }, x0 = X(b[1]), y0 = Y(b[2]), e5 = b.map(v => Math.round(v * 1e5)), fill = new P2(), line = new P2();
    for (const u of units) for (const r of u.r) {
      const n = r.length; let pen = false;
      for (let i = 0; i <= n; i += 2) {
        const k = i % n, p = (k + n - 2) % n, x = X(r[k] / 1e5) - x0, y = Y(r[k + 1] / 1e5) - y0; if (!i) { fill.moveTo(x, y); line.moveTo(x, y); pen = true; continue; } if (i < n) fill.lineTo(x, y); else fill.closePath();
        const edge = (r[k] === r[p] && (r[k] === e5[1] || r[k] === e5[3])) || (r[k + 1] === r[p + 1] && (r[k + 1] === e5[0] || r[k + 1] === e5[2]));
        if (edge) { line.moveTo(x, y); } else line.lineTo(x, y);
      }
      void pen;
    }
    return { fill, line, x0, y0 };
  }

  return { PADUS, WHERE, STATES, statesAt, touches, SIZE, cellKey, cellBox, cellsIn, landUrl, lotsUrl, fireUrl, fireOf, more, clip, pack, landOf, lotOf, within, at, along, paths };
});
