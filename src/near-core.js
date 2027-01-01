/*
 * What comes toward you, from two kinds of knowledge that are kept apart:
 *  - things that tell their own place (buses with a live feed, phones of your group, drones): from which side they come, how fast, and when they are nearest;
 *  - what stands on the road by the map: lights, bumps, crossings, stop signs, railways.
 * Bluetooth was tried for cars and people round a corner and left out (Jan 1, 2027): in a simulation with ordinary fading its strength told of a car never, and of a walker less than half the time, two to three seconds before.
 * That nothing is told never means that nothing is there. Tested in tests/near.test.js.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMNear = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, KM = 111194.93, wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
  // From a to b in meters east and north
  const to = (a, b) => [(b.lon - a.lon) * KM * Math.cos(a.lat * D), (b.lat - a.lat) * KM], vel = (v, dir) => [v * Math.sin(dir * D), v * Math.cos(dir * D)];

  // ---------- what tells its own place ----------
  /**
   * Those that will come within `close` meters in the next minute, if all go on as they go: [{...q, m: meters now, side: degrees from where you face, minus is left, v, sec: until nearest, miss: meters then}].
   * me: {lat, lon, v: m/s, dir: degrees or null}; each of l: {lat, lon, v, dir, t}. What is older than `old` ms is not told; the rest is moved on to now.
   */
  function movers(me, l, now, { close = 40, old = 60000, far = 800 } = {}) {
    const mine = me.v > .5 && Number.isFinite(me.dir) ? vel(me.v, me.dir) : [0, 0], out = []; for (const q of l) {
      const age = now - q.t; if (!(age <= old) || !(q.v > .5) || !Number.isFinite(q.dir)) continue; const u = vel(q.v, q.dir), p0 = to(me, q), p = [p0[0] + u[0] * Math.max(0, age) / 1000, p0[1] + u[1] * Math.max(0, age) / 1000], m = Math.hypot(...p); if (m > far) continue;
      const w = [u[0] - mine[0], u[1] - mine[1]], ww = w[0] ** 2 + w[1] ** 2; if (ww < .25) continue; const sec = -(p[0] * w[0] + p[1] * w[1]) / ww; if (sec <= 0 || sec > 60) continue; const miss = Math.hypot(p[0] + w[0] * sec, p[1] + w[1] * sec); if (miss > close) continue;
      const az = (Math.atan2(p[0], p[1]) / D + 360) % 360; out.push({ ...q, m, az, side: Number.isFinite(me.dir) ? wrap(az - me.dir) : null, sec, miss, age });
    }
    return out.sort((a, b) => a.sec - b.sec);
  }
  // A side as one of four words: ahead, right, behind, left
  const sideOf = a => (a == null ? null : Math.abs(a) <= 35 ? 'ahead' : Math.abs(a) >= 145 ? 'behind' : a > 0 ? 'right' : 'left');

  // ---------- what stands on the road ----------
  /** The question for a box [south, west, north, east] */
  const query = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:40];(node["highway"~"^(traffic_signals|stop|give_way|crossing|speed_camera|mini_roundabout)$"]${q};node["traffic_calming"]${q};node["railway"~"^(level_crossing|crossing)$"]${q};node["barrier"~"^(block|debris|jersey_barrier|log)$"]${q};);out;way["highway"="construction"]${q};out tags geom;`; };
  /** What a point of the map is for someone who comes to it, or null */
  function kind(t = {}) {
    if (/^(block|debris|jersey_barrier|log)$/.test(t.barrier || '') && !/^(yes|designated|permissive)$/.test(t.motor_vehicle || t.access || '')) return 'block';
    if (/^(level_crossing|crossing)$/.test(t.railway || '')) return 'rail'; if (t.traffic_calming && !/^(no|island)$/.test(t.traffic_calming)) return /^(choker|chicane)$/.test(t.traffic_calming) ? 'narrow' : 'bump';
    if (t.highway === 'traffic_signals' || t.highway === 'crossing' && (t.crossing === 'traffic_signals' || t['crossing:signals'] === 'yes')) return 'light'; return { stop: 'stop', give_way: 'yield', crossing: 'cross', speed_camera: 'camera', mini_roundabout: 'round' }[t.highway] || null;
  }
  const read = els => (els || []).filter(e => e.type === 'node' && Number.isFinite(e.lat)).map(e => ({ id: e.id, lat: e.lat, lon: e.lon, k: kind(e.tags) })).filter(q => q.k);
  /** Roads that the map has as being built or rebuilt, anywhere in the world: no one drives there, and the map has no date. In the same shape as the works in roads-core.js. */
  const blocked = els => (els || []).filter(e => e.type === 'way' && e.geometry?.length > 1 && e.tags?.highway === 'construction').map(e => ({ id: `osm${e.id}`, k: 'shut', road: e.tags.name || e.tags.ref || '', dir: '', text: e.tags.description || '', pts: e.geometry.filter(Boolean).map(p => ({ lat: p.lat, lon: p.lon })), line: true, from: null, to: null, map: true }));

  // ---------- what TomTom knows of incidents, in the countries that it covers, by the user's own key ----------
  const incidentUrl = (p, key) => { const la = Math.round(p.lat * 10) / 10, lo = Math.round(p.lon * 10) / 10, v = x => x.toFixed(1); return `https://api.tomtom.com/traffic/services/5/incidentDetails?key=${encodeURIComponent(key)}&bbox=${v(lo - .2)},${v(la - .2)},${v(lo + .2)},${v(la + .2)}&fields=${encodeURIComponent('{incidents{type,geometry{type,coordinates},properties{id,iconCategory,startTime,endTime,from,to,roadNumbers,events{description}}}}')}&language=en-GB&timeValidityFilter=present`; };
  // Its numbers for what happened; plain jams are in the traffic layer, and rain, fog and wind in the weather
  const WHAT = { 1: 'crash', 3: 'danger', 5: 'ice', 7: 'some', 8: 'shut', 9: 'works', 11: 'flood', 14: 'stuck' };
  /** The same shape again; text is TomTom's own */
  const incidents = j => { if (!Array.isArray(j?.incidents)) throw new Error('another answer'); return j.incidents.map(f => { const q = f.properties || {}, g = f.geometry || {}, l = g.type === 'LineString' ? g.coordinates : g.type === 'Point' ? [g.coordinates] : [], at = v => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : null; }; return { id: q.id || '', k: WHAT[q.iconCategory] || null, road: (q.roadNumbers || []).join(', ') || q.from || '', dir: '', text: [(q.events || []).map(e => e.description).filter(Boolean).join(', '), q.from && q.to ? `${q.from} – ${q.to}` : ''].filter(Boolean).join('. '), pts: l.filter(x => Number.isFinite(x?.[0]) && Number.isFinite(x[1])).map(x => ({ lat: x[1], lon: x[0] })), line: g.type === 'LineString', from: at(q.startTime), to: at(q.endTime), live: true }; }).filter(q => q.k && q.pts.length); };
  /**
   * The next of them: [{...q, m, sec}]. On a route, those within 12 m of it, by the meters along it; without one, those within 12 m of the straight line ahead, so none past a bend.
   * line: the route from here on [{lat, lon}]. lead: seconds ahead, but 40 m at least. Of one kind within 35 m only the first is told: the four lights of a junction are one.
   */
  function ahead(l, me, line = null, { lead = 12, side = 12 } = {}) {
    if (!(me.v > .5)) return []; const reach = Math.max(40, me.v * lead), got = [];
    if (line?.length > 1) { let m = 0; for (let i = 1; i < line.length && m < reach; i++) { const a = line[i - 1], s = to(a, line[i]), len = Math.hypot(...s); if (len) for (const q of l) { const p = to(a, q), u = (p[0] * s[0] + p[1] * s[1]) / len; if (u < 0 || u > len || Math.abs(p[0] * s[1] - p[1] * s[0]) / len > side || m + u > reach) continue; got.push({ ...q, m: m + u }); } m += len; } }
    else if (Number.isFinite(me.dir)) { const d = vel(1, me.dir); for (const q of l) { const p = to(me, q), u = p[0] * d[0] + p[1] * d[1]; if (u > 3 && u <= reach && Math.abs(p[0] * d[1] - p[1] * d[0]) <= side) got.push({ ...q, m: u }); } }
    const out = []; for (const q of got.sort((a, b) => a.m - b.m)) if (!out.some(o => o.k === q.k && q.m - o.m < 35)) out.push({ ...q, sec: q.m / me.v }); return out;
  }
  // ---------- drones ----------
  /**
   * The place that a drone sends out by Bluetooth, as the law of the United States, the European Union and others asks (Remote ID, ASTM F3411, the message "Location"): {lat, lon, v: m/s, dir, up: m/s, high: meters over the start or the ground, over, air} or null.
   * The same broadcast tells where the pilot stands, in another message. That one is not read.
   */
  function drone(hex) {
    if (!/^0d[0-9a-f]{52}$/i.test(hex || '')) return null; const u = Uint8Array.from(hex.match(/../g), x => parseInt(x, 16)).subarray(2), b = new DataView(u.buffer, u.byteOffset, 25); if (u[0] >> 4 !== 1) return null;
    const f = u[1], lat = b.getInt32(5, true) / 1e7, lon = b.getInt32(9, true) / 1e7; if (!lat && !lon || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null; const d = u[2] + (f & 2 ? 180 : 0), v = f & 1 ? u[3] * .75 + 63.75 : u[3] * .25, h = b.getUint16(17, true) / 2 - 1000, w = b.getInt8(4) / 2;
    return { lat, lon, v: f & 1 && u[3] === 255 ? null : v, dir: d <= 359 ? d : null, up: Math.abs(w) <= 62 ? w : null, high: h > -1000 ? h : null, over: f & 4 ? 'ground' : 'start', air: f >> 4 === 2 };
  }
  return { drone, movers, sideOf, query, kind, read, blocked, incidentUrl, incidents, ahead };
});
