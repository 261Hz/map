/* A way drawn on the map: how long, how steep, how much time, what water and cliffs it meets; and the way along trails and roads,
 * worked out on the phone from OpenStreetMap's lines. No network here; tested in tests/route-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMRoute = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const D = Math.PI / 180, R = 6371008.8;
  // Meters between two points on the round earth
  const dist = (a, b) => { const s = Math.sin((b.lat - a.lat) * D / 2), q = Math.sin((b.lon - a.lon) * D / 2), h = s * s + Math.cos(a.lat * D) * Math.cos(b.lat * D) * q * q; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
  // The direction from one point to another, in degrees from true north
  const bearing = (a, b) => { const y = Math.sin((b.lon - a.lon) * D) * Math.cos(b.lat * D), x = Math.cos(a.lat * D) * Math.sin(b.lat * D) - Math.sin(a.lat * D) * Math.cos(b.lat * D) * Math.cos((b.lon - a.lon) * D); return (Math.atan2(y, x) / D + 360) % 360; };
  // How far to turn from one direction to another: right is above zero, left is below
  const turn = (from, to) => ((to - from + 540) % 360) - 180;
  // A flat plane round a place, in meters: good to a few parts in ten thousand over the few kilometers of a walk
  const plane = o => { const kx = R * D * Math.cos(o.lat * D), ky = R * D; return { to: p => [(p.lon - o.lon) * kx, (p.lat - o.lat) * ky], from: ([x, y]) => ({ lat: o.lat + y / ky, lon: o.lon + x / kx }) }; };

  /** Walking speed on a slope (rise over run, up is plus), km/h. W. Tobler, "Three presentations on geographical analysis and modeling", NCGIA 93-1 (1993): 6·exp(−3.5·|S + 0.05|), and three fifths of it away from paths. */
  const walk = (s, path) => 6 * Math.exp(-3.5 * Math.abs(s + 0.05)) * (path ? 1 : 0.6);

  /** Points along a line no farther apart than `step` meters. path: whether the piece that ends at the point runs on a mapped path. */
  function sample(line, step) {
    const out = []; let m = 0;
    line.forEach((p, i) => {
      if (!i) { out.push({ lat: p.lat, lon: p.lon, m: 0, path: !!line[1]?.path }); return; }
      const a = line[i - 1], d = dist(a, p), n = Math.max(1, Math.ceil(d / step));
      for (let k = 1; k <= n; k++) out.push({ lat: a.lat + (p.lat - a.lat) * k / n, lon: a.lon + (p.lon - a.lon) * k / n, m: m + d * k / n, path: !!p.path });
      m += d;
    });
    return out;
  }

  /** line: [{lat, lon, path}]. h(lat, lon): height in meters, or NaN. o.step: meters between heights; o.noise: a rise or fall smaller than this is taken for noise of the height data and not counted as climb. */
  function measure(line, h, o = {}) {
    const step = o.step || 30, noise = o.noise ?? 3, s = sample(line, step); if (s.length < 2) return null;
    let up = 0, down = 0, sec = 0, gap = 0, ref = null, steep = null, side = null;
    s.forEach((p, i) => {
      const e = h(p.lat, p.lon); p.ele = Number.isFinite(e) ? e : null;
      if (p.ele != null) {
        if (ref == null) ref = p.ele; else if (p.ele - ref >= noise) { up += p.ele - ref; ref = p.ele; } else if (ref - p.ele >= noise) { down += ref - p.ele; ref = p.ele; }
        // how steep the ground itself is here, whichever way one walks over it
        const q = plane(p), g = (x, y) => { const z = q.from([x, y]); return h(z.lat, z.lon); }, gx = (g(step, 0) - g(-step, 0)) / (2 * step), gy = (g(0, step) - g(0, -step)) / (2 * step), deg = Math.atan(Math.hypot(gx, gy)) / D;
        if (Number.isFinite(deg)) { p.ground = deg; if (!side || deg > side.deg) side = { deg, lat: p.lat, lon: p.lon, m: p.m }; }
      }
      if (i) {
        const a = s[i - 1], d = p.m - a.m, known = p.ele != null && a.ele != null, sl = known && d > 0 ? (p.ele - a.ele) / d : 0;
        if (!known) gap += d;
        else if (d >= step / 2) { const deg = Math.atan(sl) / D; if (!steep || Math.abs(deg) > Math.abs(steep.deg)) steep = { deg, lat: p.lat, lon: p.lon, m: p.m }; }
        sec += d / (walk(sl, p.path) / 3.6);
      }
      p.sec = sec;
    });
    return { m: s[s.length - 1].m, up, down, sec, gap, steep, side, pts: s, step };
  }
  /** Where one is so many seconds after setting out. */
  function at(r, sec) { const s = r.pts; if (sec <= 0) return s[0]; for (let i = 1; i < s.length; i++) if (s[i].sec >= sec) { const a = s[i - 1], b = s[i], u = (sec - a.sec) / Math.max(1e-9, b.sec - a.sec); return { lat: a.lat + (b.lat - a.lat) * u, lon: a.lon + (b.lon - a.lon) * u, m: a.m + (b.m - a.m) * u, sec }; } return s[s.length - 1]; }

  // Where two pieces cross: how far along each (0 to 1), or null
  function cross(a, b, c, d) { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], k = rx * sy - ry * sx; if (Math.abs(k) < 1e-9) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null; }
  // The point on the piece a-b that is nearest to p, how far along it lies (0 to 1), and how far off
  const nearOn = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0, q = [a[0] + x * u, a[1] + y * u]; return { u, q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) }; };

  // OpenStreetMap elements as asked with "out geom": lines with their tags; the parts of an area made of several lines carry the tags of the whole
  function lines(elements) {
    const out = [];
    for (const e of elements || []) {
      if (e.type === 'way' && e.geometry?.length > 1) out.push({ id: `w${e.id}`, t: e.tags || {}, g: e.geometry.filter(Boolean), n: e.nodes });
      if (e.type === 'relation') for (const m of e.members || []) if (m.type === 'way' && m.geometry?.length > 1) out.push({ id: `r${e.id}`, t: e.tags || {}, g: m.geometry.filter(Boolean) });
    }
    return out;
  }
  // May one walk here? A sidewalk beside a forbidden road is allowed when the map says so itself.
  const isWalk = t => !!t.highway && !/^(motorway|motorway_link|trunk|trunk_link|construction|proposed|abandoned|razed|platform|raceway|bus_guideway|elevator|corridor)$/.test(t.highway) && !/^(no|private)$/.test(t.foot || '') && (!/^(no|private)$/.test(t.access || '') || /^(yes|designated|permissive|public)$/.test(t.foot || '')) && t.area !== 'yes';

  /** Water and cliffs that a line meets, in order: [{kind: 'water' | 'stream' | 'cliff', name, m, len, lat, lon, over: 'bridge' | 'ford' | ''}] */
  /** What OpenStreetMap knows as dangerous or military ground: 'fire' (live firing, training), 'mine', 'mil' (a base), 'haz' (another danger), or ''. */
  function danger(t) {
    const h = t.hazard || '', m = t.military || '';
    if (/^(minefield|unexploded_ordnance)$/.test(h)) return 'mine';
    if (/^(danger_area|range|training_area)$/.test(m) || h === 'shooting_range') return 'fire';
    if (/^(nuclear|contamination)$/.test(h) || t.boundary === 'hazard' || m === 'nuclear_explosion_site') return 'haz';
    return t.landuse === 'military' || /^(base|barracks|airfield|naval_base|ammunition)$/.test(m) ? 'mil' : '';
  }
  // What a way crosses: water, dangerous ground, roads and rails, each with the distance at which it comes
  function meets(line, ways) {
    if (line.length < 2) return [];
    const P = plane(line[0]), L = line.map(P.to), cum = [0]; for (let i = 1; i < L.length; i++) cum.push(cum[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    const hits = (g, f) => { const G = g.map(P.to); for (let j = 1; j < G.length; j++) for (let i = 1; i < L.length; i++) { const u = cross(L[i - 1], L[i], G[j - 1], G[j]); if (u != null) f(cum[i - 1] + (cum[i] - cum[i - 1]) * u, i, u); } };
    const spot = m => { let i = 1; while (i < cum.length - 1 && cum[i] < m) i++; const u = (m - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]); return { lat: line[i - 1].lat + (line[i].lat - line[i - 1].lat) * u, lon: line[i - 1].lon + (line[i].lon - line[i - 1].lon) * u }; };
    const out = [], areas = new Map();
    for (const w of ways) if (w.t.natural === 'water' || w.t.waterway === 'riverbank' || danger(w.t)) { if (!areas.has(w.id)) areas.set(w.id, []); areas.get(w.id).push(w); }
    for (const l of areas.values()) {
      const c = []; let inside = false; for (const w of l) { hits(w.g, m => c.push(m)); const G = w.g.map(P.to); for (let j = 1; j < G.length; j++) { const [x1, y1] = G[j - 1], [x2, y2] = G[j]; if ((y1 > L[0][1]) !== (y2 > L[0][1]) && L[0][0] < x1 + (L[0][1] - y1) / (y2 - y1) * (x2 - x1)) inside = !inside; } }
      c.sort((a, b) => a - b); if (inside) c.unshift(0); if (c.length % 2) c.push(cum[cum.length - 1]);
      for (let i = 0; i < c.length; i += 2) if (c[i + 1] - c[i] > 0.5) { const T = l[0].t, dg = danger(T); out.push(dg ? { kind: 'danger', what: dg, name: T.name || '', ref: T.ref || '', m: c[i], len: c[i + 1] - c[i] } : { kind: 'water', name: T.name || '', m: c[i], len: c[i + 1] - c[i] }); }
    }
    for (const w of ways) {
      if (/^(river|stream|canal|tidal_channel)$/.test(w.t.waterway || '') && !/^(yes|culvert)$/.test(w.t.tunnel || '')) hits(w.g, m => { const wet = out.find(q => q.kind === 'water' && m > q.m - 15 && m < q.m + q.len + 15); if (wet) wet.name ||= w.t.name || ''; else if (!out.some(q => q.kind === 'stream' && Math.abs(q.m - m) < 15)) out.push({ kind: 'stream', name: w.t.name || '', m, len: 0, big: w.t.waterway === 'river' || w.t.waterway === 'canal', dry: w.t.intermittent === 'yes' }); });
      if (w.t.natural === 'cliff') hits(w.g, m => out.push({ kind: 'cliff', name: w.t.name || '', m, len: 0 }));
    }
    const roads = ways.filter(w => w.t.highway && (w.t.bridge && w.t.bridge !== 'no' || w.t.ford === 'yes')).map(w => ({ w, G: w.g.map(P.to) }));
    for (const o of out) { Object.assign(o, spot(o.m + o.len / 2)); o.over = ''; if (o.kind === 'cliff' || o.kind === 'danger') continue; const p = P.to(o); for (const { w, G } of roads) { let d = Infinity; for (let j = 1; j < G.length; j++) d = Math.min(d, nearOn(p, G[j - 1], G[j]).d); if (d < 20) { o.over = w.t.ford === 'yes' ? 'ford' : 'bridge'; if (o.over === 'bridge') break; } } }
    return out.sort((a, b) => a.m - b.m);
  }

  /** The net of trails and roads one may walk. Lines meet where they share a point of the map. shut(a, b): pieces to leave out. */
  function net(ways, shut) {
    const N = new Map(), key = (w, i) => w.n?.[i] ?? `${w.g[i].lat.toFixed(6)},${w.g[i].lon.toFixed(6)}`, segs = [];
    const node = (k, p) => { let q = N.get(k); if (!q) N.set(k, q = { k, lat: p.lat, lon: p.lon, e: [] }); return q; };
    for (const w of ways) if (isWalk(w.t)) for (let i = 1; i < w.g.length; i++) { const a = node(key(w, i - 1), w.g[i - 1]), b = node(key(w, i), w.g[i]), d = dist(a, b); if (!d || shut?.(a, b)) continue; a.e.push({ to: b, d, w }); b.e.push({ to: a, d, w }); segs.push([a, b, w]); }
    return { N, segs };
  }
  // The nearest path to a point, within a reach in meters
  function snap(G, p, reach) { const P = plane(p); let best = null; for (const [a, b, w] of G.segs) { const A = P.to(a), B = P.to(b); if (Math.min(A[0], B[0]) > reach || Math.max(A[0], B[0]) < -reach || Math.min(A[1], B[1]) > reach || Math.max(A[1], B[1]) < -reach) continue; const q = nearOn([0, 0], A, B); if (q.d <= reach && (!best || q.d < best.d)) best = { d: q.d, a, b, w, ...P.from(q.q) }; } return best; }
  /** The shortest way along the net between two places, both within `reach` meters of it. {line, steps, m} or null. */
  function route(G, from, to, reach = 60) {
    const S = snap(G, from, reach), T = snap(G, to, reach); if (!S || !T) return null;
    const s = { k: 's', lat: S.lat, lon: S.lon }, t = { k: 't', lat: T.lat, lon: T.lon }, g = new Map([[s, 0]]), prev = new Map(), done = new Set(), heap = [];
    const push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
    const pop = () => { const top = heap[0], x = heap.pop(); if (heap.length) { heap[0] = x; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top[1]; };
    const same = (S.a === T.a && S.b === T.b) || (S.a === T.b && S.b === T.a);
    const nexts = n => { if (n === s) return [...[S.a, S.b].map(q => ({ to: q, d: dist(s, q), w: S.w })), ...(same ? [{ to: t, d: dist(s, t), w: S.w }] : [])]; const l = n.e.slice(); if (n === T.a || n === T.b) l.push({ to: t, d: dist(n, t), w: T.w }); return l; };
    push(s, dist(s, t));
    while (heap.length) {
      const n = pop(); if (n === t) break; if (done.has(n)) continue; done.add(n);
      for (const e of nexts(n)) { const c = g.get(n) + e.d; if (c < (g.get(e.to) ?? Infinity)) { g.set(e.to, c); prev.set(e.to, [n, e.w]); push(e.to, c + dist(e.to, t)); } }
    }
    if (!prev.has(t)) return null;
    const line = []; for (let n = t; n; n = prev.get(n)?.[0]) line.unshift({ lat: n.lat, lon: n.lon, w: prev.get(n)?.[1] || null });
    return { line, steps: steps(line), m: g.get(t), off: [S.d, T.d] };
  }
  // What a path is called: its name, or else its number
  const nameOf = w => w?.t.name || w?.t.ref || '';
  /** What one follows, piece by piece: [{name, kind, m, turn, lat, lon}]. turn: degrees to the right (plus) or left at the beginning of the piece. round: true on a roundabout. */
  function steps(line) {
    const out = []; let back = null;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], d = dist(a, b); if (d < 0.05) continue; const br = bearing(a, b), nm = nameOf(b.w), kind = b.w?.t.highway || '', last = out[out.length - 1];
      const ring = /^(roundabout|circular)$/.test(b.w?.t.junction || ''), same = last && last.name === nm && (nm || last.kind === kind) && !!last.round === ring;
      if (same) last.m += d; else out.push({ name: nm, kind, m: d, turn: back == null ? null : turn(back, br), dir: br, lat: a.lat, lon: a.lon, ...(ring ? { round: true } : {}) });
      back = br;
    }
    return out;
  }

  /** A GPX route: the points as drawn, with the heights that were read. */
  function gpx(line, name, h) { const x = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]); return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Paper Map" xmlns="http://www.topografix.com/GPX/1/1"><rte><name>${x(name)}</name>${line.map(p => { const e = h ? h(p.lat, p.lon) : NaN; return `<rtept lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${Number.isFinite(e) ? `<ele>${e.toFixed(1)}</ele>` : ''}</rtept>`; }).join('')}</rte></gpx>`; }
  /** The box round some points, wider by `pad` meters and rounded outward to a hundredth of a degree, so that a server never learns the points themselves: [south, west, north, east] */
  function box(pts, pad) { const la = pts.map(p => p.lat), lo = pts.map(p => p.lon), a = Math.min(...la), b = Math.max(...la), y = pad / (R * D), x = y / Math.cos(Math.max(Math.abs(a), Math.abs(b)) * D), f = (v, g) => +(g(v * 100 + (g === Math.floor ? 1e-9 : -1e-9)) / 100).toFixed(2); return [f(a - y, Math.floor), f(Math.min(...lo) - x, Math.floor), f(b + y, Math.ceil), f(Math.max(...lo) + x, Math.ceil)]; }
  // The box that just holds some points: [south, west, north, east]
  const boxOfPoints = pts => { const a = pts.map(p => p.lat), o = pts.map(p => p.lon); return [Math.min(...a), Math.min(...o), Math.max(...a), Math.max(...o)]; };
  // The size of a box in square kilometers, to know whether it is too large to ask for
  const boxKm2 = b => (b[2] - b[0]) * (b[3] - b[1]) * (R * D / 1000) ** 2 * Math.cos((b[0] + b[2]) / 2 * D);
  // Does one box hold another?
  const holds = (b, c) => b[0] <= c[0] && b[1] <= c[1] && b[2] >= c[2] && b[3] >= c[3];
  /** What to ask OpenStreetMap for in such a box. */
  const query = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:50];(way["highway"]${q};way["waterway"~"^(river|stream|canal|tidal_channel|riverbank)$"]${q};way["natural"~"^(water|cliff)$"]${q};relation["natural"="water"]${q};);out body geom;`; };

  /** The question about danger, asked apart from the trails. is_in finds an area so large that none of its border lies in the box; the point is the middle of the rounded box. */
  const queryDanger = b => { const q = `(${b.join(',')})`, c = `${((b[0] + b[2]) / 2).toFixed(3)},${((b[1] + b[3]) / 2).toFixed(3)}`, T = ['["military"]', '["landuse"="military"]', '["hazard"]', '["boundary"="hazard"]']; return `[out:json][timeout:40];is_in(${c})->.a;(${T.map(t => `way(pivot.a)${t};relation(pivot.a)${t};way${t}${q};relation${t}${q};`).join('')});out body geom;`; };

  // ---------- places one needs in an emergency ----------
  /** hospitals, fire stations, police, ambulances, mountain rescue, defibrillators, emergency phones, helicopter pads, bomb shelters */
  const queryHelp = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:40];(nwr["amenity"~"^(hospital|fire_station|police)$"]${q};nwr["emergency"~"^(ambulance_station|mountain_rescue|defibrillator|phone|access_point)$"]${q};node["highway"="emergency_access_point"]${q};nwr["aeroway"="helipad"]${q};nwr["bunker_type"="bomb_shelter"]${q};nwr["shelter_type"="bomb_shelter"]${q};);out tags center;`; };
  // What kind of help a thing on OpenStreetMap is, or nothing
  function helpKind(t) { const a = t.amenity, e = t.emergency; return a === 'hospital' ? 'hosp' : a === 'fire_station' ? 'fire' : a === 'police' ? 'police' : e === 'ambulance_station' ? 'amb' : e === 'mountain_rescue' ? 'resc' : e === 'defibrillator' ? 'aed' : e === 'phone' ? 'phone' : e === 'access_point' || t.highway === 'emergency_access_point' ? 'point' : t.aeroway === 'helipad' ? 'heli' : t.bunker_type === 'bomb_shelter' || t.shelter_type === 'bomb_shelter' ? 'bomb' : ''; }
  // The list of help near by: where, its name and its telephone; for a hospital, whether it says that it has an emergency room
  const help = els => (els || []).map(e => { const t = e.tags || {}, k = helpKind(t), lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; return k && Number.isFinite(lat) && Number.isFinite(lon) ? { k, lat, lon, name: k === 'point' && t.ref ? t.ref : t.name || t['name:en'] || t.operator || '', tel: t.phone || t['contact:phone'] || '', er: k === 'hosp' ? t.emergency || '' : '', priv: /^(private|no)$/.test(t.access || ''), note: t['defibrillator:location'] || t.opening_hours || '' } : null; }).filter(Boolean);

  /** The last place on the way from which one is back at its start within `secs`: out is the way as measured, back the same way the other way round. */
  function turnBack(out, back, secs) {
    let hit = null;
    for (const p of out.pts) { // how long the way home takes from here
      const m = out.m - p.m; let q = back.pts[0]; for (const x of back.pts) { if (x.m > m) break; q = x; }
      if (p.sec + (back.sec - q.sec) <= secs) hit = { m: p.m, sec: p.sec, lat: p.lat, lon: p.lon, all: p === out.pts[out.pts.length - 1], home: p.sec + (back.sec - q.sec) }; else break;
    }
    return hit;
  }

  return { boxOfPoints, plane, nearOn, turnBack, dist, bearing, turn, walk, sample, measure, at, lines, meets, net, snap, route, steps, gpx, box, boxKm2, holds, query, queryDanger, danger, queryHelp, help, isWalk };
});
