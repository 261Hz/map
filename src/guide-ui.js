/*
 * Three parts of the map's sheets:
 *   whom to call here and how to tell them the place (country-core.js);
 *   the route in legs by direction and distance, read out by the phone's own voice (speak-core.js, SpeechPlugin.java);
 *   the marked trails round here, from Waymarked Trails (https://waymarkedtrails.org, after OpenStreetMap).
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMGuide on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMGuide = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  /*
   * E is what travel-ui.js lends: its words t(English, Hebrew), its ways of writing, the route PL, and the phone's plugins.
   */
  function make(E) {
    // S: the spoken legs (the list, which one is being said), the phone's network country (net), and the marked trails (trails)
    const { t, esc, PL, ST, fmtDist, fmtAlt, fmtMin, cardinal } = E, S = { l: [], key: '', now: -1, err: '', radio: E.load('pm-travel-radio', false) === true, net: undefined, kind: 'hiking', trails: null, tkey: '', tbusy: false, terr: false };

    // ---------- whom to call, and where I am ----------
    const SERVE = { p: () => t('Police', 'משטרה'), a: () => t('Ambulance', 'אמבולנס'), f: () => t('Fire', 'כיבוי'), r: () => t('Mountain rescue', 'חילוץ בהרים'), m: () => t('Coast guard', 'משמר החופים') };
    // A country's name in the user's language, as the phone knows it
    const land = iso => { try { return new Intl.DisplayNames([E.loc ? E.loc().slice(0, 2) : 'en'], { type: 'region' }).of(iso) || iso; } catch (e) { return iso; } };
    // Asks the phone once which country its network is in
    function askNet() { if (S.net !== undefined) return; S.net = null; const P = E.cp()?.Apps; if (!P?.phone) return; P.phone().then(r => { S.net = (r.net || '').toUpperCase(); if (S.net) E.render(); }, () => {}); }
    // What the country's own writing of a place is called
    const GRID = { os: () => t('Ordnance Survey grid', 'רשת Ordnance Survey'), itm: () => t('Israeli grid (ITM), east / north', 'רשת ישראל (ITM), מזרח / צפון'), lv95: () => t('Swiss grid (LV95)', 'הרשת השוויצרית (LV95)'), gcj: () => t('On maps made in China (GCJ-02)', 'במפות מתוצרת סין (GCJ-02)') };
    // The buttons to call, by the country one is in; when the place is old and the network says another country, both are shown
    function callHtml(spot) {
      const c = PMCountry.at(spot.lat, spot.lon), here = PMCountry.numbers(c?.iso); askNet();
      const btn = l => `<div class="tv-acts gd-call">${l.map(q => `<button type="button" class="${q.for.length ? 'pri' : ''}" data-tv-dial="${q.n}" aria-label="${t('Call', 'חייג')} ${q.n}, ${q.for.map(k => SERVE[k]()).join(', ')}"><bdi>${q.n}</bdi><small>${q.for.length === 3 && q.for.join('') === 'paf' ? t('All services', 'כל השירותים') : q.for.length ? q.for.map(k => SERVE[k]()).join(', ') : t('if no answer', 'אם אין מענה')}</small></button>`).join('')}</div>`, n = S.net, other = n && n !== c?.iso ? PMCountry.numbers(n) : null;
      return `${c ? `<p><b>${esc(land(c.iso))}</b>${spot.saved ? ` <span class="tv-late">${t('by your last known place', 'לפי המקום האחרון הידוע')}</span>` : ''}</p>` : `<p>${t('Open sea or unknown country', 'ים פתוח או מדינה לא ידועה')}</p>`}${btn(here)}
        ${other ? `<p class="tv-late">${t('The phone network is in', 'הרשת הסלולרית היא ב')}${E.he() ? '' : ' '}<b>${esc(land(n))}</b>:</p>${btn(other)}` : ''}`;
    }
    // How the place is told: every way of writing it, the country's own first when there is one
    function whereHtml(spot) {
      const c = PMCountry.at(spot.lat, spot.lon), g = E.grid(spot), own = c && PMCountry.local(c.iso, spot.lat, spot.lon), row = (k, v, x = '') => `<div class="gd-row"><span>${k}</span><b dir="ltr">${esc(v)}</b>${x}</div>`, sends = c ? PMCountry.sends(c.iso) : '';
      return `<div class="gd-where">${row(t('Degrees', 'מעלות'), `${spot.lat.toFixed(5)}, ${spot.lon.toFixed(5)}`)}${own ? row(GRID[own.k](), own.s) : ''}${g ? row(c?.iso === 'US' ? t('US National Grid (ground rescue)', 'US National Grid (חילוץ קרקעי)') : t('Military grid (MGRS)', 'רשת צבאית (MGRS)'), g, `<small dir="ltr">${esc(PMSpeak.spell(g, S.radio))}</small>`) : ''}${row(t('Degrees and minutes (aircraft, boats)', 'מעלות ודקות (כלי טיס ושיט)'), PMCountry.minutes(spot.lat, spot.lon))}${row('Plus Code', PMCountry.plus(spot.lat, spot.lon))}</div>
        <div class="tv-acts"><button type="button" data-gd-place="1">${t('Read my place aloud', 'הקרא את מיקומי')}</button><button type="button" data-tv-drawer="tell">${t('Message for rescuers', 'הודעה למחלצים')}</button></div>
        <details class="about"><summary>${t('How they find you here', 'איך מוצאים אותך כאן')}</summary><p>${sends === 'yes' ? t('In this country a phone sends its place by itself when it calls an emergency number, if the network allows.', 'במדינה זו הטלפון שולח מעצמו את מיקומו בשיחה למספר חירום, אם הרשת מאפשרת.') : sends === 'part' ? t('Here only some call centers receive the place that a phone sends by itself in an emergency call. Say where you are.', 'כאן רק חלק מהמוקדים מקבלים את המיקום שהטלפון שולח מעצמו בשיחת חירום. אמור היכן אתה.') : t('This country is not on the list of those that receive a phone’s place by itself. They may see only the cell tower. Say where you are.', 'מדינה זו אינה ברשימת המדינות שמקבלות את מיקום הטלפון מעצמו. ייתכן שיראו רק את האנטנה. אמור היכן אתה.')} <small>(${t('list of October 2024', 'רשימה מאוקטובר 2024')})</small></p>
        <p>${c?.iso === 'US' ? t('Search and rescue on the ground works by the US National Grid, aircraft by degrees and minutes. On a highway tell the road, the direction and the last mile marker.', 'חילוץ קרקעי עובד לפי US National Grid, וכלי טיס לפי מעלות ודקות. בכביש מהיר מסור את הכביש, הכיוון ואבן המייל האחרונה.') : t('Begin with the town or the road and a landmark, then the numbers above. A numbered rescue sign near you is the surest.', 'התחל ביישוב או בכביש ובנקודת ציון, ואז המספרים שלמעלה. שלט חילוץ ממוספר בקרבתך הוא הבטוח ביותר.')}${own?.k === 'gcj' ? ` ${t('Maps made in China stand some hundreds of meters beside the satellites’ place. For someone who types into such a map give the GCJ-02 numbers, and say that they are.', 'מפות מתוצרת סין מוסטות במאות מטרים ממיקום הלוויינים. למי שמקליד במפה כזו מסור את מספרי GCJ-02, ואמור שאלה הם.')}` : ''}</p></details>`;
    }

    // ---------- the route, leg by leg ----------
    // The legs of the present route; worked out again only when the route or what is known of it changed
    function legs() {
      const r = PL.r; if (!r || PL.pts.length < 2) return []; const line = E.line(), key = `${line.length}|${line[0].lat}|${line[line.length - 1].lon}|${Math.round(r.m)}|${Math.round(r.sec)}|${PL.ways?.length || 0}`; if (key === S.key) return S.l;
      const secs = m => { const p = r.pts; let i = 1; while (i < p.length - 1 && p[i].m < m) i++; const a = p[i - 1], b = p[i]; return a.sec + (b.sec - a.sec) * Math.max(0, Math.min(1, (m - a.m) / Math.max(.01, b.m - a.m))); };
      S.key = key; S.l = PMSpeak.legs(line, { ways: PL.ways, norths: E.norths, secs, ele: E.byCar() ? null : p => (PL.h ? PL.h(p.lat, p.lon) : NaN), off: Math.max(25, r.m / 250) }); return S.l;
    }
    // The features in the user's language
    const FEAT = { stream: () => t('stream', 'נחל'), canal: () => t('canal', 'תעלה'), river: () => t('river', 'נהר'), cliff: () => t('cliff', 'מצוק'), shore: () => t('shoreline', 'קו מים'), road: () => t('road', 'כביש'), track: () => t('dirt road', 'דרך עפר') }, feat = q => `${FEAT[q.k]()}${q.name ? ` <bdi>${esc(q.name)}</bdi>` : ''}`;
    // How a leg is said, with the grid of its end
    const words = (l, i) => PMSpeak.say(l, i + 1, { north: E.north(), mils: ST.mil, radio: S.radio, grid: E.grid({ lat: l.to.lat, lon: l.to.lon, acc: 8 }) });
    // The sheet "By azimuth and distance"
    function legsHtml() {
      const l = legs(); if (!l.length) return `<p>${t('Draw a route first.', 'סמן תחילה דרך.')}</p>`; const nn = E.north();
      return `<div class="tv-acts"><button type="button" class="pri" data-gd-say="all">${S.now >= 0 ? t('Stop', 'עצור') : t('Read aloud', 'הקרא')}</button></div><button type="button" class="tv-sw" data-gd-radio="1" aria-pressed="${S.radio}"><span>${t('Radio sounds: niner, fife, tree', 'הגייה לרדיו: niner, fife, tree')}</span><i></i></button>${S.err ? `<p class="tv-late">${S.err}</p>` : ''}
        <ol class="gd-legs">${l.slice(0, 80).map((q, i) => `<li class="${S.now === i ? 'on' : ''}"><button type="button" data-gd-say="${i}"><b><bdi>${E.az(Number.isFinite(q.az[nn]) ? q.az[nn] : q.az.true, Number.isFinite(q.az[nn]) ? nn : 'true')}</bdi>, <bdi>${fmtDist(q.m)}</bdi></b>${q.sec ? `<small><bdi>${fmtMin(q.sec)}</bdi>${Math.abs(q.climb) >= 10 ? `, ${q.climb > 0 ? '↑' : '↓'} <bdi>${fmtAlt(Math.abs(q.climb))}</bdi>` : ''}</small>` : ''}
          ${q.rail ? `<small>${t('Beside you', 'לצדך')}, ${q.rail.side === 'left' ? t('left', 'משמאל') : t('right', 'מימין')}: ${feat(q.rail)}</small>` : ''}${q.over.map(o => `<small>${t('Cross', 'חצה')} ${feat(o)} ${t('at', 'אחרי')} <bdi>${fmtDist(o.m)}</bdi></small>`).join('')}${q.stop ? `<small>${t('Gone too far if you reach', 'עברת את הנקודה אם הגעת ל')}${E.he() ? '־' : ' '}${feat(q.stop)} (<bdi>${fmtDist(q.stop.m)}</bdi>)</small>` : ''}</button></li>`).join('')}</ol>${l.length > 80 ? `<p>${t('The first 80 legs are shown.', 'מוצגים 80 הקטעים הראשונים.')}</p>` : ''}
        <p class="small dim">${t('The direction and length of each leg are straight; the trail itself bends between them by up to', 'הכיוון של כל קטע ישר; השביל עצמו מתפתל ביניהם עד')} <bdi>${fmtDist(Math.max(25, PL.r.m / 250))}</bdi>. ${PL.ways ? t('Streams, roads and cliffs are those of OpenStreetMap.', 'נחלים, דרכים ומצוקים לפי OpenStreetMap.') : t('Streams, roads and cliffs were not checked.', 'נחלים, דרכים ומצוקים לא נבדקו.')} ${t('The voice speaks English.', 'הקול מדבר אנגלית.')}</p>`;
    }

    // ---------- the voice ----------
    // Says sentences one after the other, by the phone's voice. each(i) is told which one begins, and -1 at the end
    async function speak(list, each) {
      const P = E.cp()?.Speech; S.err = ''; try { await hush(); } catch (e) { /* nothing was being said */ }
      if (E.isNative() && P) { if (!S.ear) { S.ear = true; await P.addListener('at', q => S.each?.(q.i)); } S.each = each; try { await P.say({ list }); } catch (e) { S.err = t('This phone has no English voice. It can be added in Android’s settings, under Text-to-speech.', 'אין בטלפון קול באנגלית. אפשר להוסיפו בהגדרות Android, תחת המרת טקסט לדיבור.'); each(-1); } return; }
      if (typeof speechSynthesis === 'undefined') { S.err = t('There is no voice here.', 'אין כאן קול.'); return each(-1); } list.forEach((s, i) => { const u = new SpeechSynthesisUtterance(s); u.lang = 'en-US'; u.onstart = () => each(i); u.onend = () => { if (i === list.length - 1) each(-1); }; speechSynthesis.speak(u); });
    }
    // Stops the voice
    async function hush() { S.each = null; if (E.isNative()) await E.cp()?.Speech?.stop(); else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); }

    // ---------- the marked trails ----------
    const KINDS = [['hiking', () => t('Walking', 'הליכה')], ['cycling', () => t('Cycling', 'אופניים')], ['mtb', () => t('Mountain bike', 'אופני הרים')]], GROUP = { INT: () => t('international', 'בינלאומי'), NAT: () => t('national', 'ארצי'), REG: () => t('regional', 'אזורי'), LOC: () => t('local', 'מקומי') };
    // Asks for the trails of the part of the map in view, its corners rounded, once for every part
    function trailsSoon() {
      if (ST.quiet) return;
      const b = E.view(), key = `${S.kind}|${b.map(v => v.toFixed(2)).join()}`; if (S.tbusy || S.tkey === key) return; S.tkey = key; S.tbusy = true; S.trails = null; S.terr = false;
      E.trails(S.kind, b).then(l => { if (S.tkey === key) S.trails = l; }, () => { S.terr = true; }).then(() => { S.tbusy = false; if (ST.mapDrawer === 'trails') E.render(); });
    }
    // The sheet "Marked trails"
    function trailsHtml() {
      trailsSoon(); const on = ST.ov.trails; return `<button type="button" class="tv-sw" data-gd-trails="1" aria-pressed="${!!on}"><span>${t('Show on the map', 'הצג במפה')}</span><i></i></button><div class="tv-seg" role="group">${KINDS.map(([k, n]) => `<button type="button" data-gd-kind="${k}" aria-pressed="${S.kind === k}">${n()}</button>`).join('')}</div>
        ${S.tbusy ? `<p role="status">${t('Looking…', 'מחפש…')}</p>` : S.terr ? `<p><b class="tv-late">${t('Waymarked Trails did not answer.', 'Waymarked Trails לא ענה.')}</b></p><div class="tv-acts"><button type="button" data-gd-again="1">${t('Try again', 'נסה שוב')}</button></div>` : S.trails?.length ? `<ul class="tv-list">${S.trails.map(q => `<li><b><bdi>${esc(q.name || q.ref || t('no name', 'ללא שם'))}</bdi></b>${q.ref && q.name ? ` (<bdi>${esc(q.ref)}</bdi>)` : ''}<br><small>${[GROUP[q.group]?.() || '', q.sign ? `${t('sign', 'סימון')}: <bdi>${esc(q.sign)}</bdi>` : ''].filter(Boolean).join(', ')}</small></li>`).join('')}</ul>` : `<p>${t('No marked trail on the map in this view. Unmarked paths may still be there.', 'אין שביל מסומן במפה בתצוגה זו. ייתכן שיש שבילים לא מסומנים.')}</p>`}
        <p class="small dim">${t('Signed routes that volunteers entered into OpenStreetMap, by Waymarked Trails (CC BY-SA). Needs a signal.', 'מסלולים מסומנים שמתנדבים הזינו ל־OpenStreetMap, מאת Waymarked Trails (CC BY-SA). דרושה קליטה.')}</p>`;
    }

    // What the buttons of these parts do
    function bind(el) {
      const all = (s, f) => el.querySelectorAll(s).forEach(b => { b.onclick = () => f(b); }), again = () => { const y = document.getElementById('tv-map-drawer')?.scrollTop || 0; E.render(); const d = document.getElementById('tv-map-drawer'); if (d) d.scrollTop = y; };
      all('[data-gd-say]', b => { const v = b.dataset.gdSay; if (v === 'all' && S.now >= 0) { S.now = -1; hush(); return again(); } const l = legs().slice(0, 80), from = v === 'all' ? 0 : Number(v), list = v === 'all' ? l.map(words) : [words(l[from], from)]; speak(list, i => { S.now = i < 0 ? -1 : from + i; if (ST.mapDrawer === 'legs') again(); }).then(() => { if (S.err) again(); }); });
      all('[data-gd-radio]', () => { S.radio = !S.radio; E.save('pm-travel-radio', S.radio); again(); });
      all('[data-gd-place]', () => { const p = E.spot(), g = E.grid(p), [a, o] = [p.lat, p.lon].map(v => PMSpeak.spell(Math.abs(v).toFixed(5), S.radio)); speak([`My position. Latitude ${a} degrees ${p.lat < 0 ? 'south' : 'north'}. Longitude ${o} degrees ${p.lon < 0 ? 'west' : 'east'}.${g ? ` Grid ${PMSpeak.spell(g, S.radio)}.` : ''}`], () => {}).then(() => { if (S.err) { E.tell(S.err); } }); });
      all('[data-gd-kind]', b => { S.kind = b.dataset.gdKind; ST.trailKind = S.kind; again(); }); all('[data-gd-trails]', () => { ST.ov.trails = !ST.ov.trails; E.keep(); again(); }); all('[data-gd-again]', () => { S.tkey = ''; again(); });
    }
    // Something that cannot wait for a tap: it breaks off what is being read. Gives the reason when there is no voice, or ''
    async function tellNow(list) { if (S.now >= 0) { S.now = -1; if (ST.mapDrawer === 'legs') E.render(); } await speak(list, () => {}); return S.err; }
    return { callHtml, whereHtml, legsHtml, trailsHtml, bind, hush, tellNow, state: S };
  }
  return { make };
});
