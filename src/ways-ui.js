/*
 * The sheet "Compare ways": several ways between the points of a route, each by its character, drawn together on the map and told by what they are made of.
 * No way is called the best and none is chosen for the user. One that is taken becomes the route, with points on it that can be moved; a piece that was moved is worked out anew by the same character.
 * src/ways-core.js reckons; RouterPlugin.java runs the engine and fetches its areas.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMWaysUI on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMWaysUI = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // A color for each way on the map, and for each kind of ground in its bar
  const COLOR = ['#1f77d0', '#d96b00', '#2c9c4b', '#8a4fd0', '#c2185b', '#0d8f8f', '#8c6d1f', '#5b6b7a'], GROUND = { trail: '#3f9b46', track: '#a9793f', foot: '#8fd19a', steps: '#d9b44a', street: '#9a9a94', main: '#e0563f', motorway: '#8f2a2a', ferry: '#4a90d9', other: '#5b5b57' };
  const LS_ENG = 'pm-travel-engine';

  /*
   * E is what travel-ui.js lends: the route PL, its words t(English, Hebrew), its ways of writing, and what draws and saves.
   */
  function make(E) {
    // W: the ways found (list), the one looked for now (busy), the points they belong to (key), the one that was touched (show), the engine, the areas here (have), their sizes, and the one being fetched (get)
    const { t, esc, PL, fmtDist, fmtAlt, fmtMin } = E, W = { list: [], busy: '', key: '', show: '', eng: '', have: null, room: 0, size: {}, get: null, err: '', turn: 0, heard: false };
    // Draws the page anew and leaves the list where the finger had it
    function again() { const y = document.getElementById('tv-map-drawer')?.scrollTop || 0; E.render(); const d = document.getElementById('tv-map-drawer'); if (d && y) d.scrollTop = y; }
    // What the characters are called, and what each means
    const NAME = {
      trails: [() => t('Trails first', 'שבילים תחילה'), () => t('paths and dirt roads before streets', 'שבילים ודרכי עפר לפני רחובות')], quiet: [() => t('Quiet streets', 'רחובות שקטים'), () => t('away from roads with traffic', 'הרחק מכבישים עם תנועה')],
      gentle: [() => t('Little climbing', 'מעט עליות'), () => t('goes round hills and steps', 'עוקף גבעות ומדרגות')], firm: [() => t('Firm ground', 'קרקע יציבה'), () => t('paved or packed', 'סלולה או כבושה')], marked: [() => t('Waymarked', 'מסומן'), () => t('marked walking routes', 'שבילי הליכה מסומנים')],
      back: [() => t('No highways', 'ללא כבישים מהירים'), () => t('highways only where there is nothing else', 'כביש מהיר רק כשאין ברירה')], free: [() => t('No tolls', 'ללא אגרה'), () => t('keeps off toll roads', 'נמנע מכבישי אגרה')], land: [() => t('Country roads', 'דרכי כפר'), () => t('round towns, past woods, no highways', 'סביב ערים, ליד יערות, ללא כבישים מהירים')],
      paved: [() => t('Paved only', 'סלול בלבד'), () => t('keeps off dirt roads', 'נמנע מדרכי עפר')], moto: [() => t('Motorcycle', 'אופנוע'), () => t('by the rules for motorcycles, few highways', 'לפי הכללים לאופנועים, מעט כבישים מהירים')], scooter: [() => t('Scooter or moped', 'קטנוע'), () => t('no highways, by its speed', 'ללא כבישים מהירים, לפי מהירותו')],
      short: [() => t('Shortest', 'הקצרה ביותר'), () => t('by distance alone, whatever the road', 'לפי המרחק בלבד, בכל דרך שהיא')], lit: [() => t('Lit streets', 'רחובות מוארים'), () => t('where the map has lamps', 'היכן שרשומה תאורה במפה')],
      tour: [() => t('Touring', 'טיול'), () => t('bike paths and side roads', 'שבילי אופניים ודרכים צדדיות')], calm: [() => t('Away from traffic', 'הרחק מתנועה'), () => t('no roads without a place for bikes', 'ללא כבישים שאין בהם מקום לאופניים')], signed: [() => t('Signed routes', 'מסלולים מסומנים'), () => t('keeps to marked cycle routes', 'נצמד למסלולי אופניים מסומנים')],
      road: [() => t('Road bike', 'אופני כביש'), () => t('smooth roads with little traffic', 'כבישים חלקים עם מעט תנועה')], gravel: [() => t('Gravel', 'חצץ'), () => t('dirt roads and quiet pavement', 'דרכי עפר וכבישים שקטים')], mtb: [() => t('Mountain bike', 'אופני הרים'), () => t('trails and dirt roads', 'שבילים ודרכי עפר')],
      steady: [() => t('Steady driving', 'נסיעה רגועה'), () => t('to 90 km/h, sparing fuel', 'עד 90 קמ״ש, חוסך דלק')]
    };
    // What a way is called: by its character, or, from an engine that knows none, by its number and its streets
    const called = e => (e.n ? [() => `${t('Way', 'דרך')} ${e.n}`, () => (e.way.by ? `${t('by', 'דרך')} ${esc(e.way.by)}` : '')] : NAME[e.k]);
    // The kinds of ground in words
    const WORD = { trail: () => t('trail', 'שביל'), track: () => t('dirt road', 'דרך עפר'), foot: () => t('footway', 'מדרכה'), steps: () => t('steps', 'מדרגות'), street: () => t('street', 'רחוב'), main: () => t('main road', 'כביש ראשי'), motorway: () => t('highway', 'כביש מהיר'), ferry: () => t('ferry', 'מעבורת'), other: () => t('other', 'אחר') };
    // On foot, by bicycle or by car, the engine on the phone, and the characters that the chosen engine knows
    const mode = () => (E.byCar() ? 'car' : PL.mode === 'bike' ? 'bike' : 'walk'), P = () => E.cp()?.Router, kinds = () => PMWays.KINDS[mode()].filter(q => (W.eng === 'net' ? q.v : q.set));
    // The points that the user set himself, without those that a way put between them
    const mine = () => PL.pts.filter(p => !p.auto), keyOf = () => `${W.eng}|${shut().map(q => q.id).join()}|${mode()}|${mine().map(p => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`).join(';')}`;
    // What to stay out of: all of it, as the engine on the phone takes it, and for a server only what lies near the points, since its address holds no more
    const shut = () => E.shut?.() || [], flat = () => shut().flatMap(q => q.polys.map(r => r.flat())), close = pts => { const b = PMRoute.box(pts, 3000); let n = 0; return shut().map(q => ({ polys: q.polys.filter(r => r.some(p => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]) && n++ < 50) })).filter(q => q.polys.length); };
    // Can the engine on the phone answer for these points?
    async function phone(pts) { if (!E.isNative() || !P()) return false; if (W.have === null) await look(); return PMWays.areas(pts).every(n => (W.have || []).some(q => q.name === n)); }
    // Its plain way between them
    const quick = async pts => PMWays.fromBrouter((await P().route({ pts: pts.map(p => [p.lat, p.lon]), profile: PMWays.fileOf(mode(), mode() === 'bike' ? PMWays.KINDS.bike[0] : {}), set: {}, other: 0, avoid: flat() })).json);
    // The engine: on the phone where there is one, unless the user chose the other
    const eng = () => W.eng || (W.eng = E.isNative() && P() ? ['net', 'osrm'].find(k => k === E.load(LS_ENG, 'phone')) || 'phone' : E.load(LS_ENG, 'net') === 'osrm' ? 'osrm' : 'net');
    // A size in megabytes
    const mb = b => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

    // ---------- the areas ----------
    // Reads which areas are on the phone. While one comes, its progress is heard.
    async function look() {
      if (!E.isNative() || !P()) { W.have = []; return; }
      if (!W.heard) { W.heard = true; await P().addListener('area', q => { if (q.ok || q.err) { W.get = null; W.err = q.err && q.err !== 'stopped' ? q.err : ''; look().then(() => { again(); if (q.ok && !missing().length && mine().length > 1) run(); }); } else { W.get = q; const b = document.getElementById(`wy-bar-${q.name}`); if (b) b.style.width = `${q.total ? Math.round(q.done / q.total * 100) : 0}%`; } }); }
      try { const r = await P().areas(); W.have = r.list || []; W.room = r.room || 0; if (r.getting && !W.get) W.get = { name: r.getting, done: 0, total: 0 }; } catch (e) { W.have = []; W.err = String(e.message || e); }
    }
    // The areas that this route needs and that are not here
    const missing = () => { const l = mine().length > 1 ? PMWays.areas(mine()) : [PMWays.area(E.center())]; return l.filter(n => !(W.have || []).some(q => q.name === n)); };
    // How large they are: asked once each, by their names alone
    function sizes() { for (const n of missing()) if (W.size[n] === undefined && P()?.size) { W.size[n] = null; P().size({ name: n }).then(r => { W.size[n] = r.bytes; again(); }, () => { delete W.size[n]; W.size[n] = -1; again(); }); } }
    // A square of five degrees, in words: its corners
    const areaSay = n => { const b = PMWays.areaBox(n), f = (v, p, m) => `${Math.abs(v)}°${v < 0 ? m : p}`; return b ? `${f(b[0], 'N', 'S')}–${f(b[2], 'N', 'S')}, ${f(b[1], 'E', 'W')}–${f(b[3], 'E', 'W')}` : n; };
    // The part of the sheet about areas
    function areasHtml() {
      const need = missing(), row = (n, right) => `<div class="wy-area"><span><b dir="ltr">${esc(n)}</b><small dir="ltr">${esc(areaSay(n))}</small></span>${right}</div>`; if (W.have === null) return `<p>${t('Looking at what is on this phone…', 'בודק מה יש בטלפון…')}</p>`; sizes();
      const come = n => (W.get?.name === n ? `<div class="wy-come"><i><b id="wy-bar-${esc(n)}" style="width:${W.get.total ? Math.round(W.get.done / W.get.total * 100) : 0}%"></b></i><button type="button" data-wy-halt="1">${t('Stop', 'עצירה')}</button></div>` : W.size[n] === 0 ? `<small>${t('nothing there, only sea', 'אין שם דבר, רק ים')}</small>` : `<button type="button" class="pri" data-wy-get="${esc(n)}"${W.get ? ' disabled' : ''}>${t('Download', 'הורדה')}${W.size[n] > 0 ? ` <bdi>${mb(W.size[n])}</bdi>` : ''}</button>`);
      return `${need.length ? `<h4>${mine().length > 1 ? t('This route needs', 'לדרך זו נחוץ') : t('For this part of the map', 'לחלק זה של המפה')}</h4>${need.map(n => row(n, come(n))).join('')}<p class="small dim">${t('One download holds all roads and trails of a square of five degrees. After that ways are found with no signal, and no one is told where you go.', 'הורדה אחת מכילה את כל הדרכים והשבילים בריבוע של חמש מעלות. לאחר מכן הדרכים נמצאות ללא רשת, ואיש אינו יודע לאן אתה הולך.')}</p>` : ''}
        ${W.err ? `<p class="tv-late">${W.err === 'room' ? t('Not enough room on the phone.', 'אין די מקום בטלפון.') : t('The download stopped. Press again to go on from there.', 'ההורדה נעצרה. לחץ שוב כדי להמשיך משם.')}</p>` : ''}
        ${W.have.length ? `<details class="about"><summary>${t('Areas on this phone', 'אזורים בטלפון זה')} (${W.have.length}, <bdi>${mb(W.have.reduce((s, q) => s + q.bytes, 0))}</bdi>)</summary>${W.have.map(q => row(q.name, `<small><bdi>${mb(q.bytes)}</bdi>, <bdi>${esc(new Date(q.t).toLocaleDateString())}</bdi></small><button type="button" data-wy-get="${esc(q.name)}"${W.get ? ' disabled' : ''}>${t('Renew', 'חידוש')}</button><button type="button" data-wy-drop="${esc(q.name)}">${t('Delete', 'מחיקה')}</button>`)).join('')}</details>` : ''}`;
    }

    // ---------- the ways ----------
    // One way by one character, by the engine chosen
    async function find(pts, kind, other = 0) {
      if (eng() === 'phone') return PMWays.fromBrouter((await P().route({ pts: pts.map(p => [p.lat, p.lon]), profile: PMWays.fileOf(mode(), kind), set: Object.fromEntries(Object.entries(kind.set).map(([k, v]) => [k, String(v)])), other, avoid: flat() })).json);
      return PMWays.fromValhalla(await E.ask(PMWays.askValhalla(pts, mode(), kind, other, close(pts))), other);
    }
    // Climb and walking time by the same heights as the rest of the map; what the engine says stays where they do not come
    async function measure(way) { if (mode() !== 'walk' || !E.heights) return; try { const step = Math.max(30, way.m / 1500), l = way.line.map(p => ({ lat: p.lat, lon: p.lon, path: true })), r = PMRoute.measure(l, await E.heights(PMRoute.sample(l, step), step), { step }); if (r && r.gap < r.m * .1) { way.up = r.up; way.sec = r.sec; } } catch (e) { /* no heights: the engine's own figures */ } }
    // All characters, one after the other; each is shown as it comes
    async function run() {
      const pts = mine(), me = ++W.turn, far = pts.slice(1).reduce((s, p, i) => s + PMRoute.dist(pts[i], p), 0); W.list = []; W.err = ''; W.none = ''; W.key = keyOf(); W.show = ''; W.far = far > PMWays.FAR[mode()]; if (W.far || pts.length < 2) { W.busy = ''; return again(); }
      if (eng() === 'osrm') { // one question, and all its ways at once
        W.busy = 'osrm'; again(); try { const l = PMWays.fromOsrm(await E.ask(PMWays.askOsrm(pts, mode()))); if (me !== W.turn) return; for (const way of l) { await measure(way); if (me !== W.turn) return; W.list.push({ k: `osrm${W.list.length + 1}`, n: W.list.length + 1, way, other: 0 }); } if (!l.length) W.none = 'none'; } catch (x) { if (me !== W.turn) return; W.none = String(x?.message || x); }
        W.busy = ''; const all = W.list.flatMap(q => q.way.line); if (all.length) E.fit(all); return again();
      }
      for (const kind of kinds()) {
        W.busy = kind.k; again(); const e = { k: kind.k, kind, other: 0 }; try { e.way = await find(pts, kind); if (!e.way) e.err = 'none'; } catch (x) { e.err = String(x?.message || x); } if (me !== W.turn) return;
        if (e.way) { await measure(e.way); if (me !== W.turn) return; const twin = W.list.find(q => q.way && PMWays.same(q.way, e.way)); if (twin) e.twin = twin.k; } W.list.push(e); if (eng() === 'net') await new Promise(r => { setTimeout(r, 1100); }); if (me !== W.turn) return; // the free server asks for no more than one question a second
      }
      W.busy = ''; const all = W.list.filter(q => q.way).flatMap(q => q.way.line); if (all.length) E.fit(all); again();
    }
    // Another way of the same character, that differs from those there
    async function more(k) {
      const e = W.list.find(q => q.k === k); if (!e || W.busy) return; W.busy = k; again(); const me = ++W.turn;
      try { for (let n = e.other + 1; n <= 3; n++) { const way = await find(mine(), e.kind, n); if (me !== W.turn) return; e.other = n; if (way && !W.list.some(q => q.way && PMWays.same(q.way, way))) { await measure(way); if (me !== W.turn) return; e.way = way; e.twin = ''; W.show = k; break; } if (n === 3) e.last = true; else if (eng() === 'net') await new Promise(r => { setTimeout(r, 1100); }); } } catch (x) { e.last = true; } W.busy = ''; again();
    }
    // Takes a way: it becomes the route, and its character is kept for pieces that are moved later
    function take(k) { const e = W.list.find(q => q.k === (W.list.find(x => x.k === k)?.twin || k)); if (!e?.way) return; const own = mine(); PL.pts = PMWays.route(e.way, own); PL.pts.filter(p => !p.auto).forEach((p, i) => { if (own[i]?.pass) p.pass = own[i].pass; }); PL.like = { k, mode: mode(), eng: eng() }; W.list = []; W.show = ''; W.key = ''; E.took(); }
    // Fills the pieces of the route that are not worked out yet, by the character that was taken. Those it cannot fill are left to the map's own way.
    async function fill() {
      const L = PL.like; if (!L || L.mode !== mode() || (L.eng === 'phone' ? !P() : L.mode !== 'bike')) return; const osrm = L.eng === 'osrm', kind = PMWays.KINDS[L.mode].find(q => q.k === L.k); if (!kind && !osrm) return; const own = L.eng === 'phone'; if (own && W.have === null) await look();
      for (let i = 1; i < PL.pts.length; i++) { const a = PL.pts[i - 1], p = PL.pts[i]; if (p.via !== undefined || own && PMWays.areas([a, p]).some(n => !W.have.some(q => q.name === n))) continue; try { const two = [a, p], w = osrm ? PMWays.fromOsrm(await E.ask(PMWays.askOsrm(two, L.mode)))[0] : !own ? PMWays.fromValhalla(await E.ask(PMWays.askValhalla(two, L.mode, kind, 0, close(two)))) : PMWays.fromBrouter((await P().route({ pts: [[a.lat, a.lon], [p.lat, p.lon]], profile: PMWays.fileOf(L.mode, kind), set: Object.fromEntries(Object.entries(kind.set).map(([k, v]) => [k, String(v)])), other: 0, avoid: flat() })).json); if (w && p.via === undefined) { const { lat, lon, ...leg } = PMWays.toPoints(w, a, p, 0)[1]; Object.assign(p, leg); } } catch (e) { /* the map's own way follows */ } }
    }

    // By bicycle the first way is BRouter's or Valhalla's own touring way, until another character is taken
    const like = () => { if (PL.mode === 'bike' && PL.like?.mode !== 'bike') PL.like = { k: 'tour', mode: 'bike', eng: eng() }; };

    // Percent of a whole; what is under one percent is not told
    const pct = (v, m) => Math.round(v / m * 100);
    // What a way is made of, in words and as a bar
    function factsHtml(w) {
      const F = w.facts, li = []; if (F) {
        const g = Object.entries(F.by).sort((a, b) => b[1] - a[1]).filter(([, m]) => pct(m, w.m) >= 1); li.push(g.map(([k, m]) => `<span><i style="background:${GROUND[k]}"></i>${WORD[k]()} <bdi>${pct(m, w.m)}%</bdi></span>`).join(' '));
        li.push(`${t('Ground', 'קרקע')}: ${t('firm', 'יציבה')} <bdi>${pct(F.firm, w.m)}%</bdi>, ${t('soft', 'רכה')} <bdi>${pct(F.soft, w.m)}%</bdi>${pct(F.unsaid, w.m) ? `, ${t('not recorded', 'לא נרשם')} <bdi>${pct(F.unsaid, w.m)}%</bdi>` : ''}`);
        if (mode() !== 'car' && pct(F.marked, w.m)) li.push(`${t('Waymarked', 'מסומן')}: <bdi>${pct(F.marked, w.m)}%</bdi>`); if (F.toll) li.push(`<b class="tv-late">${t('Toll', 'אגרה')}: <bdi>${fmtDist(F.toll)}</bdi></b>`);
        li.push([`${w.turns} ${t('turns', 'פניות')}`, F.lights ? `${F.lights} ${t('traffic lights', 'רמזורים')}` : ''].filter(Boolean).join(', '));
        return `<div class="wy-mix" aria-hidden="true">${g.map(([k, m]) => `<i style="width:${m / w.m * 100}%;background:${GROUND[k]}"></i>`).join('')}</div><ul class="wy-li">${li.map(q => `<li>${q}</li>`).join('')}</ul>`;
      }
      return `<p>${[`${w.turns} ${t('turns', 'פניות')}`, w.toll ? `<b class="tv-late">${t('has a toll', 'יש אגרה')}</b>` : '', w.motorway ? t('uses a highway', 'עובר בכביש מהיר') : '', w.ferry ? t('uses a ferry', 'כולל מעבורת') : ''].filter(Boolean).join(', ')}. ${w.toll === null ? t('This engine says nothing of tolls or of the ground.', 'מנוע זה אינו מוסר דבר על אגרה או על הקרקע.') : t('This engine does not say what the ground is.', 'מנוע זה אינו מוסר מהי הקרקע.')}</p>`;
    }
    // One way in the list
    function wayHtml(e, i) {
      const [name, means] = called(e), w = e.way, on = W.show === e.k; if (e.twin) return `<div class="wy"><div class="wy-head"><i style="background:${COLOR[W.list.findIndex(q => q.k === e.twin)]}"></i><b>${name()}</b></div><p>${t('Here it is the same way as', 'כאן זו אותה דרך כמו')} ${NAME[e.twin][0]()}.</p></div>`;
      return `<div class="wy${on ? ' on' : ''}"><button type="button" class="wy-head" data-wy-show="${e.k}" aria-pressed="${on}"><i style="background:${COLOR[i]}"></i><b>${name()}</b><small>${means()}</small></button>${w ? `<div class="wy-nums"><span><bdi>${fmtDist(w.m)}</bdi></span>${w.up != null ? `<span>↑ <bdi>${fmtAlt(w.up)}</bdi></span>` : ''}${w.sec ? `<span><bdi>${fmtMin(w.sec)}</bdi></span>` : ''}</div>${(l => (l.length ? `<p><b class="tv-late">${t('Goes through what you avoid', 'עובר במה שביקשת להימנע ממנו')}: ${l.map(esc).join(', ')}</b></p>` : ''))(PMTour.broken(w.line, shut()))}${factsHtml(w)}<div class="tv-acts"><button type="button" class="pri" data-wy-take="${e.k}">${t('Use this way', 'השתמש בדרך זו')}</button>${!e.n && !e.last && (eng() === 'phone' || mine().length === 2) ? `<button type="button" data-wy-more="${e.k}"${W.busy ? ' disabled' : ''}>${t('Another like it', 'עוד כזו')}</button>` : ''}</div>` : `<p class="tv-late">${/position not mapped|datafile/.test(e.err) ? t('No road or trail near one of the points.', 'אין דרך או שביל ליד אחת הנקודות.') : /timeout|terminated/.test(e.err) ? t('The search took too long.', 'החיפוש ארך זמן רב מדי.') : /HTTP|fetch|net|resolve/i.test(e.err) ? t('The server did not answer.', 'השרת לא ענה.') : t('No way was found.', 'לא נמצאה דרך.')}</p>`}</div>`;
    }
    // The sheet
    function html() {
      const n = mine().length, net = eng() !== 'phone', osrm = eng() === 'osrm', stale = W.list.length && W.key !== keyOf(); if (stale && !W.busy) { W.list = []; W.show = ''; } if (W.have === null && !net) look().then(again);
      const ready = n > 1 && (net || W.have && !missing().length);
      return `<div class="tv-seg" role="group" aria-label="${t('Who finds the way', 'מי מוצא את הדרך')}"><button type="button" data-wy-eng="phone" aria-pressed="${!net}"${E.isNative() && P() ? '' : ' disabled'}>${t('On this phone', 'בטלפון זה')}</button><button type="button" data-wy-eng="net" aria-pressed="${net && !osrm}">Valhalla</button><button type="button" data-wy-eng="osrm" aria-pressed="${osrm}">OSRM</button></div>
        <p class="small dim">${osrm ? t('OSRM, on the server of OpenStreetMap’s German association. Up to three ways between two points. The points are sent to it, rounded to about 10 m, and it keeps a log of what was asked.', 'OSRM, בשרת של האגודה הגרמנית של OpenStreetMap. עד שלוש דרכים בין שתי נקודות. הנקודות נשלחות אליו, מעוגלות לכ־10 מ׳, והוא שומר יומן של הבקשות.') : net ? t('Valhalla, on the server of OpenStreetMap’s German association. The points of the route are sent to it, rounded to about 10 m.', 'Valhalla, בשרת של האגודה הגרמנית של OpenStreetMap. נקודות הדרך נשלחות אליו, מעוגלות לכ־10 מ׳.') : t('BRouter. Works with no signal, once the area is on the phone.', 'BRouter. פועל ללא רשת, לאחר שהאזור בטלפון.')}</p>
        ${n < 2 ? `<p>${t('Set a start and an end on the map first.', 'סמן תחילה התחלה וסוף במפה.')}</p><div class="tv-acts"><button type="button" class="pri" data-tv-plan="1">${t('Draw a route', 'ציור דרך')}</button></div>` : ''}${net ? '' : areasHtml()}
        ${W.far ? `<p class="tv-late">${t('These points are too far apart for one search. Put a point between them, or a nearer end.', 'הנקודות רחוקות מדי לחיפוש אחד. הוסף נקודה ביניהן, או סוף קרוב יותר.')}</p>` : ''}
        ${ready && !W.list.length && !W.busy ? `<div class="tv-acts"><button type="button" class="pri" id="wy-run">${t('Find ways', 'מצא דרכים')}</button></div>` : ''}
        ${W.list.map(wayHtml).join('')}${W.busy ? `<p role="status">${t('Looking', 'מחפש')}${NAME[W.busy] ? `: ${NAME[W.busy][0]()}` : ''}…</p>` : ''}${W.none && !W.busy && !W.list.length ? `<p class="tv-late">${W.none === 'none' ? t('No way was found.', 'לא נמצאה דרך.') : t('The server did not answer.', 'השרת לא ענה.')}</p>` : ''}
        ${W.list.length ? `<details class="about"><summary>${t('What these say', 'מה זה אומר')}</summary><p>${t('The order means nothing, and no way is called the best. The time is for walking or driving with no stops and no traffic. The ground, the lights and the marks are what volunteers wrote into OpenStreetMap; what they did not write is told as “not recorded”. Water, cliffs, danger areas and land are checked when you use a way.', 'לסדר אין משמעות, ואף דרך אינה מוגדרת כטובה ביותר. הזמן הוא להליכה או לנסיעה ללא עצירות וללא עומס. הקרקע, הרמזורים והסימון הם מה שמתנדבים כתבו ב־OpenStreetMap; מה שלא כתבו מופיע כ„לא נרשם”. מים, מצוקים, אזורי סכנה וקרקע נבדקים כשמשתמשים בדרך.')}</p></details>` : ''}
        <p class="small dim">${t('Map data', 'נתוני מפה')}: © OpenStreetMap contributors, ODbL. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">${t('Report a mistake in the map', 'דיווח על טעות במפה')}</a></p>`;
    }
    // Ties the buttons of the sheet
    function bind(el) {
      const all = (k, f) => el.querySelectorAll(`[data-wy-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-wy-${k}`), b); });
      all('eng', k => { if (W.eng === k) return; W.eng = k; W.turn++; W.busy = ''; W.list = []; E.save(LS_ENG, k); again(); }); all('show', k => { W.show = W.show === k ? '' : k; again(); }); all('take', take); all('more', more);
      all('get', n => { W.err = ''; W.get = { name: n, done: 0, total: 0 }; P().get({ name: n }).catch(e => { W.get = null; W.err = String(e.message || e); again(); }); again(); }); all('halt', () => P().halt()); all('drop', async (n, b) => { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = t('Delete?', 'למחוק?'); return; } await P().drop({ name: n }); await look(); again(); });
      const r = el.querySelector('#wy-run'); if (r) r.onclick = run;
    }
    // Draws the ways over the map; the one that was touched is the thick one and lies on top
    function draw(g, toPx) {
      if (W.key !== keyOf()) return; const l = W.list.map((e, i) => ({ e, i })).filter(q => q.e.way && !q.e.twin).sort((a, b) => (a.e.k === W.show) - (b.e.k === W.show)); g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash([]);
      for (const { e, i } of l) { const on = e.k === W.show; for (const [c, lw] of [['#ffffff', on ? 9 : 6.5], [COLOR[i], on ? 6 : 3.8]]) { g.strokeStyle = c; g.lineWidth = lw; g.globalAlpha = W.show && !on ? .75 : 1; g.beginPath(); e.way.line.forEach((p, j) => { const [x, y] = toPx(p.lat, p.lon); if (j) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } } g.restore();
    }
    return { html, bind, draw, fill, like, run, phone, quick, any: () => W.list.length > 0, state: W };
  }
  return { make };
});
