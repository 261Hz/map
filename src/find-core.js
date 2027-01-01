/*
 * Finding things on the map by what they are: the questions to OpenStreetMap, what comes back, and lists of places that someone wrote down.
 * The questions are in Overpass QL. Several kinds at once can be asked for only where they stand together, which also tells where one is by what one sees.
 * No network here. Tested in tests/find.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMFind on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./route-core.js'));
  else root.PMFind = make(root.PMRoute);
})(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  // What can be chosen: [id, group, English, Hebrew, the tags that mean it]
  const THINGS = [
    ['tap', 'need', 'Drinking water', 'מי שתייה', ['amenity=drinking_water', 'drinking_water=yes', 'man_made=water_tap']], ['spring', 'need', 'Spring or well', 'מעיין או באר', ['natural=spring', 'man_made=water_well']],
    ['wc', 'need', 'Toilets', 'שירותים', ['amenity=toilets']], ['hut', 'need', 'Shelter or hut', 'מחסה או בקתה', ['amenity=shelter', 'tourism=wilderness_hut|alpine_hut']], ['camp', 'need', 'Campsite', 'חניון לילה', ['tourism=camp_site|camp_pitch']],
    ['food', 'need', 'Food shop', 'חנות מזון', ['shop=supermarket|convenience|bakery|greengrocer']], ['fuel', 'need', 'Fuel', 'תחנת דלק', ['amenity=fuel']], ['charge', 'need', 'Charging for cars', 'טעינה לרכב', ['amenity=charging_station']], ['drug', 'need', 'Pharmacy', 'בית מרקחת', ['amenity=pharmacy']],
    ['sos', 'need', 'Emergency phone', 'טלפון חירום', ['emergency=phone']], ['aed', 'need', 'Defibrillator', 'דפיברילטור', ['emergency=defibrillator']], ['pad', 'need', 'Helicopter landing place', 'מנחת מסוקים', ['aeroway=helipad', 'emergency=landing_site']], ['hydrant', 'need', 'Fire hydrant', 'ברז כיבוי', ['emergency=fire_hydrant']],
    ['bench', 'need', 'Bench', 'ספסל', ['amenity=bench']], ['park', 'need', 'Parking', 'חניה', ['amenity=parking']], ['bus', 'need', 'Bus stop', 'תחנת אוטובוס', ['highway=bus_stop']], ['rail', 'need', 'Train station', 'תחנת רכבת', ['railway=station|halt|tram_stop']],
    ['wtower', 'see', 'Water tower', 'מגדל מים', ['man_made=water_tower']], ['mast', 'see', 'Tower or mast', 'מגדל או תורן', ['man_made=tower|mast|communications_tower']], ['stack', 'see', 'Chimney', 'ארובה', ['man_made=chimney']], ['wind', 'see', 'Wind turbine or mill', 'טורבינת רוח או טחנה', ['generator:source=wind', 'man_made=windmill']],
    ['pylon', 'see', 'Power pylon', 'עמוד מתח', ['power=tower']], ['silo', 'see', 'Silo or tank', 'ממגורה או מכל', ['man_made=silo|storage_tank']], ['light', 'see', 'Lighthouse', 'מגדלור', ['man_made=lighthouse']], ['cross', 'see', 'Railway crossing', 'מפגש מסילה וכביש', ['railway=level_crossing|crossing']],
    ['bridge', 'see', 'Bridge', 'גשר', ['man_made=bridge', 'bridge=yes|viaduct']], ['tunnel', 'see', 'Tunnel', 'מנהרה', ['tunnel=yes']], ['round', 'see', 'Traffic circle', 'כיכר תנועה', ['junction=roundabout']], ['lamp', 'see', 'Traffic light', 'רמזור', ['highway=traffic_signals']], ['fount', 'see', 'Fountain', 'מזרקה', ['amenity=fountain']], ['field', 'see', 'Sports field', 'מגרש ספורט', ['leisure=pitch']], ['school', 'see', 'School', 'בית ספר', ['amenity=school']],
    ['golf', 'see', 'Golf course', 'מגרש גולף', ['leisure=golf_course']], ['green', 'see', 'Park or garden', 'פארק או גן', ['leisure=park|garden|nature_reserve']], ['grave', 'see', 'Cemetery', 'בית קברות', ['landuse=cemetery', 'amenity=grave_yard']], ['stadium', 'see', 'Stadium', 'אצטדיון', ['leisure=stadium']], ['hosp', 'see', 'Hospital', 'בית חולים', ['amenity=hospital']], ['library', 'see', 'Library', 'ספרייה', ['amenity=library']],
    ['peak', 'land', 'Peak or saddle', 'פסגה או אוכף', ['natural=peak|saddle']], ['cliff', 'land', 'Cliff', 'מצוק', ['natural=cliff']], ['cave', 'land', 'Cave', 'מערה', ['natural=cave_entrance']], ['fall', 'land', 'Waterfall', 'מפל', ['waterway=waterfall', 'natural=waterfall']], ['rock', 'land', 'Great rock', 'סלע גדול', ['natural=rock|stone']], ['ford', 'land', 'Ford', 'מעבר מים', ['ford=yes|stepping_stones']],
    ['gate', 'land', 'Gate or barrier', 'שער או מחסום', ['barrier=gate|lift_gate|swing_gate|bollard']], ['look', 'land', 'Viewpoint', 'מצפור', ['tourism=viewpoint']], ['stand', 'land', 'Hunting stand or hide', 'עמדת ציד או מסתור', ['amenity=hunting_stand', 'leisure=bird_hide']], ['survey', 'land', 'Survey mark', 'נקודת מדידה', ['man_made=survey_point']],
    ['ruin', 'rare', 'Ruins', 'חורבות', ['historic=ruins', 'ruins=yes']], ['empty', 'rare', 'Abandoned or out of use', 'נטוש או שאינו בשימוש', ['abandoned=yes', 'disused=yes', '~^(abandoned|disused):(building|amenity|shop|man_made|railway|aeroway|tourism|military)$']], ['mine', 'rare', 'Mine or shaft', 'מכרה או פיר', ['man_made=mineshaft|adit', 'historic=mine|mine_shaft|mine_adit']], ['bunker', 'rare', 'Bunker', 'בונקר', ['military=bunker', 'building=bunker']],
    ['dig', 'rare', 'Ancient remains', 'שרידים עתיקים', ['historic=archaeological_site']], ['plaque', 'rare', 'Memorial or plaque', 'אנדרטה או לוח זיכרון', ['historic=memorial|monument|milestone|boundary_stone']], ['wreck', 'rare', 'Wreck', 'שבר כלי', ['historic=wreck|aircraft_wreck|ship']], ['oldrail', 'rare', 'Old railway', 'מסילה ישנה', ['railway=abandoned|disused|razed']], ['cam', 'see', 'Live camera', 'מצלמה חיה', ['~^(contact:webcam|url:webcam|webcam)$']], ['cctv', 'rare', 'Surveillance camera', 'מצלמת מעקב', ['man_made=surveillance']], ['pipe', 'rare', 'Pipeline marker', 'סימון צינור', ['pipeline=marker', 'marker=yes|plate|post|aerial|stone|ground']]
  ].map(([id, group, en, he, tags]) => ({ id, group, en, he, tags }));

  // A word in quotes, and a word whose signs mean only themselves
  const q = s => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`, whole = s => s.replace(/[.*+?^${}()[\]\\]/g, '\\$&');
  // One condition as Overpass writes it: key, key=value, key=one|other, key!=value, or ~pattern for the key's name
  function cond(s) {
    if (s[0] === '~') return `[~${q(s.slice(1))}~"."]`;
    const m = /^([^=!]+)(!?=)?(.*)$/.exec(s), [, k, op, v] = m; if (!op) return `[${q(k)}]`;
    return v.includes('|') ? `[${q(k)}${op === '=' ? '~' : '!~'}${q(`^(${whole(v)})$`)}]` : `[${q(k)}${op}${q(v)}]`;
  }
  // Does a thing with these tags meet a condition?
  function meets(s, t) {
    if (s[0] === '~') { const r = new RegExp(s.slice(1)); return Object.keys(t).some(k => r.test(k)); }
    const [, k, op, v] = /^([^=!]+)(!?=)?(.*)$/.exec(s); if (!op) return t[k] != null; const is = t[k] != null && v.split('|').includes(t[k]); return op === '=' ? is : !is;
  }
  // Tags that someone typed: conditions between blanks or commas must all hold. Blanks inside quotes stay. null when it is no tag.
  function own(text) {
    const l = (String(text).match(/(?:[^\s,"]|"[^"]*")+/g) || []).map(s => s.replace(/"/g, '')); if (!l.length) return null;
    return l.every(s => /^[\w:.-]+(!?=.+)?$/.test(s)) && l.some(s => s.includes('=') && !s.includes('!=') || !s.includes('=')) ? l : null;
  }
  // A kind is asked for as any of its `tags`, or as `all` of a typed list
  const filters = T => (T.all ? [T.all.map(cond).join('')] : T.tags.map(cond)), is = (T, t) => (T.all ? T.all.every(s => meets(s, t)) : T.tags.some(s => meets(s, t)));

  /** The question: kinds, a box [south, west, north, east], and, for kinds that must stand together, how many meters apart. */
  function ask(kinds, b, far, most) {
    const box = `(${b.map(v => v.toFixed(4)).join(',')})`, set = (T, i) => `(${filters(T).map(f => `nwr${f}${box};`).join('')})->.a${i};`, n = kinds.length;
    if (!far || n < 2) return `[out:json][timeout:40];(${kinds.flatMap(T => filters(T).map(f => `nwr${f}${box};`)).join('')});out tags center ${most};`;
    return `[out:json][timeout:50];${kinds.map(set).join('')}nwr.a0${kinds.slice(1).map((_, i) => `(around.a${i + 1}:${far})`).join('')}->.r0;${kinds.slice(1).map((_, i) => `nwr.a${i + 1}(around.r0:${far})->.r${i + 1};`).join('')}(${kinds.map((_, i) => `.r${i};`).join('')});out tags center ${most};`;
  }
  // Someone's own question in Overpass QL: {{bbox}} and {{center}} are put in, and the answer is asked for as JSON with a middle for each thing
  function raw(text, b) {
    const mid = `${((b[0] + b[2]) / 2).toFixed(3)},${((b[1] + b[3]) / 2).toFixed(3)}`; let s = String(text).trim().replace(/\{\{\s*bbox\s*\}\}/g, b.map(v => v.toFixed(4)).join(',')).replace(/\{\{\s*center\s*\}\}/g, mid).replace(/\[out:\w+[^\]]*\]/, '[out:json]');
    if (!/\[out:json\]/.test(s)) s = (/^\s*\[/.test(s) ? '[out:json]' : '[out:json][timeout:40];') + s;
    return s.replace(/out(\s+[^;]*)?;/g, (m, w = '') => (/center|geom|bb|count/.test(w) ? m : `out${w} center;`));
  }
  // What came back: {key, lat, lon, name, tags, k}, where k is the number of the kind it belongs to
  // Where the picture of a live camera is seen; only an address of the web is taken
  const live = t => { const u = t?.['contact:webcam'] || t?.['url:webcam'] || t?.webcam || ''; return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
  function read(els, kinds) {
    const seen = new Set(), out = [];
    for (const e of els || []) {
      const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, key = `${e.type}/${e.id}`; if (!Number.isFinite(lat) || !Number.isFinite(lon) || seen.has(key)) continue;
      const k = kinds ? kinds.findIndex(T => is(T, t)) : 0; if (k < 0 || !kinds && !Object.keys(t).length) continue; seen.add(key); out.push({ ...(live(t) ? { url: live(t), cam: true } : {}), key, lat, lon, name: t.name || t.ref || '', tags: t, k });
    }
    return out;
  }
  /** Where all the kinds stand together: each thing of the first kind with the nearest of every other. The distance is between middles, so that of a wide thing may be somewhat more than what was asked for. */
  function together(l, n, far) {
    const out = [];
    for (const a of l.filter(p => p.k === 0)) {
      const w = [a]; for (let k = 1; k < n; k++) { const c = l.filter(p => p.k === k).map(p => ({ p, m: K.dist(a, p) })).sort((x, y) => x.m - y.m)[0]; if (c && c.m <= far * 1.5 + 100) w.push({ ...c.p, m: c.m }); }
      if (w.length === n) out.push({ lat: a.lat, lon: a.lon, name: a.name, all: w, far: Math.max(...w.slice(1).map(p => p.m)) });
    }
    return out.sort((x, y) => x.far - y.far);
  }
  // Those within so many meters of a line, in the order in which one comes to them: {.., at: meters along, off: meters aside}
  function along(line, l, aside) {
    const out = [];
    for (const p of l) {
      let best = null, m = 0; const pl = K.plane(p);
      for (let i = 1; i < line.length; i++) { const A = pl.to(line[i - 1]), B = pl.to(line[i]), len = Math.hypot(B[0] - A[0], B[1] - A[1]), r = K.nearOn([0, 0], A, B); if (!best || r.d < best.off) best = { off: r.d, at: m + len * r.u }; m += len; }
      if (best && best.off <= aside) out.push({ ...p, ...best });
    }
    return out.sort((x, y) => x.at - y.at);
  }

  // What people wrote that the map has wrong or lacks (notes of OpenStreetMap)
  const notes = j => (j?.features || []).map(f => { const [lon, lat] = f.geometry?.coordinates || [], c = f.properties?.comments?.[0]; return { key: `note/${f.properties?.id}`, lat, lon, name: String(c?.text || '').replace(/\s*#\w+.*$/s, '').trim().slice(0, 160), day: String(f.properties?.date_created || '').slice(0, 10), tags: {}, k: 0 }; }).filter(p => Number.isFinite(p.lat) && p.name);
  // What an encyclopedia tells of places near by (the answer of MediaWiki's geosearch)
  const wiki = (j, lang) => Object.values(j?.query?.pages || {}).filter(p => p.coordinates?.[0]).map(p => ({ key: `wiki/${lang}/${p.pageid}`, lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, name: p.title, sub: p.description || '', url: `https://${lang}.wikipedia.org/?curid=${p.pageid}`, tags: {}, k: 0 }));
  // Photographs that people took near by, free to use (Wikimedia Commons)
  const photos = j => Object.values(j?.query?.pages || {}).filter(p => p.coordinates?.[0] && p.imageinfo?.[0]?.thumburl).map(p => { const i = p.imageinfo[0], m = i.extmetadata || {}; return { key: `photo/${p.pageid}`, lat: p.coordinates[0].lat, lon: p.coordinates[0].lon, name: p.title.replace(/^File:/, '').replace(/\.\w+$/, ''), pic: i.thumburl, url: i.descriptionurl, sub: [String(m.Artist?.value || '').replace(/<[^>]*>/g, '').trim().slice(0, 60), m.LicenseShortName?.value].filter(Boolean).join(', '), tags: {}, k: 0 }; });

  /** A list that someone pasted: one place on a line, with or without a name, also links of other maps. `coords` reads the forms that are not plain decimals. Gives {l, bad: lines that were not understood}. */
  function paste(text, coords) {
    const l = [], bad = [], DEC = /(-?\d{1,2}\.\d{2,})\s*°?\s*([NS])?\s*[,;\s/]\s*(-?\d{1,3}\.\d{2,})\s*°?\s*([EW])?/i;
    for (const line of String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
      let s = line; try { s = /%[0-9a-f]{2}/i.test(s) ? decodeURIComponent(s) : s; } catch (e) { /* as it stands */ }
      const d = DEC.exec(s); let lat, lon, name = '';
      if (d) { lat = +d[1] * (/s/i.test(d[2] || '') && +d[1] > 0 ? -1 : 1); lon = +d[3] * (/w/i.test(d[4] || '') && +d[3] > 0 ? -1 : 1); name = /https?:|geo:/.test(s) ? (/\/place\/([^/@]+)/.exec(s)?.[1] || s.slice(0, s.search(/https?:|geo:/))).replace(/\+/g, ' ') : s.replace(d[0], ' '); }
      else for (const [i, c] of [[0, s], ...[...s.matchAll(/[,:;\t]/g)].map(m => [m.index + 1, s.slice(m.index + 1)])]) { const at = coords?.(c.trim()); if (at) { [lat, lon] = at; name = s.slice(0, i); break; } }
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { if (/\d/.test(line)) bad.push(line); continue; }
      l.push({ lat, lon, name: name.replace(/["“”]/g, '').replace(/^[\s,;:|\t-]+|[\s,;:|\t-]+$/g, '').replace(/\s+/g, ' ').slice(0, 80) });
    }
    return { l, bad };
  }
  // A box round a rounded place, so that no one is told where exactly someone stands
  const around = (p, m) => { const la = +p.lat.toFixed(2), lo = +p.lon.toFixed(2), d = m / 111195 + .005, e = m / 111195 / Math.cos(la * Math.PI / 180) + .005; return [la - d, lo - e, la + d, lo + e]; };
  // The box of a line and some room
  const boxOf = (line, m) => { const a = line.map(p => p.lat), o = line.map(p => p.lon), d = m / 111195, e = d / Math.cos(a[0] * Math.PI / 180); return [Math.min(...a) - d, Math.min(...o) - e, Math.max(...a) + d, Math.max(...o) + e]; };
  return { THINGS, own, ask, raw, read, together, along, notes, wiki, photos, paste, around, boxOf, is };
});
