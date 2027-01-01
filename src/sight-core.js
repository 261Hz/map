/*
 * How far one can see, and what takes the sight: fog, smoke, sand, dust, haze, ash, snow. Anywhere in the world.
 * Measured: the reports of airports (METAR), which give the distance and the cause. Worked out by models: the distance (Open-Meteo), and dust and fine particles in the air (CAMS).
 * Reading only; the page does the asking. Tested in tests/sight.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMSight on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMSight = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MILE = 1609.344;
  // The letters of the report for what takes the sight (WMO No. 306, table 4678), the gravest first
  const CAUSE = [['VA', 'ash'], ['SS', 'sandstorm'], ['DS', 'duststorm'], ['SA', 'sand'], ['DU', 'dust'], ['FU', 'smoke'], ['FG', 'fog'], ['SN', 'snow'], ['SG', 'snow'], ['PL', 'snow'], ['GR', 'hail'], ['RA', 'rain'], ['DZ', 'drizzle'], ['BR', 'mist'], ['HZ', 'haze'], ['PO', 'whirl'], ['SQ', 'squall'], ['FC', 'funnel'], ['UP', 'rain']];
  /** The causes in a report's words, each once, the gravest first */
  const causes = wx => { const w = String(wx || '').toUpperCase().split(/\s+/).filter(q => q && !q.startsWith('RE')), pairs = w.flatMap(q => q.replace(/^(\+|-|VC)/, '').match(/../g) || []); return [...new Set(CAUSE.filter(c => pairs.includes(c[0])).map(c => c[1]))]; };
  /** The distance of a report in meters: {m, more: it may be farther}. The service gives miles; "10+" and "6+" mean that much or more. */
  function far(v) { const s = String(v ?? '').trim(); if (!s) return null; let n = NaN; const mix = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(s.replace(/[+PM<>]/g, '')); if (mix) n = (+mix[1] || 0) + mix[2] / mix[3]; else n = parseFloat(s.replace(/^[PM<>]/, '')); return Number.isFinite(n) ? { m: Math.round(n * MILE), more: /\+|^P/.test(s) } : null; }
  /** The list of reports: [{id, name, lat, lon, t, m, more, why: causes, near: only in the vicinity}], not older than two hours */
  const reports = (l, now = Date.now()) => (l || []).map(r => { const d = far(r.visib), why = causes(r.wxString); return d && { id: r.icaoId, name: String(r.name || r.icaoId).replace(/,.*$/, ''), lat: r.lat, lon: r.lon, t: r.obsTime * 1000, ...d, why, wx: r.wxString || '' }; }).filter(r => r && Number.isFinite(r.lat) && now - r.t < 72e5);
  /** The hours ahead, from the two models: [{t, m, dust, pm, haze}], dust and fine particles in µg/m³ */
  const hours = (w, a) => (w?.hourly?.time || []).map((t, i) => { const k = (a?.hourly?.time || []).indexOf(t), v = n => (k < 0 ? null : a.hourly[n]?.[k] ?? null); return { t: t * 1000, m: w.hourly.visibility?.[i] ?? null, dust: v('dust'), pm: v('pm2_5'), haze: v('aerosol_optical_depth') }; });
  /** How bad: 0 under 200 m, 1 under 1 km, 2 under 5 km, 3 better */
  const grade = m => (m < 200 ? 0 : m < 1000 ? 1 : m < 5000 ? 2 : 3);
  return { causes, far, reports, hours, grade };
});
