/*
 * Where you are and which way you face, in numbers. Two things are made here:
 *   the panel under the map: the position in large letters, and up to six numbers that the user chooses in Settings;
 *   the page Position, in four parts: position, direction, satellites, sensors.
 * travel-ui.js holds what the phone measures and gives it to make(E); nothing is measured here.
 * Every number that is missing is shown as a line, never as zero, and a saved place is never shown as if the GPS had said it.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMPosition on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMPosition = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NONE = '—';
  // How a position can be written, and which numbers stand under the map until the user chooses others
  const FORMATS = ['dec', 'dms', 'grid', 'utm'], FIRST = ['head', 'speed', 'height', 'sats', 'acc', 'light'], MOST = 9;
  // The parts of the page
  const PARTS = ['pos', 'dir', 'sat', 'sig', 'sen'];

  /*
   * Satellites counted one by one. Android lists a satellite once for each frequency that is heard, so a list of 40 signals may be 25 satellites.
   * Returns {heard, used, both: heard on two frequencies, mean: strength of those in use, sys: one row for each system}.
   */
  function count(sats, bandOf, names) {
    const all = new Map();
    for (const s of sats || []) {
      const key = `${s.c}:${s.id}`, q = all.get(key) || { c: s.c, used: false, bands: new Set(), cn0: null };
      q.used ||= !!s.used;
      const b = bandOf(s.mhz, s.c); if (b) q.bands.add(/^(L5|E5a|B2a)$/.test(b) ? 5 : 1);
      if (s.cn0 > 0) q.cn0 = Math.max(q.cn0 ?? 0, s.cn0); // the stronger of its signals
      all.set(key, q);
    }
    const l = [...all.values()], mean = v => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null), sys = new Map();
    for (const q of l) { const k = names[q.c] ? q.c : 0, r = sys.get(k) || { c: k, name: names[k] || '', heard: 0, used: 0, both: 0, cn: [] }; r.heard++; r.used += q.used; r.both += q.bands.size > 1; if (q.cn0) r.cn.push(q.cn0); sys.set(k, r); }
    return {
      heard: l.length, used: l.filter(q => q.used).length, both: l.filter(q => q.bands.size > 1).length, mean: mean(l.filter(q => q.used && q.cn0).map(q => q.cn0)),
      sys: [...sys.values()].map(({ cn, ...r }) => ({ ...r, mean: mean(cn) })).sort((a, b) => b.used - a.used || b.heard - a.heard)
    };
  }

  // What the user chose, made fit to use: an unknown word from an old copy is dropped
  function prefsOf(saved) {
    const tiles = Array.isArray(saved?.tiles) ? [...new Set(saved.tiles)].filter(k => typeof k === 'string') : FIRST;
    return { pos: FORMATS.includes(saved?.pos) ? saved.pos : 'dec', tiles: tiles.slice(0, MOST), place: ['two', 'one', 'none'].includes(saved?.place) ? saved.place : 'two', top: ['strip', 'dial', 'none'].includes(saved?.top) ? saved.top : 'strip', btns: saved?.btns !== false };
  }

  /*
   * E is what travel-ui.js lends: its state ST, its host, its words t(English, Hebrew) and its ways of writing distances, heights and times.
   */
  function make(E) {
    const { t, esc, ST, host, fmtDist, fmtAlt, fmtSpeed, fmtDeg, fmtSigned, fmtTime, fmtMin, cardinal, turnTo, turnWords } = E;
    // The systems by name, and the satellites as they are now
    const names = PMTravel.CONSTEL, sats = () => count(ST.sats, PMTravel.bandOf, names);
    // The position, but only when the GPS gave it
    const live = spot => !spot.saved;
    // A direction with its letters: 64° NE
    const dir = (d, letters = true) => (Number.isFinite(d) ? `${Math.round(d) % 360}°${letters ? ` ${cardinal(d)}` : ''}` : NONE);
    // A number with its unit, or a line when there is none
    const num = (v, dec, unit) => (Number.isFinite(v) ? `${v.toFixed(dec)} ${unit}` : NONE);
    // An error of measurement, in feet or meters
    const near = m => (Number.isFinite(m) ? `±${host().us ? `${Math.round(m * 3.28084)}\u00a0${t('ft', 'רגל')}` : `${m < 10 ? m.toFixed(1) : Math.round(m)}\u00a0${t('m', 'מ׳')}`}` : NONE);
    // Joins the pieces that exist
    const join = l => l.filter(Boolean).join(', ');
    // How long ago the position was taken
    const age = spot => { const s = live(spot) && spot.t ? Math.max(0, Math.round((Date.now() - spot.t) / 1000)) : null; return s == null ? '' : s < 60 ? t(`${s} s ago`, `לפני ${s} שנ׳`) : t(`${fmtMin(s)} ago`, `לפני ${fmtMin(s)}`); };
    // Angle from true to magnetic north: from the phone when it says, else from the world model
    const declOf = spot => (Number.isFinite(ST.ori.declination) ? ST.ori.declination : E.wmmNow(spot)?.D ?? null);
    // The way one faces, and where that is known from
    function facing(spot) {
      const h = E.activeHeading(spot), byWay = Number.isFinite(h) && h === spot.bearing && h !== ST.ori.heading, kept = !byWay && Number.isFinite(h) && h !== ST.ori.heading; // kept: from the last drive, by the gyroscope
      const mag = Number.isFinite(h) && Number.isFinite(declOf(spot)) ? ((h - declOf(spot)) % 360 + 360) % 360 : null;
      return { h, byWay, kept, mag, err: byWay ? spot.bacc : kept ? null : E.errOf(ST.ori) };
    }

    // ---------- how the satellites give a position ----------
    // Each satellite once, with its measured distance, and how well those in use are spread
    const spread = () => { const l = PMCrossing.join(ST.sats, ST.meas), used = l.filter(q => q.used); return { l, used, dop: PMCrossing.dop(used) }; };
    // The satellites in the sky, as travel-ui.js draws them. `tall` fills the room of the compass page.
    const picHtml = tall => `${tall ? '<div class="tv-dial">' : ''}<canvas id="tv-skyplot" ${tall ? 'data-flex-h="1"' : 'data-h="300"'} role="img" aria-label="${t('The satellites as they stand over you', 'הלוויינים כפי שהם עומדים מעליך')}"></canvas>${tall ? '</div>' : `<p class="small dim">${t('The middle is straight up, the rim is the horizon. Full: used. Hollow: only heard. Gold ring: second frequency.', 'האמצע הוא ישר למעלה, והשפה היא האופק. מלא: בשימוש. חלול: רק נקלט. טבעת זהב: תדר שני.')}</p>`}`;
    /*
     * How strongly each satellite is heard, one line for each: its system and number, a bar, and the measured strength in dB-Hz on the first and on the second frequency.
     * The bars run from 0 to 55, about the strongest that a phone hears. A full bar is a satellite in use.
     */
    function barsHtml() {
      const all = new Map();
      for (const s of ST.sats) { const k = `${s.c}:${s.id}`, q = all.get(k) || { c: s.c, id: s.id, el: s.el, used: false, a: null, b: null }, second = s.mhz > 0 && s.mhz < 1300; q.used ||= !!s.used; if (s.cn0 > 0) q[second ? 'b' : 'a'] = Math.max(q[second ? 'b' : 'a'] ?? 0, s.cn0); all.set(k, q); }
      const l = [...all.values()].map(q => ({ ...q, top: Math.max(q.a ?? 0, q.b ?? 0) })).filter(q => q.top).sort((x, y) => x.c - y.c || y.top - x.top);
      return l.map(q => { const st = E.constelStyle(q.c); return `<div class="ps-bar"><span>${esc(names[q.c] || t('Other', 'אחר'))} ${esc(q.id)}</span><i${q.used ? '' : ' class="off"'}><u style="width:${Math.min(100, q.top / 55 * 100).toFixed(0)}%;--c:${st.color}"></u></i><b dir="ltr">${[q.a, q.b].map(v => (v == null ? NONE : v.toFixed(0))).join(' / ')}</b></div>`; }).join('');
    }
    // Android's own sources of positions, each with its error, and how far it stands from where the satellites alone put the phone
    const SOURCES = { gps: () => t('Satellites alone (GPS)', 'לוויינים בלבד (GPS)'), network: () => t('Wi-Fi and cell (network)', 'Wi-Fi ואנטנות (רשת)'), fused: () => t('All together (fused)', 'הכול יחד (fused)'), own: () => t('Worked out here from raw distances', 'חושב כאן מהמרחקים הגולמיים'), radio: () => t('Worked out here from Wi-Fi, Bluetooth and cell signals', 'חושב כאן מאותות Wi-Fi, Bluetooth וסלולר'), web: () => t('beaconDB, when it was asked', 'beaconDB, כשנשאל') };
    /*
     * Whether the GPS can be believed: what was compared and what came out, in numbers. A comparison that could not be made says so.
     */
    function trustRows() {
      const v = E.trust(), a = v.air, say = { ok: v.apart != null ? t('No differences', 'אין הפרשים') : t('Not compared', 'לא הושווה'), doubt: t('Differences found', 'נמצאו הפרשים'), bad: t('Differences found', 'נמצאו הפרשים') }[v.k], by = { gps: t('map uses GPS', 'המפה לפי GPS'), net: t('map uses Wi-Fi and cell', 'המפה לפי Wi-Fi ואנטנות'), own: t('map uses the raw satellite distances', 'המפה לפי מרחקי הלוויינים'), last: t('map uses the last matching position', 'המפה לפי המיקום התואם האחרון') }[v.by];
      return [
        [t('GPS check', 'בדיקת GPS'), null], [t('Result', 'תוצאה'), say, by],
        [t('Distance from Wi-Fi/cell', 'מרחק מ־Wi-Fi ומאנטנות'), v.apart != null ? fmtDist(v.apart) : NONE, v.apart != null ? '' : t('needs both, within a minute', 'דרושים שניהם, בתוך דקה')],
        [t('Set by another app', 'נקבע ביישום אחר'), v.mock ? t('Yes', 'כן') : t('No', 'לא'), t('as Android marks it (mock location)', 'לפי סימון של אנדרואיד (mock location)')],
        [t('Distance from the raw satellite position', 'מרחק מהמיקום לפי הלוויינים'), v.raw != null ? fmtDist(v.raw) : NONE, v.raw != null ? '' : t('worked out when shown, or when something differs', 'מחושב כשהוא מוצג, או כשנמצא הפרש')],
        [t('Against its own speed', 'מול המהירות שלו'), v.small ? v.small.k === 'stuck' ? t('Stands still', 'עומד') : fmtDist(v.small.m) : t('Agrees', 'תואם'), t('a move that the speed does not explain', 'תזוזה שהמהירות אינה מסבירה')],
        [t('Jump', 'קפיצה'), v.jump ? t('Yes', 'כן') : t('No', 'לא'), t('over 350 m/s', 'מעל 350 מ׳ בשנייה')],
        [t('GPS time against the phone', 'שעת ה־GPS מול הטלפון'), Number.isFinite(v.skew) ? `${fmtSigned(Math.abs(v.skew) < .05 ? 0 : v.skew, 1)} ${t('s', 'שנ׳')}` : NONE, t('flagged over 10 s', 'מסומן מעל 10 שנ׳')],
        [t('Receiver', 'המקלט'), a ? `${(a.agc - a.was).toFixed(1).replace('-', '−')} dB` : v.ready ? t('Steady', 'יציב') : NONE, a ? (a.k === 'jam' ? t('gain and strength fell together; possible interference', 'ההגבר והעוצמה ירדו יחד; ייתכנה הפרעה') : t('gain fell, strength rose; possible nearby transmitter', 'ההגבר ירד והעוצמה עלתה; ייתכן משדר קרוב')) : v.ready ? '' : t('needs a minute of listening', 'דרושה דקה של האזנה')]
      ];
    }
    /*
     * The position by steps: whether it runs, how long a step is and who says so, and how far one went since the last known place.
     */
    function walkRows() {
      const w = E.walk(), l = w.len, no = !E.isNative() ? t('only in the Android app', 'רק ביישום האנדרואיד') : w.ok?.asking ? '' : w.ok && !w.ok.available ? t('this phone has no step sensor', 'אין בטלפון חיישן צעדים') : !w.on ? t('needs permission', 'דרושה הרשאה') : '';
      return [
        [t('Position by steps', 'מיקום לפי צעדים'), null],
        [t('Step sensor', 'חיישן צעדים'), w.on ? t('On', 'פועל') : t('Off', 'כבוי'), no || t('used when there is no GPS', 'בשימוש כשאין GPS')],
        [t('Step length', 'אורך צעד'), l ? (host().us ? `${(l.len * 39.3701).toFixed(0)} ${t('in', 'אינץ׳')}` : `${(l.len * 100).toFixed(0)} ${t('cm', 'ס״מ')}`) : NONE, l ? `±${(l.rel * 100).toFixed(0)}%, ${l.by === 'gps' ? t('measured by GPS', 'נמדד לפי GPS') : t('from your pace count', 'לפי ספירת הצעדים שהוזנה')}` : t('walk 100 m straight with GPS, or enter paces on the Route card', '100 מ׳ הליכה ישרה עם GPS, או הזנת צעדים בכרטיס הניווט')],
        [t('Since the last position', 'מאז המיקום האחרון'), w.on && w.from ? t(`${w.steps} steps`, `${w.steps} צעדים`) : NONE, w.from?.ride ? t('last position was at vehicle speed; steps are not used', 'המיקום האחרון היה במהירות נסיעה; הצעדים אינם בשימוש') : w.blind ? t(`${w.blind} without a direction, added to the error`, `${w.blind} ללא כיוון, נוספו לטעות`) : w.at ? fmtDist(w.at.m) : '']
      ];
    }
    // The three sources as lines of the page
    function sourceRows() {
      const g = ST.sources.gps, old = p => { const q = Math.max(0, Math.round((Date.now() - p.t) / 1000)); return q > 15 ? t(`${fmtMin(q)} old`, `לפני ${fmtMin(q)}`) : ''; };
      return Object.entries(SOURCES).filter(([k]) => ST.sources[k] || k !== 'radio' && k !== 'web').map(([k, n]) => { const p = ST.sources[k], d = p && g && k !== 'gps' ? PMTravel.meters(g, p) : null; return [n(), p ? near(p.acc) : NONE, p ? join([d != null && (d < 1 ? t('same place as GPS', 'באותו מקום כמו GPS') : `${fmtDist(d)} ${cardinal(PMTravel.bearingTo(g, p))} ${t('of GPS', 'מה־GPS')}`), old(p)]) : k === 'own' ? E.own().say : t('has not answered', 'לא ענה')]; });
    }
    // A word on how well the satellites are spread, by the usual table of ratings for dilution of precision
    const dopWord = d => (d <= 1 ? t('ideal', 'מיטבי') : d <= 2 ? t('excellent', 'מצוין') : d <= 5 ? t('good', 'טוב') : d <= 10 ? t('moderate', 'בינוני') : d <= 20 ? t('fair', 'חלש') : t('poor', 'גרוע'));
    // The face Satellites of the compass, under its heading
    const faceHtml = () => `${picHtml(true)}<p id="ps-face" class="tv-status">${faceSay()}</p>`;
    // Its line of numbers: how many, how well spread, how good the position is
    function faceSay() { const q = sats(), d = spread().dop, a = E.baseSpot(); return q.heard ? join([t(`${q.used} of ${q.heard} satellites used`, `${q.used} מתוך ${q.heard} לוויינים בשימוש`), d && `${t('spread', 'פיזור')} ${d.h.toFixed(1)} (${dopWord(d.h)})`, live(a) && near(a.acc)]) : t('No satellites heard yet. Best outdoors.', 'עוד לא נקלטו לוויינים. עדיף בחוץ.'); }
    // Brings that face up to date
    function faceUpdate() { E.drawSkyplot(); put(document.getElementById('ps-face'), faceSay()); }

    // ---------- the panel under the map ----------
    /*
     * Every number that can stand there: its name, the part of the page that a tap opens, and what it says, as [value, line below].
     */
    const TILES = {
      head: [() => t('Heading', 'כיוון'), 'dir', s => { const f = facing(s); return [dir(f.h), f.h == null ? t('no compass yet', 'אין מצפן עדיין') : join([f.byWay ? t('as you move', 'לפי התנועה') : f.kept ? t('kept since you stopped', 'נשמר מאז העצירה') : f.mag != null && `${t('mag.', 'מגנטי')} ${dir(f.mag, false)}`, Number.isFinite(f.err) && `±${Math.round(f.err)}°`])]; }],
      speed: [() => t('Speed', 'מהירות'), 'pos', s => [live(s) ? fmtSpeed(s.speed) : NONE, !live(s) ? t('no GPS yet', 'אין GPS עדיין') : Number.isFinite(s.bearing) && s.speed > .3 ? `${t('toward', 'לכיוון')} ${dir(s.bearing)}` : t('standing', 'עומד')]],
      height: [() => t('Height', 'גובה'), 'pos', s => [live(s) ? fmtAlt(E.datumOf(s).altMsl) : NONE, live(s) && Number.isFinite(s.vacc) ? near(s.vacc) : t('above the sea', 'מעל הים')]],
      sats: [() => t('Satellites', 'לוויינים'), 'sat', () => { const q = sats(); return [q.heard ? `${q.used} / ${q.heard}` : NONE, q.heard ? t('used / heard', 'בשימוש / נקלטו') : t('none heard yet', 'עוד לא נקלטו')]; }],
      acc: [() => t('GPS error', 'טעות GPS'), 'pos', s => [live(s) ? near(s.acc) : NONE, age(s) || t('no GPS yet', 'אין GPS עדיין')]],
      light: [() => t('Daylight', 'אור יום'), 'dir', s => { const q = E.light(s); return q ? [fmtMin(q.left / 1000), `${{ day: t('to sunset', 'עד השקיעה'), dusk: t('to dark', 'עד החושך'), night: t('to first light', 'עד האור'), dawn: t('to sunrise', 'עד הזריחה') }[q.k]} ${fmtTime(q.ms)}`] : [NONE, t('no sunset here today', 'אין כאן שקיעה היום')]; }],
      sun: [() => t('Sun', 'שמש'), 'dir', s => { const q = E.sunAtSpot(s.lat, s.lon); return [dir(q?.az), Number.isFinite(q?.alt) ? (q.alt >= 0 ? t(`${Math.round(q.alt)}° high`, `בגובה ${Math.round(q.alt)}°`) : t(`${Math.round(-q.alt)}° below`, `${Math.round(-q.alt)}° מתחת לאופק`)) : '']; }],
      moon: [() => t('Moon', 'ירח'), 'dir', s => { const q = host().moon?.(s.lat, s.lon, Date.now()); return [dir(q?.az), Number.isFinite(q?.alt) ? (q.alt >= 0 ? t(`${Math.round(q.alt)}° high`, `בגובה ${Math.round(q.alt)}°`) : t(`${Math.round(-q.alt)}° below`, `${Math.round(-q.alt)}° מתחת לאופק`)) : '']; }],
      clock: [() => t('Time', 'שעה'), 'dir', () => [fmtTime(Date.now()), new Date().toLocaleDateString(E.he?.() ? 'he-IL' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' })]],
      decl: [() => t('Declination', 'נטייה מגנטית'), 'dir', s => { const d = declOf(s); return [Number.isFinite(d) ? `${Math.abs(d).toFixed(1)}°` : NONE, Number.isFinite(d) ? (d < 0 ? t('west', 'מערבה') : t('east', 'מזרחה')) : '']; }],
      baro: [() => t('Pressure', 'לחץ אוויר'), 'sen', () => { const b = pressure(); return [Number.isFinite(b) ? E.fmtPress(b) : NONE, Number.isFinite(host().baro?.trend3h) ? t(`${E.fmtPress(host().baro.trend3h, true)} in 3 h`, `${E.fmtPress(host().baro.trend3h, true)} ב־3 שע׳`) : '']; }],
      track: [() => t('Track', 'מסלול'), 'trk', () => { const q = PMTravel.trackStats(ST.rec.pts); return [q.points > 1 ? fmtDist(q.distanceM) : NONE, q.points > 1 ? PMTravel.formatDuration(q.durationMs) : t('not recording', 'לא מוקלט')]; }],
      start: [() => t('To the start', 'אל ההתחלה'), 'trk', s => { const g = E.guideNow(s); return g.ok ? [fmtDist(g.directM), g.directM >= 3 ? dir(g.directBearing) : t('you are there', 'אתה שם')] : [NONE, t('not set', 'לא נקבעה')]; }]
    };
    // The pressure of the air, from the barometer or from the list of sensors
    const pressure = () => host().baro?.p ?? host().sensors?.env?.pressure;
    let prefs = prefsOf(E.load());
    // Changes the choice and keeps it
    function setPrefs(p) { prefs = prefsOf({ ...prefs, ...p }); prefs.tiles = prefs.tiles.filter(k => TILES[k]); E.save(prefs); return prefs; }
    // The numbers that were chosen, as [key, name, value, line below]
    const tilesNow = spot => prefs.tiles.filter(k => TILES[k]).map(k => [k, TILES[k][0](), ...TILES[k][2](spot)]);

    // A place written in one of the four ways
    function written(p, how, accM) {
      if (how === 'dms') return `${PMTravel.formatDMS(p.lat, true)} ${PMTravel.formatDMS(p.lon, false)}`;
      const u = PMMgrs.toUtm(p.lat, p.lon);
      if (how === 'grid') return u ? PMMgrs.formatMgrs(u, accM || 8) : NONE;
      if (how === 'utm') return u ? `${u.zone}${u.band} ${Math.round(u.east)}E ${Math.round(u.north)}N` : NONE;
      return PMTravel.formatLatLon(p.lat, p.lon, accM || 10);
    }
    /*
     * The two lines over the numbers: the place, written as the user likes it, and below it the grid, or the degrees when the grid is above.
     * When the map was moved by hand it is the middle of the map that is written, and it says so.
     */
    function headNow(spot, center) {
      const p = center || spot, acc = center ? 8 : E.datumOf(spot).accM, below = prefs.pos === 'grid' ? 'dec' : 'grid';
      return { main: written(p, prefs.pos, acc), below: written(p, below, acc), note: center ? t('Middle of the map', 'מרכז המפה') : live(spot) ? near(spot.acc) : spot.net ? `Wi-Fi ${near(spot.acc)}` : spot.raw ? t(`raw ${near(spot.acc)}`, `גולמי ${near(spot.acc)}`) : spot.steps ? t(`by steps${Number.isFinite(spot.acc) ? ` ${near(spot.acc)}` : ''}`, `לפי צעדים${Number.isFinite(spot.acc) ? ` ${near(spot.acc)}` : ''}`) : t('not live', 'לא חי') };
    }
    // The panel, whole
    function panelHtml(spot, center) {
      const h = headNow(spot, center);
      const open = ST.tilesOpen; // closed there is only the place; the rest on a tap
      return `<div class="ps-top">${prefs.place === 'none' ? '<span class="ps-head"></span>' : `<button type="button" class="ps-head${prefs.place === 'one' ? ' one' : ''}" id="ps-head" aria-label="${t('Your position. Open to share it', 'המיקום שלך. פתח כדי לשתף')}"><b dir="ltr" style="--n:${h.main.length}${prefs.btns ? '' : ';--r:56px'}">${esc(h.main)}</b><span><bdi dir="ltr">${esc(h.below)}</bdi><bdi>${esc(h.note)}</bdi></span></button>`}${prefs.btns ? '' : `<button type="button" id="ps-btns" aria-label="${t('Show the buttons', 'הצג את הכפתורים')}"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`}${prefs.tiles.length ? `<button type="button" id="ps-more" aria-expanded="${!!open}" aria-label="${open ? t('Hide the numbers', 'הסתר את המספרים') : t('Show the numbers', 'הצג את המספרים')}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${open ? 'm5 9 7 7 7-7' : 'm5 15 7-7 7 7'}"/></svg></button>` : ''}</div>
        ${open && prefs.tiles.length ? `<div class="ps-tiles" id="tv-map-stats">${tilesNow(spot).map(([k, n, v, s]) => `<button type="button" data-ps-tile="${k}"><span class="k">${n}</span><b${String(v).length > 10 ? ' class="long"' : ''}><bdi>${esc(v)}</bdi></b><small>${esc(s)}</small></button>`).join('')}</div>${prefs.btns ? `<div class="ps-foot"><button type="button" id="ps-choose">${t('Choose numbers', 'בחירת המספרים')}</button><button type="button" id="ps-btns">${t('Hide the buttons', 'הסתר את הכפתורים')}</button></div>` : ''}` : ''}`;
    }
    // Writes into an element only when the words changed, so that a screen reader is not told the same thing again
    const put = (e, v) => { if (e && e.textContent !== String(v)) e.textContent = v; };
    // Brings the panel up to date without making it anew
    function panelUpdate(spot, center) {
      const el = document.getElementById('ps-head'); if (!el?.querySelector) return;
      const h = headNow(spot, center), two = el.querySelectorAll('span bdi'); put(el.querySelector('b'), h.main); put(two[0], h.below); put(two[1], h.note);
      for (const [k, , v, s] of tilesNow(spot)) { const b = document.querySelector(`[data-ps-tile="${k}"]`); put(b?.querySelector('b bdi'), v); put(b?.querySelector('small'), s); }
    }

    // ---------- the page ----------
    /*
     * Each part gives: big, its chief number; sub, a line below; rows, as [name, value, note]. A row whose value is null is a heading.
     */
    const SAY = {
      pos(spot) {
        const D = E.datumOf(spot), on = live(spot), g = E.guideNow(spot);
        return {
          big: written(spot, prefs.pos, D.accM), sub: on ? t(`GPS good to ${near(spot.acc)}, ${age(spot)}`, `דיוק GPS ${near(spot.acc)}, ${age(spot)}`) : `${E.sourceSay(spot)}.`,
          rows: [
            ...trustRows(), ...walkRows(), [t('Where each source puts you', 'היכן ממקם אותך כל מקור'), null], ...sourceRows(),
            [t('Written in other ways', 'בכתיבים אחרים'), null],
            ...FORMATS.filter(f => f !== prefs.pos).map(f => [{ dec: t('Degrees', 'מעלות'), dms: t('Degrees, minutes, seconds', 'מעלות, דקות, שניות'), grid: t('Grid (MGRS, USNG)', 'רשת (MGRS)'), utm: 'UTM' }[f], written(spot, f, D.accM), '']),
            [t('Height', 'גובה'), null],
            [t('Above the sea', 'מעל הים'), on ? fmtAlt(D.altMsl) : NONE, on && Number.isFinite(spot.vacc) ? near(spot.vacc) : ''],
            [t('As the GPS measures it', 'כפי שה־GPS מודד'), on ? fmtAlt(D.altHae) : NONE, t('from the WGS 84 ellipsoid', 'מהאליפסואיד WGS 84')],
            [t('Between the two', 'ההפרש ביניהם'), num(D.geoidN, 1, t('m', 'מ׳')), t('geoid EGM96', 'גיאואיד EGM96')],
            [t('Movement', 'תנועה'), null],
            [t('Speed', 'מהירות'), on ? fmtSpeed(spot.speed) : NONE, on && Number.isFinite(spot.sacc) ? `±${fmtSpeed(spot.sacc)}` : ''],
            [t('Moving toward', 'נע לכיוון'), on ? dir(spot.bearing) : NONE, on && Number.isFinite(spot.bacc) ? `±${Math.round(spot.bacc)}°` : t('known only while moving', 'ידוע רק בתנועה')],
            [t('From the start', 'מההתחלה'), g.ok ? fmtDist(g.directM) : NONE, g.ok && g.directM >= 3 ? `${t('back:', 'חזרה:')} ${dir(g.directBearing)}` : ''],
            ...(ST.lastReasons.length && on ? [[t('Low confidence', 'אמינות נמוכה'), ST.lastReasons.join(', '), t('trees, buildings and echoes can do this', 'עצים, בניינים והחזרי אות גורמים לזה')]] : [])
          ]
        };
      },
      dir(spot) {
        const o = ST.ori, f = facing(spot), decl = declOf(spot), w = E.wmmNow(spot), conv = E.gridConvAt(spot), sun = E.sunAtSpot(spot.lat, spot.lon), moon = host().moon?.(spot.lat, spot.lon, Date.now());
        const expF = o.expField ?? (w ? w.F / 1000 : null), expI = o.expDip ?? w?.I, ew = v => (Number.isFinite(v) ? `${Math.abs(v).toFixed(1)}° ${v < 0 ? t('west', 'מערב') : t('east', 'מזרח')}` : NONE);
        // Where a light of the sky stands, or that it is down
        const up = q => (Number.isFinite(q?.alt) ? (q.alt >= 0 ? t(`${Math.round(q.alt)}° above the horizon`, `${Math.round(q.alt)}° מעל האופק`) : t(`${Math.round(-q.alt)}° below the horizon`, `${Math.round(-q.alt)}° מתחת לאופק`)) : '');
        return {
          big: dir(f.h), sub: f.h == null ? t('The compass is not running yet.', 'המצפן עוד לא פועל.') : f.byWay ? t('By the way you move, from the satellites.', 'לפי התנועה, מהלוויינים.') : f.kept ? t('The way you drove, kept by the gyroscope since you stopped.', 'כיוון הנסיעה, נשמר בג׳ירוסקופ מאז העצירה.') : Number.isFinite(f.err) ? t(`Compass, good to about ±${Math.round(f.err)}°.`, `מצפן, בדיוק של כ־±${Math.round(f.err)}°.`) : t('Compass. Its error is not known yet: turn the phone in a figure 8.', 'מצפן. הטעות עוד לא ידועה: סובבו את הטלפון בצורת 8.'),
          rows: [
            [t('The way you face, counted from', 'הכיוון שלך, נמדד מ'), null],
            [t('True north', 'הצפון האמיתי'), dir(f.h, false), ''], [t('Magnetic north', 'הצפון המגנטי'), dir(f.mag, false), t('as a needle shows', 'כפי שמחט מראה')],
            [t('Grid north', 'צפון הרשת'), f.h != null && conv != null ? dir((f.h - conv + 360) % 360, false) : NONE, t('for a paper map', 'למפת נייר')],
            [t('Toward', 'לכיוון'), null],
            [t('Sun', 'שמש'), dir(sun?.az), up(sun)], [t('Moon', 'ירח'), dir(moon?.az), up(moon)],
            [t('The magnetic field', 'השדה המגנטי'), null],
            [t('Declination', 'נטייה מגנטית'), ew(decl), t('true to magnetic', 'מהאמיתי למגנטי')], [t('Grid to magnetic', 'מהרשת למגנטי'), w && conv != null ? ew(w.D - conv) : NONE, ''],
            [t('Strength', 'עוצמה'), num(o.field, 1, 'µT'), Number.isFinite(expF) ? t(`should be ${expF.toFixed(1)}`, `אמורה להיות ${expF.toFixed(1)}`) : ''],
            [t('Slope into the ground', 'שיפוע אל האדמה'), fmtDeg(o.dip, 0), Number.isFinite(expI) ? t(`should be ${expI.toFixed(0)}°`, `אמור להיות ${expI.toFixed(0)}°`) : ''],
            [t('Magnetic storm', 'סערה מגנטית'), Number.isFinite(host().kp?.kp) ? `Kp ${host().kp.kp.toFixed(1)}` : NONE, t('a storm begins at 5', 'סערה מתחילה ב־5')],
            [t('Phone tilt', 'הטיית הטלפון'), null],
            [t('Front to back', 'קדימה ואחורה'), fmtDeg(o.pitch, 0), ''], [t('Side to side', 'לצדדים'), fmtDeg(o.roll, 0), ''], [t('Sensor grade', 'ציון החיישן'), o.accuracy != null ? `${o.accuracy} / 3` : NONE, '']
          ]
        };
      },
      sat() {
        const q = sats(), S = spread(), km = S.used.filter(x => x.km).map(x => x.km).sort((a, b) => a - b), k = ST.clock, m = PMTravel.gnssSummary(ST.sats, { meas: ST.meas, clock: ST.clock }, ST.nav), gain = band => { const l = ST.meas.filter(x => Number.isFinite(x.agc) && (x.mhz < 1300) === (band === 5)).map(x => x.agc); return l.length ? `${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)} dB` : NONE; }, check = typeof PMGnss !== 'undefined' && ST.sats.length && host().skyline ? PMGnss.check(ST.sats, host().skyline)?.say : '';
        return {
          big: q.heard ? t(`${q.used} of ${q.heard}`, `${q.used} מתוך ${q.heard}`) : NONE, sub: q.heard ? t('satellites used, of those heard.', 'לוויינים בשימוש, מאלה שנקלטו.') + (check ? ` ${check}` : '') : E.isNative() ? t('Listening. Best outdoors or at a window.', 'מאזין. עדיף בחוץ או ליד חלון.') : t('Satellites are shown only in the Android app.', 'לוויינים מוצגים רק ביישום האנדרואיד.'),
          rows: q.heard ? [
            [t('By system', 'לפי מערכת'), null],
            ...q.sys.map(s => [s.name || t('Other', 'אחר'), t(`${s.used} of ${s.heard}`, `${s.used} מתוך ${s.heard}`), join([s.mean != null && `${s.mean.toFixed(0)} dB-Hz`, s.both && t(`${s.both} on two bands`, `${s.both} בשני תדרים`)])]),
            [t('The receiver', 'המקלט'), null],
            [t('Signal, those in use', 'עוצמה, אלה שבשימוש'), num(q.mean, 1, 'dB-Hz'), t('on average', 'בממוצע')],
            [t('On two frequencies', 'בשני תדרים'), String(q.both), 'L1 + L5'],
            [t('Error, sideways', 'טעות לצדדים'), near(ST.fix?.acc), t('68 of 100 times', '68 מתוך 100 פעמים')], [t('Error, in height', 'טעות בגובה'), near(ST.fix?.vacc), ''],
            [t('Worked out here from raw distances', 'חושב כאן מהמרחקים הגולמיים'), null],
            [t('Position error', 'טעות המיקום'), E.own().r?.acc != null ? near(E.own().r.acc) : NONE, E.own().say], [t('From the phone’s own GPS position', 'ממיקום ה־GPS של הטלפון'), ST.sources.own && ST.sources.gps ? fmtDist(PMTravel.meters(ST.sources.gps, ST.sources.own)) : NONE, ''],
            [t('How good the crossing is', 'איכות החיתוך'), null],
            [t('Spread, sideways (HDOP)', 'פיזור לצדדים (HDOP)'), S.dop ? S.dop.h.toFixed(1) : NONE, S.dop ? dopWord(S.dop.h) : t('four satellites are needed', 'דרושים ארבעה לוויינים')],
            [t('Spread, in height (VDOP)', 'פיזור בגובה (VDOP)'), S.dop ? S.dop.v.toFixed(1) : NONE, S.dop ? dopWord(S.dop.v) : ''], [t('Spread, all (PDOP)', 'פיזור כולל (PDOP)'), S.dop ? S.dop.p.toFixed(1) : NONE, ''],
            [t('Nearest satellite', 'הלוויין הקרוב'), km.length ? `${Math.round(km[0]).toLocaleString('en-US')} km` : NONE, km.length ? t(`distance measured for ${km.length} of ${S.used.length}`, `נמדד מרחק ל־${km.length} מתוך ${S.used.length}`) : t('no distances from this phone yet', 'עוד אין מרחקים מהטלפון')],
            [t('Farthest satellite', 'הלוויין הרחוק'), km.length ? `${Math.round(km[km.length - 1]).toLocaleString('en-US')} km` : NONE, ''],
            [t('What was measured', 'מה נמדד'), null],
            [t('Raw measurements', 'מדידות גולמיות'), String(m.measCount), m.adrValidCount ? t(`carrier phase good on ${m.adrValidCount}`, `פאזת נושא תקינה ב־${m.adrValidCount}`) : ''],
            [t('Receiver gain, L1 and L5', 'הגבר המקלט, L1 ו־L5'), `${gain(1)}, ${gain(5)}`, t('AGC. It falls when there is a strong signal near by', 'AGC. הוא יורד כשיש אות חזק בסביבה')],
            [t('Clock error, drift', 'סחיפת השעון'), num(k?.driftNsS, 1, 'ns/s'), ''], [t('Messages from satellites', 'הודעות מהלוויינים'), String(m.navCount), '']
          ] : []
        };
      },
      sig() {
        const q = E.sig(), k = q.ok, far = q.list.filter(e => e.d).length;
        return {
          big: q.on ? t(`${q.list.length} heard`, `${q.list.length} נקלטו`) : t('Off', 'כבוי'),
          sub: !E.isNative() ? t('Only in the Android app.', 'רק ביישום האנדרואיד.') : k && !k.bad && !k.location ? t('Location permission is needed.', 'דרושה הרשאת מיקום.') : k?.bad ? t('The phone did not start it.', 'הטלפון לא הפעיל את זה.') : !q.on ? t('Wi-Fi, Bluetooth and cell transmitters around you, how far they are, and where they put you.', 'משדרי Wi-Fi, Bluetooth וסלולר בסביבה, מרחקם, והיכן הם ממקמים אותך.') : [t(`${far} with a distance.`, `${far} עם מרחק.`), !k.wifi && t('Wi-Fi is off.', 'ה־Wi-Fi כבוי.'), !k.rtt ? t('This phone cannot measure Wi-Fi distance.', 'הטלפון אינו יכול למדוד מרחק ב־Wi-Fi.') : !k.nearby && t('Measuring Wi-Fi distance needs the Nearby devices permission.', 'מדידת מרחק ב־Wi-Fi דורשת הרשאה למכשירים בקרבת מקום.'), !q.live && t('Positions need live GPS.', 'למיקומים דרוש GPS חי.')].filter(Boolean).join(' '),
          rows: []
        };
      },
      sen() {
        const b = host().baro, v = host().sensors?.env, o = ST.ori, p = pressure();
        return {
          big: Number.isFinite(p) ? E.fmtPress(p) : NONE, sub: b?.say?.txt || (Number.isFinite(p) ? t('Air pressure where the phone is.', 'לחץ האוויר במקום הטלפון.') : t('No barometer has answered.', 'שום ברומטר לא ענה.')),
          rows: [
            [t('Air', 'אוויר'), null],
            [t('Change in 3 hours', 'שינוי ב־3 שעות'), Number.isFinite(b?.trend3h) ? E.fmtPress(b.trend3h, true) : NONE, t('climbing or driving changes it too', 'גם עלייה או נסיעה משנות אותו')],
            [t('Temperature', 'טמפרטורה'), num(v?.temp, 1, '°C'), ''], [t('Humidity', 'לחות'), Number.isFinite(v?.humidity) ? `${Math.round(v.humidity)}%` : NONE, ''],
            [t('Light and magnet', 'אור ומגנט'), null],
            [t('Light', 'אור'), Number.isFinite(v?.light) ? `${Math.round(v.light)} lx` : NONE, ''], [t('Magnetic field', 'שדה מגנטי'), num(o.field, 1, 'µT'), ''],
            [t('Sensors in this phone', 'חיישנים בטלפון'), host().sensors?.count ? String(host().sensors.count) : NONE, t('a line means that the phone has none, or has not answered', 'קו פירושו שאין בטלפון חיישן כזה, או שלא ענה')]
          ]
        };
      }
    };
    // The parts by name, for the buttons at the top
    const NAME = { pos: () => t('Position', 'מיקום'), dir: () => t('Direction', 'כיוון'), sat: () => t('Satellites', 'לוויינים'), sig: () => t('Signals', 'אותות'), sen: () => t('Sensors', 'חיישנים') };

    // The tables with everything that the receiver gives, for whoever wants them
    function rawHtml() {
      const name = c => esc(names[c] || c), f = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : NONE);
      const table = (head, rows) => (rows.length ? `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td dir="ltr">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="small dim">${t('Nothing yet.', 'עוד אין.')}</p>`);
      return `<h4>${t('Every signal', 'כל האותות')}</h4>${table([t('System', 'מערכת'), t('No.', 'מס׳'), t('Band', 'תדר'), t('Direction', 'כיוון'), t('Height', 'גובה'), 'dB-Hz', t('Used', 'בשימוש')], ST.sats.slice(0, 80).map(s => [name(s.c), esc(s.id), esc(PMTravel.bandOf(s.mhz, s.c) || NONE), fmtDeg(s.az), fmtDeg(s.el), f(s.cn0, 1), s.used ? '✓' : '']))}
        <h4>${t('Raw measurements', 'מדידות גולמיות')}</h4>${table([t('System', 'מערכת'), t('No.', 'מס׳'), 'MHz', t('Code', 'קוד'), 'dB-Hz', t('Distance, km', 'מרחק, ק״מ'), t('Rate, m/s', 'קצב, מ/ש'), t('Carrier, m', 'נושא, מ׳'), t('Carrier state', 'מצב הנושא'), t('Time lock', 'נעילת זמן')], ST.meas.slice(0, 80).map(m => [name(m.c), esc(m.id), f(m.mhz, 1), esc(m.code || NONE), f(m.cn0, 1), Number.isFinite(m.range) ? `${(m.range / 1000).toFixed(1)} ±${f(m.rangeUnc, 1)} m` : NONE, `${f(m.rate, 2)} ±${f(m.rateUnc, 2)}`, `${f(m.adr, 1)} ±${f(m.adrUnc, 2)}`, esc(PMTravel.decodeAdrState(m.adrState).join(' ') || NONE), esc(PMTravel.decodeGnssState(m.state).join(' ') || NONE)]))}
        <h4>${t('Messages from satellites', 'הודעות מהלוויינים')}</h4>${table([t('System', 'מערכת'), t('No.', 'מס׳'), t('Kind', 'סוג'), t('How many', 'כמה')], ST.nav.map(n => [name(n.c), esc(n.id), esc(n.type), n.count]))}`;
    }
    // The rows as they are drawn
    const rowsHtml = rows => rows.map(([n, v, s]) => (v === null ? `<h3>${n}</h3>` : `<div class="ps-row"><span>${n}</span><b dir="auto"><bdi>${esc(v)}</bdi></b><small>${esc(s)}</small></div>`)).join('');
    // Each transmitter: its name, distance, direction and strength, and how the distance is known. A tap marks it on the map.
    function sigHtml() {
      const q = E.sig(), how = { measured: t('measured', 'נמדד'), range: t('from its position', 'לפי מיקומו'), level: t('from its position', 'לפי מיקומו'), told: t('position it reports', 'המיקום שהוא מדווח'), power: t('by strength', 'לפי עוצמה') }, gen = { lte: '4G', nr: '5G', wcdma: '3G', gsm: '2G' };
      return q.list.slice(0, 40).map(e => {
        const name = e.name || (e.kind === 'bt' ? e.beacon || 'Bluetooth' : t('No name', 'ללא שם')), id = e.kind === 'cell' ? [gen[e.k], e.site != null ? `${t('site', 'אתר')} ${e.site}` : e.pci != null ? `PCI ${e.pci}` : '', e.used ? t('in use', 'בשימוש') : ''] : [e.kind === 'bt' ? 'Bluetooth' : e.mhz > 5925 ? '6 GHz' : e.mhz > 4900 ? '5 GHz' : '2.4 GHz', `…${String(e.id).slice(-5)}`];
        // why it has no place on the map, or why there is no distance
        const place = e.at ? '' : e.changes ? t('changing address, not positioned', 'כתובת משתנה, ללא מיקום') : e.out ? t('owner opted out of mapping', 'הבעלים ביקש לא למפות') : '', no = e.kind === 'cell' ? t('no distance from the network', 'הרשת לא מסרה מרחק') : e.kind === 'bt' ? t('does not say how strongly it sends', 'אינו מוסר את עוצמת השידור') : t('not heard just now', 'לא נקלט כרגע');
        const m = !e.d ? NONE : e.d.how === 'power' ? `≈ ${fmtDist(e.d.m)}` : `${fmtDist(e.d.m)}${Number.isFinite(e.d.err) ? ` ±${fmtDist(e.d.err)}` : ''}`, body = `<span><b><bdi>${esc(name)}</bdi></b><small>${id.filter(Boolean).map(x => `<bdi>${esc(x)}</bdi>`).join(', ')}</small></span><span class="r"><b><bdi>${esc(m)}</bdi></b><small>${[e.az != null && `<bdi>${esc(dir(e.az))}</bdi>`, e.at?.two && t('one of two sides', 'אחד משני צדדים'), e.d ? (e.d.guess ? t('by strength, its power not told', 'לפי עוצמה, הספקו לא נמסר') : how[e.d.how]) : no, e.d?.how === 'power' && `<bdi>${fmtDist(e.d.lo)}–${fmtDist(e.d.hi)}</bdi>`, place, e.dbm != null && `<bdi>${Math.round(e.dbm)} dBm</bdi>`].filter(Boolean).join(', ')}</small></span>`;
        return e.d || e.at ? `<button type="button" class="ps-sig${e.id === q.show ? ' on' : ''}" data-ps-sig="${esc(e.id)}">${body}</button>` : `<div class="ps-sig">${body}</div>`;
      }).join('') || (q.on ? `<p class="small dim">${t('Listening. Android allows four Wi-Fi scans in two minutes.', 'מאזין. אנדרואיד מתיר ארבע סריקות Wi-Fi בשתי דקות.')}</p>` : '');
    }
    // Where the signals put the phone: by the transmitters whose place is known, and by beaconDB when it was asked
    function sigAtHtml() {
      const q = E.sig(), row = (n, v, s) => `<div class="ps-row"><span>${n}</span><b dir="auto"><bdi>${esc(v)}</bdi></b><small>${s}</small></div>`; if (!q.on) return ''; const ago = p => p && Date.now() - p.t < 60000, off = p => { const f = E.baseSpot(); return f.saved ? '' : t(`, ${fmtDist(PMTravel.meters(f, p))} from the GPS`, `, ${fmtDist(PMTravel.meters(f, p))} מה־GPS`); };
      return `${row(t('Position by signals', 'מיקום לפי אותות'), ago(q.at) ? `±${fmtDist(q.at.acc)}` : NONE, ago(q.at) ? `${q.at.n === 1 ? t('near the one transmitter known here', 'ליד המשדר היחיד שידוע כאן') : t(`from ${q.at.n} transmitters`, `לפי ${q.at.n} משדרים`)}${off(q.at)}` : t('no transmitter here has a known place yet; walk about with GPS and they are learned', 'אף משדר כאן עדיין אינו ידוע; הליכה בסביבה עם GPS מלמדת את מקומם'))}${q.web ? row('beaconDB', ago(q.webAt) ? `±${fmtDist(q.webAt.acc)}` : NONE, { busy: t('asking…', 'שואל…'), ok: ago(q.webAt) ? off(q.webAt).replace(/^, /, '') : t('answered a while ago', 'ענה לפני זמן מה'), none: t('does not know these transmitters', 'אינו מכיר את המשדרים האלה'), few: t('needs two access points or a cell site', 'דרושות שתי נקודות גישה או אתר סלולרי'), err: t('did not answer', 'לא ענה') }[q.web]) : ''}`;
    }
    // The page. `ST.posPart` is the part that is open.
    function html(spot) {
      const k = PARTS.includes(ST.posPart) ? ST.posPart : 'pos', q = SAY[k](spot);
      const v = E.trust(), alt = k === 'pos' && v.k !== 'ok' ? (v.by === 'gps' ? (v.apart != null ? ['net', t('Use Wi-Fi/cell', 'שימוש ב־Wi-Fi ובאנטנות')] : null) : ['gps', t('Use GPS', 'שימוש ב־GPS')]) : null;
      const w = E.walk(), steps = k === 'pos' && E.isNative() && w.ok?.available && !w.ok.allowed ? `<button type="button" id="ps-steps">${t('Allow step counting', 'הרשאה לספירת צעדים')}</button>` : '';
      const act = { pos: `${steps}${alt ? `<button type="button" id="ps-believe" data-k="${alt[0]}">${alt[1]}</button>` : ''}<button type="button" class="pri" id="ps-share">${t('Share', 'שתף')}</button><button type="button" id="ps-start">${t('Set the start here', 'קבע התחלה כאן')}</button>`, sat: E.isNative() ? `<button type="button" class="pri" id="ps-cross">${t('Show them on the map', 'הצגתם במפה')}</button>` : '', sig: E.isNative() ? `<button type="button" class="${E.sig().on ? '' : 'pri'}" id="ps-listen"${E.sig().busy ? ' disabled' : ''}>${E.sig().on ? t('Stop', 'עצירה') : t('Start listening', 'התחלת האזנה')}</button>${E.sig().on ? `<button type="button" class="pri" id="ps-cross">${t('Show on the map', 'הצגה במפה')}</button><button type="button" id="ps-web"${E.sig().web === 'busy' ? ' disabled' : ''}>${t('Ask beaconDB', 'שאל את beaconDB')}</button>` : ''}` : '', dir: `<button type="button" class="pri" data-go="travel/compass">${t('Open the compass', 'פתח את המצפן')}</button><button type="button" data-tv-numbers="1">${t('What these mean', 'מה פירוש המספרים')}</button>`, sen: E.isNative() ? `<button type="button" class="pri" id="tv-read-env">${t('Read the sensors again', 'קרא שוב את החיישנים')}</button>` : '' }[k];
      return `<div class="ps"><div class="tv-seg" role="group" aria-label="${t('Parts of this page', 'חלקי הדף')}">${PARTS.map(p => `<button type="button" data-ps-part="${p}" aria-pressed="${p === k}">${NAME[p]()}</button>`).join('')}</div>
        <div class="ps-big"><b id="ps-big" dir="auto"${q.big.length > 16 ? ' class="long"' : ''}>${esc(q.big)}</b><p id="ps-sub">${esc(q.sub)}</p></div>
        ${k === 'sat' ? `${picHtml(false)}<label class="chk"><input type="checkbox" id="tv-northup"${ST.northUp ? ' checked' : ''}> <span>${t('Keep north at the top', 'צפון תמיד למעלה')}</span></label>` : ''}
        ${k === 'sat' ? `<h3>${t('Strength of each, dB-Hz (L1 / L5)', 'עוצמת כל לוויין, dB-Hz (L1 / L5)')}</h3><p class="small dim">${t('Full bar: used. Outline: only heard.', 'פס מלא: בשימוש. מתאר: רק נקלט.')}</p><div id="ps-bars">${barsHtml()}</div>` : ''}${act ? `<div class="tv-acts">${act}</div>` : ''}<div id="ps-rows">${rowsHtml(q.rows)}</div>
        ${k === 'sig' ? `<div id="ps-sigat">${sigAtHtml()}</div><div id="ps-sigs">${sigHtml()}</div><details class="about"><summary>${t('How the distances are found', 'איך נמצאים המרחקים')}</summary>
          <p><b>${t('Measured, Wi-Fi.', 'נמדד, Wi-Fi.')}</b> ${t('Round-trip time of a radio signal. Both the phone and the access point must support it; most home routers do not.', 'זמן הלוך ושוב של אות רדיו. גם הטלפון וגם נקודת הגישה צריכים לתמוך בכך; רוב הנתבים הביתיים אינם תומכים.')}</p>
          <p><b>${t('Measured, cell.', 'נמדד, סלולר.')}</b> ${t('Timing advance of the site in use, while the phone is exchanging data. Steps of 78 m on 4G and 554 m on 2G. Android’s documents do not agree on the unit for 5G, so none is shown.', 'קידום התזמון של האתר שבשימוש, בזמן העברת נתונים. צעדים של 78 מ׳ ב־4G ו־554 מ׳ ב־2G. מסמכי אנדרואיד סותרים זה את זה לגבי היחידה ב־5G, ולכן אין ערך.')}</p>
          <p><b>${t('By strength, ≈.', 'לפי עוצמה, ≈.')}</b> ${t('How far a transmitter of ordinary power would be, by the loss of a signal indoors (Recommendation ITU-R P.1238). Walls, your body and an unusual transmitter change it, so the two bounds are given: it lies between them about 68 times of 100. It grows better as the phone learns the transmitters here. A Bluetooth beacon says its own strength.', 'מה המרחק ממשדר בעוצמה רגילה, לפי אובדן האות בתוך מבנה (המלצה ITU-R P.1238). קירות, גופך ומשדר לא רגיל משנים זאת, ולכן נמסרים שני גבולות: כ־68 מתוך 100 פעמים הוא ביניהם. הוא משתפר ככל שהטלפון לומד את המשדרים כאן. משדר Bluetooth קבוע מוסר את עוצמתו.')}</p>
          <p><b>${t('Its place.', 'המקום שלו.')}</b> ${t('Walk around with GPS, best in a loop: from 8 places or more the app looks for the point about which the strength falls off. It is shown only when the readings settle on one place.', 'כדאי ללכת מסביב עם GPS, עדיף במעגל: מ־8 מקומות ומעלה היישום מחפש את הנקודה שסביבה העוצמה יורדת. היא מוצגת רק כשהקריאות מתכנסות למקום אחד.')}</p>
          <p><b>${t('Your position.', 'המיקום שלך.')}</b> ${t('Every transmitter whose place is known gives a ring; where the rings cross, there you are. It works indoors and without GPS, wherever the phone has learned the transmitters. On the map: “Show on the map”.', 'כל משדר שמקומו ידוע נותן טבעת; במקום שבו הטבעות נחתכות, שם אתה. זה פועל בתוך מבנים וללא GPS, בכל מקום שבו הטלפון למד את המשדרים. במפה: „הצגה במפה”.')}</p>
          <p><b>beaconDB.</b> ${t('A public list of transmitters. It is asked only when you press the button, and then learns which ones are near you, and so where you are. It does not know every place.', 'רשימה ציבורית של משדרים. היא נשאלת רק בלחיצה על הכפתור, ואז היא לומדת אילו מהם לידך, וכך היכן אתה. היא אינה מכירה כל מקום.')}</p>
          <p>${t('The places that were learned stay on this phone. FM, AM and television cannot be used: phones do not let an app hear them. Cell strength gives no distance, since sites send with very different power. Phones and hotspots, whose address changes, are not positioned.', 'המקומות שנלמדו נשארים בטלפון זה. אי אפשר להשתמש ב־FM, ב־AM ובטלוויזיה: הטלפון אינו מאפשר ליישום לקלוט אותם. עוצמה סלולרית אינה נותנת מרחק, כי האתרים משדרים בעוצמות שונות מאוד. טלפונים ונקודות חמות, שכתובתם משתנה, אינם ממוקמים.')}</p></details>` : ''}
        ${k === 'sat' ? `<details class="about" id="ps-raw"${ST.rawOpen ? ' open' : ''}><summary>${t('Every signal and measurement', 'כל אות וכל מדידה')}</summary><div id="ps-rawbox">${ST.rawOpen ? rawHtml() : ''}</div></details>` : ''}</div>`;
    }
    let at = 0, rawAt = 0, sigAt = 0;
    // Brings the open part up to date, twice a second at most. The rows keep their places, so the page does not jump under the finger.
    function update(spot) {
      const box = document.getElementById('ps-rows'); if (!box?.children || Date.now() - at < 500) return; at = Date.now();
      const q = SAY[PARTS.includes(ST.posPart) ? ST.posPart : 'pos'](spot); put(document.getElementById('ps-big'), q.big); document.getElementById('ps-big')?.classList?.toggle('long', q.big.length > 16); put(document.getElementById('ps-sub'), q.sub);
      if (ST.posPart === 'sig') { /* its lines are not rows; they follow below */ }
      else if (box.children.length !== q.rows.length) box.innerHTML = rowsHtml(q.rows); // the first satellite was heard, or a doubt was raised
      else q.rows.forEach(([n, v, s], i) => { const c = box.children[i]; if (v === null) return put(c, n); put(c.querySelector('span'), n); put(c.querySelector('bdi'), v); put(c.querySelector('small'), s); });
      const bars = document.getElementById('ps-bars'), b = bars ? barsHtml() : ''; if (bars && bars._h !== b) { bars._h = b; bars.innerHTML = b; }
      const sa = document.getElementById('ps-sigat'); if (sa) { const v = sigAtHtml(); if (sa._h !== v) { sa._h = v; sa.innerHTML = v; } }
      const sg = document.getElementById('ps-sigs'); if (sg && Date.now() - sigAt > 3000) { sigAt = Date.now(); const v = sigHtml(); if (sg._h !== v) { sg._h = v; sg.innerHTML = v; } } // not faster: the order changes, and a finger has to find its line
      const raw = document.getElementById('ps-rawbox');
      if (raw && ST.rawOpen && Date.now() - rawAt > 3000 && ![...raw.querySelectorAll('.scroll')].some(x => x.scrollLeft)) { rawAt = Date.now(); raw.innerHTML = rawHtml(); } // not while a table is moved aside to be read
    }
    // What the buttons of the panel and of the page do
    function bind(el) {
      const open = part => { if (part === 'trk') return host().goPage?.('travel/track', true); ST.posPart = part; host().goPage?.('travel/position', true); };
      el.querySelectorAll('[data-ps-tile]').forEach(b => { b.onclick = () => open(TILES[b.dataset.psTile][1]); });
      el.querySelectorAll('[data-ps-open]').forEach(b => { b.onclick = () => open(b.dataset.psOpen); });
      el.querySelectorAll('[data-ps-part]').forEach(b => { b.onclick = () => { ST.posPart = b.dataset.psPart; E.render(); }; });
      const cr = el.querySelector('#ps-cross'); if (cr) cr.onclick = () => E.showCrossing();
      const ls = el.querySelector('#ps-listen'); if (ls) ls.onclick = () => E.sigToggle();
      const wb = el.querySelector('#ps-web'); if (wb) wb.onclick = () => E.askWeb();
      const sg = el.querySelector('#ps-sigs'); if (sg) sg.onclick = e => { const b = e.target.closest?.('[data-ps-sig]'); if (b) E.sigShow(b.dataset.psSig); };
      const bl = el.querySelector('#ps-believe'); if (bl) bl.onclick = () => { E.believe(bl.dataset.k); E.render(); };
      const sb = el.querySelector('#ps-steps'); if (sb) sb.onclick = () => E.stepsOn();
      const raw = el.querySelector('#ps-raw'); if (raw) raw.ontoggle = () => { ST.rawOpen = raw.open; rawAt = 0; at = 0; update(E.baseSpot()); };
    }
    // For Settings: the numbers that can be chosen, by name
    const choices = () => Object.entries(TILES).map(([k, q]) => [k, q[0]()]);
    return { SOURCES, faceHtml, faceUpdate, panelHtml, panelUpdate, html, update, bind, choices, written, prefs: () => prefs, setPrefs };
  }
  return { make, count, prefsOf, FORMATS, FIRST, MOST };
});
