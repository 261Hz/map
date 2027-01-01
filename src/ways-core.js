/*
 * Ways to choose from. A way is asked for by its character (trails, quiet streets, little climbing) and not by its minutes, and each is told by what it is made of.
 * None is called the best, and they stand in the order in which they are named.
 * Three engines:
 *   BRouter, inside the app (Router.java), with areas that the user fetches: squares of five degrees, from OpenStreetMap;
 *   Valhalla, on the server of FOSSGIS, OpenStreetMap's German association: https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/
 *   OSRM, on another server of FOSSGIS: https://project-osrm.org/docs/v5.24.0/api/ . It knows no characters, and gives up to three ways that differ.
 * Tested in tests/ways.test.js on what the real engine gave for a real place.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMWays on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'));
  else root.PMWays = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  // The characters: the words that are set in the profile of BRouter, and the options of Valhalla
  const KINDS = {
    walk: [
      { k: 'trails', set: { trails: 1 }, v: { walkway_factor: .4, sidewalk_factor: 1.6, use_tracks: 1, max_hiking_difficulty: 2 } },
      { k: 'quiet', set: { quiet: 1 }, v: { walkway_factor: .7, use_living_streets: 1, use_tracks: .6 } },
      { k: 'gentle', set: { gentle: 1 }, v: { use_hills: 0, step_penalty: 120 } },
      { k: 'firm', set: { firm: 1 }, v: { use_tracks: 0, max_hiking_difficulty: 0 } },
      { k: 'short', set: null, v: { shortest: true } },
      { k: 'lit', set: null, v: { use_lit: 1 } },
      { k: 'marked', set: { marked: 1 }, v: null } // Valhalla does not weigh waymarked routes
    ],
    car: [
      { k: 'back', set: { avoid_motorways: 1 }, v: { use_highways: 0 } },
      { k: 'free', set: { avoid_toll: 1 }, v: { use_tolls: 0 } },
      { k: 'land', set: { avoid_motorways: 1, consider_town: 1, consider_forest: 1 }, v: null },
      { k: 'paved', set: { avoid_unpaved: 1 }, v: { exclude_unpaved: true } },
      { k: 'steady', set: {}, v: {} },
      { k: 'short', set: null, v: { shortest: true } },
      { k: 'moto', set: null, costing: 'motorcycle', v: { use_highways: .2 } }, // for two wheels BRouter has only a trial profile, so these are asked of Valhalla
      { k: 'scooter', set: null, costing: 'motor_scooter', v: {} }
    ],
    // By bicycle: BRouter's own profiles, as they are
    bike: [
      { k: 'tour', file: 'trekking', set: {}, v: { bicycle_type: 'Hybrid' } },
      { k: 'calm', file: 'trekking', set: { avoid_unsafe: 1 }, v: { bicycle_type: 'Hybrid', use_roads: 0 } },
      { k: 'signed', file: 'trekking', set: { stick_to_cycleroutes: 1 }, v: null },
      { k: 'road', file: 'fastbike-verylowtraffic', set: {}, v: { bicycle_type: 'Road', use_roads: .6 } },
      { k: 'gravel', file: 'gravel', set: {}, v: { bicycle_type: 'Cross', use_roads: .2 } },
      { k: 'mtb', file: 'mtb', set: {}, v: { bicycle_type: 'Mountain', use_roads: 0 } },
      { k: 'short', set: null, v: { shortest: true } }
    ]
  };
  // A straight way longer than this, in meters, is not asked for: on foot the search grows too large for the phone
  const FAR = { walk: 60000, bike: 200000, car: 600000 };

  // The area that a point lies in, by its south-west corner: W75_N40
  const area = p => { const x = Math.floor(p.lon / 5) * 5, y = Math.floor(p.lat / 5) * 5; return `${x < 0 ? 'W' : 'E'}${Math.abs(x)}_${y < 0 ? 'S' : 'N'}${Math.abs(y)}`; };
  // The corners of an area by its name: [south, west, north, east]
  const areaBox = n => { const m = /^([EW])(\d+)_([NS])(\d+)$/.exec(n); if (!m) return null; const x = Number(m[2]) * (m[1] === 'W' ? -1 : 1), y = Number(m[4]) * (m[3] === 'S' ? -1 : 1); return [y, x, y + 5, x + 5]; };
  // All areas that a way through these points may pass: those of the points and of the straight line between them
  function areas(pts) {
    const out = new Set(pts.map(area)); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.ceil(K.dist(a, b) / 20000); for (let j = 1; j < n; j++) out.add(area({ lat: a.lat + (b.lat - a.lat) * j / n, lon: a.lon + (b.lon - a.lon) * j / n })); } return [...out];
  }

  // "highway=path surface=gravel" as {highway: 'path', surface: 'gravel'}
  const tagsOf = s => Object.fromEntries(String(s || '').split(' ').filter(Boolean).map(q => { const i = q.indexOf('='); return [q.slice(0, i), q.slice(i + 1)]; }));
  // What one goes on, in few kinds
  function groundOf(t) {
    const h = t.highway || ''; if (t.route === 'ferry') return 'ferry'; if (/^(path|bridleway)$/.test(h)) return 'trail'; if (h === 'track') return 'track'; if (h === 'steps') return 'steps'; if (/^(footway|pedestrian|cycleway|corridor)$/.test(h)) return 'foot';
    if (/^(residential|living_street|service|unclassified|road)$/.test(h)) return 'street'; if (/^motorway/.test(h)) return 'motorway'; return /^(tertiary|secondary|primary|trunk)/.test(h) ? 'main' : 'other';
  }
  // Whether the ground is firm: true, false, or null when the map does not say
  const firmOf = t => (/^(paved|asphalt|concrete|concrete:.*|paving_stones|sett|cobblestone|metal|wood)$/.test(t.surface || '') ? true : /^(compacted|fine_gravel)$/.test(t.surface || '') ? true : t.surface ? false : null);
  // Whether a waymarked walking or cycling route runs here
  const markedOf = t => Object.keys(t).some(k => /^route_(hiking|foot|bicycle|mtb)_/.test(k) && t[k] === 'yes');

  /*
   * What BRouter gave, as a way: {line: [{lat, lon, w}], m, up, sec, facts, steps}. The rows of "messages" each tell of a stretch that ends at the point they name.
   */
  function fromBrouter(json) {
    const f = (typeof json === 'string' ? JSON.parse(json) : json)?.features?.[0], c = f?.geometry?.coordinates, P = f?.properties; if (!c || c.length < 2) return null;
    const [head, ...rows] = P.messages || [[]], at = n => head.indexOf(n), key = (lon, lat) => `${Math.round(lon * 1e6)},${Math.round(lat * 1e6)}`, F = blank(), line = [{ lat: c[0][1], lon: c[0][0], w: null, s: 0 }]; let i = 1, was = 0;
    for (const r of rows) {
      const end = `${r[at('Longitude')]},${r[at('Latitude')]}`, t = tagsOf(r[at('WayTags')]), n = tagsOf(r[at('NodeTags')]), from = i; while (i < c.length && key(c[i][0], c[i][1]) !== end) i++; if (i >= c.length) i = c.length - 1;
      let len = 0; const d = []; for (let j = from; j <= i; j++) { d.push(K.dist({ lat: c[j - 1][1], lon: c[j - 1][0] }, { lat: c[j][1], lon: c[j][0] })); len += d[d.length - 1]; }
      const now = Number(r[at('Time')]) || was, sec = Math.max(0, now - was); was = now; for (let j = from; j <= i; j++) line.push({ lat: c[j][1], lon: c[j][0], w: { t }, s: len ? sec * d[j - from] / len : 0 });
      count(F, t, len); if (n.highway === 'traffic_signals') F.lights++; if (n.highway === 'crossing') F.crossings++; i++;
    }
    for (; i < c.length; i++) line.push({ lat: c[i][1], lon: c[i][0], w: line[line.length - 1].w, s: 0 }); // rows that name no such point: the rest is drawn all the same
    const high = c.some(p => Number.isFinite(p[2])); return done({ line, up: high ? Number(P['filtered ascend']) : null, sec: Number(P['total-time']) || null, facts: F });
  }
  // The sums, still empty
  const blank = () => ({ by: {}, firm: 0, soft: 0, unsaid: 0, marked: 0, toll: 0, lights: 0, crossings: 0 });
  // Adds a stretch to the sums
  function count(F, t, m) { const g = groundOf(t), f = firmOf(t); F.by[g] = (F.by[g] || 0) + m; F[f === true ? 'firm' : f === false ? 'soft' : 'unsaid'] += m; if (markedOf(t)) F.marked += m; if (t.toll === 'yes') F.toll += m; }
  // Length, steps and the number of turns, which are the same for every engine
  function done(w) {
    w.m = 0; for (let i = 1; i < w.line.length; i++) w.m += K.dist(w.line[i - 1], w.line[i]); w.steps ||= K.steps(w.line); w.turns = w.steps.filter(s => s.turn != null && Math.abs(s.turn) >= 30).length; return w;
  }

  // The question to Valhalla. Points are rounded to four decimals, about ten meters: enough to find the road and no more. other: asks for two more ways of the same character, which it gives only between two points. avoid: what to stay out of, as in tour-core.js
  function askValhalla(pts, mode, kind, other = 0, avoid = null) {
    const costing = kind.costing || { car: 'auto', bike: 'bicycle' }[mode] || 'pedestrian', q = { locations: pts.map(p => ({ lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4) })), costing, costing_options: { [costing]: kind.v || {} }, units: 'kilometers', directions_type: 'maneuvers', ...(other ? { alternates: 2 } : {}), ...(avoid?.length ? { exclude_polygons: avoid.flatMap(x => x.polys).map(r => r.map(p => [p[1], p[0]])) } : {}) };
    return `https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(q))}`;
  }
  // Google's packed line, with six decimals as Valhalla writes it
  function unpack(s) { const out = []; let i = 0, a = 0, o = 0; const next = () => { let r = 0, b, n = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << n; n += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += next(); o += next(); out.push({ lat: a / 1e6, lon: o / 1e6 }); } return out; }
  // What Valhalla gave, as a way. It names the streets, and does not say what they are made of: those sums stay null. other: 1 or 2 for one of the further ways
  function fromValhalla(json, other = 0) {
    const J = typeof json === 'string' ? JSON.parse(json) : json, T = (other ? J?.alternates?.[other - 1] : J)?.trip; if (!T?.legs?.length || T.status !== 0) return null; const line = [], steps = []; let sec = 0;
    for (const l of T.legs) {
      const p = unpack(l.shape), base = line.length ? line.length - 1 : 0; if (line.length) p.shift(); line.push(...p.map(q => ({ ...q, w: null, s: 0 })));
      for (const v of l.maneuvers || []) {
        const a = base + v.begin_shape_index, z = base + v.end_shape_index; if (z <= a) continue; let m = 0; for (let j = a + 1; j <= z; j++) m += K.dist(line[j - 1], line[j]); const ring = v.type === 26, w = { t: { name: (v.street_names || []).join(', '), ...(ring ? { junction: 'roundabout' } : {}) } }, dir = K.bearing(line[a], line[a + 1]);
        for (let j = a + 1; j <= z; j++) { line[j].w = w; line[j].s = m ? v.time * K.dist(line[j - 1], line[j]) / m : 0; } sec += v.time; const last = steps[steps.length - 1];
        steps.push({ name: w.t.name, kind: '', m, turn: last ? K.turn(K.bearing(line[a - 1], line[a]), dir) : null, dir, lat: line[a].lat, lon: line[a].lon, ...(ring ? { round: true } : {}) });
      }
    }
    return done({ line, steps, up: null, sec, facts: null, toll: !!T.summary?.has_toll, motorway: !!T.summary?.has_highway, ferry: !!T.summary?.has_ferry });
  }

  // Two ways are one when nearly all of each lies within 15 m of the other
  function same(a, b) {
    if (Math.abs(a.m - b.m) > Math.max(30, a.m * .02)) return false; const near = (p, l) => l.some((q, i) => i && off(p, l[i - 1], q) < 15), part = (x, y) => { const s = x.line.filter((_, i) => i % Math.max(1, Math.floor(x.line.length / 60)) === 0); return s.filter(p => near(p, y.line)).length / s.length; }; return part(a, b) > .95 && part(b, a) > .95;
  }
  // Meters from a point to a piece of a line
  function off(p, a, b) { const kx = 111195 * Math.cos(p.lat * Math.PI / 180), ky = 111195, ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky, x = (b.lon - a.lon) * kx, y = (b.lat - a.lat) * ky, l = x * x + y * y, u = l ? Math.max(0, Math.min(1, -(ax * x + ay * y) / l)) : 0; return Math.hypot(ax + x * u, ay + y * u); }

  /*
   * A way as points of the route, so that it can be changed by hand: a point about every so many meters, at a turn where there is one, each with the piece that leads to it.
   * [{lat, lon, via: [[lat, lon, seconds, 0]], steps, m, sec}]. Moving one of them changes only the pieces beside it.
   */
  function toPoints(way, from, to, handles = 4) {
    const L = way.line, n = L.length, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + K.dist(L[i - 1], L[i])); const cuts = [0], gap = way.m / (handles + 1);
    for (let h = 1; h <= handles && way.m > 400; h++) { // the sharpest turn within a third of a gap of where the point would stand
      let best = -1, bend = -1; for (let i = cuts[cuts.length - 1] + 1; i < n - 1; i++) if (Math.abs(cum[i] - gap * h) < gap / 3) { const v = Math.abs(K.turn(K.bearing(L[i - 1], L[i]), K.bearing(L[i], L[i + 1]))); if (v > bend) { bend = v; best = i; } } if (best > 0) cuts.push(best);
    }
    cuts.push(n - 1); const out = [{ lat: from.lat, lon: from.lon }];
    for (let c = 1; c < cuts.length; c++) {
      const a = cuts[c - 1], z = cuts[c], piece = L.slice(a, z + 1), end = c === cuts.length - 1 ? to : L[z];
      out.push({ lat: end.lat, lon: end.lon, via: piece.map((p, i) => [+p.lat.toFixed(6), +p.lon.toFixed(6), i ? +(p.s || 0).toFixed(2) : 0, 0]), steps: way.facts ? K.steps(piece) : named(piece), m: cum[z] - cum[a], sec: piece.reduce((s, p, i) => s + (i ? p.s || 0 : 0), 0), toll: way.toll || way.facts?.toll ? [''] : [], low: null, traf: null, why: '' });
    }
    return out;
  }
  // A way through several points, cut at each of them: one way for every piece between two
  function split(way, pts) {
    const out = [], L = way.line; let from = 0;
    for (let k = 1; k < pts.length; k++) {
      let to = L.length - 1; if (k < pts.length - 1) { let best = Infinity; for (let i = from + 1; i < L.length - (pts.length - 1 - k); i++) { const d = K.dist(L[i], pts[k]); if (d < best) { best = d; to = i; } } }
      const line = L.slice(from, to + 1); let m = 0; for (let i = 1; i < line.length; i++) m += K.dist(line[i - 1], line[i]); out.push({ ...way, line, m }); from = to;
    }
    return out;
  }
  // The same as points of a route through the places the user set. Those that are added between them are marked `auto`.
  function route(way, pts, handles = 4) {
    const out = [{ lat: pts[0].lat, lon: pts[0].lon }], each = pts.length > 2 ? 1 : handles; split(way, pts).forEach((w, i) => { const q = toPoints(w, pts[i], pts[i + 1], each); q.slice(1).forEach((p, j) => out.push(j < q.length - 2 ? { ...p, auto: true } : p)); }); return out;
  }
  // The steps of a piece whose streets have names but no kinds
  const named = piece => K.steps(piece.map(p => ({ ...p, w: p.w || { t: {} } })));

  // The question to OSRM, with points as rounded as for Valhalla. It gives further ways only between two points
  function askOsrm(pts, mode) { return `https://routing.openstreetmap.de/routed-${{ car: 'car', bike: 'bike' }[mode] || 'foot'}/route/v1/driving/${pts.map(p => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`).join(';')}?overview=false&geometries=geojson&steps=true${pts.length === 2 ? '&alternatives=3' : ''}`; }
  // What OSRM gave, as a list of ways. Like Valhalla it names the streets and not what they are made of. by: the streets that tell this way from the others
  function fromOsrm(json) {
    const J = typeof json === 'string' ? JSON.parse(json) : json; if (J?.code !== 'Ok') return [];
    return (J.routes || []).map(r => {
      const line = []; let ferry = false; for (const l of r.legs) for (const q of l.steps) {
        const c = q.geometry.coordinates.map(v => ({ lat: v[1], lon: v[0] })), m = c.reduce((x, p, i) => x + (i ? K.dist(c[i - 1], p) : 0), 0), w = { t: { name: q.name || q.ref || '', ...(/^(roundabout|rotary)$/.test(q.maneuver?.type || '') ? { junction: 'roundabout' } : {}) } }; if (q.mode === 'ferry') ferry = true; if (!line.length) line.push({ ...c[0], w: null, s: 0 });
        for (let i = 1; i < c.length; i++) { const d = K.dist(c[i - 1], c[i]); if (d > 0) line.push({ ...c[i], w, s: q.duration * d / m }); }
      }
      return line.length < 2 ? null : done({ line, up: null, sec: r.duration, facts: null, toll: null, motorway: null, ferry, by: [...new Set(r.legs.flatMap(l => (l.summary || '').split(', ')))].filter(Boolean).join(', ') });
    }).filter(Boolean);
  }

  // The profile of BRouter for a way of going and a character
  const fileOf = (mode, kind) => kind.file || (mode === 'car' ? 'car' : 'foot');
  return { KINDS, FAR, fileOf, area, areaBox, areas, fromBrouter, fromValhalla, askValhalla, fromOsrm, askOsrm, unpack, same, toPoints, route, tagsOf, groundOf };
});
