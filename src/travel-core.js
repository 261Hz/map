/* Travel: tracks, honest GNSS accuracy, satellite bands.
 * Tested in tests/travel-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMTravel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const RAD = Math.PI / 180, RE = 6371000;
  // A turn brought between -180 and 180 degrees
  const wrap = d => ((d + 540) % 360) - 180;
  // Meters between two points on the round earth
  const meters = (a, b) => {
    const φ1 = a.lat * RAD, φ2 = b.lat * RAD, dφ = (b.lat - a.lat) * RAD, dλ = wrap(b.lon - a.lon) * RAD;
    const s = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
    return 2 * RE * Math.asin(Math.min(1, Math.sqrt(s)));
  };

  // Accuracy reported to the user reflects actual GNSS fix accuracy and live pseudorange residual.
  // Never applies a hardcoded device floor or fixed baseline.
  function honestAcc(fix, raw) {
    const reported = Number.isFinite(fix?.acc) && fix.acc >= 0 ? fix.acc : null;
    const residual = raw && Number.isFinite(raw.residualM) && raw.residualM >= 0 ? raw.residualM : null;
    if (reported == null && residual == null) return { m: null, reported: null, residual: null, say: 'no accuracy given' };
    const m = Math.max(reported ?? 0, residual ?? 0);
    return { m, reported, residual, say: m < 10 ? `about ${m.toFixed(1)} m` : `about ${Math.round(m)} m` };
  }

  // How many digits a coordinate deserves, by how well it is known
  function decimalsFor(accM) {
    // 1e-5 deg is about 1.1 m of latitude. Do not show more digits than the accuracy supports.
    if (!(accM > 0)) return 5;
    if (accM <= 2) return 6;
    if (accM <= 15) return 5;
    if (accM <= 150) return 4;
    return 3;
  }

  // A coordinate as degrees with a fraction
  function formatLatLon(lat, lon, accM) {
    const d = decimalsFor(accM);
    const ns = lat >= 0 ? 'N' : 'S', ew = lon >= 0 ? 'E' : 'W';
    return `${Math.abs(lat).toFixed(d)}° ${ns}  ${Math.abs(lon).toFixed(d)}° ${ew}`;
  }

  // Carrier frequencies, MHz. GPS L1/L5: IS-GPS-200 / IS-GPS-705. Galileo E1/E5a: OS SIS ICD.
  // BeiDou B1I / B1C / B2a: BeiDou ICD. GLONASS G1: GLONASS ICD, FDMA near 1602 MHz.
  function bandOf(mhz, constellation) {
    if (!(mhz > 0)) return '';
    if (mhz > 1590 && mhz < 1610) return 'G1';
    if (Math.abs(mhz - 1575.42) < 3) {
      if (constellation === 5) return mhz < 1570 ? 'B1' : 'B1C';
      if (constellation === 6) return 'E1';
      return 'L1';
    }
    if (Math.abs(mhz - 1561.098) < 3) return 'B1';
    if (Math.abs(mhz - 1176.45) < 3) {
      if (constellation === 5) return 'B2a';
      if (constellation === 6) return 'E5a';
      return 'L5';
    }
    return `${Math.round(mhz)} MHz`;
  }

  const CONSTEL = { 1: 'GPS', 2: 'SBAS', 3: 'GLONASS', 4: 'QZSS', 5: 'BeiDou', 6: 'Galileo', 7: 'NavIC' };

  // The length of a track, in meters
  function trackLength(pts) {
    let m = 0;
    for (let i = 1; i < pts.length; i++) m += meters(pts[i - 1], pts[i]);
    return m;
  }

  // The direction of movement; standing still there is none, whatever the phone says
  const cleanCourse = (speed, course, bacc) => {
    if (Number.isFinite(speed) && speed < 0.5) return { course: null, bacc: null };
    const c = Number.isFinite(course) && course >= 0 && course <= 360 ? course : null;
    const b = c != null && Number.isFinite(bacc) && bacc >= 0 && bacc <= 180 ? bacc : null;
    return { course: c, bacc: b };
  };

  // Holds the points of a track. Standing still adds none.
  function recorder() {
    const pts = [];
    return {
      pts,
      add(fix) {
        if (![fix.lat, fix.lon].every(Number.isFinite)) return pts;
        const last = pts[pts.length - 1];
        if (last && meters(last, fix) < 1 && (fix.t - last.t) < 2000) return pts; // standing still: keep one point
        const { course, bacc } = cleanCourse(fix.speed, fix.bearing ?? fix.course, fix.bacc);
        pts.push({
          lat: fix.lat, lon: fix.lon, t: fix.t || Date.now(),
          acc: fix.acc, ele: fix.alt, speed: fix.speed, sacc: fix.sacc,
          course, bacc, vacc: fix.vacc,
          suspect: !!fix.suspect,
          reasons: Array.isArray(fix.reasons) ? fix.reasons : [],
          satsUsed: Number.isFinite(fix.satsUsed) ? fix.satsUsed : null,
          avgCn0: Number.isFinite(fix.avgCn0) ? fix.avgCn0 : null
        });
        return pts;
      },
      clear() { pts.length = 0; }
    };
  }

  // Sun altitude (geometric, no refraction) at a place and time. Astronomy Engine if present, else a NOAA solar formula.
  function sunAlt(lat, lon, ms) {
    if (typeof Astronomy !== 'undefined' && Astronomy.Observer && Astronomy.Equator) {
      try {
        const obs = new Astronomy.Observer(lat, lon, 0);
        const eq = Astronomy.Equator(Astronomy.Body.Sun, new Date(ms), obs, true, true);
        const hor = Astronomy.Horizon(new Date(ms), obs, eq.ra, eq.dec, '');
        return hor.altitude;
      } catch (e) { /* fall through */ }
    }
    const d = (ms / 86400000) - 10957.5;
    const g = (357.529 + 0.98560028 * d) * Math.PI / 180;
    const q = (280.459 + 0.98564736 * d) % 360;
    const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * Math.PI / 180;
    const e = 23.439 * Math.PI / 180;
    const sinD = Math.sin(e) * Math.sin(L);
    const cosD = Math.sqrt(Math.max(0, 1 - sinD * sinD));
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) * 180 / Math.PI;
    const gmst = (280.46061837 + 360.98564736629 * d) % 360;
    const ha = ((gmst + lon - ra + 540) % 360 - 180) * Math.PI / 180;
    const la = lat * Math.PI / 180;
    return Math.asin(Math.max(-1, Math.min(1, Math.sin(la) * sinD + Math.cos(la) * cosD * Math.cos(ha)))) * 180 / Math.PI;
  }

  // Colour of a track by the sun's depth. Geometric altitude.
  function depthColor(alt) {
    if (alt == null) return '#a9a8a1';
    if (alt >= 0) return '#f0efea';
    if (alt >= -0.833) return '#e6d3a3';
    if (alt >= -6) return '#c4a46a';
    if (alt >= -8.5) return '#8a7a9a';
    if (alt >= -16.1) return '#5a6a8a';
    return '#2a3344';
  }

  // Day-night terminator: the locus where the sun is on the horizon. Geometric, altitude 0.
  function terminator(ms, step) {
    const pts = [];
    const d = step || 2;
    // Subsolar point from Astronomy Engine when present
    let slat = 0, slon = 0;
    if (typeof Astronomy !== 'undefined') {
      try {
        const t = Astronomy.MakeTime(new Date(ms));
        const eq = Astronomy.Equator(Astronomy.Body.Sun, t, new Astronomy.Observer(0, 0, 0), true, true);
        const gast = Astronomy.SiderealTime(t);
        slat = eq.dec;
        slon = wrap((eq.ra - gast) * 15);
      } catch (e) { return pts; }
    } else return pts;
    for (let lon = -180; lon <= 180; lon += d) {
      // hour angle
      const H = wrap(lon - slon) * RAD;
      const lat = Math.atan(-Math.cos(H) / Math.tan(slat * RAD || 1e-9)) / RAD;
      if (Number.isFinite(lat)) pts.push({ lat, lon });
    }
    return pts;
  }

  // The sun's middle, in degrees, when its upper edge touches a level horizon: half its width and the usual bending of light (as the US Naval Observatory reckons sunrise and sunset)
  const EDGE = -0.833;
  // When the sun next passes a height, going up or down, between two times in ms; null when it does not, as near the poles
  function sunCross(lat, lon, h, up, from, till) {
    const alt = ms => sunAlt(lat, lon, ms);
    for (let a = from; a < till; a += 300000) if (up ? alt(a) < h && alt(a + 300000) >= h : alt(a) >= h && alt(a + 300000) < h) { let lo = a, hi = a + 300000; while (hi - lo > 1000) { const m = (lo + hi) / 2; if ((alt(m) >= h) === up) hi = m; else lo = m; } return hi; }
    return null;
  }

  // How far the satellites' distances disagree with the position, by their median
  function residualOf(meas) {
    // Median of |pseudorange residual| if the native plugin already computed it; otherwise null. Never invent a residual.
    const v = (meas || []).map(m => m.residual).filter(Number.isFinite).sort((a, b) => a - b);
    return v.length ? v[v.length >> 1] : null;
  }

  // The direction from one point to another, in degrees from true north; null when a point is missing
  function bearingTo(a, b) {
    if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(a.lon) || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return null;
    const R = Math.PI / 180, f1 = a.lat * R, f2 = b.lat * R, dl = (b.lon - a.lon) * R;
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return (Math.atan2(y, x) / R + 360) % 360;
  }

  // A coordinate as degrees, minutes and seconds
  function formatDMS(deg, isLat) {
    if (!Number.isFinite(deg)) return '—';
    const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    const a = Math.abs(deg);
    let d = Math.floor(a), m = Math.floor((a - d) * 60), s = ((a - d) * 60 - m) * 60;
    if (s >= 59.95) { s = 0; m += 1; }
    if (m >= 60) { m = 0; d += 1; }
    return `${d}°${String(m).padStart(2, '0')}′${s.toFixed(1).padStart(4, '0')}″ ${hemi}`;
  }

  // A length of time in short: hours and minutes, or minutes and seconds
  function formatDuration(ms) {
    if (!Number.isFinite(ms) || ms < 0) return '—';
    const tot = Math.floor(ms / 1000), h = Math.floor(tot / 3600), m = Math.floor((tot % 3600) / 60), s = tot % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
    if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
    return `${s}s`;
  }

  // A track in numbers: length, time, speeds, climb. A change of height under two meters is taken as the GPS trembling.
  function trackStats(pts, nowMs = Date.now()) {
    const list = Array.isArray(pts) ? pts.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : [];
    const n = list.length;
    if (!n) return { points: 0, distanceM: 0, durationMs: 0, avgSpeedMs: null, maxSpeedMs: null, minEleM: null, maxEleM: null, ascentM: 0, descentM: 0, lastSpeedMs: null, saccMs: null, bearingDeg: null, baccDeg: null, lastAccM: null, lastVaccM: null, lastAgeMs: null };
    let dist = 0, maxSp = null, minE = Infinity, maxE = -Infinity, asc = 0, desc = 0, prevEle = null, suspectCount = 0;
    for (let i = 0; i < n; i++) {
      const p = list[i];
      if (p.suspect) suspectCount++;
      if (i > 0) dist += meters(list[i - 1], p);
      if (Number.isFinite(p.speed) && p.speed >= 0) maxSp = maxSp == null ? p.speed : Math.max(maxSp, p.speed);
      if (Number.isFinite(p.ele)) {
        if (p.ele < minE) minE = p.ele;
        if (p.ele > maxE) maxE = p.ele;
        if (prevEle == null) prevEle = p.ele;
        else {
          const dE = p.ele - prevEle;
          if (Math.abs(dE) >= 2) { if (dE > 0) asc += dE; else desc += -dE; prevEle = p.ele; }
        }
      }
    }
    const first = list[0], last = list[n - 1];
    const dur = first.t != null && last.t != null && last.t >= first.t ? last.t - first.t : 0;
    const avgSp = dur > 1000 ? dist / (dur / 1000) : null;
    const { course, bacc } = cleanCourse(last.speed, Number.isFinite(last.course) ? last.course : last.bearing, last.bacc);
    return {
      points: n, trustedCount: n - suspectCount, suspectCount,
      distanceM: dist, durationMs: dur, avgSpeedMs: avgSp, maxSpeedMs: maxSp,
      minEleM: Number.isFinite(minE) ? minE : null, maxEleM: Number.isFinite(maxE) ? maxE : null,
      ascentM: asc, descentM: desc,
      lastSpeedMs: Number.isFinite(last.speed) ? last.speed : null,
      saccMs: Number.isFinite(last.sacc) ? last.sacc : null,
      bearingDeg: course,
      baccDeg: bacc,
      lastAccM: Number.isFinite(last.acc) ? last.acc : null,
      lastVaccM: Number.isFinite(last.vacc) ? last.vacc : null,
      lastAgeMs: last.t != null ? Math.max(0, nowMs - last.t) : null
    };
  }

  // What Android's flags say about how far a satellite's signal was understood
  function decodeGnssState(state) {
    if (!Number.isFinite(state)) return [];
    const flags = [
      [1 << 0, 'CODE'], [1 << 1, 'BIT'], [1 << 2, 'SUBFRAME'], [1 << 3, 'TOW'],
      [1 << 4, 'MSEC?'], [1 << 5, 'SYM'], [1 << 6, 'GLO_STR'], [1 << 7, 'GLO_TOD'],
      [1 << 8, 'BDS_D2'], [1 << 9, 'GAL_E1B'], [1 << 10, 'GAL_E1C'], [1 << 11, 'GAL_E1_2N'], [1 << 14, '2ND_CODE']
    ];
    return flags.filter(([b]) => (state & b) === b).map(([, name]) => name);
  }

  // What Android's flags say about the counting of a satellite's waves
  function decodeAdrState(adrState) {
    if (!Number.isFinite(adrState)) return [];
    const flags = [[1, 'VALID'], [2, 'RESET'], [4, 'SLIP'], [8, 'HALF_RES'], [16, 'HALF_REP']];
    return flags.filter(([b]) => (adrState & b) === b).map(([, name]) => name);
  }

  // The satellites by system: in view, used, and how strong
  function gnssSummary(sats, meas, nav) {
    const sList = Array.isArray(sats) ? sats : [];
    const mList = Array.isArray(meas?.meas || meas) ? (meas?.meas || meas) : [];
    const nList = Array.isArray(nav) ? nav : [];
    const byC = new Map();
    const touch = c => {
      const key = CONSTEL[c] ? c : 0;
      if (!byC.has(key)) byC.set(key, { code: key, name: CONSTEL[key] || 'Other', inView: 0, used: 0, l1: 0, l5: 0, cn0Sum: 0, cn0N: 0, maxCn0: null });
      return byC.get(key);
    };
    let used = 0, l5 = 0, sumAll = 0, nAll = 0, sumUsed = 0, nUsed = 0, maxCn0 = null;
    const svBands = new Map();
    for (const s of sList) {
      const g = touch(s.c);
      g.inView++;
      if (s.used) { g.used++; used++; }
      const b = bandOf(s.mhz, s.c);
      if (b === 'L5' || b === 'E5a' || b === 'B2a') { g.l5++; l5++; } else if (b) { g.l1++; }
      const k = `${s.c}:${s.id}`;
      if (!svBands.has(k)) svBands.set(k, new Set());
      if (b === 'L5' || b === 'E5a' || b === 'B2a') svBands.get(k).add('L5');
      else if (b) svBands.get(k).add('L1');
      if (Number.isFinite(s.cn0) && s.cn0 > 0) {
        g.cn0Sum += s.cn0; g.cn0N++;
        g.maxCn0 = g.maxCn0 == null ? s.cn0 : Math.max(g.maxCn0, s.cn0);
        sumAll += s.cn0; nAll++;
        if (s.used) { sumUsed += s.cn0; nUsed++; }
        maxCn0 = maxCn0 == null ? s.cn0 : Math.max(maxCn0, s.cn0);
      }
    }
    let dualSvCount = 0;
    for (const set of svBands.values()) if (set.has('L1') && set.has('L5')) dualSvCount++;
    let l5MeasCount = 0, adrValidCount = 0, adrCycleSlipCount = 0;
    for (const m of mList) {
      const mb = bandOf(m.mhz, m.c);
      if (mb === 'L5' || mb === 'E5a' || mb === 'B2a') l5MeasCount++;
      if ((m.adrState & 1) === 1) adrValidCount++;
      if ((m.adrState & 4) === 4) adrCycleSlipCount++;
    }
    const constellations = [...byC.values()]
      .map(g => ({ code: g.code, name: g.name, inView: g.inView, used: g.used, l1: g.l1, l5: g.l5, avgCn0: g.cn0N ? g.cn0Sum / g.cn0N : null, maxCn0: g.maxCn0 }))
      .sort((a, b) => b.used - a.used || b.inView - a.inView);
    return {
      totalSats: sList.length, usedSats: used, l5Sats: l5, dualSvCount,
      avgCn0All: nAll ? sumAll / nAll : null,
      avgCn0Used: nUsed ? sumUsed / nUsed : null,
      maxCn0,
      constellations,
      measCount: mList.length, l5MeasCount, adrValidCount, adrCycleSlipCount,
      navCount: nList.length,
      clock: meas?.clock || null
    };
  }

  // Live traffic (TomTom, with the user's own key): measured from cars and phones on the road, told anew every minute. Asked for again every two, so that a day's free share lasts.
  const TRAF_MS = 120000, trafSlot = now => Math.floor(now / TRAF_MS);
  // The address of a picture of the traffic from TomTom, with the user's own key
  const trafTile = (z, x, y, key, slot) => `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png?tileSize=256&key=${encodeURIComponent(key)}&s=${slot}`;
  // The address of the traffic at one point, with the user's own key
  const trafPoint = (p, key) => `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/16/json?unit=KMPH&point=${p.lat.toFixed(4)},${p.lon.toFixed(4)}&key=${encodeURIComponent(key)}`;
  // The same traffic as numbers, by map square: km/h on every measured road (absolute), and the share of its clear speed (relative). Only the square is told to TomTom, never the way itself.
  const flowTile = (kind, z, x, y, key) => `https://api.tomtom.com/traffic/map/4/tile/flow/${kind}/${z}/${x}/${y}.pbf?margin=0&key=${encodeURIComponent(key)}`;
  /** The map squares that lines pass through: {z, l: [[x, y]]}, as fine as `max` of them allows. */
  function flowSquares(lines, max = 24) {
    for (let z = 13; z >= 9; z--) { const n = 2 ** z, s = new Set(), at = p => { const r = p.lat * Math.PI / 180; return `${Math.floor((p.lon + 180) / 360 * n)},${Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n)}`; }; for (const l of lines) for (let i = 0; i < l.length; i++) { s.add(at(l[i])); const a = l[i - 1], b = l[i]; if (a) { const k = Math.ceil(meters(a, b) / 500); for (let j = 1; j < k; j++) s.add(at({ lat: a.lat + (b.lat - a.lat) * j / k, lon: a.lon + (b.lon - a.lon) * j / k })); } } if (s.size <= max || z === 9) return { z, l: [...s].slice(0, 2 * max).map(q => q.split(',').map(Number)) }; }
  }
  /** Both squares joined: lines for PMDrive.live. abs, rel: what PMTiles.layer gives. The two are cut alike, so a road is known in both by its shape; one found in only one has no clear speed. */
  function flowLines(abs, rel, z, x, y) {
    const n = 2 ** z, clear = new Map((rel?.features || []).filter(f => typeof f.props.traffic_level === 'number').map(f => [JSON.stringify(f.rings), f.props.traffic_level])), out = [];
    for (const f of abs?.features || []) { const p = f.props, v = p.traffic_level, shut = p.road_closure === true; if (f.type !== 2 || !shut && !(typeof v === 'number' && v >= 0 && isFinite(v))) continue; const level = clear.get(JSON.stringify(f.rings)); for (const r of f.rings) if (r.length > 1) out.push({ pts: r.map(q => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + q[1] / abs.extent) / n))) * 180 / Math.PI, lon: (x + q[0] / abs.extent) / n * 360 - 180 })), v: shut ? 0 : v / 3.6, level: level >= 0 ? level : null, shut, both: p.traffic_road_coverage === 'full', big: p.road_type === 'Motorway' ? true : !p.road_type || p.road_type === 'International road' ? null : false }); }
    return out;
  }
  /** One road at one point: speeds in meters a second, or null when the answer holds no measured speed. sure: 0 to 1, how much of it was measured just now and not taken from its usual hours. far: meters from the point asked for to the road answered */
  function trafRead(j, p) {
    const q = j?.flowSegmentData, n = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null; if (!q) return null; const v = n(q.currentSpeed), f = n(q.freeFlowSpeed), shut = q.roadClosure === true || q.roadClosure === 'true'; if (v == null && !shut) return null;
    const l = (q.coordinates?.coordinate || []).filter(c => isFinite(c.latitude) && isFinite(c.longitude)).map(c => [(c.longitude - p.lon) * 111320 * Math.cos(p.lat * Math.PI / 180), (c.latitude - p.lat) * 110574]); let far = null;
    for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0, d = Math.hypot(ax + u * dx, ay + u * dy); if (far == null || d < far) far = d; }
    return { v: v == null ? null : v / 3.6, free: f == null ? null : f / 3.6, sure: n(q.confidence), shut, far };
  }

  // How much stronger or weaker the magnetic field is than it should be here, in percent. Iron near by shows in it.
  function magneticAnomalyPct(measuredUt, expectedUt) {
    if (!Number.isFinite(measuredUt) || !Number.isFinite(expectedUt) || expectedUt <= 0) return null;
    return ((measuredUt - expectedUt) / expectedUt) * 100;
  }

  // Adds the marks to a GPX file, or makes one of them alone
  function waypointsToGpx(baseGpx, waypoints) {
    const wpts = (Array.isArray(waypoints) ? waypoints : []).filter(w => w && Number.isFinite(w.lat) && Number.isFinite(w.lon));
    if (!wpts.length) return baseGpx || '';
    const escXml = s => String(s || '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
    const tags = wpts.map(w => `  <wpt lat="${w.lat.toFixed(7)}" lon="${w.lon.toFixed(7)}">${Number.isFinite(w.ele) ? `<ele>${w.ele.toFixed(1)}</ele>` : ''}${w.t ? `<time>${new Date(w.t).toISOString()}</time>` : ''}<name>${escXml(w.name || 'Waypoint')}</name>${w.sym ? `<sym>${escXml(w.sym)}</sym>` : ''}</wpt>`).join('\n');
    if (baseGpx && baseGpx.includes('</gpx>')) return baseGpx.replace('</gpx>', `${tags}\n</gpx>`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Map">\n${tags}\n</gpx>\n`;
  }

  // Reads the marks out of a GPX file
  function readWaypointsGpx(text) {
    const out = [];
    const re = /<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      const attrs = m[1], body = m[2];
      const lat = +(/\blat=["'](-?[\d.]+)["']/.exec(attrs)?.[1] ?? NaN);
      const lon = +(/\blon=["'](-?[\d.]+)["']/.exec(attrs)?.[1] ?? NaN);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const name = /<name>([\s\S]*?)<\/name>/i.exec(body)?.[1]?.trim() || 'Waypoint';
      const sym = /<sym>([\s\S]*?)<\/sym>/i.exec(body)?.[1]?.trim() || '';
      const eleRaw = /<ele>(-?[\d.]+)<\/ele>/i.exec(body)?.[1];
      const timeRaw = /<time>([^<]+)<\/time>/i.exec(body)?.[1];
      out.push({ name, sym, lat, lon, ele: eleRaw != null ? +eleRaw : null, t: timeRaw ? Date.parse(timeRaw) || null : null });
    }
    return out;
  }

  // Plausibility & multi-indicator integrity check (indicators only — urban canyons, trees, terrain & multipath can trigger similar shifts).
  function assessFix(prev, curr, opts = {}) {
    const reasons = [];
    if (!curr || !Number.isFinite(curr.lat) || !Number.isFinite(curr.lon)) {
      return { ok: false, suspect: true, status: 'suspect', reasons: ['invalid_coords'], impliedSpeedMs: null };
    }
    const modeMax = ({ walk: 5, hike: 15, drive: 60 })[opts.mode] || 15;
    let impliedSpeedMs = null;
    if (prev && Number.isFinite(prev.lat) && Number.isFinite(prev.lon) && Number.isFinite(prev.t) && Number.isFinite(curr.t)) {
      const dtS = (curr.t - prev.t) / 1000;
      if (dtS <= 0) {
        reasons.push('time_step');
      } else {
        const dM = meters(prev, curr);
        impliedSpeedMs = dM / dtS;
        if (impliedSpeedMs > modeMax && dM > Math.max(25, (curr.acc || 0) + (prev.acc || 0))) {
          reasons.push('speed_jump');
        }
      }
    }
    const gateM = Number.isFinite(opts.maxAccM) ? opts.maxAccM : 0;
    if (gateM > 0 && (!Number.isFinite(curr.acc) || curr.acc > gateM)) {
      reasons.push('accuracy_gate');
    } else if (prev && Number.isFinite(prev.acc) && Number.isFinite(curr.acc) && curr.acc > Math.max(30, prev.acc * 4)) {
      reasons.push('accuracy_drop');
    }
    if (opts.gnss && Number.isFinite(opts.gnss.avgCn0Used) && opts.gnss.avgCn0Used < 18) {
      reasons.push('low_cn0');
    }
    if (Number.isFinite(opts.headingDeg) && Number.isFinite(curr.bearing) && Number.isFinite(curr.speed) && curr.speed > 2.5 && (!Number.isFinite(curr.bacc) || curr.bacc <= 45) && (!Number.isFinite(opts.headingErr) || opts.headingErr < 25)) {
      const diff = Math.abs(((curr.bearing - opts.headingDeg + 540) % 360) - 180);
      if (diff > 75) reasons.push('heading_mismatch');
    }
    return { ok: reasons.length === 0, suspect: reasons.length > 0, status: reasons.length ? 'suspect' : 'ok', reasons, impliedSpeedMs };
  }

  // Return-to-start navigation geometry from recorded track points (or session origin) and current position.
  function returnGuide(pts, here, opts = {}) {
    const validPts = Array.isArray(pts) ? pts.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : [];
    const origin = opts.origin && Number.isFinite(opts.origin.lat) && Number.isFinite(opts.origin.lon) ? opts.origin : null;
    const start = validPts.length ? validPts[0] : origin;
    if (!start || !here || !Number.isFinite(here.lat) || !Number.isFinite(here.lon)) return { ok: false };
    const directM = meters(here, start);
    const directBearing = directM >= 0.5 ? bearingTo(here, start) : null;
    const tailGap = validPts.length ? meters(validPts[validPts.length - 1], here) : 0;
    const trailM = validPts.length ? trackLength(validPts) + (tailGap > 1 ? tailGap : 0) : directM;
    const turnDeg = Number.isFinite(opts.headingDeg) && directBearing != null
      ? ((directBearing - opts.headingDeg + 540) % 360) - 180
      : null;
    const liveSpeed = Number.isFinite(here.speed) && here.speed >= 0.4 ? here.speed : null;
    const stats = validPts.length >= 2 ? trackStats(validPts, here.t || Date.now()) : null;
    const avgSpeed = stats && Number.isFinite(stats.avgSpeedMs) && stats.avgSpeedMs >= 0.4 ? stats.avgSpeedMs : null;
    const refSpeed = liveSpeed ?? avgSpeed;
    const etaSource = liveSpeed != null ? 'live' : avgSpeed != null ? 'track_avg' : null;
    const directEtaSec = refSpeed != null ? (directM >= 1 ? Math.round(directM / refSpeed) : 0) : null;
    const trailEtaSec = refSpeed != null ? (trailM >= 1 ? Math.round(trailM / refSpeed) : 0) : null;
    const backPath = [{ lat: here.lat, lon: here.lon, t: here.t || null }];
    for (let i = validPts.length - 1; i >= 0; i--) {
      const p = validPts[i];
      const prev = backPath[backPath.length - 1];
      if (i === 0 || meters(prev, p) >= 1.5) backPath.push({ lat: p.lat, lon: p.lon, t: p.t || null });
    }
    return {
      ok: true,
      fromTrack: validPts.length > 0,
      start,
      directM,
      directBearing,
      trailM,
      turnDeg,
      directEtaSec,
      trailEtaSec,
      etaSource,
      points: validPts.length,
      backPath
    };
  }

  // Fit Web Mercator map center and zoom so all valid coordinates appear inside the viewport with padding.
  function fitView(points, viewW = 360, viewH = 480, tileXYFn = null, minZ = 4, maxZ = 16, padPx = 52) {
    const list = (Array.isArray(points) ? points : []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
    if (!list.length) return null;
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const p of list) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const centerLat = (minLat + maxLat) / 2;
    const centerLon = (minLon + maxLon) / 2;
    if (list.length === 1 || (Math.abs(maxLat - minLat) < 1e-5 && Math.abs(maxLon - minLon) < 1e-5)) {
      return { centerLat, centerLon, zoom: Math.min(maxZ, 16) };
    }
    const xy = tileXYFn || ((la, lo, z) => {
      const n = 2 ** z, s = Math.max(-85, Math.min(85, la)) * Math.PI / 180;
      return [(lo + 180) / 360 * n, (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n];
    });
    const availW = Math.max(80, viewW - padPx * 2);
    const availH = Math.max(80, viewH - padPx * 2);
    let zoom = minZ;
    for (let z = maxZ; z >= minZ; z--) {
      const [x0, y0] = xy(maxLat, minLon, z);
      const [x1, y1] = xy(minLat, maxLon, z);
      if (Math.abs(x1 - x0) * 256 <= availW && Math.abs(y1 - y0) * 256 <= availH) { zoom = z; break; }
    }
    return { centerLat, centerLon, zoom };
  }

  return {
    meters, bearingTo, honestAcc, decimalsFor, formatLatLon, formatDMS, formatDuration, bandOf, CONSTEL,
    trackLength, trackStats, recorder, sunAlt, sunCross, EDGE, depthColor, terminator,
    residualOf, assessFix, returnGuide, fitView,
    trafSlot, trafTile, flowTile, flowSquares, flowLines, trafPoint, trafRead, gnssSummary, decodeGnssState, decodeAdrState, magneticAnomalyPct, waypointsToGpx, readWaypointsGpx
  };
});
