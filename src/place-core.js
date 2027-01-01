/*
 * Places: how far apart, in which time zone, by which name. Shared by the pages, so that each does not keep its own.
 * The first part needs no network. `make` is given the function that fetches, and gives those that ask others: only when a place is looked for, and rounded.
 */
// The wrapper: in Node (the tests) this file is a module; in the app it hangs its functions on the page as PMPlace.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMPlace = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The time zone of a place comes from the place, not from the phone: a phone set to another country, or one just back from it, would give the wrong clock.
  // The table is a little rough at borders, so where the phone's own zone is one of those within about 10 km, that one is taken.
  const phoneTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  // The time zone of a point, by the map of zones inside the app
  function tzAt(lat, lon){
    try { const me = phoneTz(), z = (a, b) => { const v = tzlookup(Math.max(-90, Math.min(90, a)), ((b + 540) % 360) - 180); return /^Asia\/(Hebron|Gaza)$/.test(v) && !/^Asia\/(Hebron|Gaza)$/.test(me) ? 'Asia/Jerusalem' : v; }, k = .1/Math.max(.2, Math.cos(lat*Math.PI/180)), at = z(lat, lon);
      if (at !== me && [[.1, 0], [-.1, 0], [0, k], [0, -k]].some(([a, b]) => z(lat + a, lon + b) === me)) return me; new Intl.DateTimeFormat('en-US', {timeZone:at}); return at; } catch(e) { return phoneTz(); }
  }
  // Kilometers between two points, by the flat rule; good for the distances of a map, not across an ocean
  function kmBetween(a, b, c, d){ return Math.hypot(a - c, (b - d)*Math.cos(a*Math.PI/180))*111.2; }
  // A box round the forty-eight states: does one of the American weather sources reach here at all?
  const inUS = (la, lo) => la > 20 && la < 55 && lo > -130 && lo < -60;
  // The wall clock of a zone at a moment, how far that zone is from UTC then, and the moment at which its clock shows a given hour
  const tzWall = (t, tz) => { const o = {}; for (const p of new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric'}).formatToParts(new Date(t))) o[p.type] = +p.value; return o; }, tzOff = (t, tz) => { const p = tzWall(t, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t/6e4)*6e4; }, tzTo = (str, tz) => { const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(str || ''); if (!m) return NaN; const g = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]); let t = g - tzOff(g, tz); return g - tzOff(t, tz); };
  // coordinates in any common form: decimal, degrees-minutes-seconds, or a map link
  function parseCoords(t){
    t = t.trim(); let m;
    if ((m = t.match(/[@?&](?:q|ll|query|center)?=?(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/))) return [+m[1], +m[2]];
    const dms = /(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(?:([\d.]+)\s*["″”]?)?\s*([NSEW])/gi, parts_ = [...t.matchAll(dms)];
    if (parts_.length === 2) { const v = parts_.map(q => (+q[1] + +q[2]/60 + (+q[3] || 0)/3600)*(/[SW]/i.test(q[4]) ? -1 : 1)); return /[NS]/i.test(parts_[0][4]) ? v : [v[1], v[0]]; }
    if ((m = t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?$/i))) return [+m[1]*(/S/i.test(m[2] || '') ? -1 : 1), +m[3]*(/W/i.test(m[4] || '') ? -1 : 1)];
    return null;
  }
  // The functions that ask others for a name, a height or a place
  function make({getJSON}){
    // "My location" is named from a rounded point (about 1 km), so the exact spot isn't sent anywhere
    async function nameOf(lat, lon){
      try { const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, {headers:{'Accept-Language':navigator.language || 'en'}}); const a = j.address || {};
        return [a.suburb || a.neighborhood || a.village || a.town || a.city_district, a.city || a.town || a.county].filter((x, i, arr) => x && arr.indexOf(x) === i).slice(0, 2).join(', ') || null; } catch(e) { return null; }
    }
    // time zone and ground height for any point (Open-Meteo, point rounded to ~100 m), plus a name for it
    async function placeInfo(lat, lon){
      const out = {}, nmP = nameOf(lat, lon); try { const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timezone=auto&forecast_days=1&current=temperature_2m`); if (j.timezone) out.tz = j.timezone; if (isFinite(j.elevation)) out.elev = Math.round(j.elevation); } catch(e) {}
      const nm = await nmP; if (nm) out.name = nm; if (!out.tz) out.tz = tzAt(lat, lon); return out;
    }
    // A place by its name: towns from Open-Meteo, addresses from OpenStreetMap. Only when asked for.
    async function placeSearch(q, near){ // near: what stands around this place comes first, so that a shop or a clinic can be found by its name; the place is sent rounded
      const vb = near ? `&viewbox=${[near.lon - .7, near.lat + .5, near.lon + .7, near.lat - .5].map(v => v.toFixed(1)).join()}` : '';
      const [om, nm] = await Promise.all([
        getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`).then(j => (j.results || []).map(x => ({label:`${x.name}${x.postcodes?.length ? ' ' + x.postcodes[0] : ''}${x.admin1 ? ', ' + x.admin1 : ''}, ${x.country || ''}`, kind:'town (its center)', name:`${x.name}, ${x.country_code || ''}`, lat:x.latitude, lon:x.longitude, elev:x.elevation, tz:x.timezone}))).catch(() => []),
        getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=${near ? 8 : 6}&q=${encodeURIComponent(q)}${vb}`, {headers:{'Accept-Language':navigator.language || 'en'}}).then(j => (j || []).map(x => { const a = x.address || {}; return {own:x.name, label:x.display_name, kind:x.type === 'postcode' ? 'postal code (its center)' : ['house', 'building', 'residential', 'apartments'].includes(x.type) || a.house_number ? 'address' : x.type, name:[a.road && a.house_number ? `${a.road} ${a.house_number}` : a.road || a.postcode, a.village || a.town || a.city || a.suburb].filter(Boolean).join(', ') || x.name || x.display_name.split(',')[0], lat:+x.lat, lon:+x.lon}; })).catch(() => [])]);
      const r = [...nm, ...om].filter((x, i, a) => a.findIndex(y => kmBetween(y.lat, y.lon, x.lat, x.lon) < 0.05) === i);
      return r;
    }
    return {nameOf, placeInfo, placeSearch};
  }
  return {phoneTz, tzAt, kmBetween, inUS, tzWall, tzOff, tzTo, parseCoords, make};
});
