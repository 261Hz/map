/*
 * Four sheets and what they draw: alerts of every kind, animals seen near, how far one can see, and the way back by counting. The reading and the arithmetic are in alerts-core.js and retrace-core.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMWatch on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMWatch = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // E is what the map hands over: its state, its words, its drawing
  function make(E) {
    // Small helpers: a button, a row of buttons, a line in the color of a warning, and drawing the sheet again
    const { t, esc, ST, fmtDist } = E, btn = (a, s, pri) => `<button type="button" ${pri ? 'class="pri" ' : ''}${a}>${s}</button>`, acts = (...b) => `<div class="tv-acts">${b.join('')}</div>`, late = s => `<p><b class="tv-late">${s}</b></p>`, again = k => { if (!k || ST.mapDrawer === k) E.render(); };
    // How long ago, in words
    const ago = at => { const m = Math.max(0, Math.round((Date.now() - at) / 6e4)); return m < 1 ? t('now', 'עכשיו') : m < 90 ? t(`${m} min ago`, `לפני ${m} דק׳`) : m < 2880 ? t(`${Math.round(m / 60)} h ago`, `לפני ${Math.round(m / 60)} שע׳`) : t(`${Math.round(m / 1440)} days ago`, `לפני ${Math.round(m / 1440)} ימים`); };

    // ---------- alerts ----------
    const L = { l: [], by: [], at: 0, busy: false, id: '', s: null };
    // The kinds of alerts in words
    const KIND = { quake: () => t('Earthquake', 'רעידת אדמה'), tsunami: () => t('Tsunami', 'צונאמי'), cyclone: () => t('Tropical cyclone', 'ציקלון'), flood: () => t('Flood', 'הצפה'), volcano: () => t('Volcano', 'הר געש'), fire: () => t('Wildfire', 'שריפה'), drought: () => t('Drought', 'בצורת'), storm: () => t('Storm', 'סופה'), slide: () => t('Landslide', 'מפולת'), ice: () => t('Ice', 'קרח'), dust: () => t('Dust', 'אבק'), snow: () => t('Snow', 'שלג'), heat: () => t('Heat or cold', 'חום או קור'), weather: () => t('Weather', 'מזג אוויר'), official: () => t('Official warning', 'אזהרה רשמית'), made: () => t('Man-made', 'מעשה אדם'), water: () => t('Water', 'מים'), health: () => t('Health', 'בריאות'), security: () => t('Security', 'ביטחון'), rescue: () => t('Rescue', 'הצלה'), road: () => t('Transport', 'תחבורה'), hazmat: () => t('Hazardous materials', 'חומרים מסוכנים'), radiation: () => t('Radiation', 'קרינה'), rockets: () => t('Rocket and missile fire', 'ירי רקטות וטילים'), missile: () => t('Unconventional missile', 'טיל לא קונבנציונלי'), aircraft: () => t('Hostile aircraft', 'חדירת כלי טיס עוין'), infiltration: () => t('Infiltration', 'חדירת מחבלים'), raid: () => t('Air raid', 'אזעקה אווירית'), shelling: () => t('Shelling', 'הפגזה'), fights: () => t('Fighting', 'קרבות'), alert: () => t('Alert', 'התרעה'), other: () => t('Other', 'אחר') };
    // A color for each grade, the name of an alert, and the kinds that come from war
    const COL = ['#ff3b30', '#ff8c1a', '#ffd60a', '#9fb4c7'], name = a => a.what || (KIND[a.kind] || KIND.other)(), war = /^(rockets|missile|aircraft|infiltration|raid)$/;
    // Asks all sources that count for a place. Where sirens are used it asks often, elsewhere every three minutes
    function soon() {
      if (!E.host().alerts || L.busy || document.hidden) return; const p = E.spot(), c = E.land(p), id = `${c || ''}${p.lat.toFixed(0)},${p.lon.toFixed(0)}`, each = c === 'IL' ? 15000 : 180000; if (L.id === id && Date.now() - L.at < each) return; L.busy = true;
      E.host().alerts(p, c).then(r => { L.l = r.l; L.by = r.by; sorted(); const top = L.s.here[0]; if (top && top.sev <= 1 && !L.told?.has(top.id)) { (L.told ||= new Set()).add(top.id); if (E.host().view !== 'map') E.say(`${name(top)}${top.area ? `: ${top.area}` : ''}`); if (war.test(top.kind)) globalThis.navigator?.vibrate?.([400, 200, 400, 200, 800]); } }, () => { L.by = []; }).then(() => { L.busy = false; L.at = Date.now(); L.id = id; E.draw(); E.chips(); again('alerts'); });
    }
    // Puts the alerts in order for the place where one is now
    const sorted = () => { L.s = PMAlerts.sort(L.l, E.spot()); };
    // The one that stands over the map: only when you are inside it
    function chip() { if (!ST.ov.alerts) return ''; soon(); if (!L.l.length) return ''; sorted(); const h = L.s.here.filter(a => a.sev <= 2); return h.length ? `<button type="button" class="tv-chip ${h[0].sev <= 1 ? 'bad' : 'warn'}" id="wt-chip"><bdi>${esc(name(h[0]))}</bdi>${h[0].wait != null && Date.now() - h[0].on < 12e5 ? ` · ${t(`shelter in ${h[0].wait} s`, `מרחב מוגן תוך ${h[0].wait} שנ׳`)}` : ''}${h.length > 1 ? ` +${h.length - 1}` : ''}</button>` : ''; }
    // One alert as a line of the list
    const row = a => `<div class="tv-help wt-a"><span><b><i style="background:${COL[a.sev]}"></i><bdi>${esc(name(a))}</bdi></b><small>${[a.what ? (KIND[a.kind] || KIND.other)() : '', a.area && a.area !== a.what ? `<bdi>${esc(a.area.slice(0, 90))}</bdi>` : '', a.on ? (a.on > Date.now() ? `${t('from', 'החל מ־')} ${E.time(a.on)}` : ago(a.on)) : '', a.km ? `<bdi>${fmtDist(a.km * 1000)}</bdi>` : ''].filter(Boolean).join(', ')}</small>${a.text && a.sev <= 1 && (a.here || a.km == null) ? `<small>${esc(a.text.slice(0, 400))}</small>` : ''}<small><bdi>${esc(a.src)}</bdi></small></span>${a.lat != null ? btn(`data-wt-go="${esc(a.id)}"`, t('Show', 'הצג')) : ''}</div>`;
    // What the layer says under its name
    const state = () => { soon(); return !L.by.length ? (L.busy ? t('Asking…', 'שואל…') : t('No source answered', 'אף מקור לא ענה')) : t(`${L.by.filter(q => q.ok).length} of ${L.by.length} sources answered`, `${L.by.filter(q => q.ok).length} מתוך ${L.by.length} מקורות ענו`); };
    // The sheet
    function alertsHtml() {
      soon(); sorted(); const s = L.s, part = (h, l, n) => (l.length ? `<h4>${h} <small>${l.length}</small></h4>${l.slice(0, n).map(row).join('')}` : ''), ua = E.land(E.spot()) === 'UA';
      return `<p>${s.here.length ? t('You are inside the area of these:', 'אתה בתוך האזור של אלה:') : L.by.some(q => q.ok) ? t('None of the sources that answered has an alert for the place where you are.', 'אף מקור שענה אינו מדווח על התרעה במקום שבו אתה נמצא.') : t('Nothing was checked yet.', 'עדיין לא נבדק דבר.')}</p>${s.here.map(row).join('')}
        ${part(t('Near you', 'בסביבתך'), s.near, 40)}${part(t('In this country, place not given', 'במדינה זו, ללא מיקום'), s.land, 40)}${part(t('Great ones elsewhere', 'אירועים גדולים במקומות אחרים'), s.world, 20)}
        <h4>${t('Sources', 'מקורות')}</h4>${L.by.map(q => `<div class="gd-row"><span><bdi>${esc(q.name)}</bdi></span><b${q.ok ? '' : ' class="tv-late"'}>${q.ok ? q.n : t('no answer', 'אין מענה')}</b></div>`).join('') || `<p>${t('Asking…', 'שואל…')}</p>`}${acts(btn('data-wt-again="1"', t('Ask again', 'שאל שוב')))}
        ${ua ? `<label class="tv-fld"><span>${t('Your own key for alerts.in.ua (free, by their form)', 'מפתח אישי ל־alerts.in.ua (חינם, דרך הטופס שלהם)')}</span><input id="wt-ua" type="password" dir="ltr" autocomplete="off" value="${esc(E.load('pm-ua-key', ''))}"></label>` : ''}
        <p class="small dim">${t('Asked only while the app is open. It is not a siren: keep your phone’s own emergency alerts on. A bomb threat or a police action is shown only when an authority sends it out through these sources.', 'נבדק רק כשהיישום פתוח. אין זו צופרה: השאר את התרעות החירום של הטלפון פעילות. איום בפצצה או פעולה של המשטרה מוצגים רק כשרשות שולחת אותם דרך המקורות האלה.')}</p>`;
    }
    // On the map: outlines of those near, and a mark for each place
    function drawAlerts(g, toPx, w, h) {
      if (!ST.ov.alerts) return; soon(); if (!L.l.length) return; if (!L.s) sorted(); g.save(); g.lineJoin = 'round'; const in_ = ([x, y]) => x > -30 && y > -30 && x < w + 30 && y < h + 30;
      for (const a of [...L.s.world, ...L.s.near, ...L.s.here].reverse()) {
        const c = COL[a.sev]; for (const r of a.rings || []) { const q = r.map(p => toPx(p[1], p[0])); if (!q.some(p => p[0] > -2 * w && p[0] < 3 * w && p[1] > -2 * h && p[1] < 3 * h)) continue; g.beginPath(); q.forEach((p, i) => { if (i) g.lineTo(...p); else g.moveTo(...p); }); g.closePath(); g.globalAlpha = .1; g.fillStyle = c; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#0e0e0d'; g.lineWidth = 4; g.stroke(); g.strokeStyle = c; g.lineWidth = 2; g.stroke(); }
        if (a.lat == null) continue; const p = toPx(a.lat, a.lon); if (!in_(p) || a.rings?.length && ST.zoom > 9) continue; const k = a.sev <= 1 ? 10 : 7; g.beginPath(); g.moveTo(p[0], p[1] - k); g.lineTo(p[0] + k, p[1] + k * .8); g.lineTo(p[0] - k, p[1] + k * .8); g.closePath(); g.strokeStyle = '#0e0e0d'; g.lineWidth = 4; g.stroke(); g.fillStyle = c; g.fill(); if (a.sev <= 1 || ST.zoom >= 8) E.pill(g, `\u2068${name(a).slice(0, 28)}\u2069`, p[0], p[1] - k - 10, w, h);
      }
      g.restore();
    }

    // ---------- animals ----------
    const N = { l: null, n: 0, b: null, busy: false, err: '', at: 0, g: E.load('pm-wild-group', 'Mammalia'), name: '', days: 30, show: '' };
    // The groups that iNaturalist knows, in words
    const GROUP = { Mammalia: () => t('Mammals', 'יונקים'), Reptilia: () => t('Reptiles', 'זוחלים'), Aves: () => t('Birds', 'ציפורים'), Amphibia: () => t('Amphibians', 'דו־חיים'), Insecta: () => t('Insects', 'חרקים'), Arachnida: () => t('Spiders, ticks', 'עכבישים, קרציות'), Actinopterygii: () => t('Fish', 'דגים'), Plantae: () => t('Plants', 'צמחים'), Fungi: () => t('Fungi', 'פטריות') };
    // Asks for what people saw within 15 km of the middle of the map
    function wildSoon(force) {
      if (ST.quiet || !E.host().animals || N.busy) return; const c = E.center(), key = `${N.g}|${N.name}|${N.days}`; if (!force && N.key === key && N.b && PMAlerts.km(N.b, c) < 8 && Date.now() - N.at < 9e5 || N.err && !force && Date.now() - N.at < 6e4) return; N.busy = true; N.err = '';
      E.host().animals(c, { group: N.name ? '' : N.g, name: N.name, days: N.days }).then(r => { N.l = r.l; N.n = r.n; N.b = c; N.key = key; }, e => { N.err = String(e.message || e); }).then(() => { N.busy = false; N.at = Date.now(); E.draw(); again('animals'); });
    }
    // What the layer says under its name
    const wildState = () => (N.err ? `<b class="tv-late">${t('No answer', 'אין מענה')}</b>` : N.l ? t(`${N.l.length} sightings near the middle of the map`, `${N.l.length} תצפיות ליד מרכז המפה`) : t('Asking…', 'שואל…'));
    // The sheet: which kind, and what was seen, by species
    function animalsHtml() {
      wildSoon(); const m = new Map(); for (const q of N.l || []) { const e = m.get(q.name) || { ...q, n: 0 }; e.n++; if (q.t > e.t) Object.assign(e, q); m.set(q.name, e); } const me = E.spot();
      return `<div class="tv-flds"><label class="tv-fld"><span>${t('Kind', 'סוג')}</span><select id="wt-group">${Object.entries(GROUP).map(([k, n]) => `<option value="${k}"${k === N.g ? ' selected' : ''}>${n()}</option>`).join('')}</select></label><label class="tv-fld"><span>${t('Within', 'בתוך')}</span><select id="wt-days">${[7, 30, 90, 365].map(d => `<option value="${d}"${d === N.days ? ' selected' : ''}>${d} ${t('days', 'ימים')}</option>`).join('')}</select></label></div>
        <label class="tv-fld"><span>${t('Or one kind by name (bear, viper, tick)', 'או מין אחד לפי שם (bear, viper, tick)')}</span><input id="wt-name" type="text" value="${esc(N.name)}"></label>${N.err ? late(`${t('No answer', 'אין מענה')}: <bdi>${esc(N.err)}</bdi>`) : ''}
        <label class="tv-sw"><span>${t('Show on the map', 'הצג במפה')}</span><input type="checkbox" role="switch" id="wt-wild" ${ST.ov.animals ? 'checked' : ''}><i aria-hidden="true"></i></label>
        <p>${N.busy ? t('Asking…', 'שואל…') : N.l ? t(`${N.n} sightings within 15 km of the middle of the map${N.n > N.l.length ? `, the newest ${N.l.length} here` : ''}.`, `${N.n} תצפיות בתוך 15 ק״מ ממרכז המפה${N.n > N.l.length ? `, ${N.l.length} החדשות כאן` : ''}.`) : ''}</p>
        ${[...m.values()].sort((a, b) => b.t - a.t).slice(0, 60).map(q => `<div class="tv-help"><span><b><bdi>${esc(q.name)}</bdi></b><small>${q.latin && q.latin !== q.name ? `<i><bdi>${esc(q.latin)}</bdi></i>, ` : ''}${q.n > 1 ? `${q.n}×, ` : ''}${ago(q.t)}, ${q.blur ? t('place blurred on purpose', 'המיקום מטושטש בכוונה') : `<bdi>${fmtDist(PMAlerts.km(me, q) * 1000)}</bdi>`}</small></span>${btn(`data-wt-wild="${q.id}"`, t('Show', 'הצג'))}</div>`).join('')}
        <p class="small dim">${t('From iNaturalist, by people who looked. Where nobody looked there is nothing, and an animal moves. For species at risk iNaturalist moves the place by up to some 20 km; those marks are hollow.', 'מתוך iNaturalist, של אנשים שהסתכלו. במקום שאיש לא הסתכל אין דבר, ובעלי חיים זזים. במינים בסיכון iNaturalist מזיז את המקום עד כ־20 ק״מ; סימנים אלה חלולים.')}</p>`;
    }
    // A green mark for each
    function drawAnimals(g, toPx, w, h) { if (!ST.ov.animals) return; wildSoon(); g.save(); for (const q of N.l || []) { const [x, y] = toPx(q.lat, q.lon); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.lineWidth = 4.5; g.strokeStyle = '#0e0e0d'; g.stroke(); if (q.blur) { g.lineWidth = 2; g.strokeStyle = '#8fd694'; g.stroke(); } else { g.fillStyle = '#8fd694'; g.fill(); } if (ST.zoom >= 14 || q.id === N.show) E.pill(g, `\u2068${q.name}\u2069`, x, y - 15, w, h); } g.restore(); }

    // ---------- how far one can see ----------
    const V = { l: null, h: [], at: 0, p: null, busy: false, err: '' };
    // The causes in words, and a color for each grade
    const WHY = { ash: () => t('volcanic ash', 'אפר געשי'), sandstorm: () => t('sandstorm', 'סופת חול'), duststorm: () => t('dust storm', 'סופת אבק'), sand: () => t('sand', 'חול'), dust: () => t('dust', 'אבק'), smoke: () => t('smoke', 'עשן'), fog: () => t('fog', 'ערפל'), snow: () => t('snow', 'שלג'), hail: () => t('hail', 'ברד'), rain: () => t('rain', 'גשם'), drizzle: () => t('drizzle', 'טפטוף'), mist: () => t('mist', 'ערפיח'), haze: () => t('haze', 'אובך'), whirl: () => t('dust whirls', 'סופות אבק קטנות'), squall: () => t('squall', 'משב סופה'), funnel: () => t('funnel cloud', 'ענן משפך') }, VCOL = ['#ff3b30', '#ff8c1a', '#ffd60a', '#8fd694'];
    // Asks once in ten minutes, or when one has gone some 30 km
    function sightSoon() { if (!E.host().sight || V.busy || document.hidden) return; const p = E.spot(); if (V.p && PMAlerts.km(V.p, p) < 30 && Date.now() - V.at < (V.err ? 6e4 : 6e5)) return; V.busy = true; E.host().sight(p).then(r => { V.l = r.l; V.h = r.h; V.err = ''; }, e => { V.err = String(e.message || e); V.l = null; V.h = []; }).then(() => { V.busy = false; V.at = Date.now(); V.p = { lat: p.lat, lon: p.lon }; E.draw(); E.chips(); again('sight'); }); }
    // The airports that reported, the nearest first
    const fields = () => { const p = E.spot(); return (V.l || []).map(q => ({ ...q, km: PMAlerts.km(p, q) })).sort((a, b) => a.km - b.km); }, whyOf = q => q.why.map(k => WHY[k]()).join(', '), farOf = q => `${q.more ? t('at least', 'לפחות') + ' ' : ''}<bdi>${fmtDist(q.m)}</bdi>`;
    // Over the map only when it is bad, and measured not far from here
    function sightChip() { if (!ST.ov.sight) return ''; sightSoon(); const q = fields().find(x => x.km < 60); return q && !q.more && q.m < 1600 ? `<span class="tv-chip warn">${t('Sight', 'ראות')} ${farOf(q)}${q.why.length ? `: ${esc(whyOf(q))}` : ''}</span>` : ''; }
    // What the layer says under its name
    const sightState = () => { sightSoon(); const q = fields()[0]; return V.err ? `<b class="tv-late">${t('No answer', 'אין מענה')}</b>` : q ? `${farOf(q)}${q.why.length ? `, ${esc(whyOf(q))}` : ''}` : V.busy ? t('Asking…', 'שואל…') : t('No airport near reports', 'אין דיווח משדה תעופה קרוב'); };
    // The sheet: what airports measured, and the day ahead by the models
    function sightHtml() {
      sightSoon(); const l = fields().slice(0, 12), low = V.h.filter(q => q.m != null).sort((a, b) => a.m - b.m)[0], top = V.h.filter(q => q.dust != null).sort((a, b) => b.dust - a.dust)[0], pm = V.h.filter(q => q.pm != null).sort((a, b) => b.pm - a.pm)[0];
      return `${V.err ? late(t('No answer', 'אין מענה')) : ''}<h4>${t('Measured at airports', 'נמדד בשדות תעופה')}</h4>${l.map(q => `<div class="tv-help wt-a"><span><b><i style="background:${VCOL[PMSight.grade(q.m)]}"></i>${farOf(q)}${q.why.length ? `, ${esc(whyOf(q))}` : ''}</b><small><bdi>${esc(q.name)}</bdi>, <bdi>${fmtDist(q.km * 1000)}</bdi>, ${ago(q.t)}</small></span>${btn(`data-wt-field="${esc(q.id)}"`, t('Show', 'הצג'))}</div>`).join('') || `<p>${V.busy ? t('Asking…', 'שואל…') : t('No airport near reports.', 'אין דיווח משדה תעופה קרוב.')}</p>`}
        ${V.h.length ? `<h4>${t('Next 24 hours here, by models', 'ב־24 השעות הבאות כאן, לפי מודלים')}</h4><div class="wt-hours">${V.h.filter((_, i) => i % 3 === 0).map(q => `<div><small>${esc(E.time(q.t))}</small><i style="background:${q.m == null ? '#55554f' : VCOL[PMSight.grade(q.m)]}"></i><b><bdi>${q.m == null ? '—' : fmtDist(q.m)}</bdi></b></div>`).join('')}</div>
          <div class="gd-where">${low ? `<div class="gd-row"><span>${t('Shortest sight', 'הראות הקצרה ביותר')}</span><b><bdi>${fmtDist(low.m)}</bdi>, ${esc(E.time(low.t))}</b></div>` : ''}${top ? `<div class="gd-row"><span>${t('Most dust in the air', 'שיא האבק באוויר')}</span><b><bdi>${Math.round(top.dust)} µg/m³</bdi>, ${esc(E.time(top.t))}</b></div>` : ''}${pm ? `<div class="gd-row"><span>${t('Most fine particles (smoke, smog)', 'שיא החלקיקים הדקים (עשן, ערפיח)')}</span><b><bdi>${Math.round(pm.pm)} µg/m³</bdi>, ${esc(E.time(pm.t))}</b></div>` : ''}</div>` : ''}
        <p class="small dim">${t('Airports measure at their own runway; a valley fog or a dust cloud can lie between two of them. The forecast is made for squares of several kilometers. Airports: NOAA Aviation Weather Center. Forecast: Open-Meteo, CAMS (Copernicus).', 'שדות התעופה מודדים במסלול שלהם; ערפל בעמק או ענן אבק עשויים להימצא בין שניים מהם. התחזית נעשית לריבועים של כמה קילומטרים. שדות תעופה: NOAA Aviation Weather Center. תחזית: Open-Meteo, CAMS (Copernicus).')}</p>`;
    }
    // On the map only the airports where the sight is poor, each with its distance and the cause
    function drawSight(g, toPx, w, h) { if (!ST.ov.sight) return; sightSoon(); g.save(); for (const q of V.l || []) { const k = PMSight.grade(q.m); if (q.more || k > 2) continue; const [x, y] = toPx(q.lat, q.lon); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.strokeStyle = '#0e0e0d'; g.lineWidth = 4; g.stroke(); g.fillStyle = VCOL[k]; g.fill(); E.pill(g, `\u2068${fmtDist(q.m)}${q.why.length ? ` ${whyOf(q)}` : ''}\u2069`, x, y - 17, w, h); } g.restore(); }

    // ---------- the way back by counting ----------
    const C = { c: null, on: false, back: null, from: 0, what: '', kept: 0 };
    { const k = E.load('pm-retrace', null); if (k?.s) { C.c = PMRetrace.counter(k.s); C.on = !!k.on; C.back = k.back || null; C.from = k.from || 0; } }
    // Keeps the count on the phone, at most every five seconds unless it must be now
    const keep = now => { if (!now && Date.now() - C.kept < 5000) return; C.kept = Date.now(); E.save('pm-retrace', C.c ? { s: C.c.state, on: C.on, back: C.back, from: C.from } : null); };
    // From the map: each step with its direction, and steps that were only counted
    function step(az) { if (!C.c || !C.on) return; if (C.back) C.from++; else C.c.step(az); keep(); again('count'); }
    // Steps that were counted while the app did not look
    function missed(n) { if (!C.c || !C.on || !(n > 0)) return; if (C.back) C.from += n; else C.c.missed(n); keep(true); again('count'); }
    // A direction and a number of steps, in words
    const dir = az => (az == null ? t('direction not known', 'כיוון לא ידוע') : `<bdi>${Math.round(az)}°</bdi> ${E.cardinal(az)}`), steps = n => t(`${n} steps`, `${n} צעדים`);
    // What can be counted with one tap
    const TALLY = () => [['fence', t('Fence', 'גדר')], ['stream', t('Stream', 'נחל')], ['bridge', t('Bridge', 'גשר')], ['path', t('Side path', 'שביל צדדי')], ['door', t('Door', 'דלת')], ['floor', t('Floor', 'קומה')]], say = k => TALLY().find(q => q[0] === k)?.[1] || k;
    // The sheet
    function countHtml() {
      if (!E.isNative()) return `<p>${t('Only in the Android app.', 'רק ביישום Android.')}</p>`; const ok = E.stepsOk();
      if (!C.c) return `<p>${t('Counts your steps and the direction of each, and turns them round for the way back. It needs no GPS and no map: for a forest, a cave, a building, a fog.', 'סופר את הצעדים ואת כיוונם, והופך אותם לדרך חזרה. ללא GPS וללא מפה: ביער, במערה, בבניין, בערפל.')}</p>${acts(btn('data-wt-start="1"', t('Start counting', 'התחל לספור'), true))}<p class="small dim">${t('Hold the phone pointing the way you walk. With the screen off the steps are still counted, but not their direction.', 'החזק את הטלפון מופנה לכיוון ההליכה. כשהמסך כבוי הצעדים נספרים, אך לא כיוונם.')}</p>`;
      const l = C.c.legs(); if (C.back) {
        const q = PMRetrace.along(C.back, C.from), w = q && C.back[q.i]; return `${q ? `<p class="wt-big"><b>${q.left}</b> <span>${t('steps', 'צעדים')}, ${dir(w.az)}</span></p><p>${q.next ? `${t('You will pass', 'תעבור')}: <b>${esc(say(q.next.k))}</b> ${q.next.i}. ` : ''}${q.turn != null ? `${t('Then turn', 'אחר כך פנה')} ${q.turn > 0 ? t('right', 'ימינה') : t('left', 'שמאלה')} <bdi>${Math.abs(Math.round(q.turn))}°</bdi>. ` : ''}${t('To the start', 'עד ההתחלה')}: ${steps(q.all)}.</p>` : `<p><b>${t('By the count you are at the start.', 'לפי הספירה הגעת להתחלה.')}</b></p>`}
          ${acts(btn('data-wt-next="1"', t('I have turned here', 'פניתי כאן')), btn('data-wt-on="1"', t('Count on from here', 'המשך לספור מכאן')))}<ol class="wt-legs">${C.back.map((b, i) => `<li${q && i === q.i ? ' class="on"' : ''}>${steps(b.n)}, ${dir(b.az)}${b.got.map(g => `<small>${esc(say(g.k))} ${g.i}: ${t(`after ${g.at}`, `אחרי ${g.at}`)}</small>`).join('')}</li>`).join('')}</ol>${acts(btn('data-wt-end="1"', t('End and clear', 'סיים ומחק')))}`;
      }
      const z = l[l.length - 1]; return `${ok ? '' : late(t('The step sensor does not answer. Allow “Physical activity” for the app.', 'חיישן הצעדים אינו מגיב. אשר ליישום ״פעילות גופנית״.'))}<p class="wt-big"><b>${C.c.state.steps}</b> <span>${t('steps', 'צעדים')}</span></p>${z ? `<p>${t('This piece', 'קטע זה')}: ${steps(z.n)}, ${dir(z.az)}</p>` : ''}
        <h4>${t('Count what you pass', 'ספור מה שאתה עובר')}</h4><div class="wt-tally">${[...TALLY(), ...Object.keys(C.c.state.tally).filter(k => !TALLY().some(q => q[0] === k)).map(k => [k, k])].map(([k, n]) => btn(`data-wt-count="${esc(k)}"`, `${esc(n)}${C.c.state.tally[k] ? ` <b>${C.c.state.tally[k]}</b>` : ''}`)).join('')}</div><div class="tv-flds"><label class="tv-fld"><span>${t('Something else', 'דבר אחר')}</span><input id="wt-what" type="text" maxlength="24" value="${esc(C.what)}"></label>${btn('data-wt-else="1"', t('Count it', 'ספור'))}</div>${C.last ? acts(btn('data-wt-un="1"', `${t('Take back', 'בטל')}: ${esc(say(C.last))}`)) : ''}
        ${acts(btn('data-wt-back="1"', t('Turn back', 'חזור'), true), btn('data-wt-end="1"', t('End and clear', 'סיים ומחק')))}${l.length ? `<ol class="wt-legs">${l.map(b => `<li>${steps(b.n)}, ${dir(b.az)}${b.got.map(g => `<small>${esc(say(g.k))} ${g.i}: ${t(`after ${g.at}`, `אחרי ${g.at}`)}</small>`).join('')}</li>`).join('')}</ol>` : ''}`;
    }

    // ---------- the buttons ----------
    function bind(el) {
      const all = (s, f) => el.querySelectorAll(s).forEach(b => { b.onclick = () => f(b); }), one = (s, e, f) => { const b = el.querySelector(s); if (b) b[e] = () => f(b); };
      all('[data-wt-go]', b => { const a = L.l.find(q => q.id === b.dataset.wtGo); ST.ov.alerts = true; E.keep(); if (a.rings?.length) { ST.mapDrawer = ''; E.fit(a.rings.flat().map(c => ({ lat: c[1], lon: c[0] }))); } else E.show(a, 9); }); all('[data-wt-again]', () => { L.at = 0; soon(); again(); }); one('#wt-ua', 'onchange', b => { E.save('pm-ua-key', b.value.trim()); L.at = 0; soon(); });
      one('#wt-group', 'onchange', b => { N.g = b.value; N.name = ''; E.save('pm-wild-group', N.g); N.l = null; again(); }); one('#wt-days', 'onchange', b => { N.days = +b.value; again(); }); one('#wt-name', 'onchange', b => { N.name = b.value.trim(); N.l = null; again(); }); one('#wt-wild', 'onchange', b => { ST.ov.animals = b.checked; E.keep(); E.draw(); }); all('[data-wt-wild]', b => { const q = N.l.find(x => String(x.id) === b.dataset.wtWild); N.show = q.id; ST.ov.animals = true; E.keep(); E.show(q, 14); });
      all('[data-wt-field]', b => { const q = V.l.find(x => x.id === b.dataset.wtField); ST.ov.sight = true; E.keep(); E.show(q, 11); }); all('[data-wt-start]', () => { C.c = PMRetrace.counter(); C.on = true; C.back = null; C.from = 0; E.compass(); E.stepsStart(); keep(true); again(); }); const count = k => { C.c.count(k); C.last = k; keep(true); again(); }; all('[data-wt-count]', b => count(b.dataset.wtCount)); one('#wt-what', 'onchange', b => { C.what = b.value.trim(); }); all('[data-wt-else]', () => { const v = el.querySelector('#wt-what').value.trim(); if (v) { C.what = v; count(v); } }); all('[data-wt-un]', () => { C.c.uncount(C.last); C.last = ''; keep(true); again(); });
      all('[data-wt-back]', () => { C.back = PMRetrace.back(C.c.legs()); C.from = 0; keep(true); again(); }); all('[data-wt-on]', () => { const n = C.back ? C.from : 0, w = C.back, c = PMRetrace.counter(C.c.state); let s = n; for (const q of w || []) { for (let i = 0; i < Math.min(s, q.n); i++) c.step(q.az); s -= q.n; if (s <= 0) break; } C.c = c; C.back = null; C.from = 0; keep(true); again(); });
      all('[data-wt-next]', () => { const q = PMRetrace.along(C.back, C.from); if (q) C.from += q.left; keep(true); again(); }); all('[data-wt-end]', b => { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = t('Tap again to clear', 'הקש שוב למחיקה'); return; } C.c = null; C.on = false; C.back = null; C.last = ''; keep(true); again(); });
      const c = el.querySelector('#wt-chip'); if (c) c.onclick = () => { ST.mapDrawer = 'alerts'; E.render(); };
    }
    // The sheets by their names: what stands above each, and what fills it
    const SHEETS = { alerts: [() => t('Alerts', 'התרעות'), alertsHtml], animals: [() => t('Animals and plants seen', 'בעלי חיים וצמחים שנצפו'), animalsHtml], count: [() => t('Way back by counting', 'דרך חזרה לפי ספירה'), countHtml], sight: [() => t('How far you can see', 'מרחק הראייה'), sightHtml] };
    return { SHEETS, bind, chip, state, wildState, step, missed, counting: () => C.on, draw: (g, toPx, w, h) => { drawAnimals(g, toPx, w, h); drawAlerts(g, toPx, w, h); drawSight(g, toPx, w, h); }, sightChip, sightState, data: { L, N, C } };
  }
  return { make };
});
