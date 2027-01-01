/* By car, worked out on the phone from OpenStreetMap: one-way streets, speed limits, closed roads and forbidden turns.
 * Traffic comes from outside (`live`): the measured speed of a road, one direction at a time. A road that no one measured keeps the time worked out from its limit.
 * The search runs over pieces of road, not over corners, since a forbidden turn depends on the road one comes from. */
(function (root, factory) { const api = factory(typeof module === 'object' && module.exports ? require('./route-core.js') : root.PMRoute); if (typeof module === 'object' && module.exports) module.exports = api; else root.PMDrive = api; })(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';
  // The kinds of road: the big ones alone, with the middle ones, all of them, and with the driveways at the ends of the way
  const MAIN = 'motorway|motorway_link|trunk|trunk_link|primary|primary_link', MID = `${MAIN}|secondary|secondary_link|tertiary|tertiary_link`, ALL = `${MID}|unclassified|residential|living_street`, END = `${ALL}|service`;
  /** What to ask for. Near the ends every road; between them fewer kinds the farther it is. {q, b, level} or null when it is too far. */
  function plan(pts) {
    let span = 0; for (const p of pts) for (const q of pts) span = Math.max(span, R.dist(p, q)); const b = R.box(pts, Math.max(1200, span * .12)), km2 = R.boxKm2(b);
    // a long way: boxes set along it, not one box round it all, most of which would lie off the way
    const chain = []; if (km2 > 2500) for (let i = 1; i < pts.length; i++) { const d = R.dist(pts[i - 1], pts[i]), n = Math.max(1, Math.ceil(d / 20000)), f = u => ({ lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * u, lon: pts[i - 1].lon + (pts[i].lon - pts[i - 1].lon) * u }); for (let k = 0; k < n; k++) chain.push(R.box([f(k / n), f((k + 1) / n)], Math.max(6000, d * .12))); }
    const level = km2 <= 400 ? 1 : km2 <= 2500 ? 2 : chain.reduce((a, x) => a + R.boxKm2(x), 0) <= 30000 ? 3 : 0; if (!level) return null;
    const way = (k, x) => `way["highway"~"^(${k})$"](${x.join(',')});`;
    const l = level === 1 ? [way(ALL, b), ...pts.map(p => way(END, R.box([p], 1200)))] : level === 2 ? [way(MID, b), ...pts.map(p => way(END, R.box([p], 3000)))] : [...chain.map(x => way(MAIN, x)), ...pts.map(p => way(MID, R.box([p], 12000))), ...pts.map(p => way(END, R.box([p], 3000)))];
    return { b, level, q: `[out:json][timeout:70];(${l.join('')})->.w;.w out body geom;rel(bw.w)["type"~"^restriction(:(motorcar|motor_vehicle|vehicle))?$"];out body;node(w.w)["highway"="traffic_signals"];out body;node(w.w)["barrier"];out body;` };
  }
  /** Every road for cars in a box, for an area that is saved */
  const all = b => `[out:json][timeout:90];way["highway"~"^(${END})$"](${b.join(',')})->.w;.w out body geom;rel(bw.w)["type"~"^restriction(:(motorcar|motor_vehicle|vehicle))?$"];out body;node(w.w)["highway"="traffic_signals"];out body;node(w.w)["barrier"];out body;`;
  // The facts of a road that are kept; the rest of OpenStreetMap's are dropped to save memory
  const KEEP = /^(name|ref|highway|service|surface|tracktype|oneway|maxspeed|junction|access|vehicle|motor_vehicle|motorcar|toll|bridge|tunnel|maxheight)$/;
  /** A thing on the road that stops a car. A gate on the map is mostly an open one: it stops only when it is said to be private or locked. */
  function stops(t) { const v = t.motorcar || t.motor_vehicle || t.vehicle || t.access || ''; if (/^(yes|permissive|designated|destination)$/.test(v)) return false; if (/^(no|private)$/.test(v) || t.locked === 'yes') return true; return /^(bollard|block|jersey_barrier|debris|log|chain|planter|cycle_barrier|kissing_gate|stile|turnstile|bus_trap|sump_buster)$/.test(t.barrier || '') && !/^(rising|removable)$/.test(t.bollard || ''); }
  // Makes roads, forbidden turns, lights and barriers out of OpenStreetMap's answer
  function read(els) {
    const ways = [], no = [], only = [], sig = [], bar = [];
    for (const e of els || []) {
      const t = e.tags || {};
      if (e.type === 'way' && e.geometry?.length > 1 && e.nodes?.length === e.geometry.length) { if (mayDrive(t)) ways.push({ id: e.id, n: e.nodes, g: e.geometry.flatMap(p => [Math.round(p.lat * 1e6), Math.round(p.lon * 1e6)]), t: Object.fromEntries(Object.entries(t).filter(([k]) => KEEP.test(k))) }); }
      else if (e.type === 'relation') { const v = t['restriction:motorcar'] || t['restriction:motor_vehicle'] || t.restriction || '', f = e.members?.filter(m => m.role === 'from' && m.type === 'way') || [], o = e.members?.filter(m => m.role === 'to' && m.type === 'way') || [], c = e.members?.find(m => m.role === 'via' && m.type === 'node'); if (!c || /motorcar|motor_vehicle/.test(t.except || '')) continue; for (const x of f) for (const y of o) (/^no_/.test(v) ? no : /^only_/.test(v) ? only : []).push([x.ref, c.ref, y.ref]); }
      else if (e.type === 'node') { if (t.highway === 'traffic_signals') sig.push(e.id); if (t.barrier && stops(t)) bar.push(e.id); }
    }
    return { ways, no, only, sig, bar };
  }
  // May an ordinary car use this road?
  function mayDrive(t) { if (!t.highway || t.area === 'yes' || t.service === 'emergency_access') return false; const v = t.motorcar || t.motor_vehicle || t.vehicle || t.access || ''; return !/^(no|private|agricultural|forestry|delivery|emergency|customers|permit|psv|bus)$/.test(v); }
  // The usual speed on each kind of road in km/h, where no limit is written
  const DEF = { motorway: 100, motorway_link: 60, trunk: 80, trunk_link: 50, primary: 60, primary_link: 45, secondary: 50, secondary_link: 40, tertiary: 45, tertiary_link: 40, unclassified: 40, residential: 35, road: 35, living_street: 10, service: 15 };
  /** km/h: the posted limit, else a usual one for the kind of road; a little under it, since no one keeps to it all the way. */
  function speed(t) { const m = /^(\d+(?:\.\d+)?)\s*(mph)?/.exec(t.maxspeed || ''); let v = m ? m[1] * (m[2] ? 1.609344 : 1) : DEF[t.highway] || 35; if (/^(unpaved|gravel|fine_gravel|compacted|pebblestone|dirt|earth|ground|grass|sand|mud|rock)$/.test(t.surface || '') || t.tracktype) v = Math.min(v, /^(mud|sand|grass|rock)$/.test(t.surface || '') ? 12 : 30); if (/^(driveway|parking_aisle|drive-through)$/.test(t.service || '')) v = Math.min(v, 10); return Math.max(5, v * (/^(motorway|trunk)$/.test(t.highway) ? .95 : .85)); }
  /** "4.1", "13'6\"" or "13 ft" in meters, or 0. */
  function meters(v) { let m = /^(\d+)'\s*(?:(\d+)"?)?$/.exec(v || ''); if (m) return (m[1] * 12 + +(m[2] || 0)) * .0254; m = /^(\d+(?:\.\d+)?)\s*(ft|m)?$/.exec(v || ''); return m ? m[1] * (m[2] === 'ft' ? .3048 : 1) : 0; }
  // One way or both: 1 along the drawing, -1 against it, 0 both. Roundabouts and motorways are one way even when nobody wrote it.
  const ways1 = t => /^(yes|true|1)$/.test(t.oneway || '') || !/^no$/.test(t.oneway || '') && (/^(roundabout|circular)$/.test(t.junction || '') || /^motorway/.test(t.highway) && t.oneway !== '-1') ? 1 : t.oneway === '-1' ? -1 : 0;

  // Joins the roads into a net in which a way can be looked for. shut(a, b): pieces to leave out
  function net(D, shut) {
    const N = new Map(), segs = [], node = (k, la, lo) => { let q = N.get(k); if (!q) N.set(k, q = { k, lat: la / 1e6, lon: lo / 1e6, e: [] }); return q; }, seen = new Set();
    for (const w0 of D.ways) {
      if (seen.has(w0.id)) continue; seen.add(w0.id); const w = { id: w0.id, t: w0.t }, v = speed(w0.t) / 3.6, o = ways1(w0.t);
      for (let i = 1; i < w0.n.length; i++) { const a = node(w0.n[i - 1], w0.g[2 * i - 2], w0.g[2 * i - 1]), b = node(w0.n[i], w0.g[2 * i], w0.g[2 * i + 1]), d = R.dist(a, b); if (!d || shut?.(a, b)) continue; if (o >= 0) a.e.push({ a, b, d, s: d / v, w }); if (o <= 0) b.e.push({ a: b, b: a, d, s: d / v, w }); segs.push([a, b, w, v, o]); }
    }
    // "Local traffic only": passed through at four times its time, so it is taken only where it leads to the place itself
    for (const q of N.values()) for (const e of q.e) if ((e.w.t.motorcar || e.w.t.motor_vehicle || e.w.t.vehicle || e.w.t.access) === 'destination') e.x = e.s * 3;
    const no = new Set(D.no.map(q => q.join())), only = new Map(); for (const [f, v, t] of D.only) { const k = `${f},${v}`; if (!only.has(k)) only.set(k, new Set()); only.get(k).add(t); }
    return { N, segs, no, only, sig: new Set(D.sig), bar: new Set(D.bar) };
  }
  // The nearest road to a point, within a reach in meters
  function snap(G, p, reach) {
    const kx = 111320 * Math.cos(p.lat * Math.PI / 180), ky = 110574; let best = null;
    for (const s of G.segs) { const x1 = (s[0].lon - p.lon) * kx, y1 = (s[0].lat - p.lat) * ky, x2 = (s[1].lon - p.lon) * kx, y2 = (s[1].lat - p.lat) * ky; if (Math.min(x1, x2) > reach || Math.max(x1, x2) < -reach || Math.min(y1, y2) > reach || Math.max(y1, y2) < -reach) continue; const x = x2 - x1, y = y2 - y1, u = Math.max(0, Math.min(1, -(x1 * x + y1 * y) / (x * x + y * y))), d = Math.hypot(x1 + x * u, y1 + y * u); if (d <= reach && (!best || d < best.d)) best = { d, u, a: s[0], b: s[1], w: s[2], v: s[3], o: s[4], lat: p.lat + (y1 + y * u) / ky, lon: p.lon + (x1 + x * u) / kx }; }
    return best;
  }
  const id = e => `${e.a.k}>${e.b.k}`; // the first and the last piece are made anew for each search, so pieces are known by their ends
  const VMAX = 130 / 3.6, LIGHT = 10, TURN = 5; // seconds: half of an ordinary red now and then, and slowing for a corner
  /** Lays measured roads on the net: lines [{pts: [{lat, lon}], v: m/s, level: 0 to 1 of its clear speed or null, shut, both: holds for both directions, big: a motorway, or null when not told}], each drawn in the direction of travel.
   *  Gives a Map, piece of road -> {v, level, shut}. A piece takes the nearest line that runs its way; a motorway and the street beside it are kept apart. */
  function live(G, lines) {
    const out = new Map(), C = .002, cells = new Map(), key = (y, x) => `${y},${x}`, near = lines[0]?.pts[0]; if (!near) return out; const kx = 111320 * Math.cos(near.lat * Math.PI / 180), ky = 110574, cx = C * ky / kx;
    for (const l of lines) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], n = Math.max(1, Math.ceil(R.dist(a, b) / 100)), q = { l, a, b, dir: R.bearing(a, b) }, had = new Set(); if (a.lat === b.lat && a.lon === b.lon) continue; for (let k = 0; k <= n; k++) { const c = key(Math.floor((a.lat + (b.lat - a.lat) * k / n) / C), Math.floor((a.lon + (b.lon - a.lon) * k / n) / cx)); if (had.has(c)) continue; had.add(c); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(q); } }
    for (const n of G.N.values()) for (const e of n.e) {
      const m = { lat: (e.a.lat + e.b.lat) / 2, lon: (e.a.lon + e.b.lon) / 2 }, y = Math.floor(m.lat / C), x = Math.floor(m.lon / cx), h = e.w.t.highway || '', big = /^motorway/.test(h) ? true : /^trunk/.test(h) ? null : false, reach = /_link$/.test(h) ? 10 : 18; let best = null, dir = null;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of cells.get(key(y + i, x + j)) || []) {
        if (q.l.big != null && big != null && q.l.big !== big) continue; dir ??= R.bearing(e.a, e.b); let off = Math.abs(R.turn(q.dir, dir)); if (q.l.both) off = Math.min(off, 180 - off); if (off > 25) continue;
        const ax = (q.a.lon - m.lon) * kx, ay = (q.a.lat - m.lat) * ky, dx = (q.b.lon - q.a.lon) * kx, dy = (q.b.lat - q.a.lat) * ky, u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))), d = Math.hypot(ax + dx * u, ay + dy * u) + off * .2; if (d <= reach && (!best || d < best.d)) best = { d, l: q.l };
      }
      if (best) out.set(id(e), { v: Math.min(VMAX, Math.max(.8, best.l.v || 0)), level: best.l.level ?? null, shut: !!best.l.shut });
    }
    return out;
  }
  // What the live traffic says about a piece of road, if it says anything
  const told = (G, e) => G.live?.get(e.of || id(e));
  /** Seconds over a piece now. The ends of the way lie on a piece even when it is closed: one has to get out of there. */
  const secs = (G, e) => { const q = told(G, e); return !q ? e.s : q.shut ? e.of ? e.s : Infinity : e.d / q.v; };
  /** What the traffic does to a way: {lost: s against the same roads clear, seen: 0 to 1 of its length measured, slow: [{m: from its start, len, lost, shut, lat, lon}]} */
  function toll(G, edges) {
    let m = 0, lost = 0, seen = 0; const slow = [];
    for (const e of edges) { const q = told(G, e); if (q) { seen += e.d; const now = e.d / q.v, gone = q.shut ? 0 : q.level != null ? now * (1 - Math.min(1, q.level)) : Math.max(0, now - e.s); lost += gone; if (q.shut || (q.level != null ? q.level < .6 : now > 2 * e.s)) { const p = slow[slow.length - 1]; if (p && p.shut === q.shut && m - p.m - p.len < 400) { p.len = m + e.d - p.m; p.lost += gone; } else slow.push({ m, len: e.d, lost: gone, shut: q.shut, lat: e.a.lat, lon: e.a.lon }); } } m += e.d; }
    return { lost, seen: m ? seen / m : 0, slow: slow.filter(p => p.shut || p.lost >= 60) };
  }
  /** A way already found, timed again by the traffic of now: pts [{lat, lon, s}] -> {edges, sec: null when a closed road lies on it, ...toll} */
  function again(G, pts) {
    G.at ||= new Map([...G.N.values()].map(n => [`${n.lat.toFixed(6)},${n.lon.toFixed(6)}`, n])); const node = p => G.at.get(`${p.lat.toFixed(6)},${p.lon.toFixed(6)}`), edges = [], s = [0]; let sec = 0;
    for (let i = 1; i < pts.length; i++) { const a = node(pts[i - 1]), b = node(pts[i]), e = a && b && a.e.find(x => x.b === b), d = R.dist(pts[i - 1], pts[i]), own = pts[i].s || 0; if (!d) { s.push(0); continue; } const p = edges[edges.length - 1]; edges.push(e || { a: pts[i - 1], b: pts[i], d, s: own, w: null, of: '-' }); const v = e ? secs(G, e) + (p ? wait(G, p, e) : 0) : own; sec += v; s.push(isFinite(v) ? v : own); }
    return { edges, s, sec: isFinite(sec) ? sec : null, ...toll(G, edges) };
  }
  /** The light and the corner between two pieces. A measured speed already holds the red lights. */
  const wait = (G, p, f) => (G.sig.has(p.b.k) && !told(G, p) ? LIGHT : 0) + (p.b.e?.length > 2 && Math.abs(R.turn(R.bearing(p.a, p.b), R.bearing(p.b, f.b))) > 45 ? TURN : 0);
  /** The quickest way. head: the direction one is driving in, so that it does not begin by turning round. {line: [{lat, lon, s, w}], steps, m, sec, toll, off} or null. s: seconds since the point before. */
  function route(G, from, to, reach = 400, pen = null, head = null) {
    const S = snap(G, from, reach), T = snap(G, to, reach); if (!S || !T) return null;
    const s = { k: 's', lat: S.lat, lon: S.lon }, t = { k: 't', lat: T.lat, lon: T.lon }, go = (a, b, w, v, x, y) => { const d = R.dist(a, b); return { a, b, d, s: d / v, w, of: `${x.k}>${y.k}` }; };
    let first = []; if (S.o >= 0) first.push(go(s, S.b, S.w, S.v, S.a, S.b)); if (S.o <= 0) first.push(go(s, S.a, S.w, S.v, S.b, S.a)); if (S.a === T.a && S.b === T.b && (T.u > S.u ? S.o >= 0 : S.o <= 0)) first.push(T.u > S.u ? go(s, t, S.w, S.v, S.a, S.b) : go(s, t, S.w, S.v, S.b, S.a));
    if (head != null) { const on = first.filter(e => e.d < 1 || Math.abs(R.turn(head, R.bearing(e.a, e.b))) < 90); if (on.length) first = on; }
    const last = new Map(); if (T.o >= 0) last.set(T.a, [go(T.a, t, T.w, T.v, T.a, T.b)]); if (T.o <= 0) last.set(T.b, [...(last.get(T.b) || []), go(T.b, t, T.w, T.v, T.b, T.a)]);
    const g = new Map(), prev = new Map(), done = new Set(), H = [];
    const push = (e, f) => { H.push([f, e]); let i = H.length - 1; while (i) { const j = (i - 1) >> 1; if (H[j][0] <= H[i][0]) break; [H[i], H[j]] = [H[j], H[i]]; i = j; } };
    const pop = () => { const top = H[0], x = H.pop(); if (H.length) { H[0] = x; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= H.length) break; if (k + 1 < H.length && H[k + 1][0] < H[k][0]) k++; if (H[i][0] <= H[k][0]) break; [H[i], H[k]] = [H[k], H[i]]; i = k; } } return top[1]; };
    for (const e of first) { const c = secs(G, e); g.set(e, c); push(e, c + R.dist(e.b, t) / VMAX); }
    let end = null;
    while (H.length) {
      const e = pop(); if (done.has(e)) continue; done.add(e); if (e.b === t) { end = e; break; } const n = e.b; if (G.bar.has(n.k)) continue;
      const out = last.has(n) ? [...n.e, ...last.get(n)] : n.e, must = G.only.get(`${e.w.id},${n.k}`);
      for (const f of out) {
        if (done.has(f)) continue; if (f.b === e.a && n.e.length > 1) continue; // no turning back in the road, but at a dead end
        if (f.w !== e.w && (G.no.has(`${e.w.id},${n.k},${f.w.id}`) || must && !must.has(f.w.id))) continue;
        const now = secs(G, f); if (now === Infinity) continue; const c = g.get(e) + (now + (f.w === S.w || f.w === T.w ? 0 : f.x || 0)) * (pen?.get(id(f)) || 1) + (pen && pen.has(id(f)) !== pen.has(id(e)) && prev.has(e) ? pen.join : 0) + wait(G, e, f); if (c < (g.get(f) ?? Infinity)) { g.set(f, c); prev.set(f, e); push(f, c + R.dist(f.b, t) / VMAX); }
      }
    }
    if (!end) return null; const l = []; for (let e = end; e; e = prev.get(e)) l.unshift(e);
    // the time as it is, without what was added to keep to or from a street
    const own = new Map(l.map((e, i) => { const p = l[i - 1]; return [e, secs(G, e) + (p ? wait(G, p, e) : 0)]; }));
    const line = [{ lat: s.lat, lon: s.lon, s: 0, w: null }, ...l.map(e => ({ lat: e.b.lat, lon: e.b.lon, s: own.get(e), w: e.w }))];
    return { line, steps: R.steps(line), m: l.reduce((q, e) => q + e.d, 0), sec: l.reduce((q, e) => q + own.get(e), 0), edges: l, low: l.map(e => meters(e.w.t.maxheight)).filter(Boolean).reduce((a, x) => Math.min(a, x), Infinity), toll: [...new Set(l.filter(e => e.w.t.toll === 'yes').map(e => e.w.t.name || e.w.t.ref || ''))], off: [S.d, T.d], ...(G.live ? { traf: toll(G, l) } : {}) };
  }
  /** The quickest way and up to two others that are truly others: at most 60% of their time on streets of one already found, at most a third longer. Streets already used are made dearer, and so is leaving and joining them again. */
  function routes(G, from, to, reach, head = null) {
    const base = route(G, from, to, reach, null, head); if (!base) return []; const kept = [base], pen = new Map(); pen.join = base.sec * .015;
    for (let i = 0, last = base; i < 6 && kept.length < 3; i++) {
      for (const e of last.edges) pen.set(id(e), (pen.get(id(e)) || 1) * 1.45); const r = route(G, from, to, reach, pen, head); if (!r) break; last = r; if (r.sec > base.sec * 1.35) continue;
      const time = l => l.reduce((a, e) => a + secs(G, e), 0), all = time(r.edges); if (kept.some(k => { const h = new Set(k.edges.map(id)); return time(r.edges.filter(e => h.has(id(e)))) > .6 * all; })) continue; kept.push(r);
    }
    return kept.sort((a, b) => a.sec - b.sec);
  }
  const MAINROAD = /^(motorway|trunk)/;
  /** Where one can leave a way: at a corner that leads on to another road, not back along one's own. [m from the start], for each such corner */
  function exits(G, edges) { const out = []; let m = 0; for (let i = 0; i < edges.length - 1; i++) { const e = edges[i], f = edges[i + 1]; m += e.d; if (e.b.e?.some(x => x.b !== f.b && x.b !== e.a && secs(G, x) !== Infinity && !G.bar.has(x.b.k) && x.w.t.highway !== 'service')) out.push(m); } return out; }
  /** The longest stretch with no way out: {m: its start, len, main: on a highway or a bridge or in a tunnel} */
  function locked(G, edges) { const x = [0, ...exits(G, edges), edges.reduce((a, e) => a + e.d, 0)]; let best = { m: 0, len: 0 }; for (let i = 1; i < x.length; i++) if (x[i] - x[i - 1] > best.len) best = { m: x[i - 1], len: x[i] - x[i - 1] }; let m = 0; best.main = edges.some(e => { const on = m < best.m + best.len && m + e.d > best.m; m += e.d; return on && (MAINROAD.test(e.w?.t.highway || '') || e.w?.t.bridge || e.w?.t.tunnel); }); return best; }
  /** Of ways within a minute of the quickest, the one with more places to leave it comes first: a jam on it traps one less. */
  function free(G, l) { if (l.length < 2) return l; const near = l.filter(r => r.sec - l[0].sec <= 60).map(r => [r, locked(G, r.edges).len]); const best = near.reduce((a, q) => (q[1] < a[1] - 3000 ? q : a)); return [best[0], ...l.filter(r => r !== best[0])]; }
  return { all, live, again, exits, locked, free, routes, plan, read, mayDrive, stops, meters, speed, net, snap, route, oneWay: ways1 };
});
