/*
 * Sheets for before going, for when one is lost, and for what can be done from a point of the map:
 *   ways out (out-core.js), where there is a signal (cover-core.js), a whole route for no signal, how old everything is, the ground along a line,
 *   a place on a trail by one bearing or by the height, the compass against the sun, aiming at a place, rivers, tides, landmarks, checking the GPS, fuel and charging, one mark with its photo and its hour, and a printed map (kit-core.js).
 * Each has its own small state, and nothing is asked for until its sheet is opened or its button is pressed.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMReady on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMReady = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const HOUR = 3600000, DAY = 24 * HOUR;
  /*
   * E is what travel-ui.js lends: its words t(English, Hebrew), its ways of writing, what it knows of the map, and the phone's plugins.
   */
  function make(E) {
    const { t, esc, ST, PL, fmtDist, fmtAlt, cardinal } = E;
    // Draws the page anew and leaves the sheet where the finger had it; only while that sheet is open
    function again(name) { if (name && ST.mapDrawer !== name) return; const y = document.getElementById('tv-map-drawer')?.scrollTop || 0; E.render(); const d = document.getElementById('tv-map-drawer'); if (d) d.scrollTop = y; }
    // A button, a row of buttons, a switch, a field, a line that warns, and a small line
    const btn = (attr, name, pri) => `<button type="button" ${attr}${pri ? ' class="pri"' : ''}>${name}</button>`, acts = (...l) => `<div class="tv-acts">${l.join('')}</div>`, sw = (attr, on, name) => `<button type="button" class="tv-sw" ${attr} aria-pressed="${!!on}"><span>${name}</span><i></i></button>`;
    const fld = (name, input) => `<label class="tv-fld"><span>${name}</span>${input}</label>`, late = s => `<p class="tv-late" role="status"><b>${s}</b></p>`, dim = s => `<p class="small dim">${s}</p>`;
    // A choice of a few, side by side
    const seg = (attr, l, on) => `<div class="tv-seg">${l.map(([k, n]) => `<button type="button" ${attr}="${k}" aria-pressed="${String(k) === String(on)}" class="${String(k) === String(on) ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    // One thing in a list: its name, what is told of it, and a button
    const row = (name, sub, b = '') => `<div class="tv-help"><span><b>${name}</b>${sub.filter(Boolean).map(s => `<small>${s}</small>`).join('')}</span>${b}</div>`;
    // How far and which way from a place
    const way = (s, p) => `<bdi>${fmtDist(PMTravel.meters(s, p))}</bdi> <bdi>${Math.round(PMTravel.bearingTo(s, p)) % 360}° ${cardinal(PMTravel.bearingTo(s, p))}</bdi>`;
    // How long ago, in words
    function ago(at) { const m = Math.max(0, Date.now() - at); return m < 90000 ? t('just now', 'ממש עכשיו') : m < 2 * HOUR ? t(`${Math.round(m / 60000)} min ago`, `לפני ${Math.round(m / 60000)} דק׳`) : m < 2 * DAY ? t(`${Math.round(m / HOUR)} h ago`, `לפני ${Math.round(m / HOUR)} שע׳`) : t(`${Math.round(m / DAY)} days ago`, `לפני ${Math.round(m / DAY)} ימים`); }
    const NO_NET = () => t('No answer. Is there a signal?', 'לא התקבלה תשובה. האם יש רשת?'), BUSY = () => `<p role="status">${t('Looking…', 'מחפש…')}</p>`;
    // The point that the sheets of a point speak of: the one that was held, or oneself
    const P = { at: null }, point = () => P.at || E.spot();
    // Its name: a mark's own, or its coordinates
    const pointName = () => (P.at ? P.at.name ? `<bdi>${esc(P.at.name)}</bdi>` : `<bdi dir="ltr">${P.at.lat.toFixed(5)}, ${P.at.lon.toFixed(5)}</bdi>` : t('where you are', 'היכן שאתה נמצא'));
    // Said when one's own place is not a live one
    const notLive = () => { const s = E.spot(); return !P.at && s.saved ? late(`${t('Counted from a position that is not live', 'נמדד ממיקום שאינו חי')}: ${E.sourceSay(s)}`) : ''; };

    // ---------- what can be done from a point ----------
    // The sheet that opens from a held point
    function pointHtml() {
      return `<p>${pointName()}</p>${[['slice', t('The ground between you and it', 'פני השטח בינך לבינה')], ['aim', t('How not to miss it', 'איך לא להחטיא אותה')], ['river', t('The river near it', 'הנהר שבקרבתה')], ['tide', t('Tides near it', 'גאות ושפל בקרבתה')], ['outs', t('Ways out from it', 'דרכי יציאה ממנה')], ['cover', t('Signal near it', 'קליטה בקרבתה')], ['fuel', t('Fuel and charging near it', 'דלק וטעינה בקרבתה')], ['print', t('Print the map around it', 'הדפסת המפה סביבה')]].map(([k, n]) => `<button type="button" class="tv-wide" data-rd-go="${k}">${n}</button>`).join('')}`;
    }

    // ---------- ways out ----------
    const O = { key: '', busy: false, err: '', trail: [], dir: [], at: 0, one: -1 };
    // Asks for the roads and trails within 3 km, and when no road is there, within 8
    async function outGo() {
      const p = point(), key = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`; Object.assign(O, { key, busy: true, err: '', trail: [], dir: [], one: -1, p: { lat: p.lat, lon: p.lon } }); again('outs');
      try {
        for (const r of [3000, 8000]) { O.r = r; const w = await E.osm(PMRoute.box([p], r), PMRoute.box([p], 1000)); if (O.key !== key) return; O.trail = PMOut.byTrail(w, p); O.dir = PMOut.byDirection(w, p).sort((a, b) => a.m - b.m); if (O.dir.length) break; }
      } catch (e) { if (O.key === key && !O.dir.length) O.err = 'net'; } if (O.key !== key) return; O.busy = false; again('outs'); E.draw();
    }
    const STOP = { water: () => t('water', 'מים'), stream: () => t('a river', 'נהר'), cliff: () => t('a cliff', 'מצוק') };
    // The sheet "Ways out"
    function outsHtml() {
      const p = point(), key = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, moved = O.p && PMTravel.meters(O.p, p) > 200; if (!O.key || moved && !O.busy && O.key !== key) setTimeout(outGo, 0);
      if (O.busy || !O.key) return `${notLive()}${BUSY()}`;
      return `${notLive()}${O.err ? late(t('The roads here are not on the phone, and OpenStreetMap did not answer.', 'הדרכים כאן אינן בטלפון, ו־OpenStreetMap לא השיב.')) : ''}
        ${O.trail.length ? `<h4>${t('By trail, to a road', 'בשביל, אל כביש')}</h4>${O.trail.map((q, i) => row(`<bdi>${esc(q.name || t('A road with no name', 'כביש ללא שם'))}</bdi>`, [`<bdi>${fmtDist(q.m)}</bdi> ${t('along the trail', 'לאורך השביל')}`, q.off > 40 ? `${t('the trail begins', 'השביל מתחיל')} <bdi>${fmtDist(q.off)}</bdi> ${t('away', 'מכאן')}` : ''], btn(`data-rd-out="${i}"`, t('Go', 'נווט')))).join('')}` : O.err ? '' : `<p>${t('No trail that leads to a road was found near you.', 'לא נמצא בקרבתך שביל המוביל אל כביש.')}</p>`}
        ${O.dir.length ? `<h4>${t('Straight, in each direction', 'בקו ישר, בכל כיוון')}</h4>${O.dir.map((q, i) => row(`<bdi>${Math.round(q.az) % 360}° ${cardinal(q.az)}</bdi>`, [`<bdi>${fmtDist(q.m)}</bdi> ${t('to', 'אל')} <bdi>${esc(q.name || t('a road with no name', 'כביש ללא שם'))}</bdi>`, q.stop.length ? `<b class="tv-late">${t('In the way', 'בדרך')}: ${[...new Set(q.stop.map(s => s.name ? `<bdi>${esc(s.name)}</bdi>` : STOP[s.kind]()))].join(', ')}</b>` : ''], btn(`data-rd-dir="${i}"`, t('Go', 'נווט')))).join('')}` : O.err ? '' : `<p>${t(`No road within ${fmtDist(8000)}.`, `אין כביש עד ${fmtDist(8000)}.`)}</p>`}
        ${acts(btn('data-rd-outs="1"', t('Look again', 'חפש שוב')))}${dim(t('Roads on which cars drive, by OpenStreetMap. Tracks, service roads and private roads are left out. The straight lines do not know brush, fences or private land.', 'כבישים שנוסעות בהם מכוניות, לפי OpenStreetMap. דרכי עפר, דרכי שירות ודרכים פרטיות אינן נכללות. הקווים הישרים אינם יודעים על סבך, גדרות או שטח פרטי.'))}`;
    }

    // ---------- where there is a signal ----------
    const V = { b: PMCover.book(E.load('pm-cover', [])), kept: 0, masts: null, spot: null, busy: false, err: '', p: null, hErr: false };
    // What the phone heard of the cell network just now, with the place the GPS gave. Called by travel-ui.js while "Radio signals" is on.
    function cells(list, pos) { if (V.b.add(pos, list, Date.now()) && Date.now() - V.kept > 60000) { V.kept = Date.now(); E.save('pm-cover', V.b.save()); } }
    // Looks for masts within 15 km, and along the ground to each of them
    async function mastsGo() {
      const p = point(); Object.assign(V, { busy: true, err: '', masts: null, spot: null, p: { lat: p.lat, lon: p.lon }, hErr: false }); again('cover');
      try {
        const q = await E.near(PMRoute.box([p], 12000), PMRoute.box([p], 4000), 'mast'); V.at = q.at; let l = q.l.map(m => ({ ...m, m: PMTravel.meters(p, m), az: PMTravel.bearingTo(p, m), seen: null, need: null })).sort((a, b) => a.m - b.m).slice(0, 20); V.masts = l; again('cover');
        if (l.length) try { const ground = []; for (const m of l.slice(0, 12)) ground.push(...PMRoute.sample([p, m], 900)); for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) ground.push({ lat: p.lat + y / 111, lon: p.lon + x / 111 / Math.cos(p.lat * Math.PI / 180) }); const h = await E.heights(ground, 900); l = PMCover.look(p, l, h); V.masts = l; if (!l.some(m => m.seen)) V.spot = PMCover.spot(p, l, h) || 'none'; } catch (e) { V.hErr = true; }
      } catch (e) { V.err = 'net'; } V.busy = false; again('cover'); E.draw();
    }
    // Bars as a word: three of four
    const barWord = b => (b == null ? t('a signal of unknown strength', 'קליטה בעוצמה לא ידועה') : t(`${b} of 4 bars`, `${b} מתוך 4 פסים`));
    // The sheet "Where is there a signal"
    function coverHtml() {
      const p = point(), l = V.b.nearest(p, { least: 1 }), on = E.listening();
      return `${notLive()}<h4>${t('Where this phone had a signal', 'היכן הייתה לטלפון הזה קליטה')}</h4>
        ${l.length ? l.map((q, i) => row(barWord(q.bars), [way(p, q), `${q.op ? `<bdi>${esc(q.op)}</bdi>, ` : ''}<bdi>${Math.round(q.dbm)} dBm</bdi>, ${ago(q.t)}`], btn(`data-rd-sig="${i}"`, t('Go', 'נווט')))).join('') : `<p>${V.b.size() ? t('None was measured near here.', 'לא נמדדה קליטה בסביבה.') : t('Nothing was measured yet.', 'עדיין לא נמדד דבר.')}</p>`}
        ${on ? dim(t('The phone is measuring now, while the app is open and the GPS is live.', 'הטלפון מודד עכשיו, כל עוד היישום פתוח וה־GPS חי.')) : `<p>${t('To have it measured as you go, turn on Radio signals.', 'כדי שהקליטה תימדד בדרך, הפעל את אותות הרדיו.')}</p>${acts(btn('data-ps-open="sig"', t('Radio signals', 'אותות רדיו')))}`}
        ${V.b.size() ? `${sw('data-rd-cov="1"', ST.ov.cover, t('Show it on the map', 'הצג במפה'))}` : ''}
        <h4>${t('Masts near by, and the ground between', 'תרנים בסביבה, ופני השטח שביניהם')}</h4>
        ${V.busy ? BUSY() : ''}${V.err ? late(NO_NET()) : ''}${V.hErr ? late(t('The heights did not come, so the ground was not looked at.', 'הגבהים לא הגיעו, ולכן פני השטח לא נבדקו.')) : ''}
        ${V.masts ? V.masts.length ? `${V.spot && V.spot !== 'none' ? `<p>${t('The ground hides all of them from here. The nearest place in line with one', 'הקרקע מסתירה את כולם מכאן. המקום הקרוב שרואה תורן')}: <b>${way(V.p, V.spot)}</b>${Number.isFinite(V.spot.up) ? `, <bdi>${fmtAlt(Math.abs(V.spot.up))}</bdi> ${V.spot.up >= 0 ? t('higher', 'גבוה יותר') : t('lower', 'נמוך יותר')}` : ''}</p>${acts(btn('data-rd-spot="1"', t('Go there', 'נווט לשם'), true))}` : V.spot === 'none' ? `<p>${t(`The ground hides all of them from here and from every place within ${fmtDist(2000)}.`, `הקרקע מסתירה את כולם מכאן ומכל מקום עד ${fmtDist(2000)}.`)}</p>` : ''}
          ${V.masts.slice(0, 8).map((m, i) => row(m.close && m.seen != null ? t('Too close to tell by these heights', 'קרוב מכדי לקבוע לפי גבהים אלה') : m.seen ? t('Nothing of the ground in between', 'הקרקע אינה מפרידה') : m.seen === false ? t('The ground is in between', 'הקרקע מפרידה') : t('Ground not checked', 'הקרקע לא נבדקה'), [way(V.p, m), [m.name ? `<bdi>${esc(m.name)}</bdi>` : '', m.high ? `<bdi>${fmtAlt(m.high)}</bdi> ${t('high', 'גובה')}` : t('height not recorded', 'הגובה לא נרשם'), m.cell ? '' : t('not recorded whether phones use it', 'לא נרשם אם הוא משרת טלפונים')].filter(Boolean).join(', '), m.seen === false && m.need ? `${t('it would have to be', 'כדי להיראות עליו להתנשא')} <bdi>${fmtAlt(m.need)}</bdi> ${t('high to be in sight', 'מעל הקרקע')}` : ''], btn(`data-rd-mast="${i}"`, t('Show', 'הצג')))).join('')}` : `<p>${t('OpenStreetMap has no masts here. It lacks many.', 'אין כאן תרנים ב־OpenStreetMap. רבים חסרים בו.')}</p>` : V.busy ? '' : acts(btn('data-rd-masts="1"', t('Look for masts', 'חפש תרנים'), true))}
        ${dim(t('Only the first list was measured. A mast in sight may belong to another company or be off, and a signal can also come around a hill. An emergency call may use any company’s mast.', 'רק הרשימה הראשונה נמדדה. תורן שנראה עשוי להיות של חברה אחרת או כבוי, וקליטה יכולה להגיע גם מסביב לגבעה. שיחת חירום עשויה לעבור דרך תורן של כל חברה.'))}${V.b.size() ? acts(btn('data-rd-covx="1"', V.sure ? t('Press again to delete', 'לחץ שוב למחיקה') : t('Delete what was measured', 'מחק את המדידות'))) : ''}`;
    }

    // ---------- a whole route for no signal ----------
    const K = { busy: false, say: '', err: '', areas: null, done: null };
    const THINGS = [['trails', () => t('Trails, water and cliffs', 'שבילים, מים ומצוקים')], ['heights', () => t('Heights', 'גבהים')], ['danger', () => t('Danger areas', 'אזורי סכנה')], ['help', () => t('Hospitals and help', 'בתי חולים ועזרה')], ['land', () => t('Public land', 'קרקע ציבורית')]];
    // Reads which areas are on the phone
    async function packLook() { K.have = await E.engine(); K.areas = await E.areas(); again('pack'); }
    // Keeps all that is missing, box after box, and then asks for the pictures of the map
    async function packGo() {
      const line = E.line(), bx = PMKit.boxes(line); K.busy = true; K.err = ''; K.say = t('Starting…', 'מתחיל…'); again('pack'); let miss = new Set(), pics = 0, none = false;
      try {
        for (const [i, b] of bx.entries()) {
          const of = bx.length > 1 ? ` ${i + 1}/${bx.length}` : '', mid = { lat: (b[0] + b[2]) / 2, lon: (b[1] + b[3]) / 2 }, us = E.inUS(mid), need = THINGS.filter(([k]) => k !== 'land' || us).map(([k]) => k);
          // An area that holds this box already, and is younger than a month, is enough
          if (!(await E.areas()).some(a => PMRoute.holds(a.b, b) && need.every(k => a.has[k]) && Date.now() - a.at < 30 * DAY)) { const a = await E.areaSave(`${t('Route', 'דרך')}${of} ${new Date().toLocaleDateString(E.loc())}`, b, { us, lots: false }, (k, n, m) => { K.say = `${(THINGS.find(q => q[0] === k)?.[1] || (() => k))()}${of}${m ? `, ${n}/${m}` : ''}`; const e = document.getElementById('rd-pack-say'); if (e) e.textContent = K.say; }); a.miss.forEach(k => miss.add(k)); }
          const n = await E.pictures(b); if (n == null) none = true; else pics += n;
        }
        K.say = `${t('Done.', 'הסתיים.')}${pics ? t(` ${pics} map pictures go on loading by themselves.`, ` ${pics} תמונות מפה ממשיכות להיטען מעצמן.`) : ''}`; K.none = none; if (miss.size) K.err = `${t('Did not come', 'לא הגיעו')}: ${[...miss].map(k => (THINGS.find(q => q[0] === k)?.[1] || (() => k))()).join(', ')}. ${t('Press again to try only these areas.', 'לחץ שוב כדי לנסות רק את האזורים האלה.')}`;
      } catch (e) { K.say = ''; K.err = t('It stopped: no answer. What came so far is kept; press again to go on.', 'התהליך נעצר: לא התקבלה תשובה. מה שהגיע נשמר; לחץ שוב להמשך.'); } K.busy = false; await packLook();
    }
    // The sheet "Pack the route"
    function packHtml() {
      const line = E.line(); if (line.length < 2) return `<p>${t('Draw a route first. Then everything along it can be kept with one press.', 'תכנן תחילה דרך. אז אפשר לשמור בלחיצה אחת את כל מה שלאורכה.')}</p>${acts(btn('data-tv-plan="1"', t('Plan a route', 'תכנון דרך'), true))}`;
      if (!K.areas) { packLook(); return BUSY(); } const bx = PMKit.boxes(line), km2 = bx.reduce((s, b) => s + PMRoute.boxKm2(b), 0), far = bx.length > 12, mid = line[line.length >> 1], us = E.inUS(mid), need = PMWays.areas(line), R = { known: !!K.have, need, miss: need.filter(n => !K.have?.includes(n)) };
      const l = THINGS.filter(([k]) => k !== 'land' || us).map(([k, n]) => { const q = PMKit.kept(line, K.areas, k), all = q.part > .995; return row(`${all ? '✓' : '○'} ${n()}`, [all ? `${t('on the phone', 'בטלפון')}, ${ago(q.at)}` : q.part > .01 ? `<b class="tv-late">${t(`${Math.floor(q.part * 100)}% of the way`, `${Math.floor(q.part * 100)}% מן הדרך`)}</b>` : `<b class="tv-late">${t('not on the phone', 'לא בטלפון')}</b>`]); });
      l.push(row(`${R.need.length && !R.miss.length ? '✓' : '○'} ${t('Finding another way with no signal', 'מציאת דרך אחרת ללא קליטה')}`, [!R.known ? t('only in the Android app', 'רק ביישום Android') : R.miss.length ? `<b class="tv-late">${t('missing', 'חסר')}: <bdi dir="ltr">${R.miss.map(esc).join(', ')}</bdi></b>` : t('on the phone', 'בטלפון')], R.known && R.miss.length ? btn('data-rd-go="ways"', t('Areas', 'אזורים')) : ''));
      const ready = THINGS.every(([k]) => k === 'land' || PMKit.kept(line, K.areas, k).part > .995);
      return `<p><bdi>${fmtDist(PMKit.length(line))}</bdi>, <bdi>${Math.round(km2).toLocaleString('en-US')} ${t('km²', 'קמ״ר')}</bdi></p>${l.join('')}
        ${far ? late(t('The route is too long to keep at once. Shorten it, or keep the parts with no signal one by one under “Save an area”.', 'הדרך ארוכה מכדי לשמור אותה בבת אחת. קצר אותה, או שמור את הקטעים ללא קליטה אחד אחד ב״שמירת אזור״.')) : acts(btn(`data-rd-pack="1"${K.busy ? ' disabled' : ''}`, K.busy ? t('Keeping…', 'שומר…') : ready ? t('Renew it', 'רענן') : t('Keep all of it', 'שמור הכול'), true))}
        <p id="rd-pack-say" role="status">${esc(K.say)}</p>${K.err ? late(esc(K.err)) : ''}${K.none ? `<p class="small">${t('The pictures of this map are not kept: its owners do not allow it. The trails, water and heights are drawn without them.', 'תמונות המפה הזאת אינן נשמרות: בעליהן אינם מתירים זאת. השבילים, המים והגבהים מצוירים בלעדיהן.')}</p>` : ''}
        ${dim(t('Keeps about a kilometer to each side. Weather, warnings and closures are never kept: look at them just before you go.', 'נשמר כקילומטר לכל צד. מזג אוויר, אזהרות וסגירות לעולם אינם נשמרים: בדוק אותם ממש לפני היציאה.'))}`;
    }

    // ---------- how old everything is ----------
    const AG = { l: null };
    // Asks travel-ui.js and the phone's store for the age of each thing
    async function agesLook() { AG.l = await E.ages(); again('ages'); }
    // The sheet "How old is it": what is on now first, then what is kept
    function agesHtml() {
      if (!AG.l || Date.now() - AG.at > 30000) { AG.at = Date.now(); agesLook(); } if (!AG.l) return BUSY();
      const one = q => row(esc(q.name), [q.at ? `<span class="${q.old && Date.now() - q.at > q.old ? 'tv-late' : ''}">${ago(q.at)}</span>${q.more ? `, ${q.more}` : ''}` : `<span class="dim">${q.more || t('nothing came yet', 'עדיין לא הגיע דבר')}</span>`]);
      return `<h4>${t('Live, on the map now', 'חי, במפה כעת')}</h4>${AG.l.live.length ? AG.l.live.map(one).join('') : `<p>${t('No live layer is on.', 'אין שכבה חיה פעילה.')}</p>`}<h4>${t('Kept on this phone', 'שמור בטלפון')}</h4>${AG.l.kept.length ? AG.l.kept.map(one).join('') : `<p>${t('Nothing is kept yet.', 'עדיין לא נשמר דבר.')}</p>`}
        ${dim(t('Red means older than it should be for its kind. A map picture says nothing of when the ground was surveyed: a road may be newer than the map.', 'אדום פירושו ישן מן הראוי לסוגו. תמונת מפה אינה אומרת מתי נמדד השטח: כביש עשוי להיות חדש מן המפה.'))}`;
    }

    // ---------- the ground along a line ----------
    const L = { key: '', r: null, err: false, busy: false };
    // Takes the heights between oneself and the point
    async function sliceGo() {
      const a = E.spot(), p = point(), key = `${a.lat.toFixed(4)},${a.lon.toFixed(4)},${p.lat.toFixed(5)},${p.lon.toFixed(5)}`, m = PMTravel.meters(a, p); if (L.key === key) return; Object.assign(L, { key, r: null, err: false, busy: true }); if (m > 60000 || m < 30) { L.busy = false; L.err = m < 30 ? 'near' : 'far'; return again('slice'); }
      const step = Math.max(20, m / 400); try { const h = await E.heights(PMRoute.sample([a, p], step), step); if (L.key !== key) return; L.r = PMField.sight(a, p, h, { step }); if (L.r) { const q = PMRoute.measure([{ lat: a.lat, lon: a.lon }, { lat: p.lat, lon: p.lon }], h, { step }); L.up = q.up; L.down = q.down; L.raw = q.pts.filter(x => x.ele != null); } L.err = !L.r; } catch (e) { if (L.key === key) L.err = true; } L.busy = false; again('slice');
    }
    // The drawing: the ground, and the line of sight over it
    function sliceSvg() {
      const r = L.r, q = L.raw, W = 340, H = 150; if (!q || q.length < 2) return ''; const e1 = r.e1, lo = Math.min(...q.map(p => p.ele)), hi = Math.max(r.e0, e1, ...q.map(p => p.ele)), sp = Math.max(10, hi - lo), x = m => 8 + m / r.m * (W - 16), y = e => 20 + (hi - e) / sp * (H - 46), d = q.map((p, i) => `${i ? 'L' : 'M'}${x(p.m).toFixed(1)} ${y(p.ele).toFixed(1)}`).join('');
      return `<div class="tv-prof"><svg viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="${t('The ground along the line', 'פני השטח לאורך הקו')}"><path d="${d}L${W - 8} ${H - 24}L8 ${H - 24}Z" fill="#f0efea" opacity=".16"/><path d="${d}" fill="none" stroke="#f0efea" stroke-width="2.2" stroke-linejoin="round"/><path d="M${x(0)} ${y(r.e0)}L${x(r.m)} ${y(e1)}" stroke="${r.seen ? '#78dba0' : '#ff8a7a'}" stroke-width="2" stroke-dasharray="5 4"/>
        <text x="8" y="13" font-size="12" fill="#c9c8c1">${fmtAlt(hi)}</text><text x="8" y="${H - 7}" font-size="12" fill="#c9c8c1">${fmtAlt(lo)}</text><text x="${W - 8}" y="${H - 7}" text-anchor="end" font-size="12" fill="#c9c8c1">${fmtDist(r.m)}</text></svg></div>`;
    }
    // The sheet "The ground between"
    function sliceHtml() {
      if (!P.at) return `<p>${t('Hold a finger on a point of the map first.', 'החזק תחילה אצבע על נקודה במפה.')}</p>`; setTimeout(sliceGo, 0); const r = L.r;
      return `${E.spot().saved ? late(`${t('Counted from a position that is not live', 'נמדד ממיקום שאינו חי')}: ${E.sourceSay(E.spot())}`) : ''}<p>${t('From you to', 'ממך אל')} ${pointName()}</p>${L.busy ? BUSY() : ''}${L.err ? late(L.err === 'far' ? t('Too far for this.', 'רחוק מדי לכך.') : L.err === 'near' ? t('You are there.', 'אתה שם.') : t('The heights did not come.', 'הגבהים לא הגיעו.')) : ''}
        ${r ? `${sliceSvg()}<p>${t('Up', 'עלייה')} <bdi>${fmtAlt(L.up)}</bdi>, ${t('down', 'ירידה')} <bdi>${fmtAlt(L.down)}</bdi>. ${r.close ? `<b class="tv-late">${t('Too close to tell: the heights may be 10 m off.', 'קרוב מכדי לקבוע: הגבהים עשויים לסטות ב־10 מ׳.')}</b> ` : ''}${r.seen ? t('The ground does not hide it from you.', 'הקרקע אינה מסתירה אותה ממך.') : `${t('The ground hides it from you, at', 'הקרקע מסתירה אותה ממך, אחרי')} <bdi>${fmtDist(r.at.m)}</bdi>.`}</p>${r.gap > 0 ? late(t('Some heights are missing.', 'חלק מהגבהים חסרים.')) : ''}${dim(t('Left is where you are. The heights are drawn larger than the distances. The dashed line goes from your eyes to the ground at the point.', 'משמאל נמצא המקום שלך. הגבהים מצוירים בהגדלה לעומת המרחקים. הקו המקווקו עובר מעיניך אל הקרקע שבנקודה.'))}` : ''}`;
    }

    // ---------- a place on a trail: by one bearing, or by the height ----------
    const Z = { e: 5, l: null, h: null, err: '', busy: '', zero: E.load('pm-baro-zero', null), say: '' };
    // The trails of the part of the map where one thinks one is
    async function trails() { const c = E.center(); return E.osm(PMRoute.box([c], 3000), PMRoute.box([c], 800)); }
    // By one landmark: the first one that has a bearing
    async function bearGo() { const m = E.marks().find(q => Number.isFinite(q.brg)); if (!m) return; Z.busy = 'brg'; Z.err = ''; Z.l = null; Z.e = Math.max(1, E.headErr() ?? 5); Z.told = E.headErr() != null; again('trailfix'); try { Z.l = PMOut.onTrail(m, m.brg, await E.osm(PMRoute.box([m, E.center()], 1500), PMRoute.box([m], 800)), { err: Z.e }).sort((a, b) => PMTravel.meters(E.center(), a) - PMTravel.meters(E.center(), b)).slice(0, 8); } catch (e) { Z.err = 'net'; } Z.busy = ''; again('trailfix'); E.draw(); }
    // Sets the barometer by a place that is known: the GPS's own, and the height of the ground there
    async function zeroGo() { const s = E.spot(), p = E.pressure(); Z.say = ''; if (s.saved || !Number.isFinite(p)) return; try { const h = await E.heights([s], 100), e = h(s.lat, s.lon); if (!Number.isFinite(e)) throw new Error('none'); Z.zero = { p, e, t: Date.now() }; E.save('pm-baro-zero', Z.zero); Z.say = t(`Set: ${fmtAlt(e)} here.`, `נקבע: ${fmtAlt(e)} כאן.`); } catch (e) { Z.say = t('The heights did not come.', 'הגבהים לא הגיעו.'); } again('trailfix'); }
    // The height now, and by how much it may be off: the trend of the pressure, when it is known, moves it about 8.4 m for each hPa
    function heightNow() { const p = E.pressure(), z = Z.zero; if (!z || !Number.isFinite(p)) return null; const hours = (Date.now() - z.t) / HOUR, tr = E.trend(); return { ele: z.e + PMOut.risen(p, z.p, z.e), tol: 8 + (Number.isFinite(tr) ? Math.abs(tr) / 3 * hours * 8.4 : 0), hours, known: Number.isFinite(tr) }; }
    // Looks for the stretches of trail at that height
    async function heightGo() { const q = heightNow(); if (!q) return; Z.busy = 'h'; Z.err = ''; Z.h = null; again('trailfix'); try { const w = await trails(), c = E.center(), l = []; for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) l.push({ lat: c.lat + y / 111, lon: c.lon + x / 111 / Math.cos(c.lat * Math.PI / 180) }); const h = await E.heights(l, 900); Z.h = PMOut.atHeight(w, h, q.ele, { tol: q.tol, near: c, far: 2500 }).slice(0, 8); } catch (e) { Z.err = 'net'; } Z.busy = ''; again('trailfix'); E.draw(); }
    // The sheet "On a trail, with no GPS"
    function trailfixHtml() {
      const m = E.marks().find(q => Number.isFinite(q.brg)), q = heightNow(), p = E.pressure(), s = E.spot(), list = (l, k) => (l.length ? l.map((x, i) => row(`<bdi>${esc(x.name || t('A trail with no name', 'שביל ללא שם'))}</bdi>`, [`${way(E.center(), x)} ${t('from the middle of the map', 'ממרכז המפה')}`, k === 'b' ? `±<bdi>${fmtDist(x.err)}</bdi> ${t('along the trail', 'לאורך השביל')}` : `${t('a stretch of', 'קטע של')} <bdi>${fmtDist(x.len)}</bdi>`], `${btn(`data-rd-fsee="${k}${i}"`, t('Show', 'הצג'))}${btn(`data-rd-fhere="${k}${i}"`, t('I am here', 'אני כאן'))}`)).join('') : `<p>${t('No trail on the map fits.', 'אין במפה שביל מתאים.')}</p>`);
      return `<p>${t('When you know that you are on a trail or road, one thing more is enough. Move the map to about where you are first.', 'כשידוע לך שאתה על שביל או דרך, די בדבר אחד נוסף. הזז תחילה את המפה בערך למקום שבו אתה נמצא.')}</p>${Z.err ? late(t('The trails or the heights of this area are not on the phone, and no answer came.', 'השבילים או הגבהים של אזור זה אינם בטלפון, ולא התקבלה תשובה.')) : ''}
        ${sw('data-rd-strail="1"', E.stepTrail(), t('Keep my steps on the trail', 'שמור את הצעדים שלי על השביל'))}
        <h4>${t('By one landmark', 'לפי נקודת ציון אחת')}</h4>${m ? `<p>${t('The landmark at', 'נקודת הציון בכיוון')} <b><bdi>${Math.round(m.brg) % 360}°</bdi></b></p>${acts(btn(`data-rd-brg="1"${Z.busy ? ' disabled' : ''}`, Z.busy === 'brg' ? t('Looking…', 'מחפש…') : t('Where does it cross a trail?', 'היכן הכיוון חוצה שביל?'), true))}` : `<p>${t('Hold a finger on something you see, press “I see it”, and take its direction.', 'החזק אצבע על דבר שאתה רואה, לחץ ״אני רואה אותה״, וקבע את כיוונו.')}</p>`}${Z.l ? `${Z.l.length ? dim(`${Z.told ? t('By the error that the compass reports', 'לפי הטעות שהמצפן מדווח') : t('The compass reports no error, so it is reckoned with', 'המצפן אינו מדווח טעות, ולכן החישוב הוא לפי')}: ±<bdi>${Math.round(Z.e)}°</bdi>`) : ''}${list(Z.l, 'b')}` : ''}
        <h4>${t('By your height', 'לפי הגובה שלך')}</h4>${!Number.isFinite(p) ? `<p>${t('This phone gives no air pressure.', 'הטלפון אינו מוסר לחץ אוויר.')}</p>` : `${q ? `<p>${t('You are at', 'אתה בגובה')} <b><bdi>${fmtAlt(q.ele)}</bdi></b>, ±<bdi>${fmtAlt(q.tol)}</bdi>${q.known ? '' : `. ${t('How the weather changed the pressure since is not known.', 'לא ידוע כיצד שינה מזג האוויר את הלחץ מאז.')}`}<br><small class="${q.hours > 6 ? 'tv-late' : 'dim'}">${t('The barometer was set', 'הברומטר כויל')} ${ago(Z.zero.t)}</small></p>${acts(btn(`data-rd-high="1"${Z.busy ? ' disabled' : ''}`, Z.busy === 'h' ? t('Looking…', 'מחפש…') : t('Which trail is at that height?', 'איזה שביל נמצא בגובה זה?'), true))}` : `<p>${t('Set the barometer first, while the GPS still works: at the trailhead, for example.', 'כייל תחילה את הברומטר, כל עוד ה־GPS פועל: למשל בתחילת השביל.')}</p>`}${acts(btn(`data-rd-zero="1"${s.saved ? ' disabled' : ''}`, t('Set it by where I am now', 'כייל לפי מקומי כעת')))}${Z.say ? `<p role="status">${esc(Z.say)}</p>` : ''}${Z.h ? list(Z.h, 'h') : ''}`}
        ${dim(t('More than one place may fit. Make sure by something else you see. Set the barometer again whenever you know where you are, since weather moves it.', 'ייתכן שיותר ממקום אחד יתאים. ודא לפי דבר נוסף שאתה רואה. כייל את הברומטר מחדש בכל פעם שמקומך ידוע, משום שמזג האוויר משנה אותו.'))}`;
    }

    // ---------- direction by the sun ----------
    const U = { r: null, sh: true };
    // The sheet "Direction by the sun"
    function sunHtml() {
      const s = E.spot(), q = E.sun(s), h = E.heading(), up = q && q.alt > 3 && Number.isFinite(q.az), az = up ? (q.az + (U.sh ? 180 : 0)) % 360 : null;
      if (!up) return `<p>${t('The sun is not high enough now. This works while it is at least 3° above the horizon.', 'השמש אינה גבוהה דיה כעת. הדבר פועל כשהיא לפחות 3° מעל האופק.')}</p>`;
      return `${s.saved ? `<p class="small">${t('The place is not live, but an error of some miles changes the sun very little.', 'המיקום אינו חי, אך טעות של כמה קילומטרים כמעט אינה משנה את השמש.')}</p>` : ''}${seg('data-rd-sh', [['1', t('By a shadow', 'לפי צל')], ['0', t('By the sun itself', 'לפי השמש עצמה')]], U.sh ? '1' : '0')}
        <p>${U.sh ? t('Stand a straight stick upright, or use the edge of a wall. Lay the phone flat with its top pointing along the shadow, away from the stick.', 'הצב מקל ישר במאונך, או היעזר בקצה של קיר. הנח את הטלפון שטוח, כשראשו פונה לאורך הצל, הרחק מן המקל.') : t('Point the top of the phone at the spot on the horizon under the sun. Do not look into the sun.', 'כוון את ראש הטלפון אל הנקודה באופק שמתחת לשמש. אל תביט אל השמש.')}</p>
        <p>${t('The top of the phone then points to', 'ראש הטלפון פונה אז אל')} <b><bdi>${Math.round(az) % 360}° ${cardinal(az)}</bdi></b>, ${t('and true north is where this arrow points', 'והצפון האמיתי נמצא בכיוון החץ')}:</p>
        <svg class="rd-north" viewBox="-60 -60 120 120" role="img" aria-label="${t('True north', 'הצפון האמיתי')}"><circle r="52" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".5"/><path d="M0 -58V-46" stroke="currentColor" stroke-width="3"/><g transform="rotate(${(-az).toFixed(1)})"><path d="M0 -42L12 10L0 2L-12 10Z" fill="#ff8a7a"/><path d="M0 44V6" stroke="currentColor" stroke-width="3"/></g></svg>
        ${h == null ? `<p>${t('The compass is off. The arrow works without it.', 'המצפן כבוי. החץ פועל בלעדיו.')}</p>` : acts(btn('data-rd-sun="1"', t('It points there now: check the compass', 'הוא פונה לשם כעת: בדוק את המצפן'), true))}
        ${U.r ? `<p role="status">${Math.abs(U.r.off) < 3 ? `<b>${t('The compass agrees, within 3°.', 'המצפן מסכים, עד 3°.')}</b>` : `<b class="${Math.abs(U.r.off) > 10 ? 'tv-late' : ''}">${t('The compass reads', 'המצפן מראה')} <bdi>${Math.round(Math.abs(U.r.off))}°</bdi> ${U.r.off > 0 ? t('too little', 'פחות מדי') : t('too much', 'יותר מדי')}.</b> ${t('Add', 'יש')} ${U.r.off > 0 ? t('that much to what it says', 'להוסיף זאת לקריאתו') : t('minus that much to what it says', 'להפחית זאת מקריאתו')}. ${t('Iron, a car or a magnet near by may be the reason.', 'ייתכן שהסיבה היא ברזל, מכונית או מגנט בקרבת מקום.')}`}</p>` : ''}
        ${dim(t('The sun’s place is reckoned from the time and your position. A hand laid along a shadow is good to a few degrees.', 'מקום השמש מחושב מן השעה וממיקומך. הנחה ביד לאורך צל מדויקת עד מעלות אחדות.'))}`;
    }

    // ---------- how not to miss a place ----------
    const A = { err: null, r: null, key: '', busy: false, bad: '' };
    // Reads the map between, and reckons
    async function aimGo() { const s = E.spot(), p = point(), m = PMTravel.meters(s, p); A.bad = ''; A.r = null; if (!(A.err >= 1 && A.err <= 20)) { A.bad = 'err'; return again('aim'); } if (m > 15000) { A.bad = 'far'; return again('aim'); } A.busy = true; again('aim'); let w = null; try { w = await E.osm(PMRoute.box([s, p], 1600), PMRoute.box([p], 700)); } catch (e) { A.bad = 'net'; } A.r = PMOut.aim(s, p, w, { err: A.err }); A.from = { lat: s.lat, lon: s.lon }; A.p = { lat: p.lat, lon: p.lon }; A.busy = false; again('aim'); E.draw(); }
    const KIND = { road: () => t('a road', 'כביש'), track: () => t('a dirt road', 'דרך עפר'), water: () => t('water', 'מים') };
    // The sheet "How not to miss it"
    function aimHtml() {
      if (!P.at) return `<p>${t('Hold a finger on a point of the map first.', 'החזק תחילה אצבע על נקודה במפה.')}</p>`; if (A.err == null && E.headErr() != null) A.err = Math.max(1, Math.round(E.headErr())); const r = A.r, same = r && PMTravel.meters(A.p, P.at) < 1, called = q => (q.name ? `<bdi>${esc(q.name)}</bdi>` : KIND[q.kind]()), side = (q, k) => `<p>${k === 'left' ? t('Keep to the left', 'היצמד לשמאל') : t('Keep to the right', 'היצמד לימין')}: <b><bdi>${E.azWord(q.az)}</bdi></b>. ${t('At', 'כשתגיע אל')} ${called(r.line)} ${q.turn === 'right' ? t('turn right', 'פנה ימינה') : t('turn left', 'פנה שמאלה')}; ${t('it is at most', 'היא במרחק של עד')} <bdi>${fmtDist(q.m)}</bdi> ${t('away', 'משם')}.</p>`;
      return `${notLive()}<p>${t('From you to', 'ממך אל')} ${pointName()}</p><div class="tv-flds">${fld(t('How many degrees you may walk off', 'בכמה מעלות אתה עלול לסטות'), `<input id="rd-err" type="number" inputmode="decimal" min="1" max="20" value="${A.err ?? ''}" placeholder="°">`)}</div>${acts(btn(`data-rd-aim="1"${A.busy ? ' disabled' : ''}`, A.busy ? t('Looking…', 'מחפש…') : t('Reckon', 'חשב'), true))}
        ${A.bad ? late({ err: t('Write from 1 to 20 degrees.', 'כתוב בין 1 ל־20 מעלות.'), far: t('Too far for one leg on foot. Take a nearer point.', 'רחוק מדי לקטע אחד ברגל. בחר נקודה קרובה יותר.'), net: t('The map around it is not on the phone, so only the numbers are given.', 'המפה שסביבה אינה בטלפון, ולכן ניתנים רק המספרים.') }[A.bad]) : ''}
        ${same ? `<p>${t('Straight', 'ישר')}: <b><bdi>${E.azWord(r.az)}</bdi></b>, <bdi>${fmtDist(r.m)}</bdi>. ${t('You may come out up to', 'אתה עלול להגיע עד')} <b><bdi>${fmtDist(r.off)}</bdi></b> ${t('to either side.', 'לכל אחד מן הצדדים.')}</p>
          ${r.left ? `<h4>${t('Aim to one side on purpose', 'כוון בכוונה לצד אחד')}</h4>${side(r.left, 'left')}${side(r.right, 'right')}${dim(t('Then you know which way to turn when you reach the line.', 'כך תדע לאיזה צד לפנות כשתגיע אל הקו.'))}` : ''}
          ${r.attack ? `<h4>${t('First to a junction near it', 'תחילה אל צומת סמוך')}</h4>${row(r.attack.names.length ? `<bdi>${esc(r.attack.names.slice(0, 2).join(' / '))}</bdi>` : t('A junction', 'צומת'), [`${t('from there', 'משם')} <bdi>${E.azWord(r.attack.az)}</bdi>, <bdi>${fmtDist(r.attack.m)}</bdi>`], btn('data-rd-att="1"', t('Show', 'הצג')))}` : ''}
          ${r.catch ? `<h4>${t('You went too far when you meet', 'הרחקת מדי אם הגעת אל')}</h4>${row(called(r.catch), [`<bdi>${fmtDist(r.catch.m)}</bdi> ${t('past it', 'אחריה')}`], btn('data-rd-catch="1"', t('Show', 'הצג')))}` : A.bad ? '' : `<p>${t(`Nothing within ${fmtDist(1500)} beyond it would stop you. Count your paces.`, `אין מעבר לה דבר שיעצור אותך עד ${fmtDist(1500)}. ספור צעדים.`)}</p>`}` : ''}`;
    }

    // ---------- checking the GPS by the ground, and the practice ----------
    const G = { r: null, busy: false, err: false, tick: 0 };
    // The height of the GPS against the ground, the satellites behind hills, and the field about the compass
    async function checkGo() {
      const p = E.spot(); if (p.saved) return; G.busy = true; G.err = false; G.r = null; again('check'); const l = [], ky = 111194.93, kx = ky * Math.cos(p.lat * Math.PI / 180); for (let x = -12000; x <= 12000; x += 1500) for (let y = -12000; y <= 12000; y += 1500) l.push({ lat: p.lat + y / ky, lon: p.lon + x / kx });
      try { const h = await E.heights(l, 1500), d = E.datum(); G.r = { high: Number.isFinite(d.geoidN) ? PMHold.height(d.altMsl, p.vacc, h(p.lat, p.lon)) : null, hid: PMHold.behind(p, E.sats(), h), heard: new Set(E.sats().filter(s => s.cn0 >= 30).map(s => `${s.c}:${s.id}`)).size }; } catch (e) { G.err = true; } const b = E.bent(); G.r ||= {}; G.r.bent = b; G.busy = false; again('check');
    }
    const FAIL = { leap: () => t('A jump of 200 m', 'קפיצה של 200 מ׳'), far: () => t('A jump of 5 km', 'קפיצה של 5 ק״מ'), drift: () => t('A slow drift, 2 m a second', 'סחיפה איטית, 2 מ׳ בשנייה'), stuck: () => t('It freezes', 'הוא קופא'), lost: () => t('No position at all', 'אין מיקום כלל') };
    // The practice runs for five minutes at most, and its sheet is drawn anew each second
    function practise(k) { E.hold.w.clear(); E.hold.q = null; E.hold.p = PMHold.practice(k, Date.now()); clearInterval(G.tick); G.tick = setInterval(() => { const q = E.hold.p; if (!q) { clearInterval(G.tick); return; } const s = E.spot(); if (q.kind === 'lost' && s.saved) q.noticed(Date.now()); G.last = q.state(Date.now()); if (Date.now() - q.from > 300000) practiseEnd(); else again('check'); }, 1000); again('check'); }
    // Its end: what came out stays on the sheet
    function practiseEnd() { clearInterval(G.tick); G.last = E.hold.p?.state(Date.now()) || G.last; G.done = true; E.holdEnd(); again('check'); E.draw(); }
    // What came out of it, in words
    const outcome = q => (q.after != null ? `<b>${t('Noticed after', 'הובחן אחרי')} <bdi>${Math.round(q.after)} ${t('s', 'שנ׳')}</bdi></b>` : `<b class="tv-late">${t('Not noticed', 'לא הובחן')}</b>`);
    // The sheet "Check the GPS"
    function checkHtml() {
      const p = E.spot(), r = G.r, q = E.hold.p, s = q?.state(Date.now());
      if (q) return `<p><b>${FAIL[q.kind]()}</b></p><p role="status">${!s.on ? `${t('Begins in', 'מתחיל בעוד')} <bdi>${Math.ceil((q.from - Date.now()) / 1000)} ${t('s', 'שנ׳')}</bdi>. ${t('Keep walking.', 'המשך ללכת.')}` : `${s.off ? `${t('The GPS is off by', 'ה־GPS שגוי ב־')} <bdi>${fmtDist(s.off)}</bdi>. ` : ''}${outcome(s)}`}</p>${s.on ? `<p>${t('The map goes by', 'המפה הולכת לפי')}: ${p.saved || p.net ? E.sourceSay(p) : t('the wrong GPS', 'ה־GPS השגוי')}</p>` : ''}${acts(btn('data-rd-prx="1"', t('End the practice', 'סיים את התרגול'), true))}${dim(t('Nothing of it goes into your track or is kept as your last place. Do not navigate by the map now.', 'דבר מזה אינו נכנס למסלול ואינו נשמר כמקומך האחרון. אל תנווט לפי המפה כעת.'))}`;
      return `<h4>${t('Against the ground', 'מול פני השטח')}</h4>${p.saved ? `<p>${t('Needs a live position.', 'דרוש מיקום חי.')}</p>` : acts(btn(`data-rd-chk="1"${G.busy ? ' disabled' : ''}`, G.busy ? t('Looking…', 'מחפש…') : t('Check now', 'בדוק כעת'), true))}${G.err ? late(t('The heights did not come.', 'הגבהים לא הגיעו.')) : ''}
        ${r ? `${row(t('Height', 'גובה'), [r.high ? r.high.ok ? `${t('fits: the GPS is', 'מתאים: ה־GPS נמצא')} <bdi>${fmtAlt(Math.abs(r.high.off))}</bdi> ${r.high.off >= 0 ? t('over the ground', 'מעל הקרקע') : t('under the ground, within its error', 'מתחת לקרקע, בתוך תחום הטעות')}` : `<b class="tv-late">${t('the GPS says you are', 'לפי ה־GPS אתה')} <bdi>${fmtAlt(-r.high.off)}</bdi> ${t('under the ground', 'מתחת לקרקע')}</b>` : t('not checked', 'לא נבדק')])}
          ${row(t('Satellites behind hills', 'לוויינים מאחורי גבעות'), [!r.hid ? t('not checked', 'לא נבדק') : !r.heard ? t('none is heard well enough to check', 'אף אחד אינו נשמע היטב כדי לבדוק') : r.hid.length ? `<b class="tv-late">${t(`${r.hid.length} of ${r.heard} are heard through a hill: an echo, or a false signal`, `${r.hid.length} מתוך ${r.heard} נשמעים מבעד לגבעה: הד, או אות כוזב`)}</b>` : t(`none of ${r.heard}`, `אף אחד מתוך ${r.heard}`)])}
          ${row(t('Field about the compass', 'השדה סביב המצפן'), [!r.bent ? t('not checked', 'לא נבדק') : r.bent.bent ? `<b class="tv-late">${t('not the earth’s own: iron or a magnet is near. Use the sun for direction', 'אינו של כדור הארץ: יש ברזל או מגנט בקרבת מקום. השתמש בשמש לכיוון')}</b>` : t('the earth’s own', 'של כדור הארץ')])}${dim(t('Buildings are not in the heights. A phone on a balcony or in an airplane is rightly above the ground.', 'בניינים אינם כלולים בגבהים. טלפון במרפסת או במטוס נמצא בצדק מעל הקרקע.'))}` : ''}
        <h4>${t('More ways to check', 'עוד דרכים לבדוק')}</h4>${[['signed', t('Galileo’s signature', 'החתימה של Galileo')], ['turn', t('Turn round once', 'סיבוב אחד במקום')], ['skygps', t('GPS of the aircraft around', 'ה־GPS של כלי הטיס מסביב')], ['replay', t('Play a recording of jamming', 'השמעת הקלטה של שיבוש')]].map(([k, n]) => `<button type="button" class="tv-wide" data-dp-go="${k}">${n}</button>`).join('')}
        <h4>${t('Practice: make the GPS fail', 'תרגול: לגרום ל־GPS להיכשל')}</h4><p>${t('Walk outdoors, choose a failure, and see whether the app notices. It begins after 15 seconds.', 'לך בחוץ, בחר תקלה, וראה אם היישום מבחין בה. היא מתחילה אחרי 15 שניות.')}</p>
        ${G.done && G.last ? `<p role="status">${FAIL[G.last.kind]()}: ${outcome(G.last)}</p>` : ''}${Object.entries(FAIL).map(([k, n]) => `<button type="button" class="tv-wide" data-rd-pr="${k}"${p.saved ? ' disabled' : ''}>${n()}</button>`).join('')}${dim(t('Only this app is given the wrong position, by itself; nothing is sent over the air.', 'רק היישום הזה מקבל את המיקום השגוי, מעצמו; דבר אינו משודר.'))}`;
    }

    // ---------- the river, and landmarks ----------
    const W = { r: null, key: '', busy: false, err: '' };
    // Asks how much water runs in the largest river near by
    async function riverGo() { const p = point(), key = `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`; if (W.key === key) return; Object.assign(W, { key, r: null, err: '', busy: true }); try { const r = await E.river(p); if (W.key !== key) return; W.r = r || 'none'; } catch (e) { if (W.key !== key) return; W.err = e.message === 'off' ? 'off' : 'net'; } W.busy = false; again('river'); }
    // A flow in the user's unit: cubic meters or cubic feet a second
    const flow = q => { const v = E.miles() ? q * 35.3147 : q, n = v >= 100 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? v.toFixed(1) : v.toFixed(2); return `<bdi>${n} ${E.miles() ? t('cu ft/s', 'רגל³/שנ׳') : t('m³/s', 'מ״ק/שנ׳')}</bdi>`; }, dayWord = d => new Date(`${d}T12:00Z`).toLocaleDateString(E.loc(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    // The sheet "The river near by"
    function riverHtml() {
      setTimeout(riverGo, 0); const r = W.r; if (W.busy || !W.key) return BUSY(); if (W.err) return late(W.err === 'off' ? t('Weather is off in Settings, and this comes from the same service.', 'מזג האוויר כבוי בהגדרות, והנתון מגיע מאותו שירות.') : NO_NET()); if (!r) return BUSY(); if (r === 'none') return `<p>${t('The model has no river here.', 'אין במודל נהר כאן.')}</p>`; const top = Math.max(...r.days.map(x => x.q), .001);
      return `<p>${t('Near', 'בקרבת')} ${pointName()}</p><p><b>${{ up: t('The river will rise', 'הנהר צפוי לעלות'), down: t('The river will fall', 'הנהר צפוי לרדת'), same: t('The river stays about the same', 'הנהר צפוי להישאר כמעט ללא שינוי') }[r.way]}</b>: ${t('today', 'היום')} ${flow(r.now)}${r.way === 'up' ? `, ${t('highest', 'השיא')} ${flow(r.peak.q)}, <bdi>${esc(dayWord(r.peak.d))}</bdi>` : ''}.</p>
        <div class="rd-river">${r.days.map(x => `<div${x.d === new Date().toISOString().slice(0, 10) ? ' class="now"' : ''}><span><bdi>${esc(dayWord(x.d))}</bdi></span><i style="width:${(x.q / top * 100).toFixed(0)}%"></i><b>${flow(x.q)}</b></div>`).join('')}</div>
        ${dim(t('A model, not a gauge: GloFAS of Copernicus, through Open-Meteo, for the largest river within about 5 km, which may be another one than you mean. It does not tell whether you can cross. A flash flood comes faster than it knows.', 'מודל, לא מד: GloFAS של Copernicus, דרך Open-Meteo, עבור הנהר הגדול ביותר עד כ־5 ק״מ, וייתכן שאינו הנהר שאליו התכוונת. הוא אינו אומר אם אפשר לחצות. שיטפון בזק מגיע מהר משהמודל יודע.'))}`;
    }
    const H = { key: '', r: null, busy: false, err: '' };
    // Asks for the high and low waters of the next two days
    async function tideGo() { const p = point(), key = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`; if (H.key === key) return; Object.assign(H, { key, r: null, err: '', busy: true }); try { const r = await E.tides(p); if (H.key !== key) return; H.r = r || 'none'; } catch (e) { if (H.key !== key) return; H.err = e.message === 'off' ? 'off' : 'net'; } H.busy = false; again('tide'); }
    // A height of the water, with a sign, in meters or feet
    const deep = m => `<bdi dir="ltr">${m < 0 ? '−' : ''}${E.miles() ? `${Math.abs(m * 3.28084).toFixed(1)} ${t('ft', 'רגל')}` : `${Math.abs(m).toFixed(1)} ${t('m', 'מ׳')}`}</bdi>`;
    // The sheet "Tides"
    function tideHtml() {
      setTimeout(tideGo, 0); const r = H.r; if (H.busy || !H.key) return BUSY(); if (H.err) return late(H.err === 'off' ? t('Weather is off in Settings, and this comes from the same service.', 'מזג האוויר כבוי בהגדרות, והנתון מגיע מאותו שירות.') : NO_NET()); if (!r) return BUSY(); if (r === 'none') return `<p>${t('There is no sea near here.', 'אין ים בקרבת מקום.')}</p>`;
      const now = Date.now(), next = r.l.filter(x => x.t > now), day = x => new Date(x.t).toLocaleDateString(E.loc(), { weekday: 'short', day: 'numeric', month: 'short' }); let last = '';
      return `<p>${t('Near', 'בקרבת')} ${pointName()}</p>${next.length ? `<p><b>${next[0].k === 'H' ? t('The water is rising', 'המים עולים') : t('The water is falling', 'המים יורדים')}</b>: ${next[0].k === 'H' ? t('high at', 'שיא הגאות בשעה') : t('low at', 'שיא השפל בשעה')} <b><bdi>${esc(E.clock(next[0].t))}</bdi></b>, ${deep(next[0].v)}.</p>` : ''}
        ${next.map(x => { const d = day(x), head = d === last ? '' : `<h4>${esc(d)}</h4>`; last = d; return `${head}${row(x.k === 'H' ? t('High water', 'גאות') : t('Low water', 'שפל'), [`<bdi>${esc(E.clock(x.t))}</bdi>, ${deep(x.v)}`])}`; }).join('')}
        ${dim(r.station ? `${t('Prediction of NOAA for the station', 'תחזית של NOAA עבור התחנה')} <bdi>${esc(r.station.name)}</bdi>, <bdi>${fmtDist(r.station.m)}</bdi> ${t('away. Heights are over the mean lower low water, as on US charts.', 'מכאן. הגבהים הם מעל ממוצע השפל הנמוך, כמו במפות הימיות של ארה״ב.')}` : t('A model of the open sea with squares of about 8 km, through Open-Meteo, good to perhaps half an hour. Bays and river mouths differ. Heights are against the mean sea level, and not the depths of a chart. Not for steering a boat.', 'מודל של הים הפתוח בריבועים של כ־8 ק״מ, דרך Open-Meteo, בדיוק של אולי חצי שעה. במפרצים ובשפכי נהרות זה שונה. הגבהים הם ביחס לגובה פני הים הממוצע, ולא לעומקים שבמפה ימית. לא לניווט כלי שיט.'))}${dim(t('Times are of this phone’s clock. Wind and storms move the water more than the tide tables say.', 'השעות לפי שעון הטלפון. רוח וסערות מזיזות את המים מעבר לאמור בלוחות.'))}`;
    }
    const T = { l: null, busy: false, err: '', p: null };
    const TALLW = { lighthouse: () => t('Lighthouse', 'מגדלור'), water: () => t('Water tower', 'מגדל מים'), chimney: () => t('Chimney', 'ארובה'), wind: () => t('Wind turbine', 'טורבינת רוח'), mast: () => t('Mast', 'תורן'), tower: () => t('Tower', 'מגדל'), peak: () => t('Peak', 'פסגה') };
    // Asks for landmarks within 12 km of the middle of the map, and looks whether the ground hides them from there
    async function tallGo() { const p = E.center(); Object.assign(T, { l: null, busy: true, err: '', p: { lat: p.lat, lon: p.lon } }); again('tall'); try { const q = await E.near(PMRoute.box([p], 12000), PMRoute.box([p], 3000), 'tall'); let l = q.l.map(x => ({ ...x, m: PMTravel.meters(p, x) })).filter(x => x.m > 150).sort((a, b) => a.m - b.m).slice(0, 40); try { const g = l.flatMap(x => PMRoute.sample([p, x], 900)), h = await E.heights(g, 900); l = l.map(x => { const s = PMField.sight(p, x, h, { top: x.high ?? 0, step: Math.max(30, x.m / 300) }); return { ...x, seen: s ? s.seen : null }; }); } catch (e) { T.err = 'h'; } T.l = l.sort((a, b) => (b.seen === true) - (a.seen === true) || a.m - b.m).slice(0, 20); } catch (e) { T.err = 'net'; } T.busy = false; again('tall'); E.draw(); }
    // The sheet "Landmarks around"
    function tallHtml() {
      return `<p>${t('Things that are seen from afar, around the middle of the map. Press “I see it” on two that you truly see, and then take their directions.', 'דברים הנראים למרחוק, סביב מרכז המפה. לחץ ״אני רואה אותו״ על שניים שאתה באמת רואה, ואז קבע את כיווניהם.')}</p>${acts(btn(`data-rd-tall="1"${T.busy ? ' disabled' : ''}`, T.busy ? t('Looking…', 'מחפש…') : t('Look', 'חפש'), true), E.marks().length ? btn('data-tv-open="marks"', t(`Directions (${E.marks().length})`, `כיוונים (${E.marks().length})`)) : '')}${T.err ? late(T.err === 'h' ? t('The heights did not come, so the ground was not looked at.', 'הגבהים לא הגיעו, ולכן פני השטח לא נבדקו.') : NO_NET()) : ''}
        ${T.l ? T.l.length ? T.l.map((x, i) => row(`${TALLW[x.k]()}${x.name ? ` <bdi>${esc(x.name)}</bdi>` : ''}`, [way(T.p, x), x.seen ? t('the ground does not hide it', 'הקרקע אינה מסתירה אותו') : x.seen === false ? t(x.high ? 'the ground hides it' : 'the ground hides its foot; its top may show', x.high ? 'הקרקע מסתירה אותו' : 'הקרקע מסתירה את בסיסו; ראשו עשוי להיראות') : ''], btn(`data-rd-see1="${i}"`, E.marks().some(m => Math.abs(m.lat - x.lat) < 1e-6 && Math.abs(m.lon - x.lon) < 1e-6) ? '✓' : t('I see it', 'אני רואה')))).join('') : `<p>${t('OpenStreetMap has none here.', 'אין כאן ב־OpenStreetMap.')}</p>` : ''}`;
    }

    // ---------- fuel and charging ----------
    const F = { k: 'fuel', l: null, at: 0, busy: false, err: '', line: null, total: 0 };
    // Along the route when there is one, else around the point
    async function fuelGo() {
      const line = !P.at && PL.pts.length > 1 ? E.line() : null, p = point(); Object.assign(F, { busy: true, err: '', l: null, line, p: { lat: p.lat, lon: p.lon }, total: line ? PMKit.length(line) : 0 }); again('fuel');
      try {
        if (line && F.total > 1500000) throw new Error('far'); const bx = line ? PMKit.boxes(line, { pad: 3000, most: 3000 }) : [PMRoute.box([p], 20000)], all = []; F.at = Date.now();
        for (const b of bx) { const q = await E.near(b, line ? b : PMRoute.box([p], 5000), 'fuel'); F.at = Math.min(F.at, q.at); for (const x of q.l) if (!all.some(y => y.k === x.k && PMTravel.meters(x, y) < 15)) all.push(x); }
        F.l = line ? PMKit.along(line, all) : all.map(q => ({ ...q, off: PMTravel.meters(p, q) })).sort((a, b) => a.off - b.off);
      } catch (e) { F.err = e.message === 'far' ? 'far' : 'net'; } F.busy = false; again('fuel'); E.draw();
    }
    // The sheet "Fuel and charging"
    function fuelHtml() {
      const l = F.l?.filter(q => q.k === F.k && !q.priv) || [], g = F.l && F.line ? PMKit.gap(F.total, l) : null;
      return `${seg('data-rd-fk', [['fuel', t('Fuel', 'דלק')], ['ev', t('Charging', 'טעינה')]], F.k)}<p>${!P.at && PL.pts.length > 1 ? `${t('Along your route, to the side up to', 'לאורך הדרך שלך, לצד עד')} <bdi>${fmtDist(2000)}</bdi>` : `${t('Near', 'בקרבת')} ${pointName()}`}</p>${acts(btn(`data-rd-fuel="1"${F.busy ? ' disabled' : ''}`, F.busy ? t('Looking…', 'מחפש…') : t('Look', 'חפש'), true))}
        ${F.err ? late(F.err === 'far' ? t('The route is too long for this.', 'הדרך ארוכה מדי לכך.') : NO_NET()) : ''}${g ? `<p>${l.length ? t('The longest stretch without', 'הקטע הארוך ביותר ללא תחנה') : t('None on the whole way', 'אין אף אחת לאורך כל הדרך')}: <b><bdi>${fmtDist(g.m)}</bdi></b>${l.length ? `, ${t('beginning at', 'החל מ־')} <bdi>${fmtDist(g.from)}</bdi>` : ''}</p>` : ''}
        ${F.l ? l.length ? l.slice(0, 60).map(q => row(`<bdi>${esc(q.name || t('No name', 'ללא שם'))}</bdi>`, [F.line ? `${t('at', 'אחרי')} <bdi>${fmtDist(q.at)}</bdi>${q.off > 150 ? `, <bdi>${fmtDist(q.off)}</bdi> ${t('to the side', 'לצד')}` : ''}` : way(F.p, q), [q.plugs.length ? `<bdi>${esc(q.plugs.join(', '))}</bdi>` : '', q.kw ? `<bdi>${Math.round(q.kw * 10) / 10} kW</bdi>` : '', q.hours ? `<bdi dir="ltr">${esc(q.hours)}</bdi>` : t('hours not recorded', 'השעות לא נרשמו')].filter(Boolean).join(' · ')], btn(`data-rd-fsh="${F.l.indexOf(q)}"`, t('Show', 'הצג')))).join('') : F.line ? '' : `<p>${t('OpenStreetMap has none here.', 'אין כאן ב־OpenStreetMap.')}</p>` : ''}
        ${F.l ? dim(`${t('OpenStreetMap', 'OpenStreetMap')}, ${ago(F.at)}. ${t('It does not know whether one is open, working or free right now. In empty country, call ahead.', 'אין בו מידע אם תחנה פתוחה, תקינה או פנויה כרגע. באזור ריק, כדאי להתקשר מראש.')}`) : ''}`;
    }

    // ---------- one mark: a photo, a word, and its hour ----------
    const M = { id: '', url: '', busy: false, err: '' };
    const mark = () => ST.waypoints.find(w => w.id === M.id);
    // Opens the sheet of a mark, and reads its photo from the phone
    async function markOpen(id) { if (M.url) URL.revokeObjectURL(M.url); Object.assign(M, { id, url: '', err: '' }); ST.mapDrawer = 'mark'; E.render(); const b = mark()?.pic ? await E.store.get(`markpic:${id}`) : null; if (b && M.id === id) { M.url = URL.createObjectURL(b); again('mark'); } }
    // Takes a photo, makes it smaller, and keeps it beside the mark
    async function markPic(f) { const w = mark(); if (!w) return; M.busy = true; M.err = ''; again('mark'); try { const im = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(r => { c.toBlob(r, 'image/jpeg', .85); }); await E.store.set(`markpic:${w.id}`, b); w.pic = true; E.saveMarks(); if (M.url) URL.revokeObjectURL(M.url); M.url = URL.createObjectURL(b); } catch (e) { M.err = t('This picture could not be read.', 'לא ניתן לקרוא את התמונה.'); } M.busy = false; again('mark'); }
    // The sheet of one mark
    function markHtml() {
      const w = mark(); if (!w) return `<p>${t('This mark is gone.', 'הסימון נמחק.')}</p>`; const gone = !PMKit.live(w, Date.now());
      return `<p><b><bdi>${esc(w.name)}</bdi></b><br>${way(E.spot(), w)}${w.t ? `<br><small class="dim">${t('Marked', 'סומן')} ${ago(w.t)}</small>` : ''}</p>${gone ? late(t('It has run out, so it is off the map. Choose another time to bring it back.', 'תוקפו פג, ולכן הוא אינו במפה. בחר זמן אחר כדי להחזירו.')) : ''}
        ${M.url ? `<img class="rd-pic" src="${esc(M.url)}" alt="${t('Your photo of this place', 'התמונה שלך של המקום')}">` : w.pic ? dim(t('The photo is not on this phone.', 'התמונה אינה בטלפון זה.')) : ''}${M.err ? late(esc(M.err)) : ''}<input type="file" id="rd-pic" accept="image/*" hidden aria-label="${t('Choose a photo', 'בחר תמונה')}">${acts(btn(`data-rd-pic="1"${M.busy ? ' disabled' : ''}`, w.pic ? t('Another photo', 'תמונה אחרת') : t('Add a photo', 'הוסף תמונה'), true), w.pic ? btn('data-rd-picx="1"', t('Remove it', 'הסר אותה')) : '')}
        ${fld(t('A note', 'הערה'), `<textarea id="rd-note" rows="3" maxlength="600">${esc(w.note || '')}</textarea>`)}
        <h4>${t('How long it stays on the map', 'כמה זמן הוא נשאר במפה')}</h4>${seg('data-rd-until', [['0', t('Always', 'תמיד')], ['6', t('6 h', '6 שע׳')], ['24', t('1 day', 'יום')], ['168', t('1 week', 'שבוע')]], w.until ? String(w.keep || '') : '0')}${w.until && !gone ? `<p>${t('Until', 'עד')} <bdi>${esc(new Date(w.until).toLocaleString(E.loc(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</bdi></p>` : ''}
        ${acts(btn('data-rd-msee="1"', t('Show on the map', 'הצג במפה')), btn('data-tv-open="waypoints"', t('My places', 'המקומות שלי')))}${dim(t('The photo stays on this phone. It is not part of the copy of your data, nor of a file you share.', 'התמונה נשארת בטלפון זה. היא אינה חלק מן העותק של הנתונים, וגם לא מקובץ שתשתף.'))}`;
    }

    // ---------- a printed map ----------
    const R = { scale: 25000, size: 'A4', wide: false, busy: false, err: '', card: true, feet: null };
    const SIZES = { A4: [210, 297], Letter: [215.9, 279.4] };
    // The map of the sheet: pictures of the base map, a grid of the military system, the route, the card and the marks
    async function paint(c, p, q) {
      const g = c.getContext('2d'), z = q.zoom, [cx, cy] = PMTopo.tileXY(p.lat, p.lon, z), ox = q.w / 2 - cx * 256, oy = q.h / 2 - cy * 256, n = 2 ** z, xy = (la, lo) => { const [x, y] = PMTopo.tileXY(la, lo, z); return [ox + x * 256, oy + y * 256]; }, id = E.layer(p), jobs = []; let miss = 0;
      c.width = q.w; c.height = q.h; g.fillStyle = '#fff'; g.fillRect(0, 0, q.w, q.h);
      for (let x = Math.floor(-ox / 256); x * 256 + ox < q.w; x++) for (let y = Math.floor(-oy / 256); y * 256 + oy < q.h; y++) { if (y < 0 || y >= n) continue; const X = ((x % n) + n) % n, urls = E.tile(id, z, X, y); jobs.push((async () => { for (const u of urls) { const im = await new Promise(r => { const i = new Image(), tm = setTimeout(() => r(null), 20000); i.onload = () => { clearTimeout(tm); r(i); }; i.onerror = () => { clearTimeout(tm); r(null); }; i.src = u; }); if (im) { g.drawImage(im, Math.round(ox + x * 256), Math.round(oy + y * 256), 256, 256); return; } } miss++; })()); }
      await Promise.all(jobs); const all = jobs.length, k = q.w / 190 / 4; g.lineJoin = 'round'; g.lineCap = 'round';
      // the grid, every kilometer, or every ten on a small scale, with its two digits at the edges
      const step = R.scale > 60000 ? 10000 : 1000, u = PMMgrs.toUtm(p.lat, p.lon), text = (s, x, y, size) => { g.font = `600 ${size}px Inter, "Noto Sans Hebrew", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#fff'; g.lineWidth = size / 3; g.strokeText(s, x, y); g.fillStyle = '#111'; g.fillText(s, x, y); };
      if (u && !u.ups) { const half = Math.hypot(q.wide, q.high) / 2, sg = (e0, n0, e1, n1) => { g.beginPath(); for (let i = 0; i <= 8; i++) { const f = PMMgrs.fromUtm({ ...u, east: e0 + (e1 - e0) * i / 8, north: n0 + (n1 - n0) * i / 8 }); if (f) g[i ? 'lineTo' : 'moveTo'](...xy(f.lat, f.lon)); } g.strokeStyle = 'rgba(20,20,120,.55)'; g.lineWidth = Math.max(1, k * .7); g.stroke(); }, two = v => String(Math.floor(v % 100000 / step)).padStart(step === 1000 ? 2 : 1, '0');
        for (let e = Math.ceil((u.east - half) / step) * step; e <= u.east + half; e += step) { sg(e, u.north - half, e, u.north + half); const f = PMMgrs.fromUtm({ ...u, east: e, north: u.north - q.high / 2 }), [x] = f ? xy(f.lat, f.lon) : [-1]; if (x > 20 && x < q.w - 20) { text(two(e), x, q.h - 9 * k, 11 * k); text(two(e), x, 9 * k, 11 * k); } }
        for (let v = Math.ceil((u.north - half) / step) * step; v <= u.north + half; v += step) { sg(u.east - half, v, u.east + half, v); const f = PMMgrs.fromUtm({ ...u, east: u.east - q.wide / 2, north: v }), y = f ? xy(f.lat, f.lon)[1] : -1; if (y > 20 && y < q.h - 20) { text(two(v), 9 * k, y, 11 * k); text(two(v), q.w - 9 * k, y, 11 * k); } } }
      // the route, and the card over it
      const line = (l, col, w, dash) => { if (l.length < 2) return; g.beginPath(); l.forEach((a, i) => g[i ? 'lineTo' : 'moveTo'](...xy(a.lat, a.lon))); g.setLineDash([]); g.strokeStyle = '#fff'; g.lineWidth = w + 2.4 * k; g.stroke(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
      if (PL.pts.length > 1) line(E.line(), '#b3261e', 2.6 * k); const card = R.card ? E.card() : []; line(card, '#111', 1.6 * k, [5 * k, 3 * k]);
      const dot = (a, s, col) => { const [x, y] = xy(a.lat, a.lon); if (x < 0 || y < 0 || x > q.w || y > q.h) return; g.beginPath(); g.arc(x, y, 5 * k, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.4 * k; g.stroke(); if (s) text(s, x, y - 11 * k, 10 * k); };
      card.forEach((a, i) => dot(a, i ? String(i) : t('Start', 'התחלה'), '#111')); ST.waypoints.filter(w => PMKit.live(w, Date.now())).forEach(w => dot(w, w.name.slice(0, 22), '#17743a')); return { all, miss };
    }
    // The direction of the sun at each full hour of today while it is up, for a day with no compass
    function suns(p) { const d = new Date(); d.setMinutes(0, 0, 0); const l = []; for (let h = 0; h < 24; h++) { d.setHours(h); const q = E.sun(p, d.getTime()); if (q && q.alt > 3 && Number.isFinite(q.az)) l.push(`<bdi dir="ltr">${String(h).padStart(2, '0')}:00 ${Math.round(q.az) % 360}°</bdi>`); } return l.length ? `<div class="rd-suns">${t('Sun, from true north, today by this phone’s clock', 'השמש, מן הצפון האמיתי, היום לפי שעון הטלפון')}: ${l.join(' · ')}</div>` : ''; }
    // Makes the sheet and gives it to the phone's printing, where it can also be kept as a PDF
    async function printGo() {
      R.busy = true; R.err = ''; again('print'); const p = P.at || E.center(), s = SIZES[R.size], pw = (R.wide ? s[1] : s[0]) - 20, legs = R.card ? E.cardLines() : [], ph = (R.wide ? s[0] : s[1]) - 20 - 38, mm = [pw, ph], q = PMKit.paper(R.scale, mm, p.lat, { px: 1900, top: E.layerTop(p) }), c = document.createElement('canvas'); let done = null; document.getElementById('rd-paper')?.remove();
      try {
        done = await paint(c, p, q); if (done.miss > done.all * .3) throw new Error('tiles'); const b = PMKit.bar(R.scale, pw, E.miles()), no = E.norths(p), u = PMMgrs.toUtm(p.lat, p.lon), deg = v => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? t('east', 'מזרחה') : t('west', 'מערבה')}`, el = document.createElement('div'); el.id = 'rd-paper'; el.dir = E.rtl() ? 'rtl' : 'ltr';
        el.innerHTML = `<style>@page{size:${R.size === 'A4' ? 'A4' : 'letter'} ${R.wide ? 'landscape' : 'portrait'};margin:10mm}</style><div class="rd-map" style="width:${pw}mm;height:${ph}mm"></div><div class="rd-foot"><div><b dir="ltr">1:${R.scale.toLocaleString('en-US')}</b><i style="width:${b.mm.toFixed(2)}mm"></i><bdi>${b.n.toLocaleString('en-US')} ${E.miles() ? b.m >= 1609 ? t('mi', 'מייל') : t('ft', 'רגל') : t('m', 'מ׳')}</bdi></div><div>${t('Map north is up.', 'צפון המפה למעלה.')} ${Number.isFinite(no.decl) ? `${t('Magnetic north lies', 'הצפון המגנטי')} ${deg(no.decl)} ${t('of it', 'ממנו')}` : ''}${Number.isFinite(no.conv) ? `, ${t('grid north', 'צפון הרשת')} ${deg(no.conv)}` : ''}. ${new Date().toLocaleDateString(E.loc())}</div><div>${u ? `${t('Middle', 'מרכז')}: <bdi dir="ltr">${esc(PMMgrs.formatMgrs(u, 8))}</bdi>, ` : ''}WGS 84. ${t('Grid', 'רשת')}: ${R.scale > 60000 ? '10' : '1'} ${t('km', 'ק״מ')}. ${esc(E.credit(p))}</div></div>${suns(p)}${legs.length ? `<div class="rd-legs"><h1>${t('Route card', 'כרטיס ניווט')}</h1>${legs.map(x => `<p>${esc(x)}</p>`).join('')}</div>` : ''}`;
        el.querySelector('.rd-map').append(c); document.body.append(el); await new Promise(r => { setTimeout(r, 60); }); R.miss = done.miss; if (E.isNative() && E.cp()?.Apps?.print) await E.cp().Apps.print({ name: `${t('Map', 'מפה')} 1-${R.scale}` }); else window.print();
      } catch (e) { R.err = e.message === 'tiles' ? t('The pictures of the map did not come, so there is nothing to print. Another base map or a signal may help.', 'תמונות המפה לא הגיעו, ולכן אין מה להדפיס. מפת בסיס אחרת או קליטה עשויות לעזור.') : t('The phone did not open its printing.', 'הטלפון לא פתח את ההדפסה.'); } R.busy = false; again('print');
    }
    // The sheet "Print the map"
    function printHtml() {
      const p = P.at || E.center(), s = SIZES[R.size], mm = [(R.wide ? s[1] : s[0]) - 20, (R.wide ? s[0] : s[1]) - 58], q = PMKit.paper(R.scale, mm, p.lat, { px: 1900, top: E.layerTop(p) });
      return `<p>${P.at ? `${t('Around', 'סביב')} ${pointName()}` : t('The middle of the map as it stands now', 'מרכז המפה כפי שהוא כעת')}</p><h4>${t('Scale', 'קנה מידה')}</h4>${seg('data-rd-scale', [10000, 25000, 50000, 100000].map(v => [v, `<bdi dir="ltr">1:${v / 1000}k</bdi>`]), R.scale)}<h4>${t('Paper', 'נייר')}</h4>${seg('data-rd-size', [['A4', 'A4'], ['Letter', 'Letter']], R.size)}${sw('data-rd-wide="1"', R.wide, t('On its side', 'לרוחב'))}${E.card().length > 1 ? sw('data-rd-wcard="1"', R.card, t('With the route card', 'עם כרטיס הניווט')) : ''}
        <p>${t('Covers', 'מכסה')} <bdi>${fmtDist(q.wide)} × ${fmtDist(q.high)}</bdi></p>${q.dpi < 100 ? `<p class="small">${t('At this scale the picture of this map is coarse on paper.', 'בקנה מידה זה תמונת המפה גסה על הנייר.')}</p>` : ''}${acts(btn(`data-rd-print="1"${R.busy ? ' disabled' : ''}`, R.busy ? t('Drawing…', 'מצייר…') : t('Print, or keep as PDF', 'הדפס, או שמור כ־PDF'), true))}${R.err ? late(esc(R.err)) : R.miss ? late(t(`${R.miss} squares of the map did not come and are white.`, `${R.miss} ריבועים של המפה לא הגיעו ונשארו לבנים.`)) : ''}
        ${dim(t('In the printing page choose 100% or “actual size”, or the scale will be wrong. Check it with a ruler against the bar under the map.', 'בדף ההדפסה בחר 100% או ״גודל אמיתי״, אחרת קנה המידה יהיה שגוי. בדוק בסרגל מול הקו שמתחת למפה.'))}`;
    }

    // ---------- on the map ----------
    // A line on the map: white below, its color above
    function stroke(g, l, toPx, col, w, dash) { g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...toPx(p.lat, p.lon))); g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = w + 2.5; g.stroke(); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); }
    // A dot with a number or a letter
    function dot(g, p, toPx, s, col) { const [x, y] = toPx(p.lat, p.lon); g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); g.arc(x, y, s ? 11 : 6, 0, Math.PI * 2); g.fill(); g.stroke(); if (s) { g.fillStyle = '#fff'; g.font = '700 12px Inter, "Noto Sans Hebrew", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + .5); } }
    const BAR = ['#8a1f17', '#c75a00', '#c9a400', '#5b9a2f', '#17743a'];
    // Everything of these sheets that stands on the map. What belongs to a sheet is drawn while it is open; what was asked to be shown stays until it is cleared.
    function draw(g, toPx, w, h) {
      const D = ST.mapDrawer, inside = ([x, y]) => x > -20 && y > -20 && x < w + 20 && y < h + 20; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      if (ST.ov.cover) for (const q of V.b.list()) { const [x, y] = toPx(q.lat, q.lon); if (!inside([x, y])) continue; g.fillStyle = q.none ? '#3a3a36' : q.bars == null ? '#55534c' : BAR[q.bars]; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.rect(x - 4, y - 4, 8, 8); g.fill(); g.stroke(); }
      if (D === 'cover') { for (const m of V.masts || []) dot(g, m, toPx, 'A', m.seen ? '#17743a' : m.seen === false ? '#8a1f17' : '#55534c'); if (V.spot?.lat) dot(g, V.spot, toPx, '★', '#1f3f8f'); }
      if (D === 'tall') for (const q of T.l || []) if (inside(toPx(q.lat, q.lon))) dot(g, q, toPx, '▲', q.seen ? '#17743a' : '#55534c');
      if (D === 'outs') { O.dir.forEach(q => { stroke(g, [O.p, q], toPx, q.stop.length ? '#8a1f17' : '#55534c', 1.8, [4, 5]); dot(g, q, toPx, '', '#55534c'); }); O.trail.forEach((q, i) => { stroke(g, q.line, toPx, '#17743a', 3.2); dot(g, q, toPx, String(i + 1), '#17743a'); }); }
      if (D === 'trailfix') { for (const q of Z.h || []) { stroke(g, [q.from, q, q.to], toPx, '#8a4fd0', 5); dot(g, q, toPx, '', '#8a4fd0'); } (Z.l || []).forEach((q, i) => dot(g, q, toPx, String(i + 1), '#17743a')); }
      if (D === 'aim' && A.r && A.p) { const end = k => PMCard.polar(A.from, A.r[k].az, A.r.m); stroke(g, [A.from, A.p], toPx, '#0e0e0d', 2); if (A.r.left) for (const k of ['left', 'right']) stroke(g, [A.from, end(k)], toPx, '#1f3f8f', 2, [6, 5]); if (A.r.attack) dot(g, A.r.attack, toPx, '1', '#17743a'); if (A.r.catch) dot(g, A.r.catch, toPx, '!', '#8a1f17'); dot(g, A.p, toPx, '', '#0e0e0d'); }
      if (F.l && (D === 'fuel' || F.on)) for (const q of F.l) if (q.k === F.k && !q.priv) { if (inside(toPx(q.lat, q.lon))) dot(g, q, toPx, q.k === 'fuel' ? t('F', 'ד') : 'E', q.k === 'fuel' ? '#a85f00' : '#00796b'); }
      g.restore();
    }

    // ---------- the buttons ----------
    function bind(el) {
      // One thing to do for all buttons of a kind, for one field, and going somewhere
      const all = (k, f) => el.querySelectorAll(`[data-rd-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-rd-${k}`), b); }), one = (s, e, f) => { const b = el.querySelector(s); if (b) b[e] = () => f(b); }, walk = p => E.walkTo(p), show = p => E.show(p), redo = k => { again(k); E.draw(); };
      all('point', () => { P.at = E.picked(); ST.pick = null; ST.mapDrawer = 'point'; E.render(); }); all('go', k => { ST.mapDrawer = k; E.render(); });
      // The same sheets opened from the page More speak of oneself, not of a point that was held before
      el.querySelectorAll('.tv-tools [data-tv-open]').forEach(b => { b.addEventListener('click', () => { P.at = null; }, true); });
      all('outs', outGo); all('out', i => walk(O.trail[+i])); all('dir', i => walk(O.dir[+i]));
      all('masts', mastsGo); all('sig', i => walk(V.b.nearest(point(), { least: 1 })[+i])); all('spot', () => walk(V.spot)); all('mast', i => show(V.masts[+i])); all('cov', () => { ST.ov.cover = !ST.ov.cover; E.keep(); redo('cover'); }); all('covx', () => { if (!V.sure) { V.sure = true; setTimeout(() => { V.sure = false; }, 6000); return again(); } V.sure = false; V.b.clear(); E.save('pm-cover', []); redo('cover'); });
      all('pack', packGo);
      all('strail', () => { E.stepTrail(!E.stepTrail()); again(); }); all('brg', bearGo); all('zero', zeroGo); all('high', heightGo); const fix = k => (k[0] === 'b' ? Z.l : Z.h)[+k.slice(1)]; all('fsee', k => { const q = fix(k), d = ST.mapDrawer; show(q); ST.mapDrawer = d; E.render(); }); all('fhere', k => { const q = fix(k); E.stand(q, k[0] === 'b' ? q.err : q.len / 2); show(q); });
      all('tall', tallGo); all('see1', i => { const x = T.l[+i], l = E.marks(), k = l.findIndex(m => Math.abs(m.lat - x.lat) < 1e-6 && Math.abs(m.lon - x.lon) < 1e-6); if (k >= 0) l.splice(k, 1); else if (l.length < 4) l.push({ lat: x.lat, lon: x.lon, brg: null }); redo('tall'); });
      all('chk', checkGo); all('pr', practise); all('prx', practiseEnd);
      all('sh', v => { U.sh = v === '1'; U.r = null; again(); }); all('sun', () => { const q = E.sun(E.spot()); U.r = q ? PMOut.againstSun(E.heading(), q.az, U.sh) : null; again(); });
      one('#rd-err', 'onchange', b => { A.err = b.value === '' ? null : Number(b.value); }); all('aim', aimGo); all('att', () => show(A.r.attack)); all('catch', () => show(A.r.catch));
      all('fk', k => { F.k = k; redo(); }); all('fuel', fuelGo); all('fsh', i => show(F.l[+i]));
      all('mark', markOpen); all('pic', () => el.querySelector('#rd-pic').click()); one('#rd-pic', 'onchange', b => { if (b.files[0]) markPic(b.files[0]); }); all('picx', async () => { const w = mark(); await E.store.del(`markpic:${w.id}`); w.pic = false; E.saveMarks(); if (M.url) URL.revokeObjectURL(M.url); M.url = ''; again(); }); one('#rd-note', 'onchange', b => { const w = mark(); if (w) { w.note = b.value.trim().slice(0, 600); E.saveMarks(); } });
      all('until', v => { const w = mark(), n = Number(v); if (n) { w.until = Date.now() + n * HOUR; w.keep = v; } else { delete w.until; delete w.keep; } E.saveMarks(); redo('mark'); }); all('msee', () => show(mark()));
      all('scale', v => { R.scale = +v; R.miss = 0; again(); }); all('size', v => { R.size = v; again(); }); all('wide', () => { R.wide = !R.wide; again(); }); all('wcard', () => { R.card = !R.card; again(); }); all('print', printGo);
    }
    const SHEETS = { point: [() => t('With this point', 'עם הנקודה הזאת'), pointHtml], outs: [() => t('Ways out', 'דרכי יציאה'), outsHtml], river: [() => t('The river near by', 'הנהר שבסביבה'), riverHtml], tall: [() => t('Landmarks around', 'נקודות ציון בסביבה'), tallHtml], check: [() => t('Check the GPS', 'בדיקת ה־GPS'), checkHtml], cover: [() => t('Where is there a signal', 'היכן יש קליטה'), coverHtml], pack: [() => t('Pack the route', 'אריזת הדרך'), packHtml], ages: [() => t('How old is it', 'בן כמה זה'), agesHtml], slice: [() => t('The ground between', 'פני השטח שביניכם'), sliceHtml], trailfix: [() => t('On a trail, with no GPS', 'על שביל, ללא GPS'), trailfixHtml], sun: [() => t('Direction by the sun', 'כיוון לפי השמש'), sunHtml], aim: [() => t('How not to miss it', 'איך לא להחטיא'), aimHtml], tide: [() => t('Tides', 'גאות ושפל'), tideHtml], fuel: [() => t('Fuel and charging', 'דלק וטעינה'), fuelHtml], mark: [() => t('A place of yours', 'מקום שלך'), markHtml], print: [() => t('Print the map', 'הדפסת המפה'), printHtml] };
    return { SHEETS, bind, draw, cells, state: { P, O, V, K, L, Z, U, A, F, M, R } };
  }
  return { make };
});
