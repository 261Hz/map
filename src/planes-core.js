/*
 * The airplanes around a place, from the list that volunteers' antennas make (readsb's JSON, as adsb.fi and adsb.lol give it).
 * Every airplane was heard at its own moment, some seconds ago. So that all stand at one moment, each is carried on along its course by its age, and its age is kept beside it.
 * Where its height comes from is kept too: 'sat' (over the ellipsoid, brought to the sea by the geoid), or 'gauge' (its pressure gauge, which takes the air for the standard one).
 */
// The wrapper: in Node (the tests) this file is a module; in the app it hangs its functions on the page as PMPlanes.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMPlanes = f(); })(typeof self !== 'undefined' ? self : this, function () {
  // The earth's radius, degrees into radians, a number or nothing, and a turn brought between -180 and 180
  const R = 6371, r = Math.PI / 180, num = v => typeof v === 'number' && isFinite(v) ? v : null, wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  // a step over the round earth: km in a direction
  const move = (p, km, brg) => { const d = km / R, a = p.lat * r, b = brg * r, s = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b)); return { lat: s / r, lon: wrap(p.lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(s)) / r) }; };
  // how far, and in which direction at the start
  function way(p, q) { const a = p.lat * r, b = q.lat * r, l = (q.lon - p.lon) * r, h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(l / 2) ** 2; return { km: 2 * R * Math.asin(Math.min(1, Math.sqrt(h))), az: (Math.atan2(Math.sin(l) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(l)) / r + 360) % 360 }; }
  // The height in the sky, in degrees, of something h1 meters over the sea, seen from h0 meters, km away: straight, the round earth counted, the bending of light left out
  const rise = (km, h0, h1) => { const g = km / R, a = R + h0 / 1000, b = R + h1 / 1000; return Math.atan2(b * Math.cos(g) - a, b * Math.sin(g)) / r; };
  /**
   * list: the answer ({ac: [...]}); me: {lat, lon, h: meters over the sea, ft: my own gauge, dir: the way I fly, hex, call}.
   * opt: {geoid(lat, lon), blind(x): its place is not to be believed, old: seconds, far: km}. The nearest first. dh in meters, up is plus; dhBy: 'gauges' when both gauges were compared (they err alike, so this is the better one), otherwise 'heights'.
   */
  function around(list, me, opt = {}) {
    const { geoid = () => 0, blind = () => false, old = 60, far = 1e9 } = opt, out = [];
    for (const x of list?.ac || list?.aircraft || []) {
      const lat = num(x.lat), lon = num(x.lon), age = num(x.seen_pos), call = (x.flight || '').trim(); if (lat == null || lon == null || age == null || age > old || x.alt_baro === 'ground' || blind(x)) continue;
      if (me.hex && x.hex === me.hex || me.call && call === me.call) continue;
      const gs = num(x.gs), dir = num(x.track), p = gs != null && dir != null ? move({ lat, lon }, gs * 1.852 * age / 3600, dir) : { lat, lon }, w = way(me, p); if (w.km > far) continue;
      const g = num(x.alt_geom), ft = num(x.alt_baro), h = g != null ? g * .3048 - geoid(p.lat, p.lon) : ft != null ? ft * .3048 : null, both = ft != null && num(me.ft) != null;
      const el = h != null && num(me.h) != null ? rise(w.km, me.h, h) : null, elBy = el == null ? null : g != null ? 'sat' : 'baro_uncorrected';
      out.push({ hex: x.hex || '', call, reg: x.r || '', kind: x.desc || x.t || '', short: x.t || '', lat: p.lat, lon: p.lon, age, gs, dir, ft, h, by: h == null ? null : g != null ? 'sat' : 'gauge', moved: gs != null && dir != null, km: w.km, az: w.az,
        turn: num(me.dir) == null ? null : wrap(w.az - me.dir), dh: both ? (ft - me.ft) * .3048 : h != null && num(me.h) != null ? h - me.h : null, dhBy: both ? 'gauges' : 'heights', el, elBy, mlat: Array.isArray(x.mlat) && x.mlat.includes('lat') });
    }
    return out.sort((a, b) => a.km - b.km);
  }
  /**
   * The air as airplanes felt it. An airplane knows how fast and which way it goes through the air (tas, true_heading) and over the ground (gs, track); what is between the two is the wind. readsb works it out (ws in knots, wd where it comes from) and the warmth from the Mach number (oat); where it did not, the wind is worked out here in the same way.
   * Left out: one that turns or leans (its numbers do not belong to one moment), one on the ground, one whose place or height is not sure, and the warmth of a slow one. Heights are over the sea. Then layer by layer (opt.step meters) the middle of them; with three or more, one far from the rest (opt.off m/s) is dropped.
   */
  function felt(list, me, opt = {}) {
    const { geoid = () => 0, blind = () => false, old = 60, far = 185, step = 600, off = 10 } = opt, K = .514444, l = [], med = a => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };
    for (const x of list?.ac || list?.aircraft || []) {
      const lat = num(x.lat), lon = num(x.lon), age = num(x.seen_pos), g = num(x.alt_geom), gs = num(x.gs), dir = num(x.track), tas = num(x.tas), hd = num(x.true_heading), ma = num(x.mach); if (lat == null || lon == null || g == null || age == null || age > old || x.alt_baro === 'ground' || blind(x)) continue;
      if (Math.abs(num(x.roll) ?? 0) > 5 || Math.abs(num(x.track_rate) ?? 0) > .5) continue; const w = way(me, { lat, lon }); if (w.km > far) continue;
      let u = null, v = null; const ws = num(x.ws), wd = num(x.wd); if (ws != null && wd != null) { u = -ws * K * Math.sin(wd * r); v = -ws * K * Math.cos(wd * r); } else if (gs != null && dir != null && tas != null && hd != null) { u = (gs * Math.sin(dir * r) - tas * Math.sin(hd * r)) * K; v = (gs * Math.cos(dir * r) - tas * Math.cos(hd * r)) * K; }
      if (u != null && Math.hypot(u, v) > 130) u = v = null; let T = num(x.oat); if (ma == null || ma < .5 || T != null && (T < -90 || T > 45)) T = null; if (u == null && T == null) continue;
      l.push({ hex: x.hex || '', z: g * .3048 - geoid(lat, lon), u, v, T, km: w.km, age });
    }
    const by = new Map(); for (const q of l) { const k = Math.round(q.z / step); if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
    const out = []; for (const a of by.values()) { let w = a.filter(q => q.u != null); if (w.length >= 3) { const u = med(w.map(q => q.u)), v = med(w.map(q => q.v)), k = w.filter(q => Math.hypot(q.u - u, q.v - v) <= off); if (k.length) w = k; } const T = a.filter(q => q.T != null); out.push({ z: med((w.length ? w : T).map(q => q.z)), u: med(w.map(q => q.u)), v: med(w.map(q => q.v)), n: w.length, T: med(T.map(q => q.T)), nT: T.length }); }
    return { n: l.length, levels: out.sort((a, b) => a.z - b.z) };
  }
  /*
   * Does the airplane itself not know where it is? Its own report of its accuracy says zero, as over places where GPS is jammed, or the list says that GPS had been good before.
   * A place that antennas on the ground worked out (mlat) does not depend on the airplane, and is always believed.
   */
  function blind(x) {
    if (/^mlat/.test(x?.type || '')) return false;
    if (x?.gpsOkBefore != null) return true;
    if (x?.alt_baro === 'ground') return false;
    return (x?.lat != null ? x.nic : x?.lastPosition?.nic) === 0 || x?.lat != null && x.nac_p === 0;
  }
  /**
   * Whether an aircraft belongs to rescuers, by its flight sign and its owner's name alone: 'med', 'resc', 'police', 'fire', or '' when neither says so. What it does now is not known by this.
   */
  function role(x) {
    const s = `${(x?.flight || '').trim()} ${x?.ownOp || ''}`.toUpperCase(); return /MEDEVAC|\bMEDIC\b|AMBULANC|HELIMED|LIFE ?FLIGHT|LIFEGUARD|AIR METHODS|HOSPITAL|\bSAMU\b|\bHEMS\b|\bMDA\b/.test(s) ? 'med' : /RESCUE|COAST ?GUARD|\bREGA\b|GUARDIA COSTIERA|SALVAMENTO/.test(s) ? 'resc' : /POLICE|POLIZEI|POLICIA|POLIZIA|SHERIFF|HIGHWAY PATROL|GENDARMERIE|STATE PATROL/.test(s) ? 'police' : /FIRE|TANKER|BOMBEIR|BOMBERO|FEUERWEHR|POMPIER/.test(s) ? 'fire' : '';
  }
  return { around, move, way, rise, felt, blind, role };
});
