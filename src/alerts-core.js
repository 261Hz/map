/*
 * Alerts of every kind, from many sources, made into one form: {id, src, kind, what, text, sev: 0 worst to 3, on, end, lat, lon, rings, area, url}.
 * Official sources only, and each keeps its name. Nothing here decides that there is no danger: a source that did not answer is told as such by the page.
 * Reading only; the page does the asking. Tested in tests/alerts.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMAlerts on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMAlerts = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Degrees to radians, an hour in milliseconds, and two readers of time: as written, and as UTC where no zone is given
  const D = Math.PI / 180, H = 36e5, when = s => { const t = Date.parse(s); return Number.isFinite(t) ? t : null; }, utc = s => when(/Z|[+-]\d\d:?\d\d$/.test(s || '') ? s : `${s}Z`);
  /** Kilometers from a to b */
  const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin((b.lat - a.lat) * D / 2) ** 2 + Math.cos(a.lat * D) * Math.cos(b.lat * D) * Math.sin((b.lon - a.lon) * D / 2) ** 2));
  // How grave, by the words of CAP: 0 is the worst
  const SEV = { extreme: 0, severe: 1, moderate: 2, minor: 3 }, sevOf = s => SEV[String(s || '').toLowerCase()] ?? 2;
  // The middle of an outline
  const mid = r => ({ lat: r.reduce((s, c) => s + c[1], 0) / r.length, lon: r.reduce((s, c) => s + c[0], 0) / r.length });
  // The outlines of a GeoJSON shape, as [lon, lat]
  const ringsOf = g => (g?.type === 'Polygon' ? [g.coordinates[0]] : g?.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : g?.type === 'GeometryCollection' ? g.geometries.flatMap(ringsOf) : []);
  // Is a place inside an outline? Counts how often a line to the east crosses it
  const inRing = (r, p) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p.lat !== r[j][1] > p.lat && p.lon < (r[j][0] - r[i][0]) * (p.lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
  const KIND = { EQ: 'quake', TC: 'cyclone', FL: 'flood', VO: 'volcano', WF: 'fire', DR: 'drought', TS: 'tsunami' };

  /** GDACS, of the United Nations and the European Commission */
  const gdacs = j => (j.features || []).filter(f => f.geometry?.type === 'Point').map(f => { const p = f.properties, k = p.eventtype; return { id: `gdacs${p.eventid}`, src: 'GDACS', kind: KIND[k] || 'other', what: p.name || p.description || p.eventname || k, text: p.severitydata?.severitytext || '', sev: { Red: 0, Orange: 1 }[p.alertlevel] ?? 3, on: utc(p.fromdate), end: utc(p.todate), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], area: p.country || '', url: p.url?.report || '' }; });
  /** Earthquakes of the U.S. Geological Survey, the whole world */
  const quakes = j => (j.features || []).map(f => { const p = f.properties, m = p.mag; return { id: `usgs${f.id}`, src: 'USGS', kind: p.tsunami ? 'tsunami' : 'quake', what: p.title, text: p.tsunami ? 'tsunami?' : '', mag: m, depth: f.geometry.coordinates[2], sev: { red: 0, orange: 1, yellow: 2 }[p.alert] ?? (m >= 6.5 ? 1 : m >= 5 ? 2 : 3), on: p.time, end: p.time + 24 * H, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], area: p.place || '', url: p.url }; });
  // What NASA calls the kinds of events, in our words
  const EO = { wildfires: 'fire', volcanoes: 'volcano', severeStorms: 'storm', floods: 'flood', landslides: 'slide', seaLakeIce: 'ice', dustHaze: 'dust', earthquakes: 'quake', manmade: 'made', snow: 'snow', tempExtremes: 'heat', waterColor: 'water', drought: 'drought' };
  /** NASA's list of open events; prescribed fires are left out, since they are lit on purpose */
  const eonet = j => (j.features || []).filter(f => !/^(Prescribed Fire|RX )/i.test(f.properties.title)).map(f => { const p = f.properties, r = ringsOf(f.geometry), c = f.geometry?.type === 'Point' ? { lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] } : r[0] ? mid(r[0]) : null; return c && { id: p.id, src: 'NASA EONET', kind: EO[p.categories?.[0]?.id] || 'other', what: p.title, text: p.magnitudeValue ? `${p.magnitudeValue} ${p.magnitudeUnit || ''}`.trim() : '', sev: 3, on: when(p.date), end: null, ...c, rings: r, area: '', url: p.sources?.[0]?.url || p.link }; }).filter(Boolean);
  /** Environment Canada */
  const canada = (j, fr) => (j.features || []).filter(f => !/ended/i.test(f.properties.status_en || '')).map(f => { const p = f.properties, r = ringsOf(f.geometry); return r[0] && { id: `ca${p.feature_id || p.id}${p.alert_code || ''}`, src: 'Environment Canada', kind: 'weather', what: (fr ? p.alert_name_fr : p.alert_name_en) || p.alert_name_en, text: p.alert_text_en || '', sev: { red: 0, orange: 1, yellow: 2 }[String(p.risk_colour_en || '').toLowerCase()] ?? ({ warning: 1, watch: 2 }[p.alert_type] ?? 3), on: when(p.validity_datetime || p.publication_datetime), end: when(p.event_end_datetime || p.expiration_datetime), ...mid(r[0]), rings: r, area: p.feature_name_en || '', url: '' }; }).filter(Boolean);
  /** Germany: the lists of the civil protection office, with what the towns, the police and the flood offices send. shape: the GeoJSON of one of them */
  const nina = (q, shape, lang = 'en') => { const t = q.i18nTitle || {}, r = (shape?.features || []).flatMap(f => ringsOf(f.geometry)); return { id: q.id, src: 'NINA (BBK)', kind: 'official', what: t[lang] || t.en || t.de || q.id, text: t.de || '', sev: sevOf(q.severity), on: when(q.startDate), end: when(q.expiresDate), ...(r[0] ? mid(r[0]) : { lat: null, lon: null }), rings: r, area: '', url: `https://warnung.bund.de/meldung/${encodeURIComponent(q.id)}` }; };
  // What the Home Front Command's numbers stand for, as the relay numbers them
  const THREAT = { 0: 'rockets', 1: 'hazmat', 2: 'infiltration', 3: 'quake', 4: 'tsunami', 5: 'aircraft', 6: 'radiation', 7: 'missile', 8: 'alert' };
  /** Israel, by the relay Tzofar. cities: its table of places; l: groups or single alerts; only the last half hour counts */
  const israel = (l, cities, now = Date.now(), he = false) => { const m = new Map(); for (const a of (l || []).flatMap(q => q.alerts || [q])) { const t = a.time * 1000; if (a.isDrill || !(now - t < H / 2)) continue; for (const c of a.cities || []) { const p = cities?.[c]; if (!p || m.has(c) && m.get(c).on >= t) continue; m.set(c, { id: `il${p.id}${a.time}`, src: 'Tzofar', kind: THREAT[a.threat] || 'alert', what: '', text: '', wait: p.countdown, sev: 0, on: t, end: t + H / 2, lat: p.lat, lon: p.lng, near: 5, area: he ? c : p.en || c, url: 'https://www.tzevaadom.co.il' }); } } return [...m.values()]; };
  /** Ukraine, with the user's own key for alerts.in.ua: no outlines, only the names of the regions */
  const ukraine = j => (j.alerts || []).filter(a => !a.finished_at).map(a => ({ id: `ua${a.id}`, src: 'alerts.in.ua', kind: { air_raid: 'raid', artillery_shelling: 'shelling', urban_fights: 'fights', chemical: 'hazmat', nuclear: 'radiation' }[a.alert_type] || 'alert', what: '', text: '', sev: a.alert_level === 'yellow' ? 1 : 0, on: when(a.started_at), end: null, lat: null, lon: null, area: a.location_title_en || a.location_title, url: 'https://alerts.in.ua' }));

  // ---------- CAP, the form in which the world's authorities send their warnings ----------
  const plain = s => s.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, '\'').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
  // The text of an element, whatever stands before its name; all of them with every()
  const every = (x, n) => [...x.matchAll(new RegExp(`<(?:[\\w-]+:)?${n}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${n}>`, 'g'))].map(m => m[1]), one = (x, n) => { const v = every(x, n)[0]; return v == null ? '' : plain(v); };
  /** One message in CAP 1.1 or 1.2: what it says in the language asked for, or null when it is a test, or called off */
  function cap(x, src, lang = 'en') {
    if (one(x, 'status') !== 'Actual' || /^(Cancel|Ack|Error)$/.test(one(x, 'msgType'))) return null; const all = every(x, 'info'), i = all.find(q => one(q, 'language').toLowerCase().startsWith(lang)) || all.find(q => /^en/i.test(one(q, 'language'))) || all[0]; if (!i) return null;
    const areas = every(i, 'area'), rings = areas.flatMap(a => every(a, 'polygon')).map(s => s.trim().split(/\s+/).map(c => c.split(',').map(Number)).filter(c => c.length > 1 && c.every(Number.isFinite)).map(c => [c[1], c[0]])).filter(r => r.length > 2), round = areas.flatMap(a => every(a, 'circle')).map(s => /(-?[\d.]+),(-?[\d.]+)\s+([\d.]+)/.exec(s)).filter(Boolean)[0];
    return { id: one(x, 'identifier'), src: one(i, 'senderName') || src, kind: { Met: 'weather', Geo: 'quake', Fire: 'fire', Health: 'health', Env: 'hazmat', CBRNE: 'hazmat', Security: 'security', Rescue: 'rescue', Transport: 'road' }[one(i, 'category')] || 'official', what: one(i, 'headline') || one(i, 'event'), text: one(i, 'instruction') || one(i, 'description'), sev: sevOf(one(i, 'severity')), on: when(one(i, 'onset') || one(i, 'effective') || one(x, 'sent')), end: when(one(i, 'expires')), ...(rings[0] ? mid(rings[0]) : round ? { lat: +round[1], lon: +round[2], near: Math.max(1, +round[3]) } : { lat: null, lon: null }), rings, area: areas.map(a => one(a, 'areaDesc')).filter(Boolean).join('; '), url: one(i, 'web') };
  }
  /** A feed in RSS or Atom: {items: [{t, link}], alerts: those that already hold all there is to say, as MeteoAlarm's} */
  function feed(x, src) {
    const items = [], alerts = []; for (const e of [...every(x, 'item'), ...every(x, 'entry')]) {
      const link = /<(?:[\w-]+:)?link[^>]*href="([^"]+)"[^>]*type="application\/cap\+xml"/.exec(e)?.[1] || /<(?:[\w-]+:)?link[^>]*type="application\/cap\+xml"[^>]*href="([^"]+)"/.exec(e)?.[1] || one(e, 'link') || /<link[^>]*href="([^"]+)"/.exec(e)?.[1] || '', t = when(one(e, 'pubDate') || one(e, 'updated') || one(e, 'published')), end = when(one(e, 'expires'));
      if (end && one(e, 'event') && !every(e, 'polygon').length) { if (one(e, 'status') === 'Actual' && one(e, 'message_type') !== 'Cancel') alerts.push({ id: one(e, 'identifier') || link, src, kind: 'weather', what: one(e, 'event'), text: '', sev: sevOf(one(e, 'severity')), on: when(one(e, 'onset') || one(e, 'effective')), end, lat: null, lon: null, rings: [], area: one(e, 'areaDesc'), url: link }); continue; }
      if (link) items.push({ t, link: plain(link) });
    }
    return { items: items.sort((a, b) => (b.t || 0) - (a.t || 0)), alerts };
  }

  /** How an alert stands to a place: {here, km}. The source itself may have asked by place, and then it is here. here: you are inside its outline or its circle; km: to its middle, null when its place is not known */
  function stands(a, p) { const d = a.lat == null ? null : km(p, a), here = a.here === true || (a.rings?.length ? a.rings.some(r => inRing(r, p)) : a.near != null && d != null && d <= a.near); return { here, km: here ? 0 : d }; }
  /**
   * In the order of what matters: where you are, then near you, then the great ones anywhere. Ended ones are left out.
   * far: within how many km an ordinary one still counts. One without a place counts only when it is of the country you are in, and is told as such.
   */
  function sort(l, p, now = Date.now(), far = 400) {
    const seen = new Set(), all = []; for (const a of l) { if (seen.has(a.id) || a.end && a.end < now) continue; seen.add(a.id); all.push({ ...a, ...stands(a, p) }); }
    const near = a => a.km != null && a.km <= (a.kind === 'quake' && a.mag ? 60 * 2 ** (a.mag - 2.5) : far), by = (a, b) => a.sev - b.sev || (a.km ?? 1e5) - (b.km ?? 1e5);
    return { here: all.filter(a => a.here).sort(by), near: all.filter(a => !a.here && near(a)).sort((a, b) => a.km - b.km), land: all.filter(a => a.km == null && !a.here).sort(by), world: all.filter(a => !a.here && a.km != null && !near(a) && a.sev <= 1).sort(by) };
  }
  return { gdacs, quakes, eonet, canada, nina, israel, ukraine, cap, feed, stands, sort, km, THREAT };
});
