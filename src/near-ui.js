/*
 * The card "What is coming" over the map, and its sheet. It tells only what has a place: buses with a live feed, phones of your group, and what the map knows to stand on the road.
 * The arithmetic is in near-core.js. Screen test: tools/ui-tests/near.py.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMComing on the page
  if (typeof module === 'object' && module.exports) module.exports = { make }; else root.PMComing = { make };
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { t, esc, ST, fmtDist } = E, S = { on: E.load('pm-coming', true) !== false, l: [], w: [], box: null, at: 0, busy: false, err: false, told: new Map() }, GROUP = new Map();
  const NAME = { light: () => t('Traffic light', 'רמזור'), bump: () => t('Speed bump', 'פס האטה'), narrow: () => t('Road narrows', 'היצרות בדרך'), stop: () => t('Stop sign', 'תמרור עצור'), yield: () => t('Give way', 'זכות קדימה'), cross: () => t('Crossing', 'מעבר חצייה'), rail: () => t('Railway crossing', 'מפגש מסילה'), camera: () => t('Speed camera', 'מצלמת מהירות'), round: () => t('Small traffic circle', 'כיכר קטנה'), block: () => t('Blocked for cars', 'חסום לרכב') };
  const SIDE = { ahead: () => t('ahead', 'מלפנים'), left: () => t('from the left', 'משמאל'), right: () => t('from the right', 'מימין'), behind: () => t('from behind', 'מאחור') };
  const holds = (b, p, m) => b && p.lat > b[0] + m / 111195 && p.lat < b[2] - m / 111195 && p.lon > b[1] + m / 111195 / Math.cos(p.lat * Math.PI / 180) && p.lon < b[3] - m / 111195 / Math.cos(p.lat * Math.PI / 180);
  // What stands on the roads about here: a box rounded outward to 0.02 degree, kept on the phone for thirty days, so that it is there with no signal and the exact place is never told
  async function roads(p) {
    if (S.busy || holds(S.box, p, 300) || Date.now() - S.at < (S.err ? 60000 : 5000)) return; S.busy = true; S.at = Date.now();
    const r = .02, b = [Math.floor((p.lat - .004) / r) * r, Math.floor((p.lon - .005) / r) * r, Math.ceil((p.lat + .004) / r) * r, Math.ceil((p.lon + .005) / r) * r].map(v => +v.toFixed(2));
    try { let kept = await E.store.get('nearmap').catch(() => null) || [], hit = kept.find(q => holds(q.b, p, 0) && (Date.now() - q.at < 30 * 864e5 || !navigator.onLine)); if (!hit) { const got = await E.things(PMNear.query(b)); hit = { b, at: Date.now(), l: PMNear.read(got), w: PMNear.blocked(got) }; kept = [hit, ...kept.filter(q => q.b.join() !== b.join())].slice(0, 12); await E.store.set('nearmap', kept).catch(() => {}); } S.l = hit.l; S.w = hit.w; S.box = hit.b; S.err = false; } catch (e) { S.err = true; } S.busy = false; E.touch();
  }
  // What is told of the roads: TomTom's incidents in all the countries that it covers, by the user's own key; in the United States also the road departments' works, message signs and sensors in the pavement.
  // Asked for while one drives or looks at the sheet, every five minutes, for a box round a place rounded to 0.1 degree
  const R = { q: null, at: 0, busy: false, p: null };
  async function news(p, want) {
    if (R.busy || !want || globalThis.navigator?.onLine === false || !(R.q?.key && E.key()) && Date.now() - R.at < (R.q && !R.q.miss.length ? 300000 : 60000) && R.p && PMRoute.dist(R.p, p) < 8000) return; const st = PMRoads.states([p]), q = { work: [], sign: [], pave: [], miss: [], by: [] }; R.at = Date.now(); R.p = { lat: p.lat, lon: p.lon }; R.busy = true; const came = () => { if (!R.q || R.q === q) { R.q = q; E.touch(); } }; // the first time each source is shown when it comes, and a slow one holds up no other
    await Promise.all([st.length ? E.news(st, [R.p]).then(r => { for (const k of ['work', 'sign', 'pave', 'miss', 'by']) q[k].push(...r[k]); came(); }, () => { q.miss.push('work'); }) : null, E.incidents(R.p).then(l => { if (l) { q.work.push(...l); q.by.push('TomTom'); } else q.key = true; came(); }, () => { q.miss.push('work'); })]);
    R.q = q; R.busy = false; E.touch(); if (ST.mapDrawer === 'coming') E.render();
  }
  // All works and closures that are known: those that are told, and the roads that the map has as being built
  const all = () => [...(R.q?.work || []), ...S.w];
  const LANES = { shut: () => t('Road closed', 'דרך סגורה'), some: () => t('Lanes closed', 'נתיבים סגורים'), alt: () => t('One lane, taking turns', 'נתיב אחד, לסירוגין'), crash: () => t('Crash', 'תאונה'), flood: () => t('Flooded road', 'דרך מוצפת'), ice: () => t('Ice on the road', 'קרח בדרך'), danger: () => t('Danger on the road', 'סכנה בדרך'), works: () => t('Road works', 'עבודות בדרך'), stuck: () => t('Broken-down vehicle', 'רכב תקוע') };
  // Those on the way: along the route, or straight ahead for a mile when there is none
  function posted(me, go) {
    if (me.v < 3) return []; const N = R.q || { work: [], sign: [], pave: [] }; let l = go; if (!l) { if (!Number.isFinite(me.dir)) return []; const d = me.dir * Math.PI / 180; l = [me, { lat: me.lat + 1600 * Math.cos(d) / 111195, lon: me.lon + 1600 * Math.sin(d) / 111195 / Math.cos(me.lat * Math.PI / 180) }]; }
    return PMRoads.along(l, { work: N.work, sign: N.sign, pave: go ? N.pave.filter(q => q.k === 'ice' || q.k === 'freeze') : [] }).filter(q => q.m < Math.max(1600, me.v * 60)).slice(0, 2).map(q => ({ key: `w${q.ty}${q.id || q.name}`, m: q.m, sec: q.m / me.v, side: 0, rail: q.ty !== 'sign', what: q.ty === 'work' ? `${LANES[q.k]()}` : q.ty === 'sign' ? `“<bdi>${esc(q.text.slice(0, 90))}</bdi>”` : t('Ice by the road’s own sensor', 'קרח, לפי חיישן בכביש') }));
  }
  // The closed roads near, the nearest first
  const closed = (p, far = 15000) => all().filter(q => ['shut', 'crash', 'flood'].includes(q.k)).map(q => ({ ...q, m: Math.min(...q.pts.map(x => PMRoute.dist(p, x))) })).filter(q => q.m < far).sort((a, b) => a.m - b.m);
  // On the map: a closed road is a red line with white strokes, wherever it is known
  function draw(g, toPx, w, h) {
    if (!S.on || ST.zoom < 9) return; g.save(); g.lineCap = 'butt'; for (const q of all()) { if (q.k !== 'shut') continue; const l = q.pts.map(p => toPx(p.lat, p.lon)); if (!l.some(([x, y]) => x > -40 && y > -40 && x < w + 40 && y < h + 40)) continue;
      if (q.line && l.length > 1) for (const [c, lw, d] of [['#ffffff', 7, []], ['#b3261e', 5, []], ['#ffffff', 5, [4, 8]]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(d); g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      const [x, y] = l[l.length >> 1]; g.setLineDash([]); g.fillStyle = '#b3261e'; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ffffff'; g.fillRect(x - 5, y - 1.5, 10, 3); } g.restore();
  }
  function closedHtml(p) {
    const q = R.q || { miss: [], by: [] }, l = closed(p), wait = R.busy ? `<p class="small dim">${t('Asking about the roads here…', 'שואל על הדרכים כאן…')}</p>` : '';
    return `${wait}${l.length ? l.slice(0, 8).map((x, i) => `<div class="tv-place"><span><b>${LANES[x.k]()}${x.road ? `: <bdi>${esc(x.road)}</bdi>` : ''}</b><small><bdi>${fmtDist(x.m)}</bdi>${x.to ? `, ${t('until', 'עד')} <bdi>${E.day(x.to)}</bdi>` : ''}${x.map ? `, ${t('being built, by the map; no date', 'בבנייה, לפי המפה; בלי תאריך')}` : ''}${x.text ? `<br><bdi>${esc(x.text.slice(0, 140))}</bdi>` : ''}</small></span><button type="button" data-nr-show="${i}">${t('Show', 'הצג')}</button><button type="button" data-nr-off="${i}">${t('Keep my route off it', 'להרחיק ממנה את הדרך שלי')}</button></div>`).join('') : wait ? '' : `<p>${t('No closed road is known within 15 km.', 'לא ידוע על דרך סגורה עד 15 ק״מ.')}</p>`}${q.key ? `<p><b class="tv-late">${t('Live closures, crashes and floods, in all countries that TomTom covers, need your free TomTom key.', 'סגירות, תאונות והצפות בזמן אמת, בכל הארצות שב־TomTom, דורשות מפתח TomTom חינמי שלך.')}</b></p><div class="tv-acts"><button type="button" data-nr-key="1">${t('Enter the key', 'הזנת המפתח')}</button></div>` : ''}${q.miss.includes('work') ? `<p><b class="tv-late">${t('Not every source answered.', 'לא כל המקורות ענו.')}</b></p>` : ''}<p class="small dim">${[...new Set([...q.by, 'OpenStreetMap'])].map(esc).join(', ')}. ${t('A road that no one reported is not here.', 'דרך שאיש לא דיווח עליה אינה כאן.')}</p>`;
  }
  // The phones of the group with the way and speed of each, by its last two places
  function group(now) { const out = []; for (const q of E.group()) { let h = GROUP.get(q.id); if (!h) GROUP.set(q.id, h = []); if (!h.length || q.t > h[h.length - 1].t) h.push({ lat: q.lat, lon: q.lon, t: q.t }); while (h.length > 2 && h[h.length - 1].t - h[1].t >= 4000) h.shift(); const a = h[0], z = h[h.length - 1], s = (z.t - a.t) / 1000; if (s < 3 || s > 60) continue; out.push({ id: q.id, lat: z.lat, lon: z.lon, t: z.t, v: PMRoute.dist(a, z) / s, dir: PMRoute.bearing(a, z), what: esc(q.name) }); } return out; }
  // Drones heard by Bluetooth in the last twenty seconds
  const SKY = new Map(), hear = l => { for (const q of l || []) { const d = q.rid && PMNear.drone(q.rid); if (d?.air) SKY.set(q.id, { ...d, id: q.id, t: Date.now() }); } }, drones = p => [...SKY.values()].filter(q => Date.now() - q.t < 20000).map(q => ({ ...q, m: PMRoute.dist(p, q), az: PMRoute.bearing(p, q) })).sort((x, y) => x.m - y.m);
  const droneLine = (q, face) => `<div class="nr">${ARROW(face == null ? q.az : q.az - face)}<span><b>${t('Drone', 'רחפן')}</b>${q.high != null ? ` <bdi>${E.height(q.high)}</bdi> ${q.over === 'ground' ? t('over the ground', 'מעל הקרקע') : t('over its start', 'מעל נקודת ההמראה')}` : ''}${q.v != null && q.v > .5 ? `, <bdi>${E.speed(q.v)}</bdi>` : ''}</span><span class="nr-m"><b><bdi>${fmtDist(q.m)}</bdi></b></span></div>`;
  // All of it for this moment, the soonest first
  function now() {
    const f = ST.fix; if (!S.on || !f || f.suspect || Date.now() - f.t > 5000 || !(f.acc <= 40)) return []; const v = f.speed || 0, me = { lat: f.lat, lon: f.lon, v, dir: v > .8 && Number.isFinite(f.bearing) ? f.bearing : E.heading() }; roads(me); news(me, v > 3 || ST.mapDrawer === 'coming');
    const go = E.route(), on = go && PMNear.ahead(S.l, me, go), road = (on || PMNear.ahead(S.l, v > .8 ? me : { ...me, v: 0 })).filter(q => v > 3 || q.k === 'rail' || q.k === 'light').slice(0, 2).map(q => ({ key: `r${q.id}`, what: NAME[q.k](), m: q.m, sec: q.sec, side: 0, rail: q.k === 'rail' }));
    const come = PMNear.movers(me, [...E.buses().map(q => ({ ...q, what: t('Bus', 'אוטובוס') })), ...group(Date.now())], Date.now()).slice(0, 2).map(q => ({ key: `m${q.id}`, what: q.what, m: q.m, sec: q.sec, side: q.side, from: PMNear.sideOf(q.side), v: q.v, age: q.age, comes: true }));
    return [...come, ...posted(me, go), ...road].sort((a, b) => a.sec - b.sec).slice(0, 3);
  }
  const ARROW = a => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path transform="rotate(${Math.round(a)} 12 12)" d="M12 3 18.500 20 12 16.500 5.500 20z" fill="currentColor"/></svg>`;
  // One line: where, what, how far, how soon; for what moves also from which side and how fast
  const line = q => `<div class="nr${q.comes || q.rail ? ' nr-hot' : ''}">${ARROW(q.side ?? 0)}<span><b>${q.what}</b>${q.comes ? ` ${q.from ? SIDE[q.from]() : ''}, <bdi>${E.speed(q.v)}</bdi>` : ''}</span><span class="nr-m"><b><bdi>${Math.max(1, Math.round(q.sec))} ${t('s', 'שנ׳')}</bdi></b><bdi>${fmtDist(q.m)}</bdi></span></div>`;
  // Two lines at most over the map: what moves or closes the road comes before a light or a bump.
  // The card over the map; empty when there is nothing to tell, and under a sheet
  function card() { if (ST.mapDrawer || ST.pick || ST.bare) return ''; const l = now().sort((a, b) => !!(b.comes || b.rail) - !!(a.comes || a.rail) || a.sec - b.sec).slice(0, 2).sort((a, b) => a.sec - b.sec); for (const q of l) if ((q.comes || q.rail) && q.sec < 12 && !(Date.now() - S.told.get(q.key) < 60000)) { S.told.set(q.key, Date.now()); try { navigator.vibrate?.(60); } catch (e) { /* no motor */ } } const f = ST.fix, d = S.on && f && Date.now() - f.t < 5000 ? drones(f).filter(q => q.m < 500)[0] : null; return l.map(line).join('') + (d ? droneLine(d, f.speed > .8 && Number.isFinite(f.bearing) ? f.bearing : E.heading()) : ''); }
  // The sheet: the switch, what is told now, and what is not
  function html() {
    news(E.spot(), true); const l = now(), n = E.buses().length, g = [...E.group()].length, f = ST.fix && Date.now() - ST.fix.t < 5000;
    return `<button type="button" class="tv-sw" data-nr-on="1" aria-pressed="${S.on}"><span>${t('Show it over the map', 'הצג מעל המפה')}</span><i></i></button>
      ${!S.on ? '' : !f ? `<p><b class="tv-late">${t('This needs a live GPS position.', 'נדרש מיקום GPS חי.')}</b></p>` : l.length ? l.map(line).join('') : `<p>${t('Nothing that can be told is near.', 'אין בקרבת מקום דבר שניתן לומר.')}</p>`}
      <h4>${t('Blocked roads', 'דרכים חסומות')}</h4>${closedHtml(E.spot())}
      <h4>${t('What is known now', 'מה ידוע כעת')}</h4>
      <p class="tv-planline">${t('On the roads about you, by the map', 'בדרכים סביבך, לפי המפה')}: <b><bdi>${S.l.length}</bdi></b>${S.err ? ` <b class="tv-late">${t('The map did not answer.', 'המפה לא ענתה.')}</b>` : ''}<br>${t('Buses that tell their place', 'אוטובוסים שמוסרים את מקומם')}: <b><bdi>${n}</bdi></b>${n ? '' : ` ${t('(turn on Traffic in Layers, where a city has a feed)', '(הפעל את התנועה בשכבות, בעיר שיש בה מקור)')}`}<br>${t('Phones of your group', 'טלפונים בקבוצה שלך')}: <b><bdi>${g}</bdi></b><br>${t('Drones that tell their place', 'רחפנים שמוסרים את מקומם')}: <b><bdi>${SKY.size && ST.fix ? drones(ST.fix).length : 0}</bdi></b>${E.listening() ? '' : ` ${t('(needs Radio signals)', '(דורש אותות רדיו)')}`}</p>${E.listening() ? '' : `<div class="tv-acts"><button type="button" data-ps-open="sig">${t('Radio signals', 'אותות רדיו')}</button></div>`}${ST.fix ? drones(ST.fix).slice(0, 5).map(q => droneLine(q, E.heading())).join('') : ''}
      <p><b class="tv-late">${t('A car or a person round a corner is not seen. No phone sensor can tell that reliably, so an empty card does not mean an empty road.', 'מכונית או אדם מעבר לפינה אינם נראים. אין בטלפון חיישן שמסוגל לומר זאת באופן אמין, ולכן כרטיס ריק אינו אומר שהדרך ריקה.')}</b></p>
      <p class="small dim">${t('Whether a light is red is not published for phones. Buses tell their place some seconds late, and are moved on by their speed. Lights, bumps and signs: OpenStreetMap contributors; many are missing.', 'אין פרסום לטלפונים האם רמזור אדום. אוטובוסים מוסרים את מקומם באיחור של שניות, והוא מקודם לפי מהירותם. רמזורים, פסי האטה ותמרורים: תורמי OpenStreetMap; רבים חסרים.')}</p>`;
  }
  function bind(el) { const b = el.querySelector('[data-nr-on]'); if (b) b.onclick = () => { S.on = !S.on; E.save('pm-coming', S.on); E.render(); }; const l = closed(E.spot()), key = el.querySelector('[data-nr-key]'); if (key) key.onclick = E.keyPage; el.querySelectorAll('[data-nr-show]').forEach(x => { x.onclick = () => { const q = l[x.dataset.nrShow]; if (q) E.fit(q.pts); }; }); el.querySelectorAll('[data-nr-off]').forEach(x => { x.onclick = () => { const q = l[x.dataset.nrOff]; if (q) E.keepOff(q.road || t('A road', 'דרך'), q.pts); }; }); }
  return { SHEETS: { coming: [() => t('What is coming', 'מה מתקרב'), html] }, card, bind, draw, hear, state: S };
});
