/*
 * Free sources for the whole world, each asked for a picture square by square or for one place, with no key:
 *   how many months of the year water stands (EC JRC, Global Surface Water 1984-2021, Copernicus), trees (Hansen et al. 2013, for the year 2000), heat seen from space (NASA GIBS, VIIRS on NOAA-20), the flow of rivers (GloFAS through Open-Meteo), tides (NOAA in the United States, a model of the sea through Open-Meteo elsewhere), and tall things that stand as landmarks (OpenStreetMap).
 * All were asked on Dec 31, 2026 and answered, but for the landmarks, whose server did not answer then. Tested in tests/world.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMWorld on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMWorld = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EDGE = 20037508.342789244;
  // top: the sharpest zoom that is published. {day}: yesterday by the clock of UTC; {bbox}: the square in meters of the web map
  const LAYERS = {
    months: { top: 13, url: 'https://storage.googleapis.com/global-surface-water/tiles2021/seasonality/{z}/{x}/{y}.png', by: 'EC JRC/Google, 1984–2021' },
    trees: { top: 12, url: 'https://storage.googleapis.com/earthenginepartners-hansen/tiles/gfc_v1.4/tree_alpha/{z}/{x}/{y}.png', by: 'Hansen/UMD/Google/USGS/NASA, CC BY 4.0' },
    heat: { top: 10, url: 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=VIIRS_NOAA20_Thermal_Anomalies_375m_All&STYLES=&CRS=EPSG:3857&BBOX={bbox}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true&TIME={day}', by: 'NASA GIBS, VIIRS, NOAA-20' }
  };
  // The day whose pictures are all in: yesterday, in UTC
  const dayOf = now => new Date(now - 864e5).toISOString().slice(0, 10);
  /** The address of one square, or null for an unknown layer */
  function url(k, z, x, y, now = Date.now()) { const L = LAYERS[k]; if (!L) return null; const s = 2 * EDGE / 2 ** z, b = [x * s - EDGE, EDGE - (y + 1) * s, (x + 1) * s - EDGE, EDGE - y * s].map(v => v.toFixed(2)); return L.url.replace('{z}', z).replace('{x}', x).replace('{y}', y).replace('{day}', dayOf(now)).replace('{bbox}', b.join()); }

  /** The question for the flow of the largest river within some 5 km, three days back and a week ahead. The place is rounded to a twentieth of a degree, which is the size of the model's squares. */
  const riverUrl = p => `https://flood-api.open-meteo.com/v1/flood?latitude=${(Math.round(p.lat * 20) / 20).toFixed(2)}&longitude=${(Math.round(p.lon * 20) / 20).toFixed(2)}&daily=river_discharge,river_discharge_max&past_days=3&forecast_days=7&timezone=GMT`;
  /**
   * What it says: {days: [{d: 'YYYY-MM-DD', q: m³/s, top: the highest of the forecasts}], now, peak: {d, q}, way: 'up' | 'down' | 'same'} or null when there is no river. today: 'YYYY-MM-DD'.
   * It is called rising or falling only past a fifth and a tenth of a cubic meter a second, since a brook's numbers leap about.
   */
  function river(j, today) {
    const t = j?.daily?.time, q = j?.daily?.river_discharge, m = j?.daily?.river_discharge_max; if (!Array.isArray(t) || !Array.isArray(q)) return null; const days = t.map((d, i) => ({ d, q: q[i], top: m?.[i] ?? null })).filter(x => Number.isFinite(x.q)), i = days.findIndex(x => x.d === today); if (i < 0) return null;
    const now = days[i].q, peak = days.slice(i).reduce((a, b) => (b.q > a.q ? b : a)), low = days.slice(i).reduce((a, b) => (b.q < a.q ? b : a)), big = (a, b) => a - b > Math.max(.1, b * .2);
    return { days, now, peak, way: big(peak.q, now) ? 'up' : big(now, low.q) ? 'down' : 'same' };
  }

  // ---------- tides ----------
  // The stations of NOAA that have predictions, and the high and low waters of one of them for 72 hours from a day
  const STATIONS = 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions&units=metric';
  const tideUrl = (id, day) => `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&station=${id}&datum=MLLW&time_zone=gmt&units=metric&interval=hilo&format=json&begin_date=${day.replace(/-/g, '')}&range=72`;
  // The list made small: [[id, name, lat, lon], ...]
  const stations = j => (j?.stations || []).map(s => [String(s.id), String(s.name || ''), +s.lat, +s.lng]).filter(s => Number.isFinite(s[2]) && Number.isFinite(s[3]));
  // Meters between two places
  const far = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
  /** The station nearest to a place, when one is within `most` meters: {id, name, m} or null */
  function station(l, p, most = 40000) { let b = null; for (const [id, name, la, lo] of l || []) { if (Math.abs(la - p.lat) > 1) continue; const m = far(p.lat, p.lon, la, lo); if (m <= most && (!b || m < b.m)) b = { id, name, m }; } return b; }
  /** NOAA's answer: [{t, v: meters, k: 'H' | 'L'}] */
  const hilo = j => (j?.predictions || []).map(q => ({ t: Date.parse(`${q.t.replace(' ', 'T')}Z`), v: +q.v, k: q.type?.[0] === 'H' ? 'H' : 'L' })).filter(q => Number.isFinite(q.t) && Number.isFinite(q.v));
  const seaUrl = p => `https://marine-api.open-meteo.com/v1/marine?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&hourly=sea_level_height_msl&forecast_days=3&timeformat=unixtime&timezone=GMT`;
  /**
   * High and low waters out of a level for each hour: at each turn a parabola through three hours gives the time between them. Turns of less than 5 cm are left out, since they are not a tide that one sees.
   * null where the model has no sea
   */
  function turns(j) {
    const t = j?.hourly?.time, v = j?.hourly?.sea_level_height_msl; if (!Array.isArray(t) || !Array.isArray(v) || v.filter(Number.isFinite).length < 12) return null; const out = [];
    for (let i = 1; i < v.length - 1; i++) { const [a, b, c] = [v[i - 1], v[i], v[i + 1]]; if (![a, b, c].every(Number.isFinite)) continue; const k = b >= a && b > c ? 'H' : b <= a && b < c ? 'L' : ''; if (!k) continue; const w = a - 2 * b + c, u = w ? (a - c) / 2 / w : 0, q = { t: Math.round((t[i] + u * 3600) * 1000), v: b - (a - c) * u / 4, k }, p = out[out.length - 1]; if (p && Math.abs(p.v - q.v) < .05) { out.pop(); continue; } if (p && p.k === k) { if (k === 'H' ? q.v > p.v : q.v < p.v) out[out.length - 1] = q; continue; } out.push(q); }
    return out.length > 1 ? out : [];
  }

  // Tall things that are seen from afar, as OpenStreetMap writes them
  const TALL = { lighthouse: t => t.man_made === 'lighthouse', water: t => t.man_made === 'water_tower', chimney: t => t.man_made === 'chimney', wind: t => t['generator:source'] === 'wind', mast: t => /^(mast|communications_tower)$/.test(t.man_made || '') && !/lighting|flag/.test(t['tower:type'] || ''), tower: t => t.man_made === 'tower' && /^(observation|communication|bell_tower|minaret|cooling)$/.test(t['tower:type'] || ''), peak: t => t.natural === 'peak' && !!t.name };
  const tallQuery = b => { const q = `(${b.join(',')})`; return `[out:json][timeout:50];(nwr["man_made"~"^(lighthouse|water_tower|chimney|mast|communications_tower|tower)$"]${q};nwr["generator:source"="wind"]${q};node["natural"="peak"]["name"]${q};);out tags center;`; };
  /** [{k, lat, lon, name, high: meters or null}] */
  const tall = els => (els || []).map(e => { const t = e.tags || {}, k = Object.keys(TALL).find(x => TALL[x](t)), lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, h = /^\s*(\d+(?:\.\d+)?)\s*m?\s*$/.exec(t.height || ''); return k && Number.isFinite(lat) && Number.isFinite(lon) ? { k, lat, lon, name: t.name || '', high: h && k !== 'peak' ? +h[1] : null } : null; }).filter(Boolean);
  return { LAYERS, url, dayOf, riverUrl, river, STATIONS, tideUrl, stations, station, hilo, seaUrl, turns, tallQuery, tall };
});
