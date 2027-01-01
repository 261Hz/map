/*
 * The app round the map: which page is open, the settings, the first start, and what the map (travel-ui.js) is given to work with.
 * The map asks for everything through one object, window.PMTravelHost. `giveHost` below makes it.
 */
(() => {
  'use strict';

  // ---------- small helpers ----------
  const $ = id => document.getElementById(id);
  // Text that came from outside (a place's name, an error) is made harmless before it goes into the page
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // The phone's own side (Capacitor). In a browser there is none, and NATIVE is false.
  const CAP = window.Capacitor, NATIVE = !!CAP?.isNativePlatform?.(), CP = CAP?.Plugins || {};
  const HOUR = 3600e3;

  // ---------- the settings, kept on the phone ----------
  const KEY = 'pm-state';
  /*
   * lang: 'en' or 'he'. loc: the place used until the GPS answers {name, lat, lon, elev, tz}. places: saved ones.
   * opt.units: 'auto', 'us' or 'si'. opt.clock: '12' or '24'. opt.net_wx: '0' when weather may not be asked for.
   */
  const S = { lang: '', loc: null, places: [], opt: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* a broken setting is not worth a broken app: it starts anew */ }
  S.opt ||= {}; S.places ||= [];
  if (!S.lang) S.lang = /^(he|iw)/.test(navigator.language || '') ? 'he' : /^ar/.test(navigator.language || '') ? 'ar' : 'en';
  // Writes the settings. A full phone is not a reason to stop, so a failure is only noted in the log.
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ lang: S.lang, loc: S.loc, places: S.places, opt: S.opt })); } catch (e) { log('error', `settings not saved: ${e.message}`); } };

  // Is the app in Hebrew?
  const he = () => S.lang === 'he';
  // Every sentence is written in both languages, side by side
  // The Arabic comes as a third word when the page is built (scripts/arabic.mjs); where there is none, the English stands
  const t = (en, heb, ar) => he() ? heb : S.lang === 'ar' ? ar ?? en : en;

  // ---------- the log, shown under Diagnostics ----------
  const LOG = [];
  // One line for the log, with the time. The last two hundred are kept.
  function log(kind, message) { LOG.push(`${new Date().toISOString().slice(11, 19)} ${kind} ${message}`); if (LOG.length > 200) LOG.shift(); }
  addEventListener('error', e => log('error', `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
  addEventListener('unhandledrejection', e => log('error', `promise: ${e.reason?.message || e.reason}`));

  // ---------- units and hours ----------
  // Miles and Fahrenheit: as chosen, or by itself inside the United States
  // Miles are the sign of American units, in what asks only for the one or the other
  const usUnits = () => unitsNow().dist === 'mi';
  // The sets of units: American, metric, and at sea
  const SETS = { us: { dist: 'mi', speed: 'mph', height: 'ft', temp: 'F', press: 'inHg' }, si: { dist: 'km', speed: 'kmh', height: 'm', temp: 'C', press: 'hPa' }, sea: { dist: 'nmi', speed: 'kn', height: 'm', temp: 'C', press: 'hPa' } };
  // The units in use: one of the sets, or each as it was chosen
  const unitsNow = () => { const o = S.opt.units, base = SETS[o] || SETS[usHere() ? 'us' : 'si']; return o === 'own' ? Object.fromEntries(Object.keys(base).map(k => [k, S.opt[`u_${k}`] || base[k]])) : base; };
  // Is the phone at home in the United States?
  const usHere = () => !!S.loc && PMPlace.inUS(S.loc.lat, S.loc.lon) && /^(America|Pacific\/Honolulu)/.test(S.loc.tz || '');
  // A moment, as the clock shows it in the zone of a place
  const sayTime = (ms, tz) => {
    const s = new Intl.DateTimeFormat('en-US', { timeZone: tz || S.loc?.tz, hour: 'numeric', minute: '2-digit', hour12: S.opt.clock !== '24' }).format(new Date(ms));
    return he() ? s.replace('AM', 'לפנה״צ').replace('PM', 'אחה״צ') : s;
  };
  // May weather be asked for? The switch is in Settings.
  const weatherOn = () => S.opt.net_wx !== '0';

  // ---------- fetching, places, and the map's data ----------
  const NET = PMNet.make({
    dlog: log, NATIVE, CP, kmBetween: PMPlace.kmBetween, netWx: weatherOn,
    // Open-Meteo may be asked again: the map does so by itself when it next draws
    limitOver: () => { if (!document.hidden) render(); }
  });
  const PLACES = PMPlace.make(NET);
  // Heights, roads, land, warnings and saved areas: what the map asks for
  const DATA = PMTravelHostData.make({
    net: NET, place: PLACES, dlog: log, lang: () => S.lang, loc: () => S.loc, fix: () => PMTravelUI.state.fix, us: usUnits, temp: () => unitsNow().temp, netWx: weatherOn,
    tzSay: sayTime, zmRows: () => null, packs: () => []
  });

  // ---------- what the phone itself measures ----------
  // The barometer: a reading now and every ten minutes while the map is open, two days of them kept
  const BARO_KEY = 'pm-baro';
  let baro = []; try { baro = JSON.parse(localStorage.getItem(BARO_KEY)) || []; } catch (e) { /* none yet */ }
  async function readBarometer() {
    if (!NATIVE || !CP.Barometer?.read || document.hidden) return;
    try {
      if (!(await CP.Barometer.isAvailable()).available) return;
      const r = await CP.Barometer.read(); if (!Number.isFinite(r?.hPa)) return;
      baro = PMBaro.join(baro, [{ t: Date.now(), p: r.hPa }]).filter(x => x.t > Date.now() - 48 * HOUR);
      localStorage.setItem(BARO_KEY, JSON.stringify(baro));
    } catch (e) { log('phone', `barometer: ${e.message || e}`); }
  }
  // How the pressure has gone in three hours, in words
  function sayBarometer() {
    const d = PMBaro.trend(baro); if (d == null) return null;
    const n = `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`;
    return { d, climb: PMBaro.climb(baro), txt: `${PMBaro.say(d, S.lang)} (<bdi dir="ltr">${n} hPa</bdi> ${t('in 3 hours', 'בשלוש שעות')})` };
  }
  // Light, warmth and dampness, on phones that can feel them
  const SENSE = { list: null, env: null, busy: false };
  // One reading of the environment sensors, when the page Track asks for it
  async function readSensors() {
    if (!NATIVE || !CP.Sensors?.list || SENSE.busy) return null;
    SENSE.busy = true;
    try { SENSE.list ||= (await CP.Sensors.list()).sensors || []; SENSE.env = await CP.Sensors.env(); } catch (e) { log('phone', `sensors: ${e.message || e}`); } finally { SENSE.busy = false; }
    giveHost(); return SENSE.env;
  }

  // ---------- magnetic storms, for the compass ----------
  // NOAA's Kp index: from 5 upward the earth's field is disturbed and a compass can stray.
  // This is the running estimate, given each minute from what was measured. It begins again from 0 every three hours, so the highest of the last three hours is shown.
  // (Until Dec 31, 2026 the three-day forecast was asked, and a value that was only predicted stood here as the present one.)
  const KP = { list: [], at: 0, busy: false };
  // Asks NOAA for the index and keeps it for ten minutes
  async function loadKp() {
    if (!weatherOn() || KP.busy || Date.now() - KP.at < HOUR / 6) return;
    KP.busy = true; KP.at = Date.now();
    try {
      const rows = await NET.getDoc('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json');
      KP.list = rows.map(r => ({ t: Date.parse(`${String(r.time_tag).replace(' ', 'T').replace(/Z$/, '')}Z`), kp: Number(r.estimated_kp) })).filter(r => Number.isFinite(r.t) && Number.isFinite(r.kp));
      giveHost();
    } catch (e) { log('net', `Kp: ${e.message}`); } finally { KP.busy = false; }
  }
  // The highest of the last three hours, or null when nothing came from them
  const kpNow = () => { const l = KP.list.filter(q => q.t > Date.now() - 3 * HOUR && q.t <= Date.now() + 60000).map(q => q.kp); return l.length ? Math.max(...l) : null; };

  // ---------- strong storms and where they are going ----------
  // NOAA's ProbSevere follows each strong storm in the United States and gives its speed. A new file comes every two minutes; it is asked for every three.
  const STORMS = { list: [], t: 0, at: 0 };
  // Every cell that the radars of the United States follow and that moves, of the last twenty minutes. Asked for every four minutes, for the whole country, so no place is told.
  async function stormCells() {
    if (!weatherOn()) return [];
    if (Date.now() - (STORMS.cAt || 0) > 24e4) { STORMS.cAt = Date.now(); try { STORMS.cells = PMScope.cells(await NET.getDoc('https://mesonet.agron.iastate.edu/geojson/nexrad_attr.geojson')); } catch (e) { log('net', `cells: ${e.message}`); } }
    return (STORMS.cells || []).filter(q => Date.now() - q.t < 12e5 && Math.hypot(q.e, q.n) > 5);
  }
  // The strong storms near, each with its speed and the moment it comes nearest. Empty outside the United States.
  async function stormPaths() {
    if (!weatherOn() || !S.loc) return [];
    const here = PMTravelUI.state.fix || S.loc;
    if (!PMPlace.inUS(here.lat, here.lon)) return [];
    if (Date.now() - STORMS.at > 18e4) {
      STORMS.at = Date.now();
      try {
        const page = new TextDecoder().decode(await NET.getBytes(PMSevere.PS_B + '?C=M;O=D'));
        const names = [...page.matchAll(/href="(MRMS_PROBSEVERE_\d{8}_\d{6}\.json)"/g)].map(m => m[1]).sort(), newest = names[names.length - 1];
        if (!newest) throw new Error('no file');
        const time = PMSevere.psTime(newest); if (Date.now() - time > 18e5) throw new Error('the newest file is old');
        STORMS.list = PMSevere.psRead(await NET.getDoc(PMSevere.PS_B + newest)); STORMS.t = time;
      } catch (e) { log('net', `storms: ${e.message}`); STORMS.at = Date.now() - 12e4; }
    }
    // Older than a quarter of an hour is no longer where the storm is
    const cells = (await stormCells()).filter(q => (q.dbz >= 45 || q.hail || q.tvs) && PMScope.dist(q, here) < 200).map(q => ({ ...q, any: q.tvs || q.hail ? 50 : 0, by: 'cell', near: PMStorm.near(q, here) }));
    if (Date.now() - STORMS.t > 9e5) return cells;
    const strong = STORMS.list.filter(q => q.any >= 10 && Math.hypot(q.e, q.n) > 1.5)
      .map(q => ({ lat: q.lat, lon: q.lon, e: q.e * 3.6, n: q.n * 3.6, t: STORMS.t, any: q.any, by: 'ps' })) // meters a second into kilometers an hour
      .map(q => ({ ...q, near: PMStorm.near(q, here) }));
    return [...strong, ...cells.filter(c => !strong.some(q => PMScope.dist(q, c) < 15))];
  }

  // ---------- the warmth of the air, for the speed of sound (Passing cars) ----------
  const AIR = { c: null, at: 0 };
  // The air's temperature of this hour, from the same forecast that gives the map its wind
  async function loadAir() {
    if (!weatherOn() || !S.loc || Date.now() - AIR.at < HOUR) return;
    AIR.at = Date.now();
    try { const l = await DATA.host().wind(+S.loc.lat.toFixed(2), +S.loc.lon.toFixed(2)), now = Date.now(), h = l.filter(x => x.t <= now).pop(); AIR.c = Number.isFinite(h?.tc) ? h.tc : null; giveHost(); } catch (e) { AIR.at = Date.now() - 50 * 60e3; }
  }

  // ---------- one short line over the page ----------
  let sayTimer = 0;
  // Shows a line for six seconds. A screen reader speaks it too.
  function say(text) {
    let el = $('say'); if (!el) { el = document.createElement('div'); el.id = 'say'; el.setAttribute('role', 'status'); document.body.append(el); }
    el.textContent = text; el.hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(() => { el.hidden = true; }, 6000);
  }

  // ---------- which page is open ----------
  // Pages drawn by the map's own code begin with travel/. The rest are drawn here.
  const PAGES = ['travel/map', 'travel/compass', 'travel/position', 'travel/track', 'travel/speed', 'travel/hub', 'settings', 'backup', 'diag', 'welcome'];
  const HOME = 'travel/map';
  let page = HOME;
  // How far down each page was, so that one comes back to the same place
  const DOWN = {};
  /*
   * Opens a page. `remember` puts it into the history, so that the phone's back button returns to the one before.
   */
  function showTab(id, remember) {
    if (!PAGES.includes(id)) id = HOME;
    if (!S.loc && !['settings', 'backup', 'diag'].includes(id)) id = 'welcome'; // the map has to begin somewhere, and a place is not guessed
    const changed = id !== page;
    if (page.startsWith('travel/') && !id.startsWith('travel/')) { PMTravelUI.onLeave?.(); document.body.classList.remove('fsopen', 'tv-map-fs'); }
    if (changed) DOWN[page] = scrollY;
    page = id;
    if (remember && changed) history.pushState({ page }, ''); else history.replaceState({ page }, '');
    render(); if (changed) scrollTo(0, ['travel/hub', 'settings'].includes(id) ? DOWN[id] || 0 : 0);
  }
  addEventListener('popstate', e => showTab(e.state?.page || HOME));

  // ---------- what the map is given ----------
  function giveHost() {
    const last = baro[baro.length - 1] || null;
    window.PMTravelHost = {
      ...DATA.host(),
      he: he(), lang: S.lang, esc, NATIVE, CP, loc: S.loc, us: usUnits(), units: unitsNow(), airT: AIR.c,
      tab: page.split('/')[0], view: page.startsWith('travel/') ? page.split('/')[1] : '',
      goPage: showTab, say, root: HOME,
      tzSay: sayTime,
      baro: last ? { p: last.p, t: last.t, say: sayBarometer(), trend3h: PMBaro.trend(baro), climbM: PMBaro.climb(baro), count: baro.length } : null,
      sensors: SENSE.env ? { env: SENSE.env, count: SENSE.list?.length || 0 } : null, readSensors,
      kp: { kp: kpNow(), g: null, at: KP.at },
      places: S.places,
      usePlace: async p => { await setPlace(p); return S.loc.name; },
      stormPaths: weatherOn() ? stormPaths : null, stormCells: weatherOn() ? stormCells : null,
      renderToday: render
    };
  }

  // Makes a point the app's place: where the map opens until the GPS answers, and whose clock is used
  async function setPlace(p) {
    const at = { lat: +(+p.lat).toFixed(4), lon: +(+p.lon).toFixed(4) }, tz = PMPlace.tzAt(at.lat, at.lon);
    let info = null; try { info = await PLACES.placeInfo(at.lat, at.lon); } catch (e) { /* no network: the numbers will do for a name */ }
    S.loc = { ...at, name: p.name || info?.name || `${at.lat.toFixed(3)}, ${at.lon.toFixed(3)}`, elev: info?.elev || 0, tz: info?.tz || tz };
    save(); giveHost();
  }

  // ---------- the screen stays on ----------
  let lit = false, lamp = null;
  // Tells the phone to keep the screen on, or not, as the settings and what one is doing ask for. In a browser the page itself asks.
  async function keepLit() {
    const o = S.opt.awake || 'go', map = page === 'travel/map' || page === 'travel/compass', want = !document.hidden && (o === 'all' || o === 'map' && map || o === 'go' && map && PMTravelUI.underway()); if (want === lit) return; lit = want;
    try { if (NATIVE) await CP.Apps.keepScreen({ on: want }); else if (want) lamp = await navigator.wakeLock?.request('screen'); else { await lamp?.release(); lamp = null; } } catch (e) { log('phone', `screen: ${e.message || e}`); }
  }
  setInterval(keepLit, 2000); document.addEventListener('visibilitychange', () => { if (document.hidden && !NATIVE) lit = false; keepLit(); });

  // ---------- drawing ----------
  const ICONS = {
    map: '<path d="M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
    track: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h7"/>',
    place: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22"/>',
    more: '<path d="M4 6.500h16M4 12h16M4 17.500h16"/>'
  };
  // A small drawing for a button; its words stand beside it, so the drawing is not read aloud
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
  // The bar below, with the open page lit
  function drawBar() {
    const rows = [['travel/map', 'map', t('Map', 'מפה')], ['travel/compass', 'compass', t('Compass', 'מצפן')], ['travel/position', 'place', t('Position', 'מיקום')], ['travel/track', 'track', t('Track', 'מסלול')], ['travel/hub', 'more', t('More', 'עוד')]];
    // Pages that are not in the bar are reached from More, and light it
    const lit = rows.some(r => r[0] === page) ? page : 'travel/hub';
    $('tabbar').setAttribute('aria-label', t('Pages', 'דפים')); $('tabbar').hidden = page === 'welcome';
    $('tabbar').innerHTML = rows.map(([id, k, name]) => `<button type="button" data-page="${id}"${id === lit ? ' aria-current="page"' : ''}>${icon(k)}<span>${name}</span></button>`).join('');
    for (const b of $('tabbar').children) b.onclick = () => showTab(b.dataset.page, true);
  }
  // Draws the page that is open, in the language that is chosen
  function render() {
    document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'en' ? 'ltr' : 'rtl'; document.title = t('Paper Map', 'מפת נייר');
    const map = page.startsWith('travel/');
    $('travelsec').hidden = !map; $('own').hidden = map;
    drawBar(); giveHost();
    if (map) { PMTravelUI.render(); loadKp(); loadAir(); }
    else ({ settings: drawSettings, backup: drawBackup, diag: drawDiag, welcome: drawWelcome })[page]();
  }

  // ---------- first start: a place to begin from ----------
  /*
   * The box in which a place is looked for by name, or by typed numbers. `done` is called with the one that is tapped.
   */
  const findBox = () => `<label>${t('A town, an address or coordinates', 'עיר, כתובת או קואורדינטות')}<input id="find" type="search" autocomplete="off" enterkeyhint="search"></label>
    <div class="btns"><button type="button" id="find-go">${t('Search', 'חיפוש')}</button></div><div id="found" class="found" aria-live="polite"></div>`;
  // Makes the search box work: numbers are taken as they are, a name is looked up
  function bindFind(done) {
    const go = async () => {
      const q = $('find').value.trim(), out = $('found'); if (!q) return;
      const at = PMPlace.parseCoords(q); if (at) return done({ lat: at[0], lon: at[1] }); // numbers need no server
      out.innerHTML = `<p class="dim">${t('Looking…', 'מחפש…')}</p>`;
      try {
        const l = await PLACES.placeSearch(q, S.loc);
        out.innerHTML = l.length ? l.map((p, i) => `<button type="button" data-i="${i}"><b>${esc(p.own || p.name || p.label)}</b><small>${esc(p.label || '')}</small></button>`).join('') : `<p>${t('Nothing was found by that name. Try the town alone.', 'לא נמצא דבר בשם הזה. נסו את שם העיר בלבד.')}</p>`;
        for (const b of out.querySelectorAll('button')) b.onclick = () => { const p = l[+b.dataset.i]; done({ lat: p.lat, lon: p.lon, name: p.own || p.name || p.label }); };
      } catch (e) { out.innerHTML = `<p>${t('The search did not answer. Check the connection, or type coordinates.', 'החיפוש לא ענה. בדקו את החיבור, או הקלידו קואורדינטות.')}</p>`; }
    };
    $('find-go').onclick = go; $('find').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  /*
   * Where the phone is, asked once. The rough place is enough here; the map itself asks for the precise one when it is needed.
   */
  async function whereAmI() {
    if (NATIVE && CP.Geolocation) { await CP.Geolocation.requestPermissions(); return (await CP.Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20000, maximumAge: 6e5 })).coords; }
    return new Promise((yes, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(r => yes(r.coords), no, { timeout: 20000, maximumAge: 6e5 }) : no(new Error('no location')));
  }
  // The page of the first start
  function drawWelcome() {
    const begin = async p => { await setPlace(p); showTab(HOME); };
    $('own').innerHTML = `<h2>${t('Where should the map open?', 'היכן תיפתח המפה?')}</h2>
      <p>${t('Your position stays on this phone. To draw the map, its pictures, roads and weather are fetched for the area you look at.', 'המיקום שלכם נשאר בטלפון. כדי לצייר את המפה נטענות תמונותיה, הדרכים ומזג האוויר של האזור שאתם מביטים בו.')}</p>
      <div class="btns"><button type="button" class="primary" id="me">${t('Use my position', 'השתמש במיקום שלי')}</button>${[['en', 'English'], ['he', 'עברית'], ['ar', 'العربية']].filter(q => q[0] !== S.lang).map(q => `<button type="button" data-lang="${q[0]}" lang="${q[0]}">${q[1]}</button>`).join('')}</div>
      <p id="me-say" role="status"></p>${findBox()}`;
    $('me').onclick = async () => {
      const b = $('me'), s = $('me-say'); b.disabled = true; s.textContent = t('Asking the phone…', 'שואל את הטלפון…');
      try { const c = await whereAmI(); await begin({ lat: c.latitude, lon: c.longitude }); }
      catch (e) { log('phone', `position: ${e.message || e}`); b.disabled = false; s.textContent = t('The phone gave no position. Allow location for this app in the phone’s settings, or search for a place.', 'הטלפון לא מסר מיקום. אפשרו מיקום ליישום בהגדרות הטלפון, או חפשו מקום.'); }
    };
    document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { S.lang = b.dataset.lang; save(); render(); }; });
    bindFind(begin);
  }

  // ---------- settings ----------
  // One choice for each kind of measure
  const eachUnit = (pick, u) => `${pick('u_dist', u.dist, t('Distance', 'מרחק'), [['mi', t('Miles and feet', 'מיילים ורגליים')], ['km', t('Kilometers and meters', 'קילומטרים ומטרים')], ['nmi', t('Nautical miles and meters', 'מיילים ימיים ומטרים')]])}${pick('u_speed', u.speed, t('Speed', 'מהירות'), [['mph', t('Miles an hour', 'מייל לשעה')], ['kmh', t('Kilometers an hour', 'קילומטר לשעה')], ['kn', t('Knots', 'קשרים')], ['ms', t('Meters a second', 'מטר לשנייה')]])}${pick('u_height', u.height, t('Height', 'גובה'), [['ft', t('Feet', 'רגליים')], ['m', t('Meters', 'מטרים')]])}${pick('u_temp', u.temp, t('Temperature', 'טמפרטורה'), [['F', t('Fahrenheit', 'פרנהייט')], ['C', t('Celsius', 'צלזיוס')]])}${pick('u_press', u.press, t('Air pressure', 'לחץ אוויר'), [['hPa', 'hPa (mbar)'], ['inHg', 'inHg'], ['mmHg', 'mmHg']])}`;
  // The page Settings
  function drawSettings() {
    // One choice of a list: its name in the settings, its title, and the values with their words
    const pick = (key, now, title, list) => `<label>${title}<select data-set="${key}">${list.map(([v, w]) => `<option value="${v}"${v === now ? ' selected' : ''}>${w}</option>`).join('')}</select></label>`;
    const P = PMTravelUI.prefs, now = P.get(), full = now.tiles.length >= PMPosition.MOST;
    const FORM = { dec: t('Degrees', 'מעלות'), dms: t('Degrees, minutes, seconds', 'מעלות, דקות, שניות'), grid: t('Grid (MGRS, USNG)', 'רשת (MGRS)'), utm: 'UTM' };
    const go = (id, name, sub) => `<button type="button" class="go" data-open="${id}"><span><b>${name}</b><small>${sub}</small></span></button>`;
    $('own').innerHTML = `<h2>${t('Settings', 'הגדרות')}</h2>
      <h3>${t('Under the map', 'מתחת למפה')}</h3><div class="set">
      ${pick('pos', now.pos, t('How your position is written', 'איך המיקום נכתב'), PMPosition.FORMATS.map(f => [f, FORM[f]]))}
      <p class="eg" dir="ltr">${esc(now.sample(now.pos))}</p>
      ${pick('place', now.place, t('Your position above the numbers', 'המיקום מעל המספרים'), [['two', t('Two lines', 'שתי שורות')], ['one', t('One line', 'שורה אחת')], ['none', t('Hidden', 'מוסתר')]])}
      <label class="chk"><input type="checkbox" id="set-btns"${now.btns ? ' checked' : ''}>${t('Buttons under the map (Mark, Record, Route, More)', 'כפתורים מתחת למפה (סמן, הקלט, דרך, עוד)')}</label>
      ${pick('top', now.top, t('Compass over the map', 'מצפן מעל המפה'), [['strip', t('A strip', 'סרט')], ['dial', t('A dial', 'לוח עגול')], ['none', t('Hidden', 'מוסתר')]])}
      <fieldset><legend>${t(`Numbers shown: ${now.tiles.length} of ${PMPosition.MOST}`, `מספרים מוצגים: ${now.tiles.length} מתוך ${PMPosition.MOST}`)}</legend><div class="two">${now.choices.map(([k, n]) => `<label class="chk"><input type="checkbox" data-tile="${k}"${now.tiles.includes(k) ? ' checked' : full ? ' disabled' : ''}>${n}</label>`).join('')}</div>${full ? `<p class="small dim">${t('To show another, take one off first.', 'כדי להציג אחר, יש להסיר אחד תחילה.')}</p>` : ''}</fieldset></div>
      <h3>${t('Screen', 'מסך')}</h3><div class="set">
      ${pick('awake', S.opt.awake || 'go', t('Keep the screen on', 'השארת המסך דלוק'), [['go', t('While following, recording or searching', 'בזמן ניווט, הקלטה או חיפוש')], ['map', t('Whenever the map is open', 'בכל זמן שהמפה פתוחה')], ['all', t('Whenever the app is open', 'בכל זמן שהיישום פתוח')], ['no', t('Never, as the phone is set', 'לעולם לא, לפי הגדרת הטלפון')]])}
      <p class="small dim">${t('A lit screen uses much battery. A track is recorded with the screen off too.', 'מסך דלוק צורך הרבה סוללה. מסלול מוקלט גם כשהמסך כבוי.')}</p></div>
      <h3>${t('Recording a track', 'הקלטת מסלול')}</h3><div class="set">
      ${pick('acc', String(now.acc), t('Mark a point as low-confidence when its error is over', 'סימון נקודה כבעלת אמינות נמוכה כשהטעות מעל'), [['0', t('Never by its error, only when it jumps', 'לא לפי הטעות, רק כשהיא קופצת')], ...[25, 10, 5].map(m => [String(m), usUnits() ? `${Math.round(m * 3.28084)} ft` : `${m} m`])])}
      <p class="small dim">${t('These points are kept, and marked.', 'נקודות אלה נשמרות ומסומנות.')}</p></div>
      <h3>${t('Language and units', 'שפה ויחידות')}</h3><div class="set">
      ${pick('lang', S.lang, t('Language', 'שפה'), [['en', 'English'], ['he', 'עברית'], ['ar', 'العربية']])}
      ${pick('units', S.opt.units || 'auto', t('Units', 'יחידות'), [['auto', t('By country', 'לפי הארץ')], ['us', t('Miles, feet, Fahrenheit', 'מיילים, רגליים, פרנהייט')], ['si', t('Kilometers, meters, Celsius', 'קילומטרים, מטרים, צלזיוס')], ['sea', t('Nautical miles, knots, meters', 'מיילים ימיים, קשרים, מטרים')], ['own', t('Choose each one', 'לבחור כל אחת')]])}${S.opt.units === 'own' ? eachUnit(pick, unitsNow()) : ''}
      ${pick('clock', S.opt.clock || '12', t('Clock', 'שעון'), [['12', t('12 hours', '12 שעות')], ['24', t('24 hours', '24 שעות')]])}</div>
      <h3>${t('Map and weather', 'מפה ומזג אוויר')}</h3>
      ${go('layers', t('Layers', 'שכבות'), t('What is drawn on the map, and the traffic key', 'מה מצויר על המפה, ומפתח התנועה'))}
      ${go('area', t('Areas saved for no signal', 'אזורים שמורים לשימוש ללא רשת'), t('Save one, see its size, delete it', 'שמירה, גודל, מחיקה'))}
      <label class="chk"><input type="checkbox" id="wx"${weatherOn() ? ' checked' : ''}>${t('Ask for weather, warnings and radar', 'בקשת מזג אוויר, אזהרות ומכ״ם')}</label>
      <h3>${t('Your data', 'הנתונים שלך')}</h3>
      ${go('backup', t('Copy of your data', 'עותק של הנתונים'), t('To keep, or for another phone', 'לשמירה, או לטלפון אחר'))}
      ${go('diag', t('Diagnostics', 'אבחון'), `${t('Build', 'גרסה')} <bdi>${esc(BUILD)}</bdi>`)}
      <h3>${t('Where the map opens', 'היכן נפתחת המפה')}</h3><p>${S.loc ? esc(S.loc.name) : t('Not chosen yet', 'עוד לא נבחר')}</p>
      <p class="small dim">${t('Used until the GPS answers.', 'בשימוש עד שה־GPS עונה.')}</p>${findBox()}`;
    // Draws the page again where it stood, so that it does not jump to the top under the finger
    const again = () => { const y = scrollY; render(); scrollTo(0, y); };
    for (const el of document.querySelectorAll('[data-set]')) el.onchange = () => {
      const k = el.dataset.set;
      if (k === 'units' && el.value === 'own') for (const [u, v] of Object.entries(unitsNow())) S.opt[`u_${u}`] ??= v; // begins with those in use
      if (['pos', 'acc', 'place', 'top'].includes(k)) P.set({ [k]: el.value }); else if (k === 'lang') S.lang = el.value; else S.opt[k] = el.value;
      save(); again();
    };
    for (const el of document.querySelectorAll('[data-tile]')) el.onchange = () => { const l = P.get().tiles.filter(k => k !== el.dataset.tile); P.set({ tiles: el.checked ? [...l, el.dataset.tile] : l }); again(); $('own').querySelector(`[data-tile="${el.dataset.tile}"]`)?.focus({ preventScroll: true }); };
    for (const el of document.querySelectorAll('[data-open]')) el.onclick = () => {
      const id = el.dataset.open; if (id === 'backup' || id === 'diag') return showTab(id, true);
      if (!S.loc) return showTab(HOME); // the map has to have a place first
      Object.assign(PMTravelUI.state, { mapDrawer: id, pick: null }); showTab(HOME, true);
    };
    $('set-btns').onchange = () => { P.set({ btns: $('set-btns').checked }); again(); };
    $('wx').onchange = () => { S.opt.net_wx = $('wx').checked ? '1' : '0'; save(); giveHost(); };
    bindFind(async p => { await setPlace(p); render(); });
  }

  // ---------- a copy of what you made ----------
  let copy = null; // a file that was opened, waiting for a yes
  function drawBackup() {
    $('own').innerHTML = `<h2>${t('Copy of your data', 'עותק של הנתונים')}</h2>
      <p>${t('One file with your tracks, marks, routes and map settings. Saved map areas and your TomTom key are not in it.', 'קובץ אחד ובו המסלולים, הסימונים, הדרכים והגדרות המפה. אזורי מפה שמורים ומפתח TomTom אינם בו.')}</p>
      <div class="btns"><button type="button" class="primary" id="copy-out">${t('Save a copy', 'שמירת עותק')}</button><button type="button" id="copy-in">${t('Open a copy', 'פתיחת עותק')}</button></div>
      <input type="file" id="copy-file" accept=".json,application/json" hidden aria-label="${t('A copy made by this app', 'עותק שנוצר ביישום זה')}">
      <div id="copy-say" role="status"></div>`;
    $('copy-out').onclick = async () => { await PMTravelUI.exportFile(`map-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', PMBackup.write(localStorage, S, Date.now())); };
    $('copy-in').onclick = () => $('copy-file').click();
    $('copy-file').onchange = async () => {
      const f = $('copy-file').files[0]; if (!f) return; $('copy-file').value = '';
      const why = { 'not-json': t('This file cannot be read. It may have been cut short on its way.', 'לא ניתן לקרוא את הקובץ. ייתכן שנקטע בדרך.'), 'not-ours': t('This is another kind of file, not a copy from the Map.', 'זה קובץ מסוג אחר, לא עותק מהמפה.'), newer: t('This copy was made by a newer version of the app. Update the app first.', 'העותק נוצר בגרסה חדשה יותר של היישום. עדכנו תחילה את היישום.') };
      try { copy = PMBackup.read(await f.text()); } catch (e) { copy = null; $('copy-say').innerHTML = `<p>${why[e.message] || esc(e.message)}</p>`; return; }
      // Say what is in it, and ask, since the track here will be replaced
      $('copy-say').innerHTML = `<p>${t(`In the file: marks ${copy.marks}, track points ${copy.points}.`, `בקובץ: סימונים ${copy.marks}, נקודות מסלול ${copy.points}.`)} ${t('Its marks are added to yours. The track, the route and the map settings here are replaced by those in the file.', 'הסימונים יתווספו לשלכם. המסלול, הדרך והגדרות המפה כאן יוחלפו באלה שבקובץ.')}</p><div class="btns"><button type="button" class="primary" id="copy-yes">${t('Bring it in', 'הכנס')}</button></div>`;
      $('copy-yes').onclick = () => {
        try { PMBackup.restore(copy, localStorage); } catch (e) { $('copy-say').innerHTML = `<p>${t('There was no room on the phone. Nothing was changed.', 'לא היה מקום בטלפון. דבר לא השתנה.')}</p>`; return; }
        for (const p of copy.places) if (!S.places.some(q => q.name === p.name)) S.places.push(p);
        save(); location.reload(); // the map reads its things when it starts
      };
    };
  }

  // ---------- diagnostics ----------
  async function drawDiag() {
    const head = `Paper Map ${BUILD}\n${new Date().toISOString()}\n${navigator.userAgent}\nlanguage ${S.lang}, screen ${innerWidth}×${innerHeight} @${devicePixelRatio}\nsettings ${JSON.stringify(S.opt)}, place ${S.loc ? `${S.loc.lat.toFixed(1)}, ${S.loc.lon.toFixed(1)} ${S.loc.tz}` : 'none'}`;
    let crash = ''; try { crash = NATIVE ? (await CP.Apps?.crash?.())?.last || '' : ''; } catch (e) { /* an older Android side */ }
    if (page !== 'diag') return; // the page was left while the phone answered
    const text = `${head}\n\n${PMTravelUI.report?.() || ''}\n${crash ? `\nLast crash of the Android side:\n${crash}\n` : ''}\nLog, newest last:\n${LOG.join('\n')}`;
    $('own').innerHTML = `<h2>${t('Diagnostics', 'אבחון')}</h2><p>${t('For finding a fault. Your place is in it only to about 10 km. Read it before you send it.', 'לאיתור תקלה. המקום מופיע בו בדיוק של כ־10 ק״מ בלבד. קראו לפני השליחה.')}</p>
      <div class="btns"><button type="button" class="primary" id="diag-send">${t('Share', 'שיתוף')}</button></div><textarea readonly aria-label="${t('The report', 'הדוח')}">${esc(text)}</textarea>`;
    $('diag-send').onclick = () => PMTravelUI.exportFile('map-report.txt', 'text/plain', text);
  }
  // Which build this is; scripts/build.mjs writes it here
  const BUILD = '__BUILD__';

  // ---------- the beginning ----------
  // For the browser tests, which open pages and look at settings by these names
  window.showTab = showTab; window.__pm = { S, LOG, render, get page() { return page; } };
  // Asked of the phone when the app is opened from the notification of a recording: which page to show
  async function openedOn() { try { const p = NATIVE ? (await CP.Apps?.launchPage?.())?.page : ''; if (p) showTab(p, true); } catch (e) { /* an older Android side */ } }
  addEventListener('mapPage', openedOn);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { PMTravelUI.wake(); readBarometer(); if (page.startsWith('travel/')) { loadKp(); loadAir(); } } });
  setInterval(readBarometer, 10 * 60e3);
  showTab(HOME); openedOn(); readBarometer();
})();
