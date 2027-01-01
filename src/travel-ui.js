/*
 * Everything that is seen of the map: the map itself with its layers, routes and driving, the compass, the track with the satellites,
 * and the page More.
 * It draws into #travelbox and asks for all else through window.PMTravelHost (src/app.js). The numbers are worked out in the *-core.js files.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMTravelUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LS_TRACK = 'pm-travel-track';
  const LS_WPT = 'pm-travel-wpts';
  const LS_TGT = 'pm-travel-target';
  const LS_LAYER = 'pm-travel-layer';
  const LS_LAYER2 = 'pm-travel-layer2';
  const LS_OV = 'pm-travel-overlays';
  const LS_NORTHUP = 'pm-travel-northup';
  const LS_FACE = 'pm-travel-face';
  const LS_MIL = 'pm-travel-mil';
  const LS_PLAN = 'pm-travel-plan';
  const LS_AUTO = 'pm-travel-autoarea';
  const LS_WHEN = 'pm-travel-when'; // which photograph: '' the newest, 'yr:2004' a year of flight, 'ed:12718' an edition of the world's
  const LS_VIEW = 'pm-travel-view'; // how a position is written, and which numbers stand under the map
  const LS_CARD = 'pm-travel-card'; // the route card: its places, the pace count, and the north from which its azimuths are counted
  const LS_STEP = 'pm-travel-step'; // the length of a step as the GPS measured it
  const LS_REC = 'pm-travel-rec'; // how one travels, and how good a position must be for the track

  // Reads something kept on the phone, or gives the fallback when there is nothing or it cannot be read
  const safeJson = (k, fallback) => {
    try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  };
  // Keeps something on the phone. A full phone must not stop the map.
  const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Which layers are on: these at first, and later as the user left them
  const initOv = { rain: false, wind: false, traf: false, land: false, lots: false, help: false, air: false, warn: false, steep: false, spots: false, sun: false, mgrs: false, hydro: false, roads: false, overture: false, trails: false, calls: false, airroads: false, labels: false, rings: false, prov: false, clouds: false, animals: false, alerts: true, sight: true, solar: true, ...safeJson(LS_OV, {}) };
  // Aircraft and traffic filled the map, so on a phone where they were on they are put away once. Whoever wants them turns them on again under Layers.
  // Once, with this version: the crossing of satellites is taken off the map. It is opened from Position, under Satellites
  if (!localStorage.getItem('pm-travel-calm2')) { initOv.prov = false; try { localStorage.setItem('pm-travel-calm2', '1'); } catch (e) {} saveJson(LS_OV, initOv); }
  if (!localStorage.getItem('pm-travel-calm')) { initOv.air = false; initOv.traf = false; try { localStorage.setItem('pm-travel-calm', '1'); } catch (e) {} saveJson(LS_OV, initOv); }
  const initRec = safeJson(LS_REC, {});

  // All that the map knows at this moment: the position, the sensors, the track, the marks, and what is open on the screen
  const ST = {
    pickAll: safeJson('pm-pick-all', false), // whether the rarer buttons of a point are open
    mode: ['walk', 'hike', 'drive'].includes(initRec.mode) ? initRec.mode : 'walk',
    rec: typeof PMTravel !== 'undefined' ? PMTravel.recorder() : { pts: [], add() {}, clear() {} },
    recording: false,
    maxAccM: Number.isFinite(initRec.acc) ? initRec.acc : 25,
    poorCount: 0,
    lastFixQuality: '',
    lastReasons: [],
    lastTrusted: null,
    fix: null,
    sats: [],
    meas: [],
    clock: null,
    nav: [],
    residual: null,
    ori: {
      on: false, available: true, source: null,
      heading: null, magHeading: null, rvHeading: null, diff: null,
      declination: null, declState: null, err: null, consErr: null,
      field: null, expField: null, dip: null, expDip: null, accuracy: null,
      roll: null, pitch: null, tilt: null, rx: 0, ry: 0, age: null, samples: 0, at: 0
    },
    oriStartedHere: false,
    gnssStarted: false,
    listeners: [],
    oriListeners: [],
    watchId: null,
    pollTimer: null,
    drawRaf: 0,
    zoom: 14,
    follow: true,
    panLat: null,
    panLon: null,
    layer: localStorage.getItem(LS_LAYER) || '',
    when: localStorage.getItem(LS_WHEN) || '',
    ov: initOv,
    layer2: localStorage.getItem(LS_LAYER2) || '', // the second of two maps
    northUp: localStorage.getItem(LS_NORTHUP) !== '0',
    waypoints: safeJson(LS_WPT, []),
    targetId: localStorage.getItem(LS_TGT) || '',
    mgrsQuery: '',
    mgrsPin: null,
    dlLayer: '',
    dlRadiusKm: 3,
    dlBusy: false,
    dlEst: null,
    storageInfo: null,
    storageAt: 0,
    calc: { lat: '', lon: '', altKm: '0', date: new Date().toISOString().slice(0, 10) },
    lastMsg: '',
    lastViewKey: '',
    mapDrawer: '',
    posPart: 'pos', // the part of the page Position that is open
    sources: {}, // the last position from each of Android's sources: gps, network, fused
    rawOpen: false, // the tables of every signal
    byHand: false,
    bare: false, // the map alone, with everything on it put away
    plan: { on: false, pts: [], snap: true, open: false, mode: 'walk', leave: '', go: null, r: null, met: null, busy: false, ...safeJson(LS_PLAN, {}) }, // a way drawn by hand
    pick: null, // a point held on the map: {lat, lon}, or {me: true} for your own place
    turn: false, // the map turns the way you face
    cmpFace: ['two', 'sat'].includes(localStorage.getItem(LS_FACE)) ? localStorage.getItem(LS_FACE) : 'to',
    cmpTo: 'nav',
    cmpInfo: false,
    mil: localStorage.getItem(LS_MIL) === '1',
    oriTried: false,
    mgrsBad: false,
    sessionStart: null,
    traceBack: false,
    two: { free: safeJson('pm-travel-two', false) === true, act: 0, other: null }, // two maps: free when each is moved by itself; act: the one that was touched last; other: where the other one looks
    satAs: ['sky', 'lines', 'none'].find(k => k === safeJson('pm-travel-satas', 'sky')) || 'sky', // how the satellites stand on the map
    tilesOpen: safeJson('pm-travel-tiles', false) === true,
    ownsFsopen: false,
    mapRo: null,
    envRequested: false,
    webOriHandler: null
  };

  // Restore saved track on load
  {
    const saved = safeJson(LS_TRACK, null);
    if (Array.isArray(saved) && saved.length) {
      for (const p of saved) if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) ST.rec.pts.push(p);
    }
  }

  // What the app gives the map (giveHost in app.js). Asked for each time, since it is made anew at each drawing.
  const host = () => (typeof window !== 'undefined' && window.PMTravelHost) || {};
  // Is the app in Hebrew?
  const he = () => !!host().he;
  // And in Arabic?
  const arab = () => host().lang === 'ar';
  // Every sentence in both languages, side by side
  const t = (en, hb, ar) => he() ? hb : arab() ? ar ?? en : en;
  // Written from right to left? And how dates are written, with the digits of the rest of the page
  const rtl = () => he() || arab(), loc = () => (he() ? 'he-IL' : arab() ? 'ar-u-nu-latn-ca-gregory' : 'en-US');
  // Outside words made harmless before they go into the page
  const esc = s => (host().esc ? host().esc(String(s ?? '')) : String(s ?? '').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])));
  // The phone's own side, by its plugins
  const cp = () => host().CP || (typeof Capacitor !== 'undefined' ? Capacitor.Plugins : null);
  // Is this the Android app, and not a browser?
  const isNative = () => !!host().NATIVE;
  // Miles and feet, or kilometers and meters?
  const useUS = () => !!host().us;

  // Where one is: the last position of the GPS, or else the place chosen in the app, marked as `saved`
  // ---------- whether the GPS can be believed (src/trust-core.js) ----------
  const TR = { v: { k: 'ok' }, radio: PMTrust.radio(), skew: null, skewAt: 0, own: '' }; // own: what the user decided when the two disagree, 'gps' or 'net'
  // Small failures (src/hold-core.js): q: the last one that was met, and when; p: the practice, while it runs
  const HOLD = { w: PMHold.watch(), q: null, at: 0, p: null };
  // Compares again, after every position from any source
  function trustNow() {
    const now = Date.now(), set = ['gps', 'fused', 'network'].some(k => ST.sources[k]?.mock && now - ST.sources[k].t < 10000), net = ST.sources.network, was = TR.v.k, p = ST.fix, own = ownNow(); // set: another app gives the phone its position
    TR.v = PMTrust.judge({ p, net, last: LAST.p, skew: Date.now() - TR.skewAt < PMTrust.FRESH ? TR.skew : null, air: TR.radio.now(), was: TR.v, mock: set, own });
    // a small failure is told for some seconds after it was met; it moves nothing
    if (TR.v.k === 'ok' && HOLD.q && now - HOLD.at < 20000) TR.v = { ...TR.v, k: 'doubt', small: HOLD.q };
    if (TR.v.k === 'ok') TR.own = ''; if (was !== TR.v.k) { scheduleDraw(); setTimeout(() => updateMapDom(true), 0); }
    tellCompass();
  }
  // Tells the compass where the phone is, for the angle between magnetic and true north: at the first position, again after 10 km, and when the map goes by another position than the phone's
  const TOLD = { p: null }; // the last place told
  function tellCompass() {
    const O = cp()?.Orientation, s = baseSpot(); if (!O?.setLocation || !Number.isFinite(s?.lat) || !Number.isFinite(s?.lon) || !(s.t > 0) || (TOLD.p && PMTravel.meters(TOLD.p, s) < 10000)) return;
    TOLD.p = { lat: s.lat, lon: s.lon }; Promise.resolve(O.setLocation({ lat: s.lat, lon: s.lon, alt: s.alt || 0 })).then(r => { if (Number.isFinite(r?.declination)) ST.ori.declination = r.declination; }).catch(() => { TOLD.p = null; });
  }
  // The position from the raw distances, when it is of the last seconds
  const ownNow = () => { const p = ST.sources.own; return p && Date.now() - p.t < 10000 && p.acc < 200 ? p : null; };
  // Whom the map goes by when the GPS is not believed: 'gps', 'net', 'own' or 'last'
  const goBy = () => TR.own || (TR.v.k === 'bad' ? TR.v.use : 'gps');
  // Wi-Fi and cell, when they answered within the last minute and are not too coarse to stand on
  const netNow = () => { const n = ST.sources.network, ok = n && !n.mock && Date.now() - n.t < PMTrust.FRESH && n.acc < 5000 ? n : null, r = ['radio', 'web'].map(k => ST.sources[k]).filter(q => q && Date.now() - q.t < PMTrust.FRESH && q.acc < 5000).sort((a, b) => a.acc - b.acc)[0]; return ok && (!r || ok.acc <= r.acc) ? ok : r || null; };
  // What is wrong, in one line over the map
  function trustChip() {
    const v = TR.v; if (v.k === 'ok') return ''; const far = v.apart != null ? fmtDist(v.apart) : '';
    const say = v.small ? v.small.k === 'stuck' ? t('GPS position stands still while you move', 'מיקום ה־GPS עומד בעודך נע') : t(`GPS position moved ${fmtDist(v.small.m)} without you`, `מיקום ה־GPS זז ${fmtDist(v.small.m)} בלעדיך`) : v.mock ? t('Position set by another app', 'מיקום שנקבע ביישום אחר') : v.raw > 1000 && v.use === 'own' ? t(`Phone and raw satellites differ by ${fmtDist(v.raw)}`, `הפרש של ${fmtDist(v.raw)} בין הטלפון למרחקי הלוויינים`) : v.apart != null ? t(`GPS and Wi-Fi/cell differ by ${far}`, `הפרש של ${far} בין GPS ל־Wi-Fi ולאנטנות`) : v.jump ? t('GPS position jumped', 'קפיצה במיקום ה־GPS') : v.late ? t('GPS time differs from the phone', 'הפרש בין שעת ה־GPS לטלפון') : t('GPS signal: possible interference', 'אות GPS: ייתכנה הפרעה');
    return `<button type="button" class="tv-chip warn" id="tv-trust"><bdi>${say}</bdi></button>`;
  }
  const LOST = 30000; // the phone gives a position each second; after so many ms without one it is no longer said to be live
  const LAST_KEY = 'pm-last-fix'; // not among the pm-travel- keys, so that it does not go into a copy of the data
  // The last good position, kept on the phone so that the map opens there with no GPS
  const LAST = { p: safeJson(LAST_KEY, null), at: 0 };
  // Whether a position takes the place of the one before: not when the GPS check found differences, and not when it is much coarser and comes right after a better one, as when the signal fades
  function lastKeep(fix) {
    const was = LAST.p; if (HOLD.p || TR.v.k !== 'ok' && TR.own !== 'gps' || fix.t > Date.now() + LOST || !Number.isFinite(fix.acc) || was && (fix.t < was.t || fix.acc > Math.max(was.acc || 0, 10) + 30 * (fix.t - was.t) / 1000)) return false;
    LAST.p = { lat: fix.lat, lon: fix.lon, alt: fix.alt, acc: fix.acc, t: fix.t }; if (Date.now() - LAST.at > 10000) { LAST.at = Date.now(); saveJson(LAST_KEY, LAST.p); } return true;
  }
  // ---------- Wi-Fi and cell transmitters around (src/signals-core.js, SignalsPlugin.java) ----------
  const LS_SITES = 'pm-signal-sites', LS_SIG = 'pm-signals-on';
  const SG = { b: PMSignals.book(), on: false, ok: null, busy: false, show: '', heard: [], used: new Set(), at: 0, kept: 0, web: '' }; // show: the one that is marked on the map; used: those that the position stands on; web: how beaconDB answered
  SG.b.load(safeJson(LS_SITES, []));
  // The places of transmitters are kept on this phone, once a minute while it listens
  const sigKeep = now => { if (!now && Date.now() - SG.kept < 60000) return; SG.kept = Date.now(); const l = SG.b.save(); if (l.length) saveJson(LS_SITES, l); };
  // The position by all transmitters heard whose place is known
  function sigPlace() {
    if (Date.now() - SG.at < 2000) { SG.later ||= setTimeout(() => { SG.later = 0; sigPlace(); }, 2100); return; } SG.at = Date.now(); const r = SG.on ? SG.b.locate(Date.now()) : null; SG.used = new Set(r?.used || []);
    if (r) ST.sources.radio = { k: 'radio', lat: r.lat, lon: r.lon, acc: r.err / 1.62, n: r.n, t: Date.now() }; else delete ST.sources.radio; sigKeep();
  }
  // Asks beaconDB, a public list of transmitters, where these are heard. Only by a button, since it learns from the question where the phone is.
  async function askWeb() {
    if (SG.web === 'busy') return; const l = SG.b.list(null, Date.now()), wifi = l.filter(e => e.kind === 'wifi' && !e.changes && !e.out).slice(0, 30), cell = l.filter(e => e.kind === 'cell' && e.mcc && e.cell != null && e.lac != null && { lte: 1, gsm: 1, wcdma: 1 }[e.k]).slice(0, 8);
    if (wifi.length < 2 && !cell.length) { SG.web = 'few'; return render(); } SG.web = 'busy'; render();
    try {
      const r = await host().beacondb({ considerIp: false, fallbacks: { ipf: false, lacf: false }, wifiAccessPoints: wifi.map(e => ({ macAddress: e.id, signalStrength: Math.round(e.dbm) })), cellTowers: cell.map(e => ({ radioType: e.k, mobileCountryCode: Number(e.mcc), mobileNetworkCode: Number(e.mnc), locationAreaCode: e.lac, cellId: e.cell, signalStrength: Math.round(e.dbm ?? -100) })) });
      if (Number.isFinite(r?.location?.lat) && Number.isFinite(r.location.lng)) { ST.sources.web = { k: 'web', lat: r.location.lat, lon: r.location.lng, acc: Number(r.accuracy) || 1000, t: Date.now() }; SG.web = 'ok'; } else SG.web = 'none';
    } catch (e) { SG.web = /404/.test(e.message) ? 'none' : 'err'; } render(); scheduleDraw();
  }
  // Where the phone was, for a reading: only by a live GPS that the check has nothing against
  const sigPos = () => { const f = ST.fix; return f && !f.suspect && TR.v.k === 'ok' && f.acc <= 40 && Math.abs(Date.now() - f.t) < 4000 ? f : null; };
  // Begins to listen, or ends. Begins only by a button.
  async function sigToggle(quiet) {
    const P = cp()?.Signals; if (!isNative() || !P || SG.busy) return; SG.busy = true;
    try {
      if (SG.on) { sigKeep(true); await P.stop(); SG.on = false; saveJson(LS_SIG, false); delete ST.sources.radio; SG.used.clear(); for (const l of SG.heard) await l.remove?.(); SG.heard = []; }
      else {
        const add = (n, k) => P.addListener(n, d => { SG.b[k](d.list || [], sigPos()); if (k === 'bt') COMING?.hear(d.list); if (k === 'bt' || k === 'wifi') HERE?.hear(d.list, k); if (k === 'cells') READY.cells(d.list || [], sigPos()); sigPlace(); if (host().view === 'map') scheduleDraw(); });
        SG.heard = [await add('wifi', 'wifi'), await add('ranges', 'ranges'), await add('cells', 'cells'), await add('bt', 'bt')]; SG.ok = await P.start(); SG.on = !!SG.ok.location; if (SG.on) saveJson(LS_SIG, true); if (!SG.on) { for (const l of SG.heard) await l.remove?.(); SG.heard = []; }
      }
    } catch (e) { SG.on = false; SG.ok = { bad: String(e.message || e) }; } finally { SG.busy = false; render(); }
  }
  // A color for each kind of transmitter
  const SIGC = { wifi: '#c38bff', bt: '#5aa9ff', cell: '#f2c66d' };
  // Those whose place is known, and the ring of distance of the one that was chosen
  function drawSignals(g, toPx, mPerPx, w, h) {
    if (!SG.on && !SG.show) return; const spot = baseSpot(), l = SG.b.list(spot.saved ? null : spot, Date.now(), SG.on ? 70000 : 6e5);
    for (const e of l) {
      // the ring of distance round each sender that the position stands on: where the rings cross, there one is
      if (ST.ov.prov && SG.used.has(e.id) && e.at && !e.at.two) { const v = SG.b.ring(e.id, Date.now()), [x, y] = toPx(e.at.lat, e.at.lon); if (v) { g.strokeStyle = SIGC[e.kind]; g.lineWidth = 2; g.setLineDash(v.how === 'power' ? [6, 5] : []); g.beginPath(); g.arc(x, y, Math.max(3, v.m / mPerPx), 0, Math.PI * 2); g.stroke(); g.setLineDash([]); } }
      const me = e.id === SG.show, ps = e.at ? e.at.two || [e.at] : []; if (!me && (!SG.on || ps.length !== 1)) continue;
      if (!ps.length && e.d && !spot.saved) { const [x, y] = toPx(spot.lat, spot.lon); g.save(); g.setLineDash([7, 5]); for (const [c, lw] of [['#0e0e0d', 4], ['#ffffff', 2]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, e.d.m / mPerPx, 0, Math.PI * 2); g.stroke(); } g.restore(); }
      for (const p of ps) {
        const [x, y] = toPx(p.lat, p.lon); if (x < -200 || x > w + 200 || y < -200 || y > h + 200) continue; if (Number.isFinite(p.err)) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, p.err / mPerPx, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
        g.fillStyle = me ? '#ff8a7a' : SIGC[e.kind] || '#ffffff'; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.beginPath(); if (e.kind === 'cell') { g.moveTo(x, y - 9); g.lineTo(x + 8, y + 6); g.lineTo(x - 8, y + 6); g.closePath(); } else g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
        if (me || room(x, y - 16, 40)) drawPill(g, (e.name || t('No name', 'ללא שם')).slice(0, 16), x, y - 17, w, h, { bg: 'rgba(14,14,13,.9)', border: '#55554f', fg: '#f0efea', boxH: 17 });
      }
    }
  }
  // Marks one on the map and brings it, or you, into the middle
  function sigShow(id) {
    SG.show = SG.show === id ? '' : id; if (!SG.show) return render(); const e = SG.b.list(baseSpot(), Date.now(), 6e5).find(q => q.id === id), p = e?.at && (e.at.two ? e.at.two[0] : e.at), m = e?.d?.m;
    if (p) { ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; } else { ST.follow = true; ST.byHand = false; ST.panLat = null; ST.panLon = null; }
    const wide = Math.max(30, p ? Math.max(m || 0, e.at.err || 0) : m || 0); ST.zoom = Math.max(8, Math.min(19, Math.floor(Math.log2(156543 * Math.cos(baseSpot().lat * Math.PI / 180) * 130 / wide)))); ST.mapDrawer = ''; host().goPage?.('travel/map', true);
  }

  // ---------- the position by steps (src/steps-core.js, StepsPlugin.java) ----------
  const WK = { w: PMSteps.walker(), ok: null, on: false }; // ok: what the phone said, {available, allowed}
  // The step length: the user's own pace count when there is one, else what the GPS measured
  const stepLen = () => { const q = safeJson(LS_STEP, null); return PMSteps.ofPace(CARD.pace) || (q && q.len > 0 && q.rel > 0 ? { ...q, by: 'gps' } : null); };
  // Asks the phone for its steps, if the user allowed it before. `ask`: a button was pressed, so the question may be put.
  async function stepsOn(ask) {
    const P = cp()?.Steps; if (!isNative() || !P || WK.on) return;
    try {
      WK.ok = ask ? await P.ask() : await P.status(); if (!WK.ok.available || !WK.ok.allowed || WK.on) return; WK.on = true; WK.w.use(stepLen());
      await P.addListener('step', d => { WK.w.step(d.t); RIDE.step(); WATCH.step(ST.ori.on && Number.isFinite(ST.ori.heading) ? ST.ori.heading : null); if (baseSpot().steps != null) { scheduleDraw(); updateMapDom(); } });
      await P.addListener('missed', d => { WK.w.missed(d.n); WATCH.missed(d.n); }); await P.start();
    } catch (e) { WK.on = false; WK.ok ||= { available: false, allowed: false }; }
  }
  // Every good position of the GPS is a new beginning, and measures the steps before it
  function stepsFix(fix) { const m = WK.w.measure(fix); if (m) { saveJson(LS_STEP, { len: m.len, rel: m.rel, t: m.t }); WK.w.use(stepLen()); } WK.w.set(fix); }
  // The user says where he is: the way goes on from there
  function standHere(p, acc) { TR.own = ''; WK.w.set({ lat: p.lat, lon: p.lon, alt: null, acc: acc ?? 0, t: Date.now() }, 'hand'); }
  // The place by steps, when it says more than the last position does
  function byWalk() { const from = WK.w.from(); if (!from || LAST.p && from.by !== 'hand' && LAST.p.t > from.t) return null; const q = WK.w.at(); if (q && (q.steps || q.by === 'hand')) return onTrail(q); return from.by === 'hand' ? { ...from, steps: 0, blind: 0, m: 0, line: [], from } : null; }
  // The same, kept on the trail where the walk began on one and went along it. The trails are those on the phone, or asked for once for each beginning.
  const SN = { ways: null, key: '', busy: false, on: safeJson('pm-step-trail', true) !== false, n: -1, r: null };
  function onTrail(q) {
    if (!SN.on || q.steps < 20 || !q.line?.length) return q; const key = `${q.from.lat.toFixed(4)},${q.from.lon.toFixed(4)},${q.from.t}`;
    if (SN.key !== key && !SN.busy && host().osm) { SN.busy = true; SN.key = key; SN.ways = null; SN.n = -1; SN.r = null; host().osm(PMRoute.box([q.from], 2500), PMRoute.box([q.from], 600)).then(w => { if (SN.key === key) { SN.ways = w.filter(x => PMRoute.isWalk(x.t)).map(x => ({ g: x.g, name: x.t.name || x.t.ref || '' })); SN.n = -1; } }, () => {}).then(() => { SN.busy = false; }); }
    if (!SN.ways || SN.key !== key) return q; if (SN.n !== q.steps) { SN.n = q.steps; SN.r = PMSteps.onWays([q.from, ...q.line], SN.ways, { acc: q.from.acc ?? 15 }); } return SN.r ? { ...q, lat: SN.r.lat, lon: SN.r.lon, trail: SN.r.name || true, fork: SN.r.fork } : q;
  }
  // Where a position that is not from the GPS comes from. One place for these words, so that every page says the same.
  function sourceSay(p, short) {
    const near = Number.isFinite(p.acc) && (p.acc > 0) ? ` ±${fmtDist(p.acc)}` : '';
    if (p.raw) return t(`Raw satellite distances${near}`, `מרחקי הלוויינים${near}`);
    if (p.net) return t(`Wi-Fi and cell${near}`, `Wi-Fi ואנטנות${near}`);
    if (short && p.steps) return p.trail ? t(`By steps, on the trail${near}`, `לפי צעדים, על השביל${near}`) : t(`By steps${near}`, `לפי צעדים${near}`); // over the map there is little room
    if (p.steps != null) return p.steps ? t(`${p.steps} steps from ${p.by === 'hand' ? 'the place you set' : 'the last GPS position'}${near}`, `${p.steps} צעדים מ${p.by === 'hand' ? 'המקום שסומן' : 'מיקום ה־GPS האחרון'}${near}`) : t('Place you set', 'מקום שסומן ידנית');
    if (p.last) return t(`Last GPS position, ${lastAgo(p)}`, `מיקום GPS אחרון, ${lastAgo(p)}`);
    return t('Saved place, no GPS yet', 'מקום שמור, אין GPS עדיין');
  }
  // How long ago that was, in words
  const lastAgo = p => { const m = Math.max(0, Date.now() - p.t) / 60000; return m < 1 ? t('just now', 'ממש עכשיו') : m < 2880 ? t(`${fmtMin(m * 60)} ago`, `לפני ${fmtMin(m * 60)}`) : t(`${Math.round(m / 1440)} days ago`, `לפני ${Math.round(m / 1440)} ימים`); };
  // The position that the whole map stands on, from whichever source is believed
  const baseSpot = () => {
    if (ST.fix && Number.isFinite(ST.fix.lat) && Number.isFinite(ST.fix.lon) && Math.abs(Date.now() - ST.fix.t) < LOST && goBy() === 'gps') return ST.fix;
    // the GPS is silent: the last place that it gave, marked as such, with neither speed nor direction
    const walk = byWalk(), last = [goBy() === 'gps' ? ST.fix : null, LAST.p].filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.t < Date.now() + LOST).sort((a, b) => b.t - a.t)[0], net = netNow();
    // The raw distances to the satellites, which no app can set
    { const o = goBy() === 'own' && ownNow(); if (o) return { lat: o.lat, lon: o.lon, alt: null, acc: o.acc, vacc: null, speed: null, bearing: null, t: o.t, saved: true, raw: true }; }
    // By steps from there, unless Wi-Fi and cell are closer, or the user chose them
    if (walk && TR.own !== 'net' && !(net && (walk.acc == null || net.acc < walk.acc) && !(walk.by === 'hand' && !walk.steps))) return { lat: walk.lat, lon: walk.lon, alt: walk.from.alt, acc: walk.acc, vacc: null, speed: null, bearing: null, t: walk.t, saved: true, steps: walk.steps, blind: walk.blind, m: walk.m, by: walk.by };
    // Wi-Fi and cell still know, when they are newer than that
    if (net && (!last || net.t > last.t || goBy() === 'net')) return { lat: net.lat, lon: net.lon, alt: null, acc: net.acc, vacc: null, speed: null, bearing: null, t: net.t, saved: true, net: true };
    if (last) return { lat: last.lat, lon: last.lon, alt: last.alt ?? null, acc: last.acc ?? null, vacc: null, speed: null, bearing: null, t: last.t, saved: true, last: true };
    const L = host().loc;
    if (L && Number.isFinite(L.lat) && Number.isFinite(L.lon)) return { lat: L.lat, lon: L.lon, alt: L.elev || 0, acc: null, saved: true };
    return { lat: 0, lon: 0, alt: 0, acc: null, saved: true }; // never seen: the app asks for a place before it opens the map
  };

  // A box round the whole United States, Alaska and Hawaii too, where the maps of USGS reach
  const inUsBounds = (lat, lon) => lat >= 17 && lat <= 72 && lon >= -179 && lon <= -64;
  // Which map lies at the bottom: the one chosen, or by itself the one that fits the place
  const activeLayer = (lat, lon) => {
    if (ST.layer && typeof PMTopo !== 'undefined' && PMTopo.LAYERS[ST.layer]) return ST.layer;
    return inUsBounds(lat, lon) ? 'topo' : 'worldTopo';
  };

  // The units in use: {dist: mi | km | nmi, speed: mph | kmh | kn | ms, height: ft | m, temp: F | C, press: hPa | inHg | mmHg}
  const units = () => host().units || (host().us ? { dist: 'mi', speed: 'mph', height: 'ft', temp: 'F', press: 'inHg' } : { dist: 'km', speed: 'kmh', height: 'm', temp: 'C', press: 'hPa' });
  // A distance in words, in the user's units: feet or meters when short
  const fmtDist = m => {
    if (!Number.isFinite(m)) return '—'; const u = units().dist;
    if (u === 'mi') {
      const ft = m * 3.28084;
      if (ft < 1000) return `${Math.round(ft)} ${t('ft', 'רגל')}`;
      return `${(m / 1609.344).toFixed(m >= 16093 ? 1 : 2)} ${t('mi', 'מייל')}`;
    }
    if (m < 1000) return `${Math.round(m)} ${t('m', 'מ׳')}`;
    return u === 'nmi' ? `${(m / 1852).toFixed(m >= 18520 ? 1 : 2)} ${t('NM', 'מייל ימי')}` : `${(m / 1000).toFixed(m >= 10000 ? 1 : 2)} ${t('km', 'ק״מ')}`;
  };

  // A height in words
  const fmtAlt = m => (!Number.isFinite(m) ? '—' : units().height === 'ft' ? `${Math.round(m * 3.28084).toLocaleString('en-US')} ${t('ft', 'רגל')}` : `${Math.round(m).toLocaleString('en-US')} ${t('m', 'מ׳')}`);

  // A speed in words, from meters a second
  const fmtSpeed = ms => {
    if (!Number.isFinite(ms) || ms < 0) return '—'; const [k, w] = { mph: [2.23694, t('mph', 'מייל/ש')], kmh: [3.6, t('km/h', 'קמ״ש')], kn: [1.94384, t('kn', 'קשר')], ms: [1, t('m/s', 'מ׳/שנ׳')] }[units().speed];
    return `${(ms * k).toFixed(1)} ${w}`;
  };
  // The pressure of the air in words, from hPa; a change is written with its sign
  const fmtPress = (p, change) => { if (!Number.isFinite(p)) return '—'; const u = units().press, v = u === 'inHg' ? p * .0295300 : u === 'mmHg' ? p * .750062 : p, n = u === 'inHg' ? 2 : 1; return `${change ? fmtSigned(v, n) : v.toFixed(n)} ${u}`; };

  // A time of day, by the clock of the place
  const fmtTime = ms => {
    if (!Number.isFinite(ms)) return '—';
    if (host().tzSay) return host().tzSay(ms);
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  // An angle in words, or a dash when it is not known
  const fmtDeg = (d, dec = 0) => (Number.isFinite(d) ? `${d.toFixed(dec)}°` : '—');
  // A number with its sign written out
  const fmtSigned = (d, dec = 1, unit = '') => (!Number.isFinite(d) ? '—' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(dec)}${unit}`);

  // A direction as letters: north, northeast and so on
  const cardinal = az => {
    if (!Number.isFinite(az)) return '';
    const dirs = he()
      ? ['צ', 'צ־מז', 'מז', 'ד־מז', 'ד', 'ד־מע', 'מע', 'צ־מע']
      : arab() ? ['ش', 'ش.ق', 'ق', 'ج.ق', 'ج', 'ج.غ', 'غ', 'ش.غ'] : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(((az % 360) + 360) % 360 / 45) % 8];
  };

  // The earth's magnetic field at a place today, by the World Magnetic Model
  const wmmNow = spot => {
    if (typeof PMWmm === 'undefined') return null;
    try {
      const now = new Date();
      const y0 = now.getUTCFullYear();
      const start = Date.UTC(y0, 0, 1);
      const fracYear = y0 + (now.getTime() - start) / (365.25 * 86400000);
      const hKm = Number.isFinite(spot.alt) ? spot.alt / 1000 : 0;
      return PMWmm.field(spot.lat, spot.lon, hKm, fracYear);
    } catch (e) { return null; }
  };

  // How far grid north is from true north at a place
  const gridConvAt = spot => {
    if (typeof PMMgrs === 'undefined') return null;
    try { return PMMgrs.gridConvergence(spot.lat, spot.lon); } catch (e) { return null; }
  };

  // A position in every form in which it is shown: grid, UTM, degrees, and its height above the sea
  const datumOf = spot => {
    const acc = typeof PMTravel !== 'undefined' ? PMTravel.honestAcc(spot.saved ? null : spot, ST.residual != null ? { residualM: ST.residual } : null) : { m: spot.acc ?? null };
    const accM = acc.m;
    const utm = typeof PMMgrs !== 'undefined' ? PMMgrs.toUtm(spot.lat, spot.lon) : null;
    const mgrs = utm ? PMMgrs.formatMgrs(utm, accM || 8) : '—';
    const digits = typeof PMMgrs !== 'undefined' ? PMMgrs.digitsFor(accM || 8) : 4;
    const mgrsStep = [100000, 10000, 1000, 100, 10, 1][digits] || 10;
    const decs = typeof PMTravel !== 'undefined' ? PMTravel.decimalsFor(accM || 10) : 4;
    const geoidN = typeof PMGeoid !== 'undefined' ? PMGeoid.at(spot.lat, spot.lon) : null;
    const altHae = Number.isFinite(spot.alt) ? spot.alt : null;
    const altMsl = altHae != null && Number.isFinite(geoidN) ? altHae - geoidN : altHae;
    return { acc, accM, utm, mgrs, mgrsStep, decs, geoidN, altHae, altMsl };
  };

  // The mark one is going to, if any
  const targetWpt = () => ST.waypoints.find(w => w.id === ST.targetId) || cardTarget() || null;
  // Keeps the track. The last 8000 points are held here; the phone's own recording has all of them.
  const saveTrack = () => saveJson(LS_TRACK, ST.rec.pts.slice(-8000));
  // Keeps the marks
  const saveWpts = () => saveJson(LS_WPT, ST.waypoints);
  // The marks whose time has not run out
  const liveMarks = () => ST.waypoints.filter(w => PMKit.live(w, Date.now()));

  const MIN_ZOOM = 4;
  // How close this map can be looked at
  function maxZoomFor(layerId) {
    if (typeof PMTopo === 'undefined' || !PMTopo.LAYERS) return 17;
    if (layerId && PMTopo.LAYERS[layerId]?.maxZoom) return PMTopo.LAYERS[layerId].maxZoom;
    return Math.max(...Object.values(PMTopo.LAYERS).map(l => l.maxZoom || 16));
  }
  // A zoom brought between the farthest and the closest
  const clampZoom = (z, layerId) => Math.max(MIN_ZOOM, Math.min(maxZoomFor(layerId), Math.round(z)));

  // How much of the canvas is hidden under the bars and buttons, so that the middle of the map is the middle of what is seen
  function measureCanvasInsets(c, w, h) {
    const out = { left: 16, top: 16, right: 16, bottom: 36 };
    const boxRect = c?.getBoundingClientRect?.();
    if (!boxRect || !(boxRect.width > 0) || !(boxRect.height > 0) || typeof document === 'undefined') return out;
    const topEl = document.getElementById('tv-map-top');
    const zoomEl = document.getElementById('tv-map-zoom');
    const topRect = topEl?.getBoundingClientRect?.();
    const zoomRect = zoomEl?.getBoundingClientRect?.();
    if (topRect && topRect.height > 0) {
      out.top = Math.max(out.top, Math.min(h * 0.45, Math.ceil(topRect.bottom - boxRect.top) + 8));
    }
    if (zoomRect && zoomRect.width > 0) {
      const centerRel = (zoomRect.left + zoomRect.right) / 2 - boxRect.left;
      if (centerRel >= boxRect.width / 2) {
        out.right = Math.max(out.right, Math.min(w * 0.35, Math.ceil(boxRect.right - zoomRect.left) + 8));
      } else {
        out.left = Math.max(out.left, Math.min(w * 0.35, Math.ceil(zoomRect.right - boxRect.left) + 8));
      }
    }
    return out;
  }

  // Where this trip began: the first point of the track, or the first good position since the app was opened
  function currentStart() {
    if (ST.rec.pts.length) return { ...ST.rec.pts[0], kind: 'track' };
    if (ST.sessionStart) return { ...ST.sessionStart, kind: 'session' };
    return null;
  }

  // The direction one faces: in a moving car the way driven, otherwise the compass, and walking without one the way walked
  const RIDE = PMHead.rider(), rides = p => Number.isFinite(p?.bearing) && !p.suspect && p.speed >= (ST.mode === 'drive' ? 2.5 : 6), gyroNow = () => (GY.g != null && GY.up && Date.now() - GY.at < 2000 ? { h: GY.g, up: GY.up } : null);
  function activeHeading(spot) {
    // On the move in a car the way driven is truer than a compass beside so much steel; it comes from the satellites
    if (rides(spot)) return spot.bearing;
    { const h = spot && !spot.saved ? RIDE.at(gyroNow(), Date.now()) : null; if (h != null) return h; } // stopped: the way driven, and the turns since by the gyroscope
    if (ST.ori.on && Number.isFinite(ST.ori.heading)) return ST.ori.heading;
    if (Number.isFinite(spot?.speed) && spot.speed >= 0.5 && Number.isFinite(spot?.bearing)) return spot.bearing;
    return null;
  }

  // Which way to turn, in a word
  function turnCue(turnDeg) {
    if (!Number.isFinite(turnDeg)) return '';
    const a = Math.abs(turnDeg);
    if (a <= 15) return t('Ahead', 'ישר לפנים');
    if (a >= 155) return t('Behind', 'מאחוריך');
    return turnDeg > 0
      ? t(`Right ${Math.round(a)}°`, `ימינה ${Math.round(a)}°`)
      : t(`Left ${Math.round(a)}°`, `שמאלה ${Math.round(a)}°`);
  }

  // The map and the compass fill the screen, and the bar below goes away while they do
  function syncFullClass(on) {
    const active = !!on;
    ST.ownsFsopen = active;
    if (typeof document === 'undefined' || !document.body?.classList) return;
    document.body.classList.toggle('fsopen', active);
    document.body.classList.toggle('tv-map-fs', active);
  }

  // Parametric clip of segment (x0,y0)->(x1,y1) inside [xmin,xmax] x [ymin,ymax].
  function clipSeg(x0, y0, x1, y1, xmin, ymin, xmax, ymax) {
    const dx = x1 - x0, dy = y1 - y0;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, x0 - xmin], [dx, xmax - x0], [-dy, y0 - ymin], [dy, ymax - y0]]) {
      if (Math.abs(p) < 1e-9) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
        else { if (r < t0) return null; if (r < t1) t1 = r; }
      }
    }
    return {
      x0: x0 + t0 * dx, y0: y0 + t0 * dy,
      x1: x0 + t1 * dx, y1: y0 + t1 * dy,
      clip0: t0 > 0, clip1: t1 < 1
    };
  }

  // The arrowhead by which the map shows you
  function drawArrowHead(g, x, y, angRad, size, fill, stroke) {
    const ax = size, ay = size * 0.58;
    g.save();
    g.translate(x, y);
    g.rotate(angRad);
    g.beginPath();
    g.moveTo(ax * 0.65, 0);
    g.lineTo(-ax * 0.55, -ay);
    g.lineTo(-ax * 0.25, 0);
    g.lineTo(-ax * 0.55, ay);
    g.closePath();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2.4; g.stroke(); }
    g.fillStyle = fill;
    g.fill();
    g.restore();
  }

  // A small label with a rounded edge, drawn on the canvas
  function drawPill(g, text, x, y, w, h, opts = {}) {
    if (!text) return;
    const font = opts.font || 'bold 11px sans-serif';
    g.save();
    g.font = font;
    const padX = opts.padX ?? 7, boxH = opts.boxH ?? 19;
    const tw = Math.ceil(g.measureText(text).width);
    const bw = tw + padX * 2;
    const margin = opts.margin ?? 8;
    const cx = Math.max(margin + bw / 2, Math.min(w - margin - bw / 2, x));
    const cy = Math.max(margin + boxH / 2, Math.min(h - margin - boxH / 2, y));
    const rx = cx - bw / 2, ry = cy - boxH / 2;
    g.fillStyle = opts.bg || 'rgba(9,15,25,0.9)';
    g.strokeStyle = opts.border || 'rgba(255,255,255,0.22)';
    g.lineWidth = 1.1;
    g.beginPath();
    if (g.roundRect) g.roundRect(rx, ry, bw, boxH, 6); else g.rect(rx, ry, bw, boxH);
    g.fill();
    g.stroke();
    g.fillStyle = opts.fg || '#f0efea';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, cx, cy + 0.5);
    g.restore();
  }

  // Mean solar time string from longitude
  const solarClockSay = lon => {
    const now = new Date();
    const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
    const solMin = ((utcMin + lon * 4) % 1440 + 1440) % 1440;
    const hh = Math.floor(solMin / 60), mm = Math.floor(solMin % 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  // Where the sun stands over a place
  const sunAtSpot = (lat, lon, ms = Date.now()) => {
    if (host().solar) return host().solar(lat, lon, ms);
    const alt = typeof PMTravel !== 'undefined' ? PMTravel.sunAlt(lat, lon, ms) : null;
    return alt != null ? { alt, az: null } : null;
  };

  // ---------- off-DOM tile cache (never adds <img> to DOM, avoids auditAll broken-image failures) ----------
  const tileCache = new Map();
  // Asks for one drawing at the screen's next turn. However often it is asked in between, it draws once.
  function scheduleDraw() {
    if (ST.drawRaf) return;
    let ran = false;
    const id = requestAnimationFrame(() => {
      ran = true;
      ST.drawRaf = 0;
      const v = host().view || 'hub';
      if (v === 'map') { drawMap(); updateMapDom(); }
      if (v === 'position') { if (ST.posPart === 'sat') drawSkyplot(); POS.update(baseSpot()); }
      if (v === 'compass') { drawCompass(); if (ST.cmpFace === 'sat' && !ST.cmpInfo) POS.faceUpdate(); }
    });
    if (!ran) ST.drawRaf = id;
  }

  // A picture of the map, from memory or fetched. The oldest go when there are too many.
  function getTile(url) {
    if (!url) return null; if (url.startsWith('vec:')) return vecTile(url);
    const hit = tileCache.get(url), mine = /^https?:\/\/localhost|^file:|_capacitor_file_/.test(url);
    if (hit) {
      tileCache.delete(url); tileCache.set(url, hit); // what is in use stays: the one not looked at for the longest time goes first
      // A picture that did not come is asked for again: after 15 seconds, then 30, 60 and 120. Of a file that is not there nothing more can be hoped.
      if (hit.fail && !mine && hit.n < 5 && Date.now() - hit.at > 7500 * 2 ** hit.n) { hit.fail = false; hit.n++; hit.at = Date.now(); hit.img.src = ''; hit.img.src = url; }
      return hit;
    }
    while (tileCache.size > 900) tileCache.delete(tileCache.keys().next().value);
    const entry = { img: new Image(), ok: false, fail: false, n: 1, at: Date.now() }, who = mine ? '' : (/^https:\/\/([^/]+)/.exec(url) || [])[1];
    entry.img.onload = () => { entry.ok = entry.img.naturalWidth > 0; if (who) tally(who, 0); scheduleDraw(); };
    entry.img.onerror = () => { if (entry.fail) return; entry.fail = true; entry.at = Date.now(); if (who) tally(who, 1); scheduleDraw(); if (who) setTimeout(scheduleDraw, 7600 * 2 ** entry.n); };
    entry.img.src = url;
    tileCache.set(url, entry);
    return entry;
  }
  // ---------- the map that is drawn on the phone (src/vector-core.js) ----------
  PMTopo.LAYERS.vector = { id: 'vector', name: 'Drawn map, works offline', he: 'מפה מצוירת, פועלת ללא רשת', scope: 'world', kind: 'map', url: '', maxZoom: 18, license: PMVector.BY, bytesGuess: 30000 };
  const VEC = new Map(); // squares that are open: key -> {d, p, at, fail}
  // One square, opened. While it is on its way `d` is missing
  function vecSquare(k) {
    let q = VEC.get(k); if (q && !(q.fail && Date.now() - q.at > 15000)) { VEC.delete(k); VEC.set(k, q); return q; } if (!host().square) return null; q = { d: null, at: Date.now(), fail: false }; VEC.set(k, q); while (VEC.size > 40) VEC.delete(VEC.keys().next().value);
    q.p = host().square(k).then(u => { q.d = PMVector.open(u); q.names = {}; }, () => { q.fail = true; q.at = Date.now(); }).then(() => scheduleDraw()); return q;
  }
  const vecAt = (z, x, y) => { const k = Math.max(0, z - PMVector.TOP); return [`${z - k}/${x >> k}/${y >> k}`, { x: x & (2 ** k - 1), y: y & (2 ** k - 1), k }]; };
  // A square as a picture, painted once at twice the points
  function vecTile(url) {
    const hit = tileCache.get(url); if (hit) { tileCache.delete(url); tileCache.set(url, hit); if (!hit.fail && hit.ok) return hit; } const [z, x, y] = url.slice(4).split('/').map(Number), [k, cut] = vecAt(z, x, y), q = vecSquare(k), e = hit || { img: null, ok: false, fail: false, n: 1, at: Date.now() }; if (!hit) tileCache.set(url, e);
    e.fail = !q || q.fail; if (!q?.d) return e; const c = document.createElement('canvas'); c.width = c.height = 512; c.naturalWidth = 512; const g = c.getContext('2d'); g.scale(2, 2); PMVector.paint(g, q.d, z, 256, cut); e.img = c; e.ok = true; return e;
  }
  // The names on it, upright whichever way the map is turned. The weightiest come first, and what would lie on another is left out.
  function vecNames(g, w, h, z, x0, x1, y0, y1, toPx, rot) {
    const box = [], lang = arab() ? 'ar' : he() ? 'he' : 'en', n = 2 ** z, all = [], seen = new Set(); g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) { if (ty < 0 || ty >= n) continue; const [k] = vecAt(z, ((tx % n) + n) % n, ty); if (seen.has(k)) continue; seen.add(k); const q = VEC.get(k); if (!q?.d) continue; const l = q.names[`${z}${lang}`] ||= PMVector.names(q.d, z, lang), [zz, X, Y] = k.split('/').map(Number); for (const o of l) all.push([o, zz, X, Y]); }
    all.sort((a, b) => a[0].rank - b[0].rank); let put = 0; for (const [o, zz, X, Y] of all) {
      if (put > 90) break; const [la, lo] = PMTopo.latLon(X + o.u, Y + o.v, zz), [px, py] = toPx(la, lo); if (px < -20 || py < -20 || px > w + 20 || py > h + 20) continue; g.font = `${o.rank < 6 ? 600 : 500} ${o.size}px Inter, sans-serif`; const tw = g.measureText(o.s).width; if (o.turn != null && tw > o.len * 256 * 2 ** (z - zz) * 1.15) continue;
      let a = o.turn == null ? 0 : o.turn + rot; a = Math.atan2(Math.sin(a), Math.cos(a)); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; const bw = Math.abs(Math.cos(a)) * tw + Math.abs(Math.sin(a)) * o.size + 6, bh = Math.abs(Math.sin(a)) * tw + Math.abs(Math.cos(a)) * o.size + 4, b = [px - bw / 2, py - bh / 2, px + bw / 2, py + bh / 2]; if (box.some(q => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) continue; box.push(b); put++;
      g.save(); g.translate(px, py); g.rotate(a); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.strokeText(o.s, 0, 0); g.fillStyle = o.color; g.fillText(o.s, 0, 0); g.restore();
    } g.restore();
  }
  // Roads and addresses that Overture has and the map has not: src/vector-core.js
  const OVT = new Map(); function overtureSoon(k) { let q = OVT.get(k); if (q && !(q.fail && Date.now() - q.at > 60000)) return q; if (!host().overture) return null; q = { at: Date.now() }; OVT.set(k, q); while (OVT.size > 24) OVT.delete(OVT.keys().next().value); const v = vecSquare(k); Promise.all([host().overture(k), v?.p]).then(([o]) => { q.doors = o.doors; q.roads = v?.d ? PMVector.missing(v.d.transportation.filter(f => f.type === 2).flatMap(f => f.g), o.roads) : []; q.known = !!v?.d; }, () => { q.fail = true; q.at = Date.now(); }).then(() => scheduleDraw()); return q; }
  // Draws them: the roads in magenta, and from zoom 17 on the numbers of the houses
  function drawOverture(g, w, h, z, x0, x1, y0, y1, toPx) {
    if (z < 14) return; const seen = new Set(), k2 = z - 14; g.save(); g.lineJoin = g.lineCap = 'round';
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) { const X = tx >> k2, Y = ty >> k2, k = `14/${X}/${Y}`; if (seen.has(k)) continue; seen.add(k); const q = overtureSoon(k); if (!q?.roads) continue; const P = (u, v) => toPx(...PMTopo.latLon(X + u, Y + v, 14));
      for (const [c, lw] of [['rgba(255,255,255,.85)', 5], ['#c2187a', 2.6]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const r of q.roads) r.g.forEach((p, i) => { const s = P(p[0], p[1]); if (i) g.lineTo(s[0], s[1]); else g.moveTo(s[0], s[1]); }); g.stroke(); }
      if (z >= 17) { g.font = '500 10px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.9)'; g.fillStyle = '#7a1150'; const box = []; for (const d of q.doors) { const [x, y] = P(d.u, d.v); if (x < 0 || y < 0 || x > w || y > h || box.some(b => Math.abs(b[0] - x) < 22 && Math.abs(b[1] - y) < 12)) continue; box.push([x, y]); g.strokeText(d.s, x, y); g.fillText(d.s, x, y); } } }
    g.restore();
  }
  // How many pictures came from each server and how many did not, for the report
  const TALLY = new Map(), tally = (who, k) => { const q = TALLY.get(who) || [0, 0]; q[k]++; TALLY.set(who, q); };


  // Makes a canvas as sharp as the screen, and gives its size in ordinary points
  const hiDpi = c => {
    if (!c) return null;
    const rect = c.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || c.clientWidth || 340));
    const hRaw = c.dataset.flexH ? (rect.height || Number(c.dataset.h)) : (Number(c.dataset.h) || rect.height);
    const h = Math.max(c.dataset.flexH ? 100 : 180, Math.round(hRaw || 260)); // a drawing higher than its box would be pressed flat
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h };
  };

  // ---------- MORE (travel/hub): everything that is not on the map itself ----------
  const ICO = {
    leaf: '<path d="M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19l8-8"/>',
    photo: '<path d="M4 7h4l2-3h4l2 3h4v12H4z"/><circle cx="12" cy="13" r="3.500"/>',
    // the tools under More
    split: '<path d="M4 4h16v7H4zM4 13h16v7H4z"/><path d="m6 11 4-4 3 3 2-2 3 3"/>', wifi: '<path d="M3 9.500a13 13 0 0 1 18 0M6 13a8.500 8.500 0 0 1 12 0M9 16.300a4.300 4.300 0 0 1 6 0"/><circle cx="12" cy="19.300" r="1.200"/>',
    card: '<path d="M5 3h14v18H5zM8 8h3M8 12h3M8 16h3M14 8h2M14 12h2M14 16h2"/>', flag: '<path d="M6 21V4M6 5h11l-3 4 3 4H6"/>', track: '<path d="M4 19c4 0 3-6 7-6s3-6 9-8" stroke-dasharray="3 3.500"/><circle cx="4" cy="19" r="1.500"/><circle cx="20" cy="5" r="1.500"/>',
    help: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>', aim: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    dial: '<circle cx="12" cy="12" r="9"/><path d="m12 6 2.500 6-2.500 6-2.500-6z"/>', sat: '<rect x="9.500" y="9.500" width="5" height="5" transform="rotate(45 12 12)"/><path d="m4 9 5-5 3 3-5 5zM12 17l5-5 3 3-5 5z"/>',
    gauge: '<path d="M4 17a8.500 8.500 0 1 1 16 0M12 14l4-5"/><circle cx="12" cy="14" r="1.300"/>', cross: '<path d="M3 20 17 5M21 20 7 5"/><circle cx="12" cy="10.400" r="2.500"/>',
    save: '<path d="M12 4v10M8 10.500l4 4 4-4M4 16v4h16v-4"/>', sun: '<circle cx="12" cy="13" r="4"/><path d="M12 4v2.500M4 13h2M18 13h2M6 7l1.500 1.500M18 7l-1.500 1.500M3 20h18"/>',
    road: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 10.500v3M12 17v3"/>', car: '<path d="M4 16v-4l2-5.500h12L20 12v4zM4 12h16"/><circle cx="7.500" cy="17" r="1.800"/><circle cx="16.500" cy="17" r="1.800"/>',
    boat: '<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>', find: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5.500 5.500"/>',
    voice: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9.500 5 5M22 9.500l-5 5"/>',
    back: '<path d="M15 5 8 12l7 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', next: '<path d="m9 5 7 7-7 7"/>', up: '<path d="m5 15 7-7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>',
    route: '<circle cx="5" cy="19" r="2.300"/><circle cx="19" cy="5" r="2.300"/><path d="M7.300 19H14a3.500 3.500 0 0 0 0-7h-4a3.500 3.500 0 0 1 0-7h6.700"/>', ways: '<circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M5 17V9a4 4 0 0 1 4-4h8M7 19h8a4 4 0 0 0 4-4V7"/>',
    eye: '<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M10 5.200A10 10 0 0 1 12 5c6.400 0 10 7 10 7a17 17 0 0 1-3.200 4M6.500 6.800A17 17 0 0 0 2 12s3.600 7 10 7a10 10 0 0 0 5-1.400M3 3l18 18"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', paw: '<circle cx="6" cy="11" r="1.8"/><circle cx="10" cy="6.500" r="1.8"/><circle cx="14.500" cy="6.500" r="1.8"/><circle cx="18" cy="11" r="1.8"/><path d="M12 11c-3 0-5.500 4-5.500 6.500S9 20 12 19s5.500 1 5.500-1.500S15 11 12 11z"/>', steps: '<path d="M4 20h4v-4h4v-4h4V8h4M8 9 4 5M4 9V5h4"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>', unlink: '<path d="M14.500 15.500 19 11a4 4 0 0 0-6-6l-1.500 1.500M9.500 8.500 5 13a4 4 0 0 0 6 6l1.500-1.500M4 4l16 16"/>',
    fork: '<path d="M12 21v-9M12 12 5 4M12 12l7-8"/><circle cx="12" cy="12" r="2"/>', file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>', plug: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>', group: '<circle cx="8" cy="9" r="3"/><circle cx="17" cy="10" r="2.300"/><path d="M2.500 20a5.500 5.500 0 0 1 11 0M15 15.500a4.500 4.500 0 0 1 6.500 4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5"/>', me: '<path d="M12 3 19 20.500 12 17 5 20.500z"/>'
  };
  // One of the small drawings above, as an icon; arrows turn round in Hebrew
  const ico = (k, fill) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${(k === 'back' || k === 'next') && rtl() ? ' style="transform:scaleX(-1)"' : ''}>${ICO[k]}</svg>`;

  // The page More
  function hubHtml() {
    const row = (attr, name, sub) => `<button type="button" class="tv-row" ${attr}><span><b>${name}</b><small>${sub}</small></span>${ico('next')}</button>`;
    const group = (name, rows) => `<h3 class="lh">${name}</h3>${rows.join('')}`;
    const T = (d, k, n) => [`data-tv-open="${d}"`, k, n], box = (name, l) => `<section data-hub><h3 class="lh">${name}</h3><div class="tv-tools">${l.map(([a, k, n]) => `<button type="button" ${a}>${ico(k)}<span>${n}</span></button>`).join('')}</div></section>`;
    // By what one wants to do, the most used first in each. Each tool stands in one group only.
    return `<div class="tv-more"><label class="tv-hubq">${ico('find')}<input id="tv-hubq" type="search" autocomplete="off" enterkeyhint="search" placeholder="${t('Look for a tool', 'חיפוש כלי')}" aria-label="${t('Look for a tool', 'חיפוש כלי')}"></label>
      <p id="tv-hubnone" role="status" hidden>${t('No tool has that name.', 'אין כלי בשם הזה.')}</p>
      ${box(t('Find', 'חיפוש'), [T('find', 'find', t('Find a place', 'חיפוש מקום')), T('objects', 'aim', t('Find things', 'חיפוש דברים')), T('waypoints', 'flag', t('My places', 'המקומות שלי')), T('lists', 'file', t('My lists', 'הרשימות שלי')), T('fuel', 'car', t('Fuel and charging', 'דלק וטעינה')), T('inside', 'split', t('Inside a building', 'בתוך בניין')), T('street', 'photo', t('Photos from the street', 'תמונות מהרחוב')), T('animals', 'paw', t('Animals seen', 'בעלי חיים'))])}
      ${box(t('Routes', 'דרכים'), [['data-tv-plan="1"', 'route', t('Plan a route', 'תכנון דרך')], T('ways', 'ways', t('Compare ways', 'השוואת דרכים')), T('tour', 'flag', t('Pass and avoid', 'לעבור ולהימנע')), T('three', 'fork', t('Three routes', 'שלוש דרכים')), T('card', 'card', t('Route card', 'כרטיס ניווט')), ['data-go="travel/track"', 'track', t('Track', 'מסלול')]])}
      ${box(t('The map', 'המפה'), [T('layers', 'layers', t('Layers', 'שכבות')), T('atlas', 'layers', t('More maps', 'עוד מפות')), ['data-tv-split="1"', 'split', t('Two maps', 'שתי מפות')], T('shed', 'eye', t('What can be seen', 'מה נראה מכאן')), T('files', 'file', t('Files', 'קבצים')), T('print', 'file', t('Print the map', 'הדפסת המפה'))])}
      ${box(t('Before you go', 'לפני היציאה'), [T('area', 'save', t('Save an area', 'שמירת אזור')), T('pack', 'save', t('Pack the route', 'אריזת הדרך')), T('back', 'clock', t('Back by', 'חזרה עד')), T('team', 'group', t('Share with a group', 'שיתוף בקבוצה')), T('ages', 'clock', t('How old is it', 'בן כמה זה')), T('receiver', 'plug', t('Outside receiver', 'מקלט חיצוני'))])}
      ${box(t('When you need it', 'בשעת הצורך'), [T('help', 'help', t('Help nearby', 'עזרה בסביבה')), T('seek', 'group', t('Search for someone', 'חיפוש אדם')), T('outs', 'fork', t('Ways out', 'דרכי יציאה')), T('cover', 'wifi', t('Find a signal', 'חיפוש קליטה')), T('land', 'aim', t('Flat open ground', 'קרקע שטוחה ופתוחה')), T('repeat', 'wifi', t('Radio repeaters', 'ממסרי רדיו'))])}
      ${box(t('Where am I, with no GPS', 'היכן אני, ללא GPS'), [T('marks', 'cross', t('By landmarks', 'לפי נקודות ציון')), T('trailfix', 'track', t('On a trail', 'על שביל')), T('junction', 'fork', t('By a junction', 'לפי צומת')), T('ridge', 'eye', t('By the hills', 'לפי הגבעות')), T('sun', 'sun', t('By the sun', 'לפי השמש')), T('count', 'steps', t('Back by counting', 'חזרה לפי ספירה')), T('gaps', 'fork', t('Between houses', 'בין בתים'))])}
      ${box(t('Weather and around you', 'מזג אוויר וסביבה'), [T('coming', 'car', t('What is coming', 'מה מתקרב')), T('around', 'aim', t('Around you now', 'סביבך עכשיו')), T('eyes', 'eye', t('What the camera sees', 'מה שהמצלמה רואה')), T('alerts', 'bell', t('Alerts', 'התרעות')), T('sight', 'eye', t('Visibility', 'ראות')), T('breath', 'leaf', t('Air and pollen', 'אוויר ואבקנים')), T('tide', 'boat', t('Tides', 'גאות ושפל')), T('airspace', 'layers', t('Airspace', 'מרחב אווירי')), ['data-go="travel/speed"', 'car', t('Passing cars', 'מכוניות עוברות')]])}
      ${box(t('What the phone measures', 'מה שהטלפון מודד'), [['data-ps-open="pos"', 'aim', t('Position', 'מיקום')], ['data-ps-open="dir"', 'dial', t('Direction', 'כיוון')], ['data-ps-open="sat"', 'sat', t('Satellites', 'לוויינים')], ['data-ps-open="sen"', 'gauge', t('Sensors', 'חיישנים')], ['data-ps-open="sig"', 'wifi', t('Radio signals', 'אותות רדיו')], T('check', 'sat', t('Check the GPS', 'בדיקת ה־GPS'))])}
      ${group(t('Set up and check', 'הכנה ובדיקה'), [
        row('data-tv-numbers="1"', t('Compass numbers, explained', 'מספרי המצפן, מוסברים'), t('Every reading and its source, and the WMM2025 calculator', 'כל קריאה ומקורה, ומחשבון WMM2025')),
        row('data-go="backup"', t('Copy of your data', 'עותק של הנתונים'), t('To keep, or to move to another phone', 'לשמירה, או למעבר לטלפון אחר')),
        row('data-go="settings"', t('Settings', 'הגדרות'), t('Numbers under the map, recording, units, language', 'המספרים מתחת למפה, הקלטה, יחידות, שפה')),
        row('data-go="diag"', t('Diagnostics', 'אבחון'), t('A report, when something is wrong', 'דוח, כשמשהו אינו תקין'))
      ])}
      <p class="small dim">${t('Your position stays on this phone unless you share it. Map pictures are fetched from the map’s own server for the area on the screen.', 'המיקום נשאר בטלפון אלא אם תשתף אותו. תמונות המפה נטענות משרת המפה עבור האזור שעל המסך.')}</p>
    </div>`;
  }

  // ---------- THE TRACK (travel/track) ----------
  function elevationSvg(pts) {
    const withEle = pts.filter(p => Number.isFinite(p.ele));
    if (withEle.length < 2) return '';
    const W = 340, H = 96;
    const minE = Math.min(...withEle.map(p => p.ele)), maxE = Math.max(...withEle.map(p => p.ele));
    const span = Math.max(5, maxE - minE);
    const pad = span * 0.12;
    const lo = minE - pad, hi = maxE + pad;
    const xs = withEle.map((_, i) => 42 + (i / (withEle.length - 1)) * (W - 52));
    const ys = withEle.map(p => 10 + ((hi - p.ele) / (hi - lo)) * (H - 30));
    const path = withEle.map((_, i) => `${i === 0 ? 'M' : 'L'}${xs[i].toFixed(1)} ${ys[i].toFixed(1)}`).join('');
    const area = `${path} L${xs[xs.length - 1].toFixed(1)} ${(H - 20).toFixed(1)} L${xs[0].toFixed(1)} ${(H - 20).toFixed(1)} Z`;
    return `
      <svg viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="${t('Track elevation profile', 'פרופיל גובה של המסלול')}" style="width:100%;display:block">
        <defs><linearGradient id="tvElG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7fd1c7" stop-opacity=".42"/><stop offset="100%" stop-color="#7fd1c7" stop-opacity=".02"/></linearGradient></defs>
        <path d="M42 10H${W - 10} M42 ${H - 20}H${W - 10}" stroke="#fff" stroke-opacity=".14"/>
        <text x="38" y="14" text-anchor="end" font-size="10" fill="#aeb8d0">${Math.round(maxE)}m</text>
        <text x="38" y="${H - 20}" text-anchor="end" font-size="10" fill="#aeb8d0">${Math.round(minE)}m</text>
        <path d="${area}" fill="url(#tvElG)"/>
        <path d="${path}" fill="none" stroke="#7fd1c7" stroke-width="2" stroke-linejoin="round"/>
        <text x="42" y="${H - 5}" font-size="10" fill="#aeb8d0">${t('Start', 'התחלה')}</text>
        <text x="${W - 10}" y="${H - 5}" text-anchor="end" font-size="10" fill="#aeb8d0">${t('End', 'סיום')} (${withEle.length})</text>
      </svg>
    `;
  }

  // The color and the name of a satellite system
  function constelStyle(c) {
    return ({
      1: { color: '#69db7c', shape: 'circle', abbr: 'G' },   // GPS
      6: { color: '#5ea8ff', shape: 'square', abbr: 'E' },   // Galileo
      3: { color: '#ff9f5a', shape: 'tri', abbr: 'R' },      // GLONASS
      5: { color: '#d08cff', shape: 'diamond', abbr: 'B' },  // BeiDou
      4: { color: '#f2c66d', shape: 'star', abbr: 'J' },     // QZSS
      2: { color: '#7fd1c7', shape: 'circle', abbr: 'S' },   // SBAS
      7: { color: '#ff7eb6', shape: 'diamond', abbr: 'I' }   // NavIC
    })[c] || { color: '#aeb8d0', shape: 'circle', abbr: '?' };
  }

  // The page Track: recording, position, satellites, and files in and out
  function trackHtml(spot) {
    const q = PMTravel.trackStats(ST.rec.pts), any = q.points > 1, g = guideNow(spot);
    const row = (n, v, s = '') => `<div class="ps-row"><span>${n}</span><b dir="auto"><bdi>${esc(v)}</bdi></b><small>${esc(s)}</small></div>`;
    return `<div class="ps"><div class="ps-big"><b dir="ltr">${any ? fmtDist(q.distanceM) : '—'}</b><p>${ST.recording ? t('Recording now.', 'מקליט עכשיו.') : any ? t('Not recording. The last track is kept.', 'לא מקליט. המסלול האחרון שמור.') : t('No track yet. It goes on with the screen locked.', 'עוד אין מסלול. ההקלטה נמשכת גם במסך נעול.')}</p></div>
        <div class="tv-acts"><button type="button" id="tv-rec" class="${ST.recording ? 'rec' : 'pri'}">${ST.recording ? t('Stop', 'עצור') : t('Record', 'הקלט')}</button><button type="button" data-go="travel/map">${t('Show on the map', 'הצג במפה')}</button></div>
        <h3>${t('How you travel', 'איך נוסעים')}</h3>
        <div class="tv-seg" role="group" aria-label="${t('How you travel', 'איך נוסעים')}">${['walk', 'hike', 'drive'].map(m => `<button type="button" data-tv-mode="${m}" aria-pressed="${ST.mode === m}">${{ walk: t('Walk', 'הליכה'), hike: t('Hike', 'שטח'), drive: t('Drive', 'נסיעה') }[m]}</button>`).join('')}</div>
        ${elevationSvg(ST.rec.pts)}
        <h3>${t('This track', 'המסלול הזה')}</h3>
        ${row(t('Time', 'זמן'), any ? PMTravel.formatDuration(q.durationMs) : '—')}
        ${row(t('Speed, on average', 'מהירות ממוצעת'), any ? fmtSpeed(q.avgSpeedMs) : '—', any ? `${t('fastest', 'שיא')} ${fmtSpeed(q.maxSpeedMs)}` : '')}
        ${row(t('Climbed', 'עלייה'), any ? fmtAlt(q.ascentM) : '—', any ? `${t('down', 'ירידה')} ${fmtAlt(q.descentM)}` : '')}
        ${row(t('Back to the start', 'חזרה להתחלה'), g.ok ? fmtDist(g.directM) : '—', g.ok && g.directM >= 3 ? `${Math.round(g.directBearing)}° ${cardinal(g.directBearing)}` : '')}
        ${row(t('Points', 'נקודות'), String(q.points), q.suspectCount ? t(`${q.suspectCount} low-confidence, kept and marked`, `${q.suspectCount} באמינות נמוכה, נשמרו וסומנו`) : '')}
        <h3>${t('Files', 'קבצים')}</h3>
        <div class="btns">
          <button type="button" id="tv-gpx-in-btn">${t('Open a GPX file', 'פתח קובץ GPX')}</button><input type="file" id="tv-gpxin" accept=".gpx,application/gpx+xml,text/xml" hidden aria-label="${t('A GPX file', 'קובץ GPX')}">
          <button type="button" id="tv-gpx-out">${t('Save as GPX, with my places', 'שמור כ־GPX, עם המקומות שלי')}</button>
          <button type="button" id="tv-csv-out">${t('Save as a table (CSV)', 'שמור כטבלה (CSV)')}</button>
          ${UNDO.f ? `<button type="button" id="tv-undo">${UNDO.say} ${t('Undo', 'בטל')}</button>` : ''}${ST.rec.pts.length ? `<button type="button" id="tv-clear">${t('Delete this track', 'מחק את המסלול')}</button>` : ''}
        </div>
        ${ST.lastMsg ? `<p class="small dim" role="status">${esc(ST.lastMsg)}</p>` : ''}</div>`;
  }

  // The satellites as they stand over you, with the strength of each
  function drawSkyplot() {
    const c = document.getElementById('tv-skyplot');
    const P = hiDpi(c); if (!P) return;
    const { g, w, h } = P;
    const cx = w / 2, cy = h / 2;
    const R = Math.min(w, h) * 0.42;
    const north = ST.northUp && host().view !== 'compass', rotDeg = north || !Number.isFinite(ST.ori.heading) ? 0 : -ST.ori.heading;

    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0e0e0d';
    g.fillRect(0, 0, w, h);

    // Elevation rings: 0°, 30°, 60°, center 90°
    for (const [el, label] of [[0, '0°'], [30, '30°'], [60, '60°']]) {
      const r = R * ((90 - el) / 90);
      g.strokeStyle = el === 0 ? 'rgba(242,198,109,0.35)' : 'rgba(255,255,255,0.14)';
      g.lineWidth = el === 0 ? 1.5 : 1;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#9aa6bf'; g.font = '10px sans-serif';
      g.fillText(label, cx + 3, cy - r + 11);
    }

    // Azimuth spokes every 30° rotated with heading (unless North Locked)
    for (let deg = 0; deg < 360; deg += 30) {
      const a = (deg + rotDeg - 90) * Math.PI / 180;
      const x1 = cx + R * Math.cos(a), y1 = cy + R * Math.sin(a);
      g.strokeStyle = deg % 90 === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.07)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(x1, y1); g.stroke();
      if (deg % 90 === 0) {
        const lbl = ['N', 'E', 'S', 'W'][deg / 90];
        const lx = cx + (R + 13) * Math.cos(a), ly = cy + (R + 13) * Math.sin(a);
        g.fillStyle = lbl === 'N' ? '#ff746c' : '#d8dfee';
        g.font = lbl === 'N' ? 'bold 12px sans-serif' : '11px sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(lbl, lx, ly);
      }
    }

    // Device top-of-phone lubber line when rotating with compass
    if (!north) {
      g.fillStyle = '#f2c66d';
      g.beginPath();
      g.moveTo(cx, cy - R - 18); g.lineTo(cx - 5, cy - R - 8); g.lineTo(cx + 5, cy - R - 8);
      g.closePath(); g.fill();
    }

    // Draw satellites
    g.textAlign = 'center'; g.textBaseline = 'top';
    const marks = [];
    for (const s of ST.sats || []) {
      if (!Number.isFinite(s.az) || !Number.isFinite(s.el) || s.el < 0 || s.el > 90) continue;
      const st = constelStyle(s.c);
      const band = PMTravel.bandOf(s.mhz, s.c);
      const isL5 = band === 'L5' || band === 'E5a' || band === 'B2a';
      const r = R * ((90 - s.el) / 90);
      const a = (s.az + rotDeg - 90) * Math.PI / 180;
      const px = cx + r * Math.cos(a), py = cy + r * Math.sin(a);

      if (isL5) {
        g.strokeStyle = '#f2c66d'; g.lineWidth = 2;
        g.beginPath(); g.arc(px, py, 9, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = st.color; g.strokeStyle = st.color; g.lineWidth = 2;
      g.beginPath();
      if (st.shape === 'square') g.rect(px - 5, py - 5, 10, 10);
      else if (st.shape === 'tri') { g.moveTo(px, py - 6); g.lineTo(px + 6, py + 5); g.lineTo(px - 6, py + 5); g.closePath(); }
      else if (st.shape === 'diamond') { g.moveTo(px, py - 6); g.lineTo(px + 6, py); g.lineTo(px, py + 6); g.lineTo(px - 6, py); g.closePath(); }
      else g.arc(px, py, 5.5, 0, Math.PI * 2);
      if (s.used) g.fill(); else g.stroke();

      // a satellite heard on two frequencies is one mark
      const id = `${s.c}:${s.id}`; if (!marks.some(m => m.id === id)) marks.push({ id, x: px, y: py, used: s.used, cn0: s.cn0 || 0, say: `${st.abbr}${s.id}${Number.isFinite(s.cn0) ? ` ${Math.round(s.cn0)}` : ''}` });
    }
    for (const q of sunMoon(baseSpot())) if (q.alt > 0) { const r = R * (90 - q.alt) / 90, a = (q.az + rotDeg - 90) * Math.PI / 180; g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); bead(g, q.k, 11); g.restore(); }
    // The names come after all the marks: below, above or beside its own mark, wherever none of the others is covered, and the strongest first. One that has no room is left out here; the table has them all
    g.font = '10px sans-serif'; const names = [], hits = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (const m of marks.sort((a, b) => b.used - a.used || b.cn0 - a.cn0)) {
      const W = g.measureText(m.say).width, box = [[m.x - W / 2, m.y + 11], [m.x - W / 2, m.y - 21], [m.x + 12, m.y - 5], [m.x - 12 - W, m.y - 5]].map(([x, y]) => [x, y, x + W, y + 10])
        .find(q => q[0] > 0 && q[2] < w && q[1] > 0 && q[3] < h && !names.some(o => hits(q, o)) && !marks.some(o => o !== m && hits(q, [o.x - 9, o.y - 9, o.x + 9, o.y + 9])));
      if (!box) continue; names.push(box); g.fillStyle = m.used ? '#f0efea' : '#9aa6bf'; g.fillText(m.say, (box[0] + box[2]) / 2, box[1]);
    }
  }

  // ---------- MAP & TACTICAL FIELD PAGE (travel/map) ----------
  function mapCenter(spot) {
    if (!ST.follow && Number.isFinite(ST.panLat) && Number.isFinite(ST.panLon)) {
      return { lat: ST.panLat, lon: ST.panLon };
    }
    return { lat: spot.lat, lon: spot.lon };
  }

  // ---------- A WAY OF ONE'S OWN: drawn on the map, measured, followed ----------
  const PL = ST.plan;
  // Keeps the drawn route
  const savePlan = () => saveJson(LS_PLAN, { pts: PL.pts, snap: PL.snap, open: PL.open, mode: PL.mode, leave: PL.leave, like: PL.like || null, avoid: PL.avoid || [], order: PL.order || 'best' });
  // Is the route for a car?
  const byCar = () => PL.mode === 'car', byBike = () => PL.mode === 'bike';
  // A length of time in hours and minutes
  const fmtMin = sec => { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? `${h} ${t('h', 'שע׳')} ${m % 60} ${t('min', 'דק׳')}` : `${m} ${t('min', 'דק׳')}`; };
  const legMade = p => p.via?.length > 1; // the piece that ends here runs along mapped trails
  /** The whole line, piece by piece, each point knowing whether the way to it is on a mapped path. */
  function planLine() {
    const out = [];
    PL.pts.forEach((p, i) => {
      if (i && legMade(p)) p.via.forEach((q, k) => out.push({ lat: q[0], lon: q[1], path: k > 0 && !q[3], s: q[2] || 0 }));
      out.push({ lat: p.lat, lon: p.lon, path: false });
    });
    return out.filter((p, i) => !i || PMRoute.dist(out[i - 1], p) > .3);
  }
  // The route as a list of steps. A step that goes on over the next point of the route is counted as one.
  function planSteps() {
    const out = [];
    PL.pts.forEach((p, i) => {
      if (!i) return;
      const l = legMade(p) ? p.steps : [{ name: '', kind: 'straight', m: PMRoute.dist(PL.pts[i - 1], p), turn: null, dir: PMRoute.bearing(PL.pts[i - 1], p), lat: PL.pts[i - 1].lat, lon: PL.pts[i - 1].lon }];
      for (const s of l) { const last = out[out.length - 1]; if (last && s.kind !== 'straight' && s.kind !== 'open' && last.kind === s.kind && last.name === s.name && s === l[0]) last.m += s.m; else out.push({ ...s }); }
    });
    return out;
  }
  // What a step goes on, in a word
  const kindWord = s => s.name || ({ straight: t('straight line', 'קו ישר'), open: t('over open ground', 'בשטח פתוח'), path: t('a path', 'שביל'), footway: t('a footway', 'מדרכה'), track: t('a dirt road', 'דרך עפר'), steps: t('steps', 'מדרגות'), bridleway: t('a bridle path', 'שביל סוסים'), cycleway: t('a bike path', 'שביל אופניים'), motorway_link: t('the ramp', 'המחלף'), trunk_link: t('the ramp', 'המחלף'), primary_link: t('the ramp', 'המחלף'), service: t('a service road', 'דרך שירות') }[s.kind] || t('a road with no name on the map', 'דרך ללא שם במפה'));
  // A step in words: turn, go on, or straight over open ground
  const stepWords = (s, before) => {
    const on = kindWord(s), a = s.turn; if (s.round) return t('Enter the roundabout', 'היכנס לכיכר'); if (before?.round) return `${t('Leave the roundabout', 'צא מהכיכר')}: ${on}`;
    if (a == null) return `${t('Go', 'לך')} ${cardinal(s.dir)}: ${on}`;
    if (Math.abs(a) < 20) return `${t('Go on', 'המשך')}: ${on}`;
    const hard = Math.abs(a) > 135;
    return `${a > 0 ? hard ? t('Turn back sharply to the right', 'פנה חדות ימינה לאחור') : t('Turn right', 'פנה ימינה') : hard ? t('Turn back sharply to the left', 'פנה חדות שמאלה לאחור') : t('Turn left', 'פנה שמאלה')}: ${on}`;
  };
  // When one sets out: at the time chosen, or now
  const planLeave = () => (PL.leave && host().msAt ? host().msAt(PL.leave) : null) || Date.now();

  let planTurn = 0, planWait = 0;
  // The route was changed: it is kept, and worked out anew after a quarter of a second without further changes
  function planChanged(now) { savePlan(); PL.go = PL.keep && PL.go != null ? 0 : null; PL.keep = false; PL.done = 0; clearTimeout(planWait); planWait = setTimeout(planWork, now ? 0 : 250); }
  // Works out a route on foot: trails, heights, time, water, dangers, land. `stale` tells that the route was changed meanwhile, and then the old work is dropped.
  async function planWork() {
    const me = ++planTurn, stale = () => me !== planTurn, show = () => { if (!stale() && host().view === 'map') { if (PL.on && !ST.pick || ['route', 'tour', 'three'].includes(ST.mapDrawer)) render(); else scheduleDraw(); } };
    PL.r = null; PL.met = null; PL.land = null; PL.zones = null; PL.warn = null; if (!byCar() || PL.pts.some((p, i) => i && p.via === undefined) || PL.pts.length !== 2) PL.alts = null; PL.hErr = false; PL.oErr = '';
    if (PL.pts.length < 2) { PL.busy = false; show(); return; }
    PL.busy = true; show(); if (byCar()) return planCar(stale, show);
    // the trails first, since they may change the line
    let dng = Promise.resolve(null);
    WAYS.like(); if (PL.like) { await WAYS.fill(); if (stale()) return; }
    if (byBike()) PL.pts.forEach((p, i) => { if (i && p.via === undefined) { p.via = null; p.why = 'bike'; } }); // no way came: a straight line, and it says so
    let ways = null; const leg = Math.max(...PL.pts.map((p, i) => i ? PMRoute.dist(PL.pts[i - 1], p) : 0)), b = PMRoute.box(PL.pts, PL.snap && leg <= 15000 ? Math.max(800, leg * .3 + 100) : 800), km2 = PMRoute.boxKm2(b);
    if (host().osm) { try { ways = await host().osm(b, PMRoute.box(PL.pts, 0)); } catch (e) { PL.oErr = km2 > 400 ? 'far' : 'net'; } } else PL.oErr = 'net';
    PL.ways = ways; if (stale()) return; if (host().danger) dng = host().danger(b, PMRoute.box(PL.pts, 0)).catch(() => null);
    if (ways && PL.snap && PL.pts.some((p, i) => i && p.via === undefined)) {
      const G = PMRoute.net(ways, PMTour.shut(PL.avoid)), left = [];
      PL.pts.forEach((p, i) => { if (!i || p.via !== undefined) return; const r = PL.open ? null : PMRoute.route(G, PL.pts[i - 1], p); p.why = ''; p.via = r ? r.line.map(q => [+q.lat.toFixed(6), +q.lon.toFixed(6)]) : null; p.steps = r ? r.steps : null; if (!r) left.push([PL.pts[i - 1], p]); });
      if (left.length) { const w = await dng; if (stale()) return; for (const [a, p] of left) { await planOver(a, p, ways, [...w || [], ...(PL.avoid || []).filter(q => q.kind === 'area').map(q => ({ id: q.id, t: { military: 'danger_area' }, g: [...q.polys[0], q.polys[0][0]].map(x => ({ lat: x[0], lon: x[1] })) }))]); /* what is to be avoided is closed ground there */ if (stale()) { delete p.via; return; } } }
      savePlan();
    }
    const line = planLine(); if (ways) PL.met = PMRoute.meets(line, ways);
    let h = () => NaN; const step = Math.max(30, PMTravel.trackLength(line) / 1500);
    try { h = await host().heights(PMRoute.sample(line, step), step); } catch (e) { PL.hErr = true; }
    if (stale()) return;
    PL.h = h; PL.r = PMRoute.measure(line, h, { step }); PL.back = byBike() ? null : PMRoute.measure(line.map((p, i) => ({ ...p, path: !!line[i + 1]?.path })).reverse(), h, { step }); if (byBike()) planTimed(PL.r, line); PL.busy = false; PL.zones = undefined; show();
    { const w = await dng; if (stale()) return; PL.dng = w; PL.zones = w ? PMRoute.meets(line, w).filter(q => q.kind === 'danger') : null; show(); }
    planWarn(PL.r).then(q => { if (!stale()) { PL.warn = q; show(); } }, () => {});
    try { const l = await planLand(PL.r.pts); if (!stale()) { PL.land = l; show(); } } catch (e) {}
  }
  /** Where no trail leads: over open ground, by the least walking time. When none is found the piece stays a straight line, and `why` tells the reason. */
  async function planOver(a, p, ways, dng) {
    try {
      const g = PMField.ground(a, p), h = await host().heights(g, 900); let land = [], fire = [];
      if (host().landCell && inUsBounds(a.lat, a.lon) && PMRoute.dist(a, p) <= 15000) { const keys = [...new Set(g.map(q => PMLand.cellKey('land', q.lat, q.lon)))]; if (keys.length <= 6) land = (await Promise.all(keys.map(k => landRead('land', '', k).catch(() => null)))).flatMap(c => c?.u || []); const fk = [...new Set(g.map(q => PMLand.cellKey('fire', q.lat, q.lon)))]; if (fk.length <= 4) fire = (await Promise.all(fk.map(k => landRead('fire', '', k).catch(() => null)))).flatMap(c => c?.u || []); }
      const r = PMField.route(a, p, h, ways, PMField.walls(ways, dng, land, fire), { box: ways.b }); if (r.fail) { p.why = r.fail === 'in' ? r.k : r.fail; return; }
      p.via = r.line.map(q => [+q.lat.toFixed(6), +q.lon.toFixed(6), 0, q.path ? 0 : 1]); p.steps = PMField.steps(r.line); p.off = r.free; p.why = r.to || '';
    } catch (e) { p.why = 'heights'; }
  }
  // Why a piece of the route is only a straight line
  const WHY = { bike: () => t('no way for a bicycle came, so a straight line; Compare ways tells why', 'לא התקבלה דרך לאופניים, ולכן קו ישר; השוואת דרכים אומרת מדוע'), far: () => t('too far to search the open ground, so a straight line', 'רחוק מכדי לחפש בשטח הפתוח, ולכן קו ישר'), heights: () => t('no heights came, so a straight line', 'הגבהים לא הגיעו, ולכן קו ישר'), none: () => t('no way on foot found round the water, cliffs and closed ground: the straight line is not a way', 'לא נמצאה דרך ברגל סביב המים, המצוקים והשטח הסגור: הקו הישר אינו דרך'), danger: () => t('the end lies in a danger area', 'היעד נמצא באזור סכנה'), fire: () => t('the end lies in a wildfire', 'היעד נמצא בתוך שריפה'), closed: () => t('the end lies on land closed to the public', 'היעד נמצא בקרקע הסגורה לציבור'), water: () => t('the end lies in water', 'היעד נמצא במים') };
  /** By car: the roads, the quickest way piece by piece, and the hour at every point of it. */
  const carLeg = r => ({ via: r.line.map(q => [+q.lat.toFixed(6), +q.lon.toFixed(6), +q.s.toFixed(2)]), steps: r.steps, toll: r.toll, low: r.low < 4.3 ? r.low : null, sec: r.sec, m: r.m, traf: r.traf ? { ...r.traf, at: r.at } : null });
  // The roads as a net, without what the user wants to avoid
  const carNet = D => PMDrive.net(D, PMTour.shut(PL.avoid));
  // ---- the traffic ahead: measured on the way and on the other ways, before one is in it ----
  const FL = new Map(), WA = { at: 0, busy: false, r: null, no: 0, buzz: '' }, FLOW_MS = 150000;
  const inMn = c => c.lat > 44.4 && c.lat < 45.5 && c.lon > -94 && c.lon < -92.6, MN = { l: null, at: 0 }; // where a state's own sensors can be read with no key
  const trafAble = pts => !!TF.key || !!host().citySpeeds && pts.some(inNyc) || !!host().stateSpeeds && pts.some(inMn);
  /** Every measured road round these lines: {l: lines for PMDrive.live, miss: squares that did not come}. Without a key only New York's own sensors. */
  async function flowOn(lines) {
    const now = Date.now(), out = { l: [], miss: 0 }; if (!TF.key && lines.some(l => l.some(inMn))) { if (!MN.l || now - MN.at > 90000) { MN.at = now; MN.l = await host().stateSpeeds('MN'); } out.l = MN.l.filter(q => now - q.t < 600000).map(q => ({ pts: q.pts, v: q.v, level: null, shut: false, both: false, big: null })); return out; } if (!TF.key) { if (!CITY.l || CITY.reg !== 'ny' || now - CITY.at > 120000) { CITY.at = now; if (CITY.reg !== 'ny') { CITY.l = null; CITY.reg = 'ny'; } try { CITY.l = await host().citySpeeds(); CITY.err = 0; learned(); } catch (e) { CITY.err = Date.now(); if (!cityNow().length) throw e; } } out.l = cityNow().map(q => ({ pts: q.pts, v: q.v, level: null, shut: false, both: false, big: null })); return out; }
    for (const [k, q] of FL) if (now - q.at > FLOW_MS) FL.delete(k); const { z, l } = PMTravel.flowSquares(lines);
    const read = async (kind, x, y) => { const q = await host().request(PMTravel.flowTile(kind, z, x, y, TF.key), { timeoutMs: 20000 }); if (q.status === 401 || q.status === 403) { TF.bad = 'key'; throw new Error('key'); } if (q.status === 429) { TF.bad = 'full'; throw new Error('full'); } if (q.status === 204 || q.status === 404) return null; if (!q.ok) throw new Error(`HTTP ${q.status}`); TF.bad = ''; return PMTiles.layer(new Uint8Array(await q.arrayBuffer()), 'Traffic flow'); };
    const got = await Promise.all(l.map(async ([x, y]) => { const k = `${z}/${x}/${y}`; let q = FL.get(k); if (!q) { q = { at: Date.now(), p: Promise.all([read('absolute', x, y), read('relative', x, y).catch(() => null)]).then(([a, b]) => PMTravel.flowLines(a, b, z, x, y)) }; FL.set(k, q); } try { return await q.p; } catch (e) { FL.delete(k); out.miss++; out.err = e; return []; } }));
    if (out.miss === l.length) throw out.err; out.l = got.flat(); return out;
  }
  /** The quickest ways with the traffic of now. A way found because no one had looked at its roads yet is looked at, and the search run again. */
  async function trafWays(G, a, b, seed, find) {
    let l = seed, all = seed, F = null; for (let i = 0; i < 4; i++) { F = await flowOn(all.map(w => w.line || w)); G.live = PMDrive.live(G, F.l); const was = new Set(PMTravel.flowSquares(all.map(w => w.line || w)).l.map(q => q.join())); l = find(); const next = [...all, ...l]; if (!TF.key || PMTravel.flowSquares(next.map(w => w.line || w)).l.every(q => was.has(q.join()))) break; all = next; }
    l.forEach(w => { w.at = Date.now(); }); return PMDrive.free(G, l);
  }
  const leaveNow = () => Math.abs(planLeave() - Date.now()) < 900000; // the traffic of this minute says little about tonight
  async function planTraf(D, fresh, stale) {
    const G = PL.G, two = PL.pts.length === 2;
    if (fresh && two && PL.go == null) { const P = PL.pts, l = await trafWays(G, P[0], P[1], PMDrive.routes(G, P[0], P[1]), () => PMDrive.routes(G, P[0], P[1])); if (stale()) return; if (l.length) { PL.alts = l.length > 1 ? l.map(carLeg) : null; Object.assign(P[1], carLeg(l[0])); PL.shut = false; return true; } }
    // a way chosen or kept: the same way, timed again
    const F = await flowOn([planLine()]); if (stale()) return; G.live = PMDrive.live(G, F.l);
    PL.shut = false; PL.pts.forEach((p, i) => { if (!i || !legMade(p)) return; const q = PMDrive.again(G, p.via.map(v => ({ lat: v[0], lon: v[1], s: v[2] || 0 }))); p.via = p.via.map((v, k) => [v[0], v[1], +q.s[k].toFixed(2)]); p.sec = q.s.reduce((x, y) => x + y, 0); p.traf = { lost: q.lost, seen: q.seen, slow: q.slow, at: Date.now() }; if (q.sec == null) PL.shut = true; }); return true;
  }
  /** What the traffic does to the whole way as it now stands, or null when none of it was measured lately */
  function planTold() { const l = PL.pts.slice(1); if (!byCar() || !l.length || l.some(p => !p.traf || Date.now() - p.traf.at > 900000)) return null; let m = 0, seen = 0; const slow = []; for (const p of l) { slow.push(...p.traf.slow.map(q => ({ ...q, m: q.m + m }))); seen += p.traf.seen * p.m; m += p.m; } return { lost: l.reduce((a, p) => a + p.traf.lost, 0), seen: m ? seen / m : 0, slow, at: Math.min(...l.map(p => p.traf.at)) }; }
  // A share as a percentage, and a time that is never told as less than a minute
  const pct = v => `<bdi>${Math.floor(v * 100)}%</bdi>`, about = sec => fmtMin(Math.max(60, sec));
  // What the traffic does to the route, in words, with the time at which it was asked
  function planTrafSay() {
    if (PL.trBusy) return t('asking about the traffic…', 'בודק את התנועה…'); const q = planTold(); if (!q || !q.seen) return !leaveNow() ? t('traffic is told only for leaving now', 'התנועה ידועה רק ליציאה עכשיו') : PL.trErr ? `<b class="tv-late">${t('the traffic did not come', 'נתוני התנועה לא הגיעו')}</b>` : q ? t('no road here is measured', 'אין כאן דרך נמדדת') : t('with no traffic', 'ללא עומסי תנועה');
    return `${t('with the traffic of', 'לפי התנועה של')} <bdi>${esc(fmtTime(q.at))}</bdi>${PL.shut || q.slow.some(x => x.shut) ? `, <b class="tv-late">${t('a road on it is closed', 'דרך במסלול סגורה')}</b>` : ''}${q.lost >= 60 ? `, <b class="tv-late">${t(`${fmtMin(q.lost)} lost in it`, `${fmtMin(q.lost)} עיכוב`)}</b>` : ''}${q.seen < .9 ? ` (${t(`measured on ${pct(q.seen)} of the way`, `נמדד ב־${pct(q.seen)} מן הדרך`)})` : ''}`;
  }
  // The slow places on the route
  function planSlowHtml() { const q = planTold(); if (!q?.slow.length) return ''; return `<h4>${t('Slow now', 'איטי עכשיו')}</h4><ul class="tv-list">${q.slow.map(x => `<li>${t('after', 'אחרי')} <bdi>${fmtDist(x.m)}</bdi>: ${x.shut ? `<b class="tv-late">${t('closed', 'סגור')}</b>` : `<bdi>${fmtDist(x.len)}</bdi>, <b class="tv-late">${t(`${about(x.lost)} lost`, `${about(x.lost)} עיכוב`)}</b>`}</li>`).join('')}</ul>`; }

  // The route by car, measured for its length and its time; heights are not asked for
  function carMeasure() {
    const line = planLine(), step = Math.max(30, PMTravel.trackLength(line) / 1500), r = PMRoute.measure(line, () => NaN, { step }); r.gap = 0; r.car = true; return planTimed(r, line);
  }
  // Puts into a measured route the seconds that the engine gave for each piece, in place of walking time
  function planTimed(r, line) {
    let k = 0, m = 0, s = 0; const cum = line.map((p, i) => { if (i) { m += PMRoute.dist(line[i - 1], p); s += p.s || 0; } return [m, s]; });
    for (const p of r.pts) { while (k < cum.length - 2 && cum[k + 1][0] < p.m) k++; const a = cum[k], b = cum[k + 1]; p.sec = a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (p.m - a[0]) / Math.max(.01, b[0] - a[0]))); } r.sec = s; return r;
  }
  // ---- the road itself: pavement, works, signs ----
  const RN = { r: null, at: 0, busy: false, key: '', heli: null, heliAt: 0 }, LS_511 = 'pm-511', K511 = (() => { try { return JSON.parse(localStorage.getItem(LS_511) || '{}') || {}; } catch (e) { return {}; } })();
  // A state's name in the user's language
  const RSTATE = k => ({ NY: ['New York', 'ניו יורק'], GA: ['Georgia', 'ג׳ורג׳יה'], LA: ['Louisiana', 'לואיזיאנה'], WI: ['Wisconsin', 'ויסקונסין'] }[k] || [k, k])[he() ? 1 : 0];
  // A short name for a line, to know whether it is still the same route
  const roadKey = line => `${line.length},${line[0]?.lat},${line[line.length >> 1]?.lat},${line[line.length - 1]?.lon}`;
  // Asks for ice, works and message signs along the route. The same route is not asked for again within ten minutes.
  async function roadsLook(force) {
    if (!byCar() || PL.pts.length < 2 || !host().roadNews || typeof PMRoads === 'undefined' || RN.busy || navigator.onLine === false) return; const line = planLine(), key = roadKey(line); if (!force && RN.key === key && Date.now() - RN.at < 600000) return;
    const sts = PMRoads.states(line); if (!sts.length) { RN.r = { off: true }; RN.key = key; RN.at = Date.now(); return; } if (RN.key !== key) RN.r = null; RN.busy = true; RN.key = key; RN.at = Date.now();
    try { const q = await host().roadNews(sts, K511, line.map(p => ({ lat: p.lat, lon: p.lon }))); RN.r = { ...q, l: PMRoads.along(line, q) }; } catch (e) { RN.r = { l: [], miss: ['pave', 'work', 'sign'], need: [] }; }
    RN.busy = false; if (roadKey(planLine()) !== key) return roadsLook(); if (host().view === 'map') { if (!ST.pick && (ST.mapDrawer === 'route' || PL.go != null && !ST.mapDrawer)) render(); else scheduleDraw(); }
  }
  // A temperature in the user's units, and the states of a road in Hebrew
  const degC = c => (units().temp === 'F' ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`), COND = { dry: 'יבש', wet: 'רטוב', moist: 'לח', ice: 'קרח', snow: 'שלג', 'trace moisture': 'לחות קלה', 'ice warning': 'אזהרת קרח', 'ice watch': 'חשש לקרח', 'chemical wet': 'רטוב, מטופל בחומר נגד קרח', 'wet and chemically treated': 'רטוב, מטופל בחומר נגד קרח', frost: 'כפור', slush: 'שלג נמס' }, condWord = c => (he() && COND[c.toLowerCase()] || c);
  // Is this news of the road one that should be told loudly?
  const roadBad = q => q.ty === 'pave' ? q.k === 'ice' || q.k === 'freeze' : q.ty === 'work' && q.k === 'shut';
  // One piece of news of the road, in words
  function roadSay(q) {
    if (q.ty === 'pave') return `${roadBad(q) ? '<b class="tv-late">' : ''}${t('Pavement', 'הכביש')}${q.pave != null ? ` <bdi>${degC(q.pave)}</bdi>` : ''}${q.cond ? `, <bdi>${esc(condWord(q.cond))}</bdi>` : ''}${roadBad(q) ? '</b>' : ''}${q.k === 'freeze' ? `. ${q.salt ? t('Wet at freezing, but treated', 'רטוב בנקודת הקיפאון, אך טופל') : t('Wet and at freezing: it may be icy', 'רטוב ובנקודת הקיפאון: ייתכן קרח')}` : ''}<br><small><bdi>${esc(q.name)}${q.county ? `, ${esc(q.county)}` : ''}</bdi>, <bdi>${esc(fmtTime(q.t))}</bdi></small>`;
    if (q.ty === 'work') return `<b${q.k === 'shut' ? ' class="tv-late"' : ''}>${{ shut: t('All lanes closed for works', 'כל הנתיבים סגורים לעבודות'), some: t('Works, some lanes closed', 'עבודות, חלק מהנתיבים סגורים'), alt: t('Works, one lane by turns', 'עבודות, נתיב אחד לסירוגין') }[q.k]}</b>${q.sure ? '' : ` (${t('by the plan; not confirmed that it goes on now', 'לפי התכנון; לא אושר שהן מתקיימות עכשיו')})`}<br><small><bdi>${esc((q.text || q.road).slice(0, 200))}</bdi></small>`;
    if (q.ty === 'draw') return `<b>${t('A bridge that opens for boats', 'גשר שנפתח לכלי שיט')}</b>${q.up != null ? `. ${t('Boats taller than', 'כלי שיט גבוהים מ־')}${he() ? '' : ' '}<bdi>${useUS() ? `${Math.round(q.up * 3.28084)} ft` : `${q.up.toFixed(1)} m`}</bdi> ${t('need it open', 'זקוקים לפתיחתו')}` : ''}<br><small><bdi>${esc(q.road)}${q.over ? `, ${esc(q.over)}` : ''}</bdi></small>`;
    return `${t('Sign', 'שלט')}: <b><bdi>${esc(q.text.slice(0, 200))}</bdi></b>${q.t ? ` <small><bdi>${esc(fmtTime(q.t))}</bdi></small>` : ''}`;
  }
  // The news of the road along the route, and what could not be asked
  function roadHtml() {
    const q = RN.r, h = `<h4>${t('The road itself', 'הדרך עצמה')}</h4>`; if (!q) return RN.busy ? `${h}<p>${t('Asking the road sensors and the road departments…', 'שואל את חיישני הדרך ואת מחלקות הדרכים…')}</p>` : ''; if (q.off) return `${h}<p class="small dim">${t('Road sensors and works are read for the United States only.', 'חיישני דרך ועבודות נקראים רק בארצות הברית.')}</p>`;
    const W = { pave: t('road sensors', 'חיישני הדרך'), work: t('road works', 'עבודות בדרך'), sign: t('message signs', 'שלטים אלקטרוניים'), draw: t('bridges that open', 'גשרים נפתחים') }, pave = q.l.filter(x => x.ty === 'pave'), bad = pave.filter(roadBad), l = [...bad, ...q.l.filter(x => x.ty !== 'pave')].sort((a, b) => a.m - b.m), cold = pave.filter(x => x.pave != null).reduce((a, x) => (!a || x.pave < a.pave ? x : a), null);
    return `${h}${pave.length ? `<p>${pave.length === 1 ? t('1 road sensor on the way', 'חיישן דרך אחד לאורך הדרך') : t(`${pave.length} road sensors on the way`, `${pave.length} חיישני דרך לאורך הדרך`)}${bad.length ? `, <b class="tv-late">${t(`${bad.length} with ice, or wet at freezing`, `${bad.length} עם קרח, או רטיבות בקיפאון`)}</b>` : `, ${t('none tells of ice', 'אין דיווח על קרח')}`}${cold ? `. ${t('Coldest pavement', 'הכביש הקר ביותר')}: <bdi>${degC(cold.pave)}</bdi>` : ''}.</p>` : q.miss.includes('pave') ? '' : `<p class="small dim">${t('No road sensor near this way. That does not mean there is no ice.', 'אין חיישן דרך ליד מסלול זה. אין זה אומר שאין קרח.')}</p>`}
      ${l.length ? `<ul class="tv-list">${l.slice(0, 25).map(x => `<li>${t('after', 'אחרי')} <bdi>${fmtDist(x.m)}</bdi>: ${roadSay(x)}</li>`).join('')}</ul>${l.length > 25 ? `<p class="small dim">${t(`and ${l.length - 25} more`, `ועוד ${l.length - 25}`)}</p>` : ''}` : ''}
      ${q.miss.length ? `<p><b class="tv-late">${t('Did not answer', 'לא ענו')}: ${q.miss.map(k => W[k]).join(', ')}</b></p>` : ''}
      ${(q.need || []).map(k => `<div class="tv-flds"><label class="tv-fld"><span>${t(`Message signs of ${RSTATE(k)}: your free 511 key, asked for at`, `שלטים אלקטרוניים, ${RSTATE(k)}: מפתח 511 חינמי שלך, מתקבל ב־`)} <a href="${PMRoads.SIGNS[k].key}" target="_blank" rel="noopener">${PMRoads.SIGNS[k].key.replace(/^https:\/\/(www\.)?|\/$/g, '')}</a></span><input type="password" dir="ltr" autocomplete="off" spellcheck="false" data-tv-511="${k}"></label><button type="button" data-tv-511go="${k}">${t('Use this key', 'להשתמש במפתח')}</button></div>`).join('')}
      ${l.some(x => x.ty === 'draw') ? `<p class="small dim">${t('Whether a bridge is open now is not published. Many open only when a boat has asked hours ahead. The list and the heights over the water at high tide: National Bridge Inventory, Federal Highway Administration.', 'אם הגשר פתוח כעת אינו מתפרסם. רבים נפתחים רק כשכלי שיט ביקש שעות מראש. הרשימה והגבהים מעל המים בגאות: National Bridge Inventory, מינהל הכבישים הפדרלי.')}</p>` : ''}
      <p class="small dim">${t('A sensor sits in the pavement at one place; a bridge or a shaded bend near it can be colder. Sensors: the state road departments, through the Iowa Environmental Mesonet; a few give a wrong place. Works: the states’ feeds listed by the US DOT; not every state has one.', 'חיישן נמצא בתוך הכביש במקום אחד; גשר או עיקול מוצל לידו עשויים להיות קרים יותר. החיישנים: מחלקות הדרכים של המדינות, דרך Iowa Environmental Mesonet; מעטים מוסרים מקום שגוי. העבודות: המקורות של המדינות לפי רשימת משרד התחבורה האמריקני; לא לכל מדינה יש מקור.')}</p>`;
  }
  /** The next things to know of on the road one follows, within twenty miles */
  function roadNext() { const q = RN.r, d = PL.done || 0; return (!q?.l || RN.key !== roadKey(planLine()) ? '' : q.l.filter(x => (roadBad(x) || x.ty === 'sign') && x.m > d + 50 && x.m < d + 32000).slice(0, 2).map(x => `<p class="tv-planline">${t('In', 'בעוד')} <bdi>${fmtDist(x.m - d)}</bdi>: ${roadSay(x)}</p>`).join('')) + heliHtml(); }
  /** A helicopter low and slow over the road ahead: it may have landed for an accident, or be filming one. From the aircrafts' own radio; the middle of the next 60 km is asked about, rounded to a tenth of a degree. */
  async function heliLook(line, from) {
    if (!host().planes || Date.now() - RN.heliAt < FLOW_MS || navigator.onLine === false) return; RN.heliAt = Date.now(); let m = 0, mid = null; const rest = []; for (let i = 0; i < line.length; i++) { if (i) m += PMRoute.dist(line[i - 1], line[i]); if (m < from) continue; if (m > from + 60000) break; rest.push({ ...line[i], m }); if (m < from + 30000) mid = line[i]; } if (rest.length < 2 || !mid) return;
    const P = await host().planes(mid.lat, mid.lon), l = host().planesNow(P, { lat: mid.lat, lon: mid.lon }).filter(q => q.heli && q.gs != null && q.gs < 20 && q.h != null).map(q => ({ q, w: PMRoads.on(rest, q, 150) })).filter(x => x.w); let hit = null; if (l.length) { const h = await host().heights(l.map(x => x.q), 100); hit = l.map(x => ({ ...x, up: x.q.h - h(x.q.lat, x.q.lon) })).filter(x => x.up < 150)[0] || null; }
    RN.heli = hit ? { m: rest[0].m + hit.w.m, at: Date.now() } : null;
  }
  // A helicopter low over the road ahead, which may be there because of a crash
  function heliHtml() { const q = RN.heli, d = PL.done || 0; return !q || Date.now() - q.at > 600000 || q.m < d ? '' : `<p class="tv-planline"><b class="tv-late">${t('A helicopter low over the road', 'מסוק נמוך מעל הדרך')}</b> ${t('in', 'בעוד')} <bdi>${fmtDist(q.m - d)}</bdi>. ${t('It may be there for an accident; not known.', 'ייתכן שהוא שם בגלל תאונה; לא ידוע.')} <span class="dim"><bdi>${esc(fmtTime(q.at))}</bdi></span></p>`; }
  /** Where one drives into a low sun: up to 15 degrees high and within 20 of straight ahead, at the hour one is there. [{m, len, ms, end}], a minute or more each. Hills, houses and clouds are not known to it. */
  function planGlare(r, t0) {
    const out = []; let q = null; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], ms = t0 + a.sec * 1000, s = sunAtSpot(a.lat, a.lon, ms), on = b.m > a.m && s && s.alt > 0 && s.alt < 15 && Math.abs(turnTo(s.az, PMRoute.bearing(a, b))) < 20; if (on) { if (q && a.sec - q.to < 60) { q.len = b.m - q.m; q.to = b.sec; q.on += b.sec - a.sec; } else out.push(q = { m: a.m, len: b.m - a.m, ms, to: b.sec, on: b.sec - a.sec }); } }
    return out.filter(x => x.on >= 60).map(x => ({ ...x, end: t0 + x.to * 1000 }));
  }
  // Where on the route the sun will stand in the driver's eyes
  function planGlareHtml(r) { const l = planGlare(r, planLeave()); return l.length ? `<h4>${t('The sun in your eyes', 'השמש מול העיניים')}</h4><ul class="tv-list">${l.map(q => `<li><bdi>${esc(fmtTime(q.ms))}</bdi>–<bdi>${esc(fmtTime(q.end))}</bdi>, ${t('after', 'אחרי')} <bdi>${fmtDist(q.m)}</bdi>, ${t('for', 'לאורך')} <bdi>${fmtDist(q.len)}</bdi></li>`).join('')}</ul><p class="small dim">${t('A sun up to 15° high, within 20° of straight ahead. Clouds, hills and buildings may hide it.', 'שמש בגובה של עד 15°, עד 20° מכיוון הנסיעה. עננים, הרים ובניינים עשויים להסתיר אותה.')}</p>` : ''; }
  /** While driving: every two and a half minutes the rest of the way is timed again and other ways are looked for, from a point far enough ahead to be told in time. */
  async function watchAhead(fix) {
    if (WA.busy || !byCar() || PL.go == null || PL.busy || Date.now() - WA.at < FLOW_MS || navigator.onLine === false || !trafAble([fix, ...PL.pts])) return; const at = planAt(fix); if (!at || at.off > 60) return;
    WA.busy = true; WA.at = Date.now(); const turn = planTurn, stale = () => turn !== planTurn || PL.go == null, done0 = at.m;
    try {
      const line = planLine(), lead = Math.max(300, (fix.speed || 0) * 25); let m = 0, k = 0; const cum = line.map((p, i) => (m += i ? PMRoute.dist(line[i - 1], p) : 0)); if (m - done0 < lead + 1500) { WA.r = null; return; }
      while (k < cum.length - 1 && cum[k] < done0 + lead) k++; const rest = line.slice(k), start = rest[0], skip = cum[k], end = line[line.length - 1]; if (rest.length < 3) return;
      if (!PL.G) { const D = await host().roads(PL.pts, true); PL.G = carNet(D); } const G = PL.G, head = PMRoute.bearing(line[k - 1] || start, start), plain = PL.pts.length === 2; let mine = null;
      const l = await trafWays(G, start, end, [rest], () => { mine = PMDrive.again(G, rest); return plain ? PMDrive.routes(G, start, end, undefined, head) : []; }); if (stale()) return;
      const on = new Set(rest.map(p => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`)), was = WA.r, alts = [], mark = w => { const q = w.line[w.line.length >> 1]; return `${q.lat.toFixed(3)},${q.lon.toFixed(3)}`; };
      for (const w of l) { const gain = mine.sec == null ? Infinity : mine.sec - w.sec; if (gain < Math.max(180, mine.sec * .05)) continue; if (w.traf.seen < Math.min(.5, mine.seen)) continue; // an hour saved on roads no one measured is a guess
        let off = 0; for (let i = 1; i < w.line.length - 1; i++) { if (!on.has(`${w.line[i].lat.toFixed(6)},${w.line[i].lon.toFixed(6)}`)) break; off += PMRoute.dist(w.line[i - 1], w.line[i]); }
        const p = was?.alts?.find(q => q.mark === mark(w)); alts.push({ w, gain, leave: skip + off, mark: mark(w), slower: !!p && w.traf.lost > p.w.traf.lost + 60 }); } // slower: the way round fills up too, as measured between two looks
      const alt = alts[0] || null, outs = PMDrive.exits(G, mine.edges).map(m => m + skip);
      const slow = mine.slow.map(q => ({ ...q, m: q.m + skip })), same = q => was && Date.now() - was.first < 3600000 && was.slow.find(p => Math.abs(p.m - q.m) < 3000 && p.shut === q.shut); for (const q of slow) { const p = same(q); if (p) { q.trend = q.lost > p.lost + 60 ? 1 : q.lost < p.lost - 60 ? -1 : 0; q.back = Math.max(0, (p.m - q.m) / ((Date.now() - was.at) / 1000)); } } // back: how fast its tail comes toward the driver, as measured between two looks, m/s
      WA.r = { at: Date.now(), first: was?.first || Date.now(), slow, seen: mine.seen, lost: mine.lost, alt, alts, outs, main: mine.edges.some(e => /^(motorway|trunk)/.test(e.w?.t.highway || '')), pre: { line: line.slice(0, k + 1) }, sec: mine.sec, err: 0 };
      const tell = alt ? `a${Math.round(alt.leave / 1500)}` : slow[0] ? `s${slow[0].lat.toFixed(2)},${slow[0].lon.toFixed(2)}` : ''; if (tell && tell !== WA.buzz) { try { navigator.vibrate?.([80, 80, 80]); } catch (e) {} } WA.buzz = tell;
    } catch (e) { WA.r = { at: Date.now(), slow: [], err: 1 }; } finally { WA.busy = false; if (host().view === 'map' && !stale()) render(); }
  }
  /** The offer still stands: there is time to turn off, and it was not refused, unless it has since become five minutes better */
  function offer(k = 0) { const r = WA.r, a = r?.alts?.[k]; if (!a || Date.now() - r.at > 420000 || a.leave - (PL.done || 0) < 80) return null; return WA.no && !(a.gain > WA.no + 300) ? null : a; }
  // What is told while driving: the traffic ahead and the road ahead
  function aheadHtml() {
    return byCar() && PL.go != null ? (ST.navMore || offer() || WA.r && !WA.r.err && Date.now() - WA.r.at < 900000 && WA.r.slow.some(x => x.m + x.len > (PL.done || 0)) ? aheadTraf() : '') + roadNext() : ''; // that there is nothing ahead, or nothing known, stands in the details
  }
  // The traffic ahead: where it slows, the last exit before it, and a quicker way when there is one
  function aheadTraf() {
    const r = WA.r, d = PL.done || 0; if (!trafAble(PL.pts)) return ''; if (!r) return WA.busy ? `<p class="tv-planline small dim">${t('Looking at the traffic ahead…', 'בודק את התנועה בהמשך…')}</p>` : '';
    const age = Date.now() - r.at, tm = `<span class="dim"><bdi>${esc(fmtTime(r.at))}</bdi></span>`; if (r.err || age > 900000) return `<p class="tv-planline"><b class="tv-late">${t('The traffic ahead is not known now', 'התנועה בהמשך אינה ידועה כעת')}</b> ${tm}</p>`;
    const q = r.slow.find(x => x.m + x.len > d), a = offer(), v = Math.max(5, ST.fix?.speed || 0), into = q && q.m <= d;
    const b = a ? offer(1) : null, last = q && !into ? r.outs?.filter(x => x > d + 80 && x <= q.m).pop() : null, trap = q && !into && r.main ? last ? `<p class="tv-planline">${t('Last exit before it: in', 'היציאה האחרונה לפניו: בעוד')} <bdi>${fmtDist(last - d)}</bdi></p>` : `<p class="tv-planline"><b class="tv-late">${t('No exit before it', 'אין יציאה לפניו')}</b></p>` : '';
    const what = !q ? r.seen ? `${t('No slowdown ahead', 'אין האטה בהמשך')}${r.seen < .9 ? ` (${t(`measured on ${pct(r.seen)} of the way`, `נמדד ב־${pct(r.seen)} מן הדרך`)})` : ''}` : t('No road ahead is measured', 'אין בהמשך דרך נמדדת') : `<b class="tv-late">${q.shut ? t('Closed', 'סגור') : t('Slow', 'איטי')}</b> ${into ? t('here', 'כאן') : `${t('in', 'בעוד')} <bdi>${fmtDist(q.m - d)}</bdi>`}${q.shut ? '' : `, ${t(`${about(q.lost)} lost`, `${about(q.lost)} עיכוב`)}${q.trend ? `, ${q.trend > 0 ? t('getting worse', 'מחמיר') : t('easing', 'משתפר')}` : ''}`}`;
    return `<p class="tv-planline" role="status">${what} ${tm}</p>${trap}${a ? `<div class="tv-ahead"><p class="tv-planline"><b>${isFinite(a.gain) ? t(`Another way is ${fmtMin(a.gain)} quicker`, `דרך אחרת מהירה ב־${fmtMin(a.gain)}`) : t('There is a way round it', 'יש דרך עוקפת')}</b>. ${t('It turns off in', 'היא פונה בעוד')} <bdi id="tv-ahead-m">${fmtDist(a.leave - d)}</bdi>, ${t(`about ${fmtMin(Math.max(60, (a.leave - d) / v))}`, `כ־${fmtMin(Math.max(60, (a.leave - d) / v))}`)}${a.w.toll?.length ? `, ${t('with a toll', 'עם אגרה')}` : ''}.${q?.back > .5 && q.m > a.leave && q.m - q.back * (a.leave - d) / v < a.leave ? ` <b class="tv-late">${t('The line of cars is growing and may reach that turn before you', 'התור מתארך ועלול להגיע לפנייה זו לפניך')}.</b>` : ''}${a.slower ? ` <b class="tv-late">${t('It is getting slower too', 'גם היא נעשית איטית יותר')}.</b>` : ''}</p><div class="tv-acts"><button type="button" class="pri" id="tv-ahead-take">${t('Take it', 'לנסוע בה')}</button><button type="button" id="tv-ahead-no">${t('Stay on this way', 'להישאר בדרך זו')}</button></div>${b ? `<button type="button" class="tv-second" id="tv-ahead-two">${isFinite(b.gain) ? t(`Or another, ${fmtMin(b.gain)} quicker`, `או דרך נוספת, מהירה ב־${fmtMin(b.gain)}`) : t('Or another way round', 'או דרך עוקפת נוספת')}, ${t('turning off in', 'פונה בעוד')} <bdi>${fmtDist(b.leave - d)}</bdi>${b.slower ? `, ${t('getting slower', 'נעשית איטית יותר')}` : ''}</button>` : ''}</div>` : ''}`;
  }
  // Takes the other way that was offered: up to where it turns off the route stays as it was
  function takeAhead(k = 0) {
    const a = offer(k); if (!a) return; const l = WA.r.pre.line, q = PMDrive.again(PL.G, l), pre = l.map((p, i) => ({ lat: p.lat, lon: p.lon, s: q.s[i], w: null })); { let i = 0; for (const e of q.edges) { while (i < pre.length - 1 && PMRoute.dist(pre[i], pre[i + 1]) === 0) i++; i++; if (pre[i]) pre[i].w = e.w; } } pre.reduceRight((w, p, i) => (i ? p.w ||= w : w), null); // the piece one stands on belongs to the road that follows
    const line = [...pre, ...a.w.line.slice(1)].filter((p, i, x) => !i || PMRoute.dist(x[i - 1], p) > 0), sec = line.reduce((x, p) => x + (p.s || 0), 0), full = PMDrive.again(PL.G, line); Object.assign(PL.pts[1], carLeg({ ...a.w, line, steps: PMRoute.steps(line), sec, m: PMTravel.trackLength(line), traf: { lost: full.lost, seen: full.seen, slow: full.slow }, at: WA.r.at }));
    const done = PL.done; WA.r = null; WA.no = 0; WA.at = Date.now() - FLOW_MS + 45000; PL.keep = true; planChanged(true); PL.done = done; ST.lastMsg = t('The new way is set', 'הדרך החדשה נקבעה'); ST.msgWas = '';
  }
  // Works out a route by car, then asks what lies on it: traffic, road news, warnings, dangers
  async function planCar(stale, show) {
    PL.oErr = ''; let D = null, fresh = false; PL.trErr = false; PL.trBusy = false; if (PL.like) { await WAYS.fill(); if (stale()) return; } try { D = await host().roads(PL.pts, PL.again); } catch (e) { PL.oErr = e?.message === 'far' ? 'far' : 'net'; } PL.again = false; if (stale()) return; if (D && PL.D !== D) { PL.D = D; PL.G = null; }
    if (D && PL.pts.some((p, i) => i && p.via === undefined)) { const G = PL.G = carNet(D); fresh = true; PL.pts.forEach((p, i) => { if (!i || p.via !== undefined) return; const l = PL.pts.length === 2 && PL.go == null ? PMDrive.routes(G, PL.pts[0], p) : [PMDrive.route(G, PL.pts[i - 1], p)].filter(Boolean); PL.alts = l.length > 1 ? l.map(carLeg) : null; Object.assign(p, l.length ? carLeg(l[0]) : { via: null, steps: null, toll: null, low: null }); }); savePlan(); }
    PL.noWay = PL.pts.some((p, i) => i && !legMade(p)); if (PL.noWay) { PL.busy = false; show(); return; }
    const r = carMeasure(), line = planLine();
    PL.h = null; PL.back = null; PL.r = r; PL.busy = false; const b = PMRoute.box(PL.pts, 800), small = PMRoute.boxKm2(b) <= 400; PL.zones = small ? undefined : null; show();
    if (PL.go == null && D && !PL.like && leaveNow() && trafAble(PL.pts) && navigator.onLine !== false && (fresh || !planTold() || Date.now() - planTold().at > FLOW_MS)) { PL.trBusy = true; show(); PL.G ||= carNet(D); (async () => { try { if (await planTraf(D, fresh, stale) && !stale()) { PL.r = carMeasure(); savePlan(); } } catch (e) { if (!stale()) PL.trErr = true; } finally { if (!stale()) { PL.trBusy = false; show(); } } })(); }
    roadsLook();
    planWarn(r).then(q => { if (!stale()) { PL.warn = q; show(); } }, () => {});
    if (small && host().danger) { const w = await host().danger(b, PMRoute.box(PL.pts, 0)).catch(() => null); if (stale()) return; PL.dng = w; PL.zones = w ? PMRoute.meets(line, w).filter(q => q.kind === 'danger') : null; show(); }
  }
  // The same route in Google Maps, through the same points
  const gmaps = () => { const P = p => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`, l = PL.pts, w = l.slice(1, -1); return `https://www.google.com/maps/dir/?api=1&origin=${P(l[0])}&destination=${P(l[l.length - 1])}${w.length ? `&waypoints=${encodeURIComponent(w.slice(0, 9).map(P).join('|'))}` : ''}&travelmode=${byCar() ? 'driving' : byBike() ? 'bicycling' : 'walking'}`; };
  // The choice between walking and driving
  const modeSeg = () => `<div class="tv-seg tv-modes" role="group" aria-label="${t('How you travel', 'איך נוסעים')}">${[['walk', t('On foot', 'ברגל')], ['bike', t('Bicycle', 'אופניים')], ['car', t('By car', 'ברכב')]].map(([k, n]) => `<button type="button" data-tv-pm="${k}" aria-pressed="${PL.mode === k}">${n}</button>`).join('')}</div>`;
  // When one sets out and arrives, and the sunset before or after that, where the route ends
  function planEnds() {
    const r = PL.r; if (!r) return null; const t0 = planLeave(), t1 = t0 + r.sec * 1000, end = r.pts[r.pts.length - 1], DAY = 86400000;
    const dark = PMTravel.sunAlt(end.lat, end.lon, t1) < PMTravel.EDGE; return { t0, t1, sh: dark ? PMTravel.sunCross(end.lat, end.lon, PMTravel.EDGE, false, t1 - DAY, t1) : PMTravel.sunCross(end.lat, end.lon, PMTravel.EDGE, false, t1, t1 + DAY) };
  }
  // The time of arrival, and how long before or after sunset it is
  function planArrive() {
    const e = planEnds(); if (!e) return '';
    const at = `${byCar() || byBike() ? t('Arrive', 'הגעה') : t('Arrive on foot', 'הגעה ברגל')} <bdi>${esc(fmtTime(e.t1))}</bdi>`; if (!e.sh) return byCar() ? `${at} ${planTrafSay()}` : at;
    const d = (e.sh - e.t1) / 1000; return `${at}${byCar() ? ` ${planTrafSay()}` : ''}, ${d >= 0 ? t(`${fmtMin(d)} before sunset`, `${fmtMin(d)} לפני השקיעה`) : `<b class="tv-late">${t(`${fmtMin(-d)} after sunset`, `${fmtMin(-d)} אחרי השקיעה`)}</b>`}`;
  }
  // "Not checked" is said out loud; silence would read as "nothing there"
  const planUnknown = () => byCar() ? '' : [...new Set(PL.pts.map(p => p.why))].filter(k => WHY[k]).map(k => WHY[k]()).concat([!PL.met ? t('water and cliffs not checked', 'מים ומצוקים לא נבדקו') : '', PL.r && PL.zones === null ? t('danger areas not checked', 'אזורי סכנה לא נבדקו') : '', PL.r && PL.r.gap > 1 ? t('some heights missing', 'חסרים גבהים') : '', PL.land?.parts.some(p => p.unread) ? t('land not checked', 'הקרקע לא נבדקה') : '']).filter(Boolean).join(', ');
  // When to turn back so as to be at the start by sunset
  function planBack() {
    const r = PL.r, e = planEnds(); if (!e || !PL.back) return '';
    const sh = PMTravel.sunCross(r.pts[0].lat, r.pts[0].lon, PMTravel.EDGE, false, e.t0, e.t0 + 86400000); if (!sh || PMTravel.sunAlt(r.pts[0].lat, r.pts[0].lon, e.t0) < PMTravel.EDGE) return '';
    const q = PMRoute.turnBack(r, PL.back, (sh - e.t0) / 1000); if (!q) return '';
    return `<p class="tv-planline">${q.all ? t(`There and back the same way: <bdi>${esc(fmtTime(e.t0 + q.home * 1000))}</bdi>, before sunset.`, `הלוך וחזור באותה דרך: <bdi>${esc(fmtTime(e.t0 + q.home * 1000))}</bdi>, לפני השקיעה.`) : t(`To be back at the start by sunset, turn back by <bdi>${esc(fmtTime(e.t0 + q.sec * 1000))}</bdi>, after <bdi>${fmtDist(q.m)}</bdi>.`, `כדי לחזור להתחלה עד השקיעה, סוב לאחור עד <bdi>${esc(fmtTime(e.t0 + q.sec * 1000))}</bdi>, אחרי <bdi>${fmtDist(q.m)}</bdi>.`)}</p>`;
  }
  // The kinds of dangerous ground, in words
  const ZWORD = { fire: () => t('Live firing or training area', 'שטח אש או אימונים'), mine: () => t('Mines or unexploded shells', 'מוקשים או נפלים'), mil: () => t('Military ground', 'שטח צבאי'), haz: () => t('Danger area', 'אזור סכנה') };
  // One such ground on the route: from where, and for how long
  const zoneWord = q => `<b class="tv-late">${ZWORD[q.what]()}</b>${q.name || q.ref ? ` (<bdi>${esc(q.name || q.ref)}</bdi>)` : ''}: ${t('from', 'החל מ־')} <bdi>${fmtDist(q.m)}</bdi>, <bdi>${fmtDist(q.len)}</bdi> ${t('of the way', 'מן הדרך')}`;
  // All dangerous ground on the route, or that it could not be checked
  function planZonesHtml() {
    const z = PL.zones; return `<h4 id="tv-signs">${t('Danger areas', 'אזורי סכנה')}</h4>${z === undefined ? `<p>${t('Reading…', 'קורא…')}</p>` : z === null ? `<p><b class="tv-late">${t('Not checked: OpenStreetMap did not answer.', 'לא נבדק: OpenStreetMap לא ענה.')}</b></p>` : z.length ? `<ul class="tv-list">${z.map(q => `<li>${zoneWord(q)}</li>`).join('')}</ul><p>${t('Ask whoever runs it on which days one may enter; the map does not know.', 'יש לברר עם האחראים באילו ימים מותר להיכנס; המפה אינה יודעת.')}</p>` : `<p>${t('None on the map along this line. OpenStreetMap does not have them all, and minefields least of all: follow the signs and fences.', 'אין במפה לאורך הקו. ב־OpenStreetMap אין את כולם, ובפרט לא את כל שדות המוקשים: יש לציית לשלטים ולגדרות.')}</p>`}`;
  }
  // Something the route crosses, in words: water, a cliff, a road, a rail
  const metWord = q => {
    const what = q.kind === 'cliff' ? t('Cliff', 'מצוק') : q.kind === 'water' ? t('Water', 'מים') : q.big ? t('River', 'נהר') : q.dry ? t('Stream, dry part of the year', 'נחל אכזב') : t('Stream', 'נחל');
    const over = q.kind === 'cliff' ? '' : q.over === 'bridge' ? t('bridge there', 'יש גשר') : q.over === 'ford' ? t('ford, you walk through it', 'מעבר במים') : t('no bridge on the map', 'אין גשר במפה');
    return `${what}${q.name ? ` (${esc(q.name)})` : ''} ${t('at', 'אחרי')} <bdi>${fmtDist(q.m)}</bdi>${q.len > 1 ? `, <bdi>${fmtDist(q.len)}</bdi> ${t('wide', 'רוחב')}` : ''}${over ? `: ${over}` : ''}`;
  };

  // Is this other way the one that is already taken?
  const sameWay = a => { const v = PL.pts[1]?.via; return !!v && v.length === a.via.length && v.every((q, i) => q[0] === a.via[i][0] && q[1] === a.via[i][1]); };
  // The strip under the map while a route is drawn: its length, its time, and what to watch for
  function planDock() {
    const r = PL.r, n = PL.pts.length, bad = (PL.met || []).filter(q => q.kind === 'cliff' || q.over !== 'bridge').length + (PL.zones || []).length + inForce(PL.warn?.l).length + (PL.warn?.f || []).length + (PL.land?.parts || []).filter(p => p.u && (p.u.k !== 'open' || p.u.priv)).length;
    const say = byCar() && !PL.busy && n > 1 && !PL.r ? `<b class="tv-late">${PL.oErr === 'far' ? t('Too far to work out on the phone. Compare ways can ask OSRM.', 'רחוק מכדי לחשב בטלפון. השוואת דרכים יכולה לשאול את OSRM.') : PL.oErr ? t('The road map did not answer. Move a point to try again.', 'מפת הדרכים לא ענתה. הזז נקודה כדי לנסות שוב.') : t('No way by car was found between these points.', 'לא נמצאה דרך לרכב בין הנקודות.')}</b>` : !n ? t('Tap the map where the way begins', 'הקש על המפה במקום שבו הדרך מתחילה')
      : n < 2 ? t('Tap the next point. Drag a point to move it', 'הקש על הנקודה הבאה. גרור נקודה כדי להזיז אותה')
        : PL.busy && !r ? byCar() ? t('Reading the roads…', 'קורא את הדרכים…') : t('Reading the trails and the ground…', 'קורא את השבילים ואת פני השטח…')
          : [planArrive(), bad ? `<b class="tv-late">${bad === 1 ? t('1 warning', 'אזהרה אחת') : t(`${bad} warnings`, `${bad} אזהרות`)}</b>` : '', !PL.busy && planUnknown() ? `<b class="tv-late">${planUnknown()}</b>` : '', TOUR.warn() ? `<b class="tv-late">${TOUR.warn()}</b>` : ''].filter(Boolean).join(' · ');
    const cell = (k, v) => `<span><span class="k">${k}</span><span class="v" dir="ltr">${v}</span></span>`;
    return `${modeSeg()}${PL.alts ? `<div class="tv-seg tv-modes" role="group" aria-label="${t('Other ways', 'דרכים אחרות')}">${PL.alts.map((a, i) => `<button type="button" data-tv-alt="${i}" aria-pressed="${sameWay(a)}"><bdi>${fmtMin(a.sec)}</bdi>${a.toll?.length ? ` · ${t('toll', 'אגרה')}` : ''}</button>`).join('')}</div>` : ''}<button type="button" class="tv-stats" id="tv-plan-more" aria-label="${t('Open the details of the route', 'פתח את פרטי הדרך')}">${cell(t('Distance', 'מרחק'), n > 1 ? fmtDist(r?.m ?? PMTravel.trackLength(planLine())) : '—')}${byCar() ? '' : cell(t('Climb', 'עלייה'), r && r.gap < r.m ? fmtAlt(r.up) : '—')}${cell(byCar() ? t('Drive', 'נסיעה') : byBike() ? t('Ride', 'רכיבה') : t('Walk', 'הליכה'), r ? fmtMin(r.sec) : '—')}</button>
      <p class="tv-planline" role="status">${say}</p>
      ${n > 1 && PL.oErr === 'far' && byCar() && !PL.r ? `<a class="tv-out" href="${esc(gmaps())}" target="_blank" rel="noopener">${t('Open in Google Maps', 'פתח ב־Google Maps')}</a>` : ''}${n > 1 ? `<div class="tv-acts tv-quiet"><button type="button" class="tv-wide" data-tv-open="ways">${t('Compare ways', 'השוואת דרכים')}</button><button type="button" data-tv-open="tour">${t('Pass and avoid', 'לעבור ולהימנע')}</button><button type="button" data-tv-open="three">${t('Three routes', 'שלוש דרכים')}</button></div>` : ''}<div class="tv-acts four"><button type="button" id="tv-plan-undo" ${n ? '' : 'disabled'}>${t('Undo', 'בטל')}</button><button type="button" id="tv-plan-det" ${n > 1 ? '' : 'disabled'}>${t('Details', 'פרטים')}</button><button type="button" id="tv-plan-wipe" ${n ? '' : 'disabled'}>${t('Clear', 'מחק')}</button><button type="button" class="pri" id="tv-plan-go" ${n > 1 ? '' : 'disabled'}>${t('Start', 'התחל')}</button></div>`;
  }
  // The route from the side: its ups and downs
  function planProfile(r) {
    const q = r.pts.filter(p => p.ele != null); if (q.length < 2) return '';
    const W = 340, H = 100, lo = Math.min(...q.map(p => p.ele)), hi = Math.max(...q.map(p => p.ele)), sp = Math.max(10, hi - lo), x = m => 8 + m / r.m * (W - 16), y = e => 18 + (hi - e) / sp * (H - 40);
    let d = ''; r.pts.forEach((p, i) => { if (p.ele != null) d += `${i && r.pts[i - 1].ele != null ? 'L' : 'M'}${x(p.m).toFixed(1)} ${y(p.ele).toFixed(1)}`; });
    const s = r.steep;
    return `<div class="tv-prof"><svg viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="${t('Heights along the way', 'הגבהים לאורך הדרך')}"><path d="${d}" fill="none" stroke="#f0efea" stroke-width="2.4" stroke-linejoin="round"/>${s ? `<path d="M${x(s.m).toFixed(1)} 16V${H - 20}" stroke="#ff8a7a" stroke-width="2" stroke-dasharray="3 3"/>` : ''}
      <text x="8" y="11" font-size="12" fill="#c9c8c1">${fmtAlt(hi)}</text><text x="8" y="${H - 5}" font-size="12" fill="#c9c8c1">${fmtAlt(lo)}</text><text x="${W - 8}" y="${H - 5}" text-anchor="end" font-size="12" fill="#c9c8c1">${fmtDist(r.m)}</text></svg></div>`;
  }
  /** The forecast for each part of the way at the hour one gets there: the start, every hour of walking, the end. */
  function planWeather(r, e) {
    if (!host().wind) return '';
    const at = [0]; for (let s = 3600; s < r.sec - 1200; s += 3600) at.push(s); at.push(r.sec);
    let wait = false;
    const rows = at.map(s => { const p = PMRoute.at(r, s), ms = e.t0 + s * 1000, q = windAt(p, ms); if (q === undefined) wait = true; if (!q) return '';
      const c = Number.isFinite(q.tc) ? (host().fmtT ? host().fmtT(q.tc) : `${Math.round(q.tc)}°C`) : '', b = [];
      if (c) b.push(`<bdi>${esc(c)}</bdi>`);
      if (Number.isFinite(q.pp)) b.push(`${t('rain or snow', 'גשם או שלג')} <bdi>${Math.round(q.pp)}%</bdi>`);
      b.push(`${windWords(q).replace(/^\S+/, t('wind', 'רוח'))}${Number.isFinite(q.wg) ? `, ${t('gusts', 'משבים')} <bdi>${fmtSpeed(q.wg / 3.6)}</bdi>` : ''}`);
      if (q.wc >= 95) b.push(`<b class="tv-late">${t('thunderstorm', 'סופת רעמים')}</b>`); // WMO codes 95 to 99
      if (q.wc === 56 || q.wc === 57 || q.wc === 66 || q.wc === 67) b.push(`<b class="tv-late">${t('freezing rain', 'גשם קופא')}</b>`);
      return `<li><b><bdi>${esc(fmtTime(ms))}</bdi></b>: ${b.join(', ')}</li>`; }).filter(Boolean);
    return `<h4>${t('Weather when you get there', 'מזג האוויר כשתגיע')}</h4>${rows.length ? `<ul class="tv-list">${rows.join('')}</ul><p class="small dim">${t('Open-Meteo forecast for the nearest hour.', 'תחזית Open-Meteo לשעה הקרובה.')}</p>` : `<p>${wait ? t('Reading the forecast…', 'קורא את התחזית…') : t('No forecast for these hours.', 'אין תחזית לשעות אלה.')}</p>`}`;
  }
  // The sheet with all that is known of the route
  function planHtml() {
    const r = PL.r, e = planEnds(), li = l => `<ul class="tv-list">${l.map(q => `<li>${q}</li>`).join('')}</ul>`, deg = v => `<bdi>${Math.round(Math.abs(v))}°</bdi>`;
    const out = PL.pts.length > 1 ? `<a class="tv-out" href="${esc(gmaps())}" target="_blank" rel="noopener">${byCar() ? t('Open in Google Maps, for live traffic', 'פתח ב־Google Maps, עם עומסי תנועה') : t('Open in Google Maps', 'פתח ב־Google Maps')}</a>` : '';
    if (!r) return `${out}<p>${PL.busy ? t('Reading the trails and the ground…', 'קורא את השבילים ואת פני השטח…') : t('Draw at least two points.', 'סמן לפחות שתי נקודות.')}</p>`;
    const met = PL.met;
    return `<div class="tv-acts"><button type="button" class="pri" id="tv-plan-go">${PL.go != null ? t('Stop', 'עצור') : t('Start', 'התחל')}</button><button type="button" id="tv-plan-gpx">${t('Share GPX', 'שתף GPX')}</button><button type="button" id="tv-plan-clear">${t('Delete', 'מחק')}</button></div>
      <p class="tv-planline">${planArrive()}</p>${out}${byCar() ? '' : planBack()}
      ${byCar() && PL.pts.some(p => p.low) ? `<p><b class="tv-late">${t('Low clearance', 'מעבר נמוך')}: <bdi>${(m => useUS() ? `${Math.floor(m / .3048 + .02)}′ ${Math.round((m / .3048 + .02) % 1 * 12)}″` : `${m.toFixed(1)} ${t('m', 'מ׳')}`)(Math.min(...PL.pts.map(p => p.low || 99)))}</bdi></b> ${t('at the lowest place the map knows', 'במקום הנמוך ביותר הידוע במפה')}</p>` : ''}
      ${byCar() && PL.pts.some(p => p.toll?.length) ? `<p><b class="tv-late">${t('There is a toll', 'יש אגרה')}: <bdi>${[...new Set(PL.pts.flatMap(p => p.toll || []))].filter(Boolean).map(esc).join(', ') || t('on this way', 'בדרך זו')}</bdi></b></p>` : ''}
      <div class="tv-flds"><label class="tv-fld"><span>${t('Leave at (empty: now)', 'יציאה בשעה (ריק: עכשיו)')}</span><input type="time" id="tv-plan-leave" value="${esc(PL.leave || '')}"></label></div>
      ${byCar() ? planSlowHtml() + roadHtml() + planGlareHtml(r) : ''}
      ${planWeather(r, e)}
      ${byCar() ? '' : `<h4>${t('The ground', 'פני השטח')}</h4>${planProfile(r)}
      ${li([`${t('Up', 'עלייה')} <bdi>${fmtAlt(r.up)}</bdi>, ${t('down', 'ירידה')} <bdi>${fmtAlt(r.down)}</bdi>`,
      r.steep ? `${t('Steepest along the way', 'השיפוע התלול ביותר לאורך הדרך')}: ${deg(r.steep.deg)} ${r.steep.deg >= 0 ? t('up', 'בעלייה') : t('down', 'בירידה')}, ${t('at', 'אחרי')} <bdi>${fmtDist(r.steep.m)}</bdi>` : '',
      r.side ? `${t('Steepest slope you stand on', 'המדרון התלול ביותר שעליו עומדים')}: ${deg(r.side.deg)}, ${t('at', 'אחרי')} <bdi>${fmtDist(r.side.m)}</bdi>` : '',
      r.gap > 1 ? `<b class="tv-late">${t(`No heights for ${fmtDist(r.gap)} of it`, `אין גבהים עבור ${fmtDist(r.gap)} ממנה`)}</b>` : ''].filter(Boolean))}`}
      ${planWarnHtml()}
      ${planZonesHtml()}
      ${byCar() ? '' : `<h4>${t('Water and cliffs', 'מים ומצוקים')}</h4>
      ${met ? met.length ? li(met.map(metWord)) : `<p>${t('None on the map along this line.', 'אין במפה לאורך הקו.')}</p>` : `<p><b class="tv-late">${PL.oErr === 'far' ? t('Not checked: the way covers too large an area.', 'לא נבדק: הדרך מכסה שטח גדול מדי.') : t('Not checked: OpenStreetMap did not answer.', 'לא נבדק: OpenStreetMap לא ענה.')}</b></p>`}
      ${planLandHtml()}`}
      <h4>${t('Directions', 'הוראות דרך')}</h4><button type="button" class="tv-wide" data-tv-open="legs">${t('By azimuth and distance, read aloud', 'לפי אזימוט ומרחק, בהקראה')}</button><ol class="tv-list">${planSteps().map((s, i, l) => `<li>${esc(stepWords(s, l[i - 1]))}, <bdi>${fmtDist(s.m)}</bdi></li>`).join('')}</ol>
      ${byCar() ? `<p class="small dim">${t('Worked out on this phone from the roads, one-way streets, limits and forbidden turns of OpenStreetMap (© contributors, ODbL). Traffic, where it is shown, is what TomTom or the road’s own sensors measured within the last minutes; it can change before you get there. A closure is known only where they tell of it. It knows no works, no hours at which a turn or street is closed, and few of the limits of height and weight. Signs and police come first. Set the way before you drive, and do not touch the phone while driving.', 'מחושב בטלפון זה לפי הדרכים, הרחובות החד־סטריים, המגבלות והפניות האסורות ב־OpenStreetMap (© התורמים, ODbL). התנועה, היכן שהיא מוצגת, היא מה שנמדד בדקות האחרונות על ידי TomTom או חיישני הדרך עצמה, והיא עשויה להשתנות עד שתגיע. סגירה ידועה רק היכן שהם מודיעים עליה. אין בו עבודות ואיסורים לפי שעות, ורק מעט ממגבלות הגובה והמשקל. התמרורים והשוטרים קודמים. קבע את הדרך לפני הנסיעה, ואל תיגע בטלפון בזמן נהיגה.')}</p>` : `${PL.pts.some(p => p.via?.some(q => q[3])) ? `<p>${t(`<b><bdi>${fmtDist(PL.pts.reduce((m, p) => m + (p.via ? p.off || 0 : 0), 0))}</bdi> of it is over open ground</b>, drawn broken: the least walking time by the slope, round water, rivers with no bridge, cliffs, danger areas, wildfires, land closed to the public and slopes over 45°. The map does not know brush, swamp, fences, crops, or whether private land lets you in.`, `<b><bdi>${fmtDist(PL.pts.reduce((m, p) => m + (p.via ? p.off || 0 : 0), 0))}</bdi> ממנה בשטח פתוח</b>, בקו מקווקו: זמן ההליכה הקצר ביותר לפי השיפוע, מסביב למים, לנהרות ללא גשר, למצוקים, לאזורי סכנה, לשריפות, לקרקע הסגורה לציבור ולמדרונות מעל 45°. המפה אינה יודעת על סבך, ביצות, גדרות וגידולים, ולא אם מותר להיכנס לקרקע פרטית.`)}</p>` : ''}<button type="button" class="tv-sw" id="tv-plan-snap" aria-pressed="${PL.snap}"><span>${t('Find the way: trails, roads, open ground', 'חיפוש דרך: שבילים, דרכים, שטח פתוח')}</span><i></i></button>
      ${PL.snap && !byBike() ? `<button type="button" class="tv-sw" id="tv-plan-open" aria-pressed="${PL.open}"><span>${t('Leave the trail where open ground is quicker', 'יציאה מהשביל היכן שהשטח הפתוח מהיר יותר')}</span><i></i></button>` : ''}
      <p class="small dim">${t(`The map does not know today’s ground: closed trails, deep water, ice, or a cliff smaller than the ${Math.round(r.step)} m between two heights. Look before you go. Walking time: Tobler 1993, three fifths of the speed off a mapped path, with no stops. Heights: Terrain Tiles on AWS (Mapzen); rises under 3 m are left out as noise. Trails, water, cliffs and danger areas: © OpenStreetMap contributors, ODbL. The way along trails is worked out on this phone.`, `המפה אינה יודעת מה מצב השטח היום: שבילים סגורים, מים עמוקים, קרח, או מצוק קטן מ־${Math.round(r.step)} מ׳ שבין שתי מדידות גובה. בדוק לפני שאתה יוצא. זמן הליכה: Tobler 1993, שלוש חמישיות מהמהירות מחוץ לשביל ממופה, ללא עצירות. גבהים: Terrain Tiles ב־AWS (Mapzen); עליות מתחת ל־3 מ׳ אינן נספרות. שבילים, מים, מצוקים ואזורי סכנה: © תורמי OpenStreetMap, ODbL. הדרך לאורך שבילים מחושבת בטלפון זה.`)} ${PL.land ? landSay() : ''}</p>`}`;
  }

  // Following: from turn to turn, and at last the end
  function planGoals() { const st = planSteps(), end = PL.pts[PL.pts.length - 1]; return [...st.slice(1).map((s, i) => ({ lat: s.lat, lon: s.lon, name: stepWords(s, st[i]), turn: s.turn, rest: st.slice(i + 1).reduce((a, q) => a + q.m, 0) })), { lat: end.lat, lon: end.lon, name: t('End of the route', 'סוף הדרך'), rest: 0 }]; }
  // On foot the arrow points at the next place as one stands; in a car it shows the coming turn
  const navTurn = (nav, hdg) => nav.car ? nav.turn : turnTo(nav.brg, hdg);
  // The next turn of a route being followed: how far, which way, and how much is left after it
  function planNav(spot) {
    if (PL.go == null || PL.pts.length < 2) return null;
    const l = planGoals(), g = l[Math.min(PL.go, l.length - 1)], m = PMTravel.meters(spot, g);
    if (byCar()) { let along = 0; planSteps().slice(0, PL.go + 1).forEach(s => { along += s.m; }); const d = Math.max(0, along - (PL.done || 0)); return { name: g.name, lat: g.lat, lon: g.lon, m: d, brg: PMTravel.bearingTo(spot, g), leftM: d + g.rest, car: true, turn: g.turn ?? 0 }; }
    return { name: g.name, lat: g.lat, lon: g.lon, m, brg: PMTravel.bearingTo(spot, g), leftM: m + g.rest };
  }
  function planOff(spot) { // how far one is from the line itself
    const l = planLine(); let best = Infinity; const kx = 111320 * Math.cos(spot.lat * Math.PI / 180), ky = 110574, P = p => [(p.lon - spot.lon) * kx, (p.lat - spot.lat) * ky];
    for (let i = 1; i < l.length; i++) { const a = P(l[i - 1]), b = P(l[i]), x = b[0] - a[0], y = b[1] - a[1], q = x * x + y * y, u = q ? Math.max(0, Math.min(1, -(a[0] * x + a[1] * y) / q)) : 0; best = Math.min(best, Math.hypot(a[0] + x * u, a[1] + y * u)); }
    return best;
  }
  /** Where along the way one is: m from its start, and how far to the side. Of two pieces as near as each other, the one not behind is taken. */
  function planAt(fix) {
    const l = planLine(), kx = 111320 * Math.cos(fix.lat * Math.PI / 180), ky = 110574, P = p => [(p.lon - fix.lon) * kx, (p.lat - fix.lat) * ky]; let best = null, m = 0;
    for (let i = 1; i < l.length; i++) { const a = P(l[i - 1]), b = P(l[i]), x = b[0] - a[0], y = b[1] - a[1], q = x * x + y * y, u = q ? Math.max(0, Math.min(1, -(a[0] * x + a[1] * y) / q)) : 0, off = Math.hypot(a[0] + x * u, a[1] + y * u), at = m + Math.sqrt(q) * u, bad = off + (at < (PL.done || 0) - 60 ? 80 : 0); if (!best || bad < best.bad - 1) best = { bad, off, m: at }; m += Math.sqrt(q); }
    return best ? { ...best, all: m } : null;
  }
  // Called with each position while a route is followed: goes on to the next step, and by car looks for a new way after eight seconds off the route
  function planStep(fix) {
    if (PL.go == null) return; const l = planGoals(); if (!l[PL.go]) { PL.go = null; return; }
    const q = planAt(fix), near = Math.max(20, fix.acc || 0), side = Math.max(byCar() ? 40 : 30, 2 * (fix.acc || 0)); const was = PL.go;
    if (q && q.off <= side) { PL.lost = 0; PL.done = q.m; let m = 0; const st = planSteps(); let k = 0; for (let i = 0; i < st.length - 1; i++) { m += st[i].m; if (q.m >= m - (byCar() ? 5 : near)) k = i + 1; } PL.go = Math.max(PL.go, k); if (q.all - q.m <= near) { PL.go = null; PL.done = 0; ST.lastMsg = t('You are at the end of the route.', 'הגעת לסוף הדרך.'); ST.msgWas = ''; VO.run = false; voSay(['You have reached the end of the route.']); } }
    else if (q && byCar() && !PL.busy && !fix.suspect && (fix.acc || 0) < 50) { PL.lost ||= Date.now(); if (Date.now() - PL.lost > 8000) { PL.lost = 0; const left = PMTour.ahead(PL.pts, PL.done || 0); PL.done = 0; PL.pts = [{ lat: fix.lat, lon: fix.lon }, ...left]; PL.again = true; PL.keep = true; planChanged(true); ST.lastMsg = t('Finding the way again from here', 'מחשב את הדרך מחדש מכאן'); ST.msgWas = ''; VO.p.reset(); voSay(['Finding the way again.']); } } // a missed turn
    if (PL.go === was) return;
    try { navigator.vibrate?.(60); } catch (e) {}
    if (host().view === 'map') render();
  }

  // ---------- the voice on the way (src/prompt-core.js), and how near the map is meanwhile ----------
  // on: whether it may speak; at: when the last position that could be used came; run: a route is being followed
  const LS_VOICE = 'pm-travel-voice', VO = { p: PMPrompt.make(), on: safeJson(LS_VOICE, true) !== false, at: 0, run: false, err: false };
  // Says some sentences, when it is switched on. That the phone has no English voice is told once
  function voSay(list) { if (!VO.on || !list.length) return; GUIDE.tellNow(list).then(e => { if (e && !VO.err) { VO.err = true; ST.lastMsg = e; ST.msgWas = ''; updateMapDom(true); } }, () => {}); }
  // Where one is on the route, as the voice needs it; null while none is followed or it is being worked out
  function voNow(fix) { if (PL.go == null || PL.busy || PL.pts.length < 2 || byCar() && PL.pts.some((p, i) => i && p.via === undefined)) return null; const nav = planNav(fix); return nav && { steps: planSteps(), go: PL.go, left: nav.m, v: fix.speed, mode: byCar() ? 'car' : byBike() ? 'bike' : 'foot', us: useUS() }; }
  // After each position that can be used: the next turn, and by foot or bicycle whether one has left the route (by car a new way is found)
  function voFix(fix) { const q = voNow(fix); if (!q) return; VO.at = Date.now(); const l = VO.p.turn(q); if (!byCar()) l.push(...VO.p.off(planOff(fix), Math.max(50, 2 * (fix.acc || 0)), Date.now(), useUS())); voSay(l); navZoom(q.left); bendLook(q); }
  // Every second: a route begun or left, and whether the GPS can be gone by. Thirty seconds with no position are a loss, as on the map
  function voTick() {
    const go = PL.go != null; if (go !== VO.run) { VO.run = go; BEND.k = ''; BEND.v = null; bendShow(); if (go) { VO.p = PMPrompt.make(); VO.at = Date.now(); } else GUIDE.hush(); } if (!go || document.hidden) return;
    voSay(VO.p.gps(TR.v.k === 'bad' && goBy() !== 'gps' ? TR.v.air ? 'jam' : 'false' : Date.now() - VO.at > 30000 && !PL.busy ? 'lost' : 'ok', Date.now()));
  }
  { const beat = setInterval(() => { if (typeof document !== 'undefined') voTick(); }, 1000); beat.unref?.(); /* the tests, in Node, may end */ }
  // ---------- a hard turn drawn large (src/bend-core.js) ----------
  // k: the turn that is looked at; v: its picture, when it is hard; on: whether it is near enough to be shown; ask: its roads were asked for
  const BEND = { k: '', v: null, on: false, ask: false };
  // As one comes near a turn: reads the roads round it once, and shows the picture when an arrow alone may mislead
  function bendLook(q) {
    const s = q.steps[q.go + 1], k = s ? `${s.lat},${s.lon},${q.go}` : '', v = Math.max(PMPrompt.LEAST[q.mode] || 1.2, q.v || 0); if (k !== BEND.k) Object.assign(BEND, { k, v: null, on: false, ask: false });
    if (s && !BEND.ask && q.left <= 2 * PMPrompt.EARLY * v) { BEND.ask = true; bendMake(q, s).then(x => { if (BEND.k === k) { BEND.v = x?.why ? x : null; bendShow(); } }, () => {}); } BEND.on = q.left <= PMPrompt.EARLY * v; bendShow();
  }
  // The roads round a turn: those of the route when all of them are among these, else asked for by a box rounded to a hundredth of a degree
  async function bendMake(q, s) {
    const line = planLine(); let m = 0; for (let i = 0; i <= q.go; i++) m += q.steps[i].m; const i = PMBend.where(line, s, m); if (i < 1) return null; const full = byCar() && PL.D && PMDrive.plan(PL.pts)?.level === 1;
    const ways = full ? PL.D.ways.map(w => ({ t: w.t, n: w.n, g: w.n.map((_, j) => ({ lat: w.g[2 * j] / 1e6, lon: w.g[2 * j + 1] / 1e6 })) })) : !byCar() && PL.ways?.length ? PL.ways : await host().osm(PMRoute.box([s], 250)), near = ways.filter(w => w.t.highway && w.g.some(p => PMRoute.dist(p, s) < 400));
    const n = q.steps[q.go + 2], ring = !!s.round || !!q.steps[q.go]?.round; return PMBend.view(near, line, i, { car: byCar(), ring, next: n && (s.round || PMPrompt.act(n, s)) ? s.m : Infinity });
  }
  // Puts the picture over the map, or takes it away
  function bendShow() { const c = document.getElementById('tv-bend'); if (!c) return; const on = !!(BEND.on && BEND.v && PL.go != null); if (c.hidden === on) c.hidden = !on; if (!on || c._v === BEND.v || !c.getContext) return; const d = Math.min(window.devicePixelRatio || 1, 3); c.width = c.height = Math.round(150 * d); const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); PMBend.paint(g, BEND.v, 150); c._v = BEND.v; }
  // So near that the next turn is on the screen, and no nearer than 17, where some streets round it are still seen. Who zooms by hand keeps his own, until he starts anew or centers the map
  function navZoom(m) {
    if (!ST.follow || ST.zoomHand || PL.go == null || host().view !== 'map') return; const c = document.getElementById('tv-map'), half = c ? Math.min(c.clientWidth, c.clientHeight) * .42 : 0; if (!(half > 0)) return;
    const z = Math.max(15, Math.min(17, Math.floor(Math.log2(156543 * Math.cos(baseSpot().lat * Math.PI / 180) * half / Math.max(1, m))))); if (Math.abs(z - ST.zoom) >= 1) { ST.zoom = z; scheduleDraw(); }
  }
  // While a route is followed and the GPS is in order, the satellites, the circles of the sources and the sun's line are left off the map. The layers stay switched on, and are back when the details are open
  const quiet = () => PL.go != null && ST.follow && !ST.navMore && !ST.mapDrawer && TR.v.k === 'ok';

  // Draws the route: its line, its points, and what lies on it
  function drawPlan(g, toPx, w, h) {
    if (!PL.pts.length) return;
    const l = ST.mapDrawer === 'ways' && WAYS.any() ? [] : planLine().map(p => [...toPx(p.lat, p.lon), p.path]); // while ways are compared, only they are drawn
    if (PL.alts && PL.go == null) for (const a of PL.alts) if (!sameWay(a)) { const q = a.via.map(v => toPx(v[0], v[1])); for (const [col, lw] of [['#ffffff', 6.5], ['#8a8780', 3.6]]) { g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = lw; g.setLineDash([]); g.beginPath(); q.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } const m = q[q.length >> 1]; drawPill(g, fmtMin(a.sec), m[0], m[1], w, h, { bg: 'rgba(14,14,13,.9)', border: '#c9c8c1', fg: '#f0efea', boxH: 18 }); }
    if (PL.zones?.length) for (const v of PL.dng) { const kd = PMRoute.danger(v.t); if (!kd) continue; for (const [col, lw, da] of [['rgba(255,255,255,.8)', 4.5, []], ['#b3261e', 2.4, [3, 5]]]) { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(da); g.beginPath(); v.g.forEach((p, i) => { const [x, y] = toPx(p.lat, p.lon); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } }
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [col, lw] of [['#ffffff', 7.5], ['#a8106b', 4]]) for (let i = 1; i < l.length; i++) { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(!l[i][2] && col !== '#ffffff' ? [9, 7] : []); g.beginPath(); g.moveTo(l[i - 1][0], l[i - 1][1]); g.lineTo(l[i][0], l[i][1]); g.stroke(); }
    g.setLineDash([]);
    {
      if (RN.r?.l && byCar()) for (const q of RN.r.l) if (roadBad(q)) { const [x, y] = toPx(q.lat, q.lon); if (x > 0 && x < w && y > 0 && y < h) drawPill(g, q.ty === 'pave' ? q.k === 'ice' ? t('ice', 'קרח') : degC(q.pave) : t('closed', 'סגור'), x, y + 16, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8ec5ff', fg: '#cfe6ff', boxH: 18 }); }
      const a = PL.go != null && offer(); if (a) { const q = a.w.line.map(v => toPx(v.lat, v.lon)); for (const [col, lw] of [['#ffffff', 6.5], ['#1c7f4b', 3.6]]) { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(col === '#ffffff' ? [] : [10, 6]); g.beginPath(); q.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } g.setLineDash([]); }
      const S = PL.go != null && WA.r && !WA.r.err ? WA.r.slow : planTold()?.slow || []; if (S.length) { const p = planLine(); let m = 0; for (let i = 1; i < p.length; i++) { const d = PMRoute.dist(p[i - 1], p[i]), q = S.find(x => m + d / 2 >= x.m && m + d / 2 <= x.m + x.len); m += d; if (!q) continue; g.strokeStyle = q.shut ? '#0e0e0d' : '#ff5a36'; g.lineWidth = 5; g.beginPath(); g.moveTo(l[i - 1][0], l[i - 1][1]); g.lineTo(l[i][0], l[i][1]); g.stroke(); } for (const q of S) { const [x, y] = toPx(q.lat, q.lon); if (x > 0 && x < w && y > 0 && y < h) drawPill(g, q.shut ? t('closed', 'סגור') : `+${about(q.lost)}`, x, y - 16, w, h, { bg: 'rgba(14,14,13,.9)', border: '#ff5a36', fg: '#ffb09c', boxH: 18 }); } } }
    for (const q of [...PL.met || [], ...PL.zones || []]) if (q.kind === 'cliff' || q.over !== 'bridge') { const [x, y] = toPx(q.lat, q.lon); if (x < 0 || x > w || y < 0 || y > h) continue; g.fillStyle = '#f2c66d'; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 10, y + 7); g.lineTo(x - 10, y + 7); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#0e0e0d'; g.font = '700 12px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, y + 1); }
    if (PL.on || PL.pts.length === 1) PL.pts.forEach((p, i) => { const [x, y] = toPx(p.lat, p.lon); g.fillStyle = i === PL.pts.length - 1 ? '#a8106b' : '#ffffff'; g.strokeStyle = i === PL.pts.length - 1 ? '#ffffff' : '#a8106b'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); g.stroke(); });
    if (PL.r?.steep && PL.on) { const s = PL.r.steep, [x, y] = toPx(s.lat, s.lon); drawPill(g, `${Math.round(Math.abs(s.deg))}°`, x, y - 20, w, h, { bg: 'rgba(14,14,13,.9)', border: '#ff8a7a', fg: '#ff8a7a', boxH: 18 }); }
  }

  // ---------- WHOSE LAND ----------
  const LD = new Map(), LDQ = []; let ldBusy = 0;
  // The name of one square of land in memory
  const landKey = (kind, st, key) => `${kind}:${st}:${key}`;
  /** A square: {u, p} once read, {err} when it did not come, else undefined and it is asked for. */
  function landSquare(kind, st, key, first) {
    const id = landKey(kind, st, key), c = LD.get(id); if (c && !(c.err && Date.now() - c.err > 60000)) { if (!c.wait) { LD.delete(id); LD.set(id, c); } return c.wait ? undefined : c; }
    if (!host().landCell) return { err: Date.now(), u: null };
    const o = { wait: true }; LD.set(id, o); o.job = new Promise(done => { LDQ[first ? 'unshift' : 'push']([kind, st, key, id, done]); }); landWork(); return undefined;
  }
  // Reads squares of land, three at a time. The oldest go when there are too many.
  function landWork() {
    while (ldBusy < 3 && LDQ.length) {
      const [kind, st, key, id, done] = LDQ.shift(); ldBusy++;
      host().landCell(kind, st, key).then(c => { LD.set(id, { u: c.u, at: c.at }); }, () => { LD.set(id, { err: Date.now(), u: null }); }).then(() => { ldBusy--; done(LD.get(id)); while (LD.size > 90) { const k = [...LD].find(([, v]) => !v.wait)?.[0]; if (!k) break; LD.delete(k); } scheduleDraw(); if (host().view === 'map') { updateMapDom(true); if (ST.pick) render(); } landWork(); });
    }
  }
  // One square of land, waited for
  const landRead = async (kind, st, key) => landSquare(kind, st, key, true) || LD.get(landKey(kind, st, key)).job;
  // The land at a point: undefined while it is being read, null when it could not be read
  const landAt = (la, lo) => { const c = landSquare('land', '', PMLand.cellKey('land', la, lo), true); return c === undefined ? undefined : c.u ? PMLand.at(c.u, la, lo) : null; };
  // Who may enter: the color, the dashes and the words for each kind
  const LANDK = { open: ['#17743a', [], () => t('open to the public', 'פתוח לציבור')], limited: ['#a85b00', [12, 5], () => t('restricted: a permit, or only at certain times', 'מוגבל: היתר, או בזמנים מסוימים בלבד')], closed: ['#b3261e', [4, 4], () => t('closed to the public', 'סגור לציבור')], unknown: ['#55534c', [2, 5], () => t('access not recorded', 'לא רשום אם מותר להיכנס')] };
  // A piece of public land in words: its name and who looks after it
  const landName = u => `${esc(u.name || t('Land with no name in the record', 'שטח ללא שם ברישום'))}${u.by ? `, ${esc(u.by)}` : ''}${u.priv ? ` (${t('private land under a conservation easement', 'קרקע פרטית עם זיקת הנאה לשימור')})` : ''}`;
  // Whose land a tapped point is on
  function pickLand(p) {
    if (!host().landCell || !inUsBounds(p.lat, p.lon)) return ''; const l = landAt(p.lat, p.lon);
    if (l === undefined) return `<p class="tv-planline">${t('Land: reading…', 'קרקע: קורא…')}</p>`; if (l === null) return `<p class="tv-planline"><b class="tv-late">${t('Land not checked: the USGS map did not answer.', 'הקרקע לא נבדקה: מפת USGS לא ענתה.')}</b></p>`;
    return `<p class="tv-planline">${l.length ? l.slice(0, 2).map(u => `<bdi>${landName(u)}</bdi>: <b${u.k === 'open' && !u.priv ? '' : ' class="tv-late"'}>${LANDK[u.k][2]()}</b>`).join('<br>') : t('No public land on record here. Take it as private.', 'אין כאן קרקע ציבורית ברישום. יש לראות בה קרקע פרטית.')}</p>`;
  }
  async function planLand(pts) { // the squares the way passes through
    if (!host().landCell || !pts.every(p => inUsBounds(p.lat, p.lon))) return null;
    const keys = [...new Set(pts.map(p => PMLand.cellKey('land', p.lat, p.lon)))], got = new Map(); await Promise.all(keys.map(async k => { const c = await landRead('land', '', k); got.set(k, c?.u || null); }));
    return PMLand.along(pts, (la, lo) => { const u = got.get(PMLand.cellKey('land', la, lo)); return u ? PMLand.at(u, la, lo) : null; });
  }
  // Whose land the route goes over
  function planLandHtml() {
    const l = PL.land; if (!l) return '';
    return `<h4>${t('Whose land', 'של מי הקרקע')}</h4><ul class="tv-list">${l.parts.map(p => `<li><bdi>${fmtDist(p.m)}</bdi>: ${p.unread ? `<b class="tv-late">${t('not checked, the USGS map did not answer', 'לא נבדק, מפת USGS לא ענתה')}</b>` : p.none ? t('no public land on record; take it as private away from a public road', 'אין קרקע ציבורית ברישום; מחוץ לדרך ציבורית יש לראות בה פרטית') : `<bdi>${landName(p.u)}</bdi>, ${p.u.k === 'open' && !p.u.priv ? LANDK.open[2]() : `<b class="tv-late">${LANDK[p.u.k][2]()}</b>`}`}</li>`).join('')}</ul>`;
  }
  // Where the records of land come from, and how far they may be trusted
  const landSay = () => t('Public land: PAD-US 4, U.S. Geological Survey. Outlines are good to some 40 feet at best and are no legal boundary. Open to visit does not mean open to hunt: ask the agency that runs it.', 'קרקע ציבורית: PAD-US 4, U.S. Geological Survey. הקווים מדויקים ל־12 מ׳ לכל היותר ואינם גבול משפטי. פתוח לביקור אינו אומר שמותר לצוד: יש לשאול את הרשות המנהלת.');
  const LANDZ = { land: 11, lots: 15 };
  // A square's own path, set where the square lies on the picture
  const cellPut = (bx, toPx) => { const o = toPx(bx[2], bx[1]), e = toPx(bx[2], bx[3]), S = 256 * 2 ** 14 * (bx[3] - bx[1]) / 360, a = (e[0] - o[0]) / S, d = (e[1] - o[1]) / S; return m => { const p = new Path2D(); p.addPath(m, new DOMMatrix([a, d, -d, a, o[0], o[1]])); return p; }; };
  // Draws public land and property lines
  function drawLand(g, toPx, fromPx, w, h, z) {
    const c = [fromPx(0, 0), fromPx(w, 0), fromPx(0, h), fromPx(w, h)], b = [Math.min(...c.map(q => q[0])), Math.min(...c.map(q => q[1])), Math.max(...c.map(q => q[0])), Math.max(...c.map(q => q[1]))];
    ST.landWait = 0; ST.landErr = 0; if (!inUsBounds((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)) return;
    const each = (kind, st, key, f) => { const q = landSquare(kind, st, key); if (!q) { ST.landWait++; return; } if (!q.u) { ST.landErr++; return; } const bx = PMLand.cellBox(kind, key); f(q, bx, cellPut(bx, toPx)); };
    g.save(); g.lineJoin = 'round';
    if (ST.ov.land && z >= LANDZ.land) for (const key of PMLand.cellsIn('land', b)) each('land', '', key, (q, bx, put) => {
      q.p ??= Object.keys(LANDK).flatMap(kd => [false, true].map(pr => ({ kd, pr, u: q.u.filter(u => u.k === kd && u.priv === pr) }))).filter(x => x.u.length).map(x => ({ ...x, ...PMLand.paths(x.u, bx) }));
      for (const x of q.p) { const [col, dash] = LANDK[x.kd]; if (!x.pr) { g.globalAlpha = .2; g.fillStyle = col; g.fill(put(x.fill), 'evenodd'); } g.globalAlpha = 1; const l = put(x.line); g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.stroke(l); g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = x.pr ? 1.4 : 2.2; g.stroke(l); }
    });
    if (ST.ov.lots && z >= LANDZ.lots) for (const s of PMLand.statesAt(b)) for (const key of PMLand.cellsIn('lots', b)) if (PMLand.touches(PMLand.cellBox('lots', key), s.box)) each('lots', s.id, key, (q, bx, put) => {
      q.p ??= PMLand.paths(q.u, bx); const l = put(q.p.line); g.setLineDash([]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.stroke(l); g.strokeStyle = '#5a3b12'; g.lineWidth = 1.2; g.stroke(l);
    });
    g.restore();
  }
  // The land one stands on, as a small label over the map
  function landState(spot, k) {
    const on = [k], cen = mapCenter(spot);
    if (!inUsBounds(cen.lat, cen.lon)) return `${t('Land maps are for the US only', 'מפות הקרקע הן לארה״ב בלבד')}`;
    if (k === 'lots' && !PMLand.statesAt([cen.lat - .001, cen.lon - .001, cen.lat + .001, cen.lon + .001]).length) return `${t('No property lines here', 'אין כאן קווי מגרשים')}`;
    const far = on.find(k => ST.zoom < LANDZ[k]); if (far) return `${far === 'lots' ? t('Zoom in for property lines', 'הגדל כדי לראות מגרשים') : t('Zoom in for public land', 'הגדל כדי לראות קרקע ציבורית')}`;
    return ST.landWait ? `${t('Land…', 'קרקע…')}` : ST.landErr ? `<b class="tv-late">${t('Part of the land map did not load', 'חלק ממפת הקרקע לא נטען')}</b>` : '';
  }
  // What the colors of the land mean
  function landLegend() {
    const cen = mapCenter(baseSpot()), st = PMLand.statesAt([cen.lat - .001, cen.lon - .001, cen.lat + .001, cen.lon + .001]);
    return `${ST.ov.land ? `<div class="tv-leg">${Object.values(LANDK).map(([c, d, n]) => `<span><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><rect width="30" height="12" fill="${c}" opacity=".35"/><path d="M0 6H30" stroke="${c}" stroke-width="3" stroke-dasharray="${d.join(' ')}"/></svg>${n()}</span>`).join('')}</div><p class="small dim">${landSay()}</p>` : ''}${ST.ov.lots ? `<p class="small dim">${st.length ? `${t('Property lines', 'קווי מגרשים')}: ${st.map(s => esc(s.src)).join('; ')}. ${st.some(s => s.part) ? t('Some counties there do not publish theirs.', 'חלק מהמחוזות שם אינם מפרסמים.') + ' ' : ''}` : ''}${t('Tax maps, not a survey. Owners’ names are not shown.', 'מפות מס, לא מדידה. שמות הבעלים אינם מוצגים.')} ${t('Covered', 'מדינות')}: ${PMLand.STATES.map(s => he() ? s.he : s.name).join(', ')}.</p>` : ''}`;
  }

  /** For the report of a fault: what this page did, with no place in it. */
  function report() {
    const f = ST.fix, r = PL.r, l = [...LD.values()], on = Object.keys(ST.ov).filter(k => ST.ov[k]);
    return [`${host().tab || '?'}/${host().view || '?'}`, `map ${ST.layer || 'automatic'} zoom ${ST.zoom} shows ${on.join(' ') || 'nothing more'}`, f ? `GPS ±${Math.round(f.acc || 0)} m, ${Math.round((Date.now() - f.t) / 1000)} s ago` : 'no GPS',
      ST.ori ? `compass error ${ST.ori.err ?? 'unknown'}, accuracy ${ST.ori.acc ?? ST.ori.magAccuracy ?? '?'}` : 'compass off', `${ST.waypoints.length} marks, ${ST.rec?.pts?.length || 0} track points`,
      PL.pts.length ? `route ${PL.pts.length} points, ${PL.pts.filter(legMade).length} pieces on trails${r ? `, ${Math.round(r.m)} m, ${Math.round(r.gap)} m with no heights` : PL.busy ? ', working' : ''}, danger ${PL.zones ? PL.zones.length : 'not read'}, trails ${PL.met ? 'read' : PL.oErr || 'not asked'}, land ${PL.land ? `${Math.round(PL.land.known)} m read` : 'not asked'}` : 'no route',
      `land squares ${l.filter(c => c.u).length} read, ${l.filter(c => c.err).length} failed`, WXM.rad ? 'radar read' : WXM.radErr ? 'radar failed' : 'radar not asked', AR.err ? `area: ${AR.err}` : '', ...[...TALLY].map(([w, q]) => `pictures ${w} ${q[0]} came${q[1] ? `, ${q[1]} did not` : ''}`)].filter(Boolean).join(' · ');
  }

  // ---------- HELP: places one needs in an emergency, and what is in force ----------
  const HELPK = { point: ['№', () => t('Rescue sign: give this number', 'שלט חילוץ: מסור מספר זה'), '#17743a'], hosp: ['H', () => t('Hospital', 'בית חולים'), '#b3261e'], amb: ['A', () => t('Ambulance station', 'תחנת אמבולנסים'), '#b3261e'], aed: ['AED', () => t('Defibrillator', 'דפיברילטור'), '#17743a'], fire: ['F', () => t('Fire station', 'תחנת כיבוי'), '#a83800'], police: ['P', () => t('Police', 'משטרה'), '#1f3f8f'], resc: ['R', () => t('Mountain rescue', 'חילוץ'), '#b3261e'], bomb: ['S', () => t('Bomb shelter', 'מקלט'), '#55534c'], phone: ['☎', () => t('Emergency phone', 'טלפון חירום'), '#17743a'], heli: ['✚', () => t('Helicopter pad', 'מנחת מסוקים'), '#55534c'] };
  const HP = { l: null, b: null, at: 0, err: 0, busy: false, near: null };
  // Asks for hospitals, AEDs and the like within five kilometers. After no answer, a minute passes before it asks again.
  function helpSoon(c) {
    if (ST.quiet || !host().help || HP.busy || HP.err && Date.now() - HP.err < 60000) return; const tight = PMRoute.box([c], 0); if (HP.l && HP.b && PMRoute.holds(HP.b, PMRoute.box([c], 1500))) return;
    const b = PMRoute.box([c], 5000); HP.busy = true;
    host().help(b, tight).then(r => { HP.l = r.l; HP.at = r.at; HP.b = b; HP.err = 0; }, () => { HP.err = Date.now(); }).then(() => { HP.busy = false; scheduleDraw(); if (host().view === 'map' && ST.mapDrawer === 'help') render(); });
  }
  // The sheet Help nearby: whom to call, where you are in words that can be read out, and what is near
  function helpHtml(spot) {
    const c = mapCenter(spot); helpSoon(c); const best = [];
    for (const k of Object.keys(HELPK)) best.push(...(HP.l || []).filter(p => p.k === k && !p.priv && p.er !== 'no').map(p => ({ ...p, m: PMTravel.meters(spot, p) })).sort((a, b) => a.m - b.m).slice(0, k === 'hosp' ? 2 : 1));
    HP.near = best;
    return `${GUIDE.callHtml(spot)}
      <h4>${t('Tell them where you are', 'אמור להם היכן אתה')}</h4><p>${spot.saved ? `<b class="tv-late">${t('Not a live GPS position:', 'לא מיקום GPS חי:')} ${sourceSay(spot)}.</b>` : Number.isFinite(spot.acc) ? `${t('Measured to within', 'נמדד בדיוק של')} <bdi>${fmtDist(spot.acc)}</bdi>` : ''}</p>${GUIDE.whereHtml(spot)}<h4>${t('Nearest help', 'העזרה הקרובה')}</h4>
      ${best.length ? best.map((p, i) => `<div class="tv-help"><span><b>${HELPK[p.k][1]()}</b><small><bdi>${esc(p.name)}</bdi>${p.note && p.k === 'aed' ? ` (${esc(p.note)})` : ''}</small><small><bdi>${fmtDist(p.m)}</bdi> <bdi>${cardinal(PMTravel.bearingTo(spot, p))}</bdi>${p.k === 'hosp' && !p.er ? ` · ${t('the map does not say whether it has an emergency room', 'לא רשום במפה אם יש בו חדר מיון')}` : ''}</small></span><button type="button" data-tv-help-go="${i}">${t('Go', 'נווט')}</button></div>`).join('') : `<p>${HP.busy ? t('Looking round here…', 'מחפש בסביבה…') : HP.err || !HP.l ? `<b class="tv-late">${t('OpenStreetMap did not answer.', 'OpenStreetMap לא ענה.')}</b>` : t('None on the map within 3 miles.', 'אין במפה ברדיוס של 5 ק״מ.')}</p>`}
      ${HP.err ? `<div class="tv-acts"><button type="button" id="tv-help-again">${t('Try again', 'נסה שוב')}</button></div>` : ''}
      <p class="small dim">${t('Straight-line distances. © OpenStreetMap contributors', 'מרחקים בקו ישר. © תורמי OpenStreetMap')}${HP.at ? `, ${esc(new Date(HP.at).toLocaleDateString(loc()))}` : ''}. ${t('Places may be missing, closed or moved. In an emergency call first.', 'ייתכן שמקומות חסרים, סגורים או עברו. בשעת חירום יש להתקשר תחילה.')}</p>`;
  }
  // ---------- FIND A PLACE, AND THE TOOLS OF THE FIELD ----------
  const FN = { q: '', l: null, busy: false, err: '', n: 0, brg: '', far: '' };
  // Looks for a place: a grid or coordinates first, then your own marks, then the name
  async function findGo(q) {
    q = q.trim(); FN.q = q; if (!q) { FN.l = null; render(); return; } const me = ++FN.n, spot = baseSpot(), g = typeof PMGround !== 'undefined' && PMGround.grid(q), ll = g ? [g.lat, g.lon] : host().coords?.(q); FN.err = '';
    if (ll && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180) { FN.l = [{ name: q, sub: t('the point you wrote', 'הנקודה שכתבת'), lat: ll[0], lon: ll[1] }]; findShow(FN.l[0]); return; }
    const low = q.toLowerCase(), own = [...ST.waypoints.map(w => ({ name: w.name, sub: t('your mark', 'סימון שלך'), lat: w.lat, lon: w.lon })), ...(host().places || []).map(w => ({ name: w.name, sub: t('a saved place', 'מקום שמור'), lat: w.lat, lon: w.lon }))].filter(w => w.name.toLowerCase().includes(low));
    FN.l = own; FN.busy = true; render(); let l = []; if (navigator.onLine === false) FN.err = t('No signal: only your own marks were searched.', 'אין קליטה: נבדקו רק הסימונים שלך.'); else try { l = await host().find(q, mapCenter(spot)); } catch (e) { FN.err = t('The search did not answer.', 'החיפוש לא ענה.'); } if (me !== FN.n) return;
    FN.busy = false; FN.l = [...own, ...l.map(x => ({ name: x.own || x.name || x.label, sub: x.label, lat: x.lat, lon: x.lon }))]; if (host().view === 'map' && ST.mapDrawer === 'find') render();
  }
  // How a place may be written, shown with the place where one is, to some hundred meters
  const exampleOf = how => { const p = baseSpot(); return how === 'grid' ? POS.written(p, 'grid', 500) : `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`; };
  // Goes to a place that was found, and opens it
  function findShow(p) { ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; if (ST.zoom < 14) ST.zoom = 14; ST.pick = { lat: p.lat, lon: p.lon, name: p.name }; render(); }
  // A route from here to a point
  function wayTo(p, mode) { const spot = baseSpot(); PL.pts = [{ lat: spot.lat, lon: spot.lon }, { lat: p.lat, lon: p.lon }]; PL.mode = mode; PL.go = null; PL.on = true; ST.pick = null; ST.mapDrawer = ''; planChanged(true); render(); }
  // The sheet Find a place
  function findHtml(spot) {
    return `<div class="tv-flds"><label class="tv-fld" style="grid-column:1/-1"><span>${t('Name, address, coordinates or grid', 'שם, כתובת, קואורדינטות או רשת')}</span><input id="tv-find-q" type="search" enterkeyhint="search" autocomplete="off" value="${esc(FN.q)}" placeholder="${esc(`${t('Place name', 'שם מקום')} · ${exampleOf('dec')} · ${exampleOf('grid')}`)}"></label><button type="button" class="pri" id="tv-find-go">${t('Find', 'חיפוש')}</button></div>
      ${FN.busy ? `<p role="status">${t('Looking…', 'מחפש…')}</p>` : ''}${FN.err ? `<p role="status"><b class="tv-late">${FN.err}</b></p>` : ''}
      ${FN.l ? FN.l.length ? FN.l.slice(0, 12).map((p, i) => `<div class="tv-place"><span><b><bdi>${esc(p.name)}</bdi></b><small><bdi>${esc(p.sub || '')}</bdi><br><bdi>${fmtDist(PMTravel.meters(spot, p))} ${cardinal(PMTravel.bearingTo(spot, p))}</bdi></small></span><button type="button" data-tv-find="${i}">${t('Show', 'הצג')}</button></div>`).join('') : FN.busy ? '' : `<p>${t('Nothing was found. Try fewer words, or add the town.', 'לא נמצא דבר. נסה פחות מילים, או הוסף את שם העיר.')}</p>` : ''}
      <div class="tv-acts"><button type="button" data-tv-drawer="objects">${t('Find things by their kind', 'חיפוש דברים לפי סוג')}</button><button type="button" data-tv-drawer="lists">${t('My lists', 'הרשימות שלי')}</button></div>
      <h4>${t('A point by its bearing and distance', 'נקודה לפי אזימוט ומרחק')}</h4><p class="small dim">${t('From where you are; true north.', 'מן המקום שבו אתה נמצא; צפון אמיתי.')}</p><div class="tv-flds"><label class="tv-fld"><span>${t('Bearing, degrees', 'אזימוט, מעלות')}</span><input id="tv-pol-b" inputmode="decimal" dir="ltr" value="${esc(FN.brg)}"></label><label class="tv-fld"><span>${useUS() ? t('Distance, yards', 'מרחק, יארד') : t('Distance, meters', 'מרחק, מטרים')}</span><input id="tv-pol-m" inputmode="decimal" dir="ltr" value="${esc(FN.far)}"></label><button type="button" id="tv-pol-go">${t('Show', 'הצג')}</button></div>
      <p class="small dim">${t('Places: OpenStreetMap contributors and GeoNames, through Nominatim and Open-Meteo. Only the words you type and the part of the map you look at, rounded, are sent.', 'מקומות: תורמי OpenStreetMap ו־GeoNames, דרך Nominatim ו־Open-Meteo. נשלחות רק המילים שהקלדת ואזור המפה שבו אתה צופה, מעוגל.')}</p>`;
  }
  // ---- measuring: points held one after the other ----
  const ME = { l: null };
  // An area in the user's units
  const fmtArea = m2 => useUS() ? m2 < 40469 ? `${Math.round(m2 / .09290304).toLocaleString('en-US')} ${t('sq ft', 'רגל רבוע')} · ${(m2 / 4046.8564).toFixed(2)} ${t('acres', 'אקר')}` : `${(m2 / 4046.8564).toLocaleString('en-US', { maximumFractionDigits: 1 })} ${t('acres', 'אקר')}` : m2 < 1e6 ? `${Math.round(m2).toLocaleString('en-US')} ${t('m²', 'מ״ר')} · ${(m2 / 1000).toFixed(1)} ${t('dunam', 'דונם')}` : `${(m2 / 1e6).toFixed(2)} ${t('km²', 'קמ״ר')}`;
  // Measuring from a tapped point: length, area, take back, end
  function measureHtml(p) { const l = ME.l; if (!l) return `<button type="button" id="tv-me-add">${t('Measure from here', 'מדידה מכאן')}</button>`; const on = l.some(q => PMTravel.meters(q, p) < .5), a = on ? l : [...l, p]; return `<p class="tv-planline"><b><bdi>${fmtDist(PMGround.length(a))}</bdi></b> ${t(`over ${a.length} points`, `על פני ${a.length} נקודות`)}${a.length > 2 ? `, ${t('area', 'שטח')} <b><bdi>${fmtArea(PMGround.area(a))}</bdi></b>` : ''}</p><div class="tv-acts">${on ? '' : `<button type="button" class="pri" id="tv-me-add">${t('Add this point', 'הוסף נקודה זו')}</button>`}<button type="button" id="tv-me-un">${t('Take back', 'בטל אחרונה')}</button><button type="button" id="tv-me-off">${t('End', 'סיום')}</button></div>${on ? `<p class="small dim">${t('Hold a finger on the next point.', 'החזק אצבע על הנקודה הבאה.')}</p>` : ''}`; }
  // Draws what is being measured
  function drawMeasure(g, toPx, w, h) { const l = ME.l; if (!l?.length) return; const q = l.map(p => toPx(p.lat, p.lon)); g.save(); g.setLineDash([]); if (q.length > 2) { g.fillStyle = 'rgba(142,197,255,.18)'; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); } for (const [c, lw] of [['#0e0e0d', 5], ['#8ec5ff', 2.5]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } for (const [x, y] of q) { g.fillStyle = '#8ec5ff'; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.stroke(); } for (let i = 1; i < l.length; i++) { const [x, y] = [(q[i][0] + q[i - 1][0]) / 2, (q[i][1] + q[i - 1][1]) / 2]; if (Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]) > 50) drawPill(g, fmtDist(PMTravel.meters(l[i - 1], l[i])), x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8ec5ff', fg: '#cfe6ff', boxH: 18 }); } g.restore(); }
  // ---- steepness, from the heights of the ground ----
  const SP = { c: null, key: '', want: '', busy: false, err: 0, far: false };
  // Colors the slopes by how steep they are
  function drawSteep(g, toPx, fromPx, w, h, z) {
    SP.far = z < 12.5; if (SP.far || !host().heights) return; const c = [[0, 0], [w, 0], [0, h], [w, h]].map(p => fromPx(...p)), la0 = Math.min(...c.map(q => q[0])), la1 = Math.max(...c.map(q => q[0])), lo0 = Math.min(...c.map(q => q[1])), lo1 = Math.max(...c.map(q => q[1])), K = SP.c;
    if (K) { g.save(); g.globalAlpha = .5; for (const q of K.l) { const p = [[q[0], q[1]], [q[0] + K.dy, q[1]], [q[0] + K.dy, q[1] + K.dx], [q[0], q[1] + K.dx]].map(v => toPx(...v)); if (p.every(v => v[0] < 0) || p.every(v => v[0] > w) || p.every(v => v[1] < 0) || p.every(v => v[1] > h)) continue; g.fillStyle = q[2]; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); } g.restore(); }
    if (K && K.b[0] <= la0 && K.b[1] <= lo0 && K.b[2] >= la1 && K.b[3] >= lo1 && (la1 - la0) / (K.b[2] - K.b[0]) > .35 || SP.busy || Date.now() - SP.err < 15000) return;
    const mx = (la1 - la0) * .2, my = (lo1 - lo0) * .2, b = [la0 - mx, lo0 - my, la1 + mx, lo1 + my], mid = (b[0] + b[2]) / 2, H = (b[2] - b[0]) * 111195, d = Math.max(20, H / 90), dy = d / 111195, dx = dy / Math.cos(mid * Math.PI / 180), P = []; for (let la = b[0]; la < b[2]; la += dy) for (let lo = b[1]; lo < b[3]; lo += dx) P.push([la, lo]); if (P.length > 16000) return;
    SP.busy = true; const few = P.filter((_, i) => i % 7 === 0).map(p => ({ lat: p[0], lon: p[1] })); host().heights(few, d).then(f => { const l = []; for (const [la, lo] of P) { const k = PMGround.colorOf(PMGround.steep(f, la + dy / 2, lo + dx / 2, d / 2)); if (k) l.push([la, lo, k]); } SP.c = { l, b, dy, dx, d }; }, () => { SP.err = Date.now(); }).then(() => { SP.busy = false; scheduleDraw(); });
  }
  // What the colors of the slopes mean
  const steepHtml = () => !ST.ov.steep ? '' : `<div class="tv-leg">${PMGround.CLASS.map(([a, c], i) => `<span><svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M0 0H16V12H0Z" fill="${c}"/></svg><bdi>${a}°${PMGround.CLASS[i + 1] ? `–${PMGround.CLASS[i + 1][0]}°` : '+'}</bdi></span>`).join('')}</div><p class="small dim">${SP.far ? `<b class="tv-late">${t('Come closer to see it.', 'יש להתקרב כדי לראות.')}</b> ` : SP.err && Date.now() - SP.err < 60000 ? `<b class="tv-late">${t('The heights did not come.', 'הגבהים לא הגיעו.')}</b> ` : ''}${t(`Under 27° there is no color. Each patch is the mean over some ${SP.c ? Math.round(SP.c.d) : 20} m, so a short cliff is missed. Slab avalanches begin mostly between 30° and 45°; color says nothing of the snow of today.`, `מתחת ל־27° אין צבע. כל משבצת היא ממוצע על פני כ־${SP.c ? Math.round(SP.c.d) : 20} מ׳, ולכן מצוק קצר אינו נראה. מפולות שלג מתחילות לרוב בין 30° ל־45°; הצבע אינו אומר דבר על השלג של היום.`)}</p>`;
  // ---- what stands on the ground ----
  const SK = { water: ['Wa', () => t('Water', 'מים'), '#1f6fd1'], shelter: ['Sh', () => t('Shelter or hut', 'מחסה או בקתה'), '#7a4b1f'], camp: ['C', () => t('Campsite', 'חניון לילה'), '#17743a'], stand: ['HS', () => t('Hunting stand or hide', 'עמדת ציד או מסתור'), '#8a3b12'], head: ['TH', () => t('Trailhead', 'ראש שביל'), '#17743a'], park: ['P', () => t('Parking', 'חניה'), '#1f4f9c'], peak: ['▲', () => t('Peak or saddle', 'פסגה או אוכף'), '#4a4a46'], view: ['V', () => t('Viewpoint', 'מצפור'), '#6a3fa0'], cave: ['CV', () => t('Cave', 'מערה'), '#4a4a46'], ford: ['FD', () => t('Ford', 'מעבר מים'), '#1f6fd1'], gate: ['G', () => t('Gate', 'שער'), '#8a6a12'], boat: ['B', () => t('Boat launch', 'הורדת סירות'), '#1f6fd1'], toilet: ['WC', () => t('Toilets', 'שירותים'), '#4a4a46'], tower: ['T', () => t('Lookout tower', 'מגדל תצפית'), '#6a3fa0'], ruin: ['R', () => t('Ruins', 'חורבה'), '#4a4a46'], mine: ['M', () => t('Old mine: keep out', 'מכרה ישן: אין להיכנס'), '#b3261e'] };
  const GS = { l: null, b: null, at: 0, busy: false, err: 0 };
  // Asks for springs, shelters and the like within six kilometers
  function spotsSoon(c) { if (ST.quiet || !host().spots || GS.busy || GS.err && Date.now() - GS.err < 60000 || GS.l && PMRoute.holds(GS.b, PMRoute.box([c], 1500))) return; const b = PMRoute.box([c], 6000); GS.busy = true; host().spots(b, PMRoute.box([c], 0)).then(q => { GS.l = q.l; GS.at = q.at; GS.b = b; GS.err = 0; }, () => { GS.err = Date.now(); }).then(() => { GS.busy = false; scheduleDraw(); if (host().view === 'map' && ST.mapDrawer === 'layers') render(); }); }
  // Draws them, without letting their names lie on one another
  function drawSpots(g, toPx, w, h) { if (ST.zoom < 11) return; spotsSoon(mapCenter(baseSpot())); if (!GS.l) return; g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const p of [...GS.l].sort((a, b) => rankOf(a.k) - rankOf(b.k))) { if (!worth(p.k)) continue; const [x, y] = toPx(p.lat, p.lon); if (x < 0 || y < 0 || x > w || y > h) continue; if (!room(x, y, 12)) continue; const [s_, , col] = SK[p.k]; g.globalAlpha = p.no ? .5 : 1; g.fillStyle = col; g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, s_.length > 1 ? 12 : 10, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#ffffff'; g.font = `700 ${s_.length > 1 ? 10 : 12}px Inter, sans-serif`; g.fillText(s_, x, y + .5); if (ST.zoom >= 15 && (p.name || p.ele) && room(x, y + 34, 9)) drawPill(g, `${p.name.slice(0, 22)}${p.ele ? ` ${fmtAlt(p.ele)}` : ''}`.trim(), x, y + 20, w, h, { bg: 'rgba(14,14,13,.8)', border: 'rgba(255,255,255,.25)', boxH: 16 }); } g.restore(); }
  // What these signs mean, and where the nearest water is
  function spotsHtml() { if (!ST.ov.spots) return ''; const c = baseSpot(), n = GS.l && GS.l.filter(p => p.k === 'water').map(p => ({ p, m: PMTravel.meters(c, p) })).sort((a, b) => a.m - b.m)[0], kinds = GS.l ? [...new Set(GS.l.map(p => p.k))] : []; return `<div class="tv-leg">${kinds.map(k => `<span><b style="background:${SK[k][2]};color:#fff;border-radius:9px;padding:1px 6px">${SK[k][0]}</b> ${SK[k][1]()}</span>`).join('')}</div>${ST.zoom < 11 ? `<p><b class="tv-late">${t('Come closer to see them.', 'יש להתקרב כדי לראות.')}</b></p>` : GS.busy ? `<p>${t('Asking the map…', 'שואל את המפה…')}</p>` : GS.err ? `<p><b class="tv-late">${t('OpenStreetMap did not answer.', 'OpenStreetMap לא ענה.')}</b></p>` : GS.l && !GS.l.length ? `<p>${t('The map knows none here.', 'המפה אינה מכירה כאלה כאן.')}</p>` : ''}${n ? `<p>${t('Nearest water on the map', 'המים הקרובים במפה')}: <bdi>${fmtDist(n.m)} ${cardinal(PMTravel.bearingTo(c, n.p))}</bdi>${n.p.bad ? `. <b class="tv-late">${t('Marked as not for drinking', 'מסומן כלא ראוי לשתייה')}</b>` : n.p.raw ? `. ${t('Not said to be safe: treat it before you drink', 'לא נאמר שהוא ראוי לשתייה: יש לטהר לפני ששותים')}` : ''}.</p>` : ''}<p class="small dim">${t('From OpenStreetMap contributors. A spring can be dry, a gate locked and a hunting stand someone’s own. Whether you may hunt or camp here is not told.', 'מתורמי OpenStreetMap. מעיין עלול להיות יבש, שער נעול, ועמדת ציד עשויה להיות של אדם פרטי. אין כאן מידע אם מותר לצוד או לישון במקום.')}</p>`; }
  // what one marks: its sign on the map, and in the GPX file that others open
  const MK = { trail: ['', () => t('Place', 'מקום')], camp: ['C', () => t('Camp', 'מחנה')], car: ['P', () => t('Vehicle', 'רכב')], water: ['Wa', () => t('Water', 'מים')], stand: ['HS', () => t('Stand or blind', 'עמדה או מסתור')], sign: ['TR', () => t('Tracks or sign', 'עקבות או סימנים')], animal: ['AN', () => t('Animal seen', 'בעל חיים נראה')], shot: ['X', () => t('Shot taken', 'מקום הירי')], blood: ['BL', () => t('Blood trail', 'שביל דם')], meet: ['RV', () => t('Meeting point', 'נקודת מפגש')], look: ['OP', () => t('Lookout', 'תצפית')], land: ['LZ', () => t('Landing zone', 'מנחת')], danger: ['!', () => t('Danger', 'סכנה')] };

  // ---- room on the map: a sign is drawn only where nothing is yet. What is drawn first is what matters most. ----
  const ROOM = [];
  // Takes the room of a sign as wide as two times r, or says that it is taken
  function room(x, y, r) { if (ROOM.some(q => Math.hypot(q[0] - x, q[1] - y) < q[2] + r + 5)) return false; ROOM.push([x, y, r]); return true; }
  // How close one must be for a sign to be worth its room. A gate or a parking lot tells nothing over a whole city.
  const NEAR_ENOUGH = { gate: 16, point: 13, park: 15, toilet: 15, water: 13, shelter: 13, boat: 13, ruin: 14, ford: 14, aed: 15, phone: 15, bomb: 14, police: 13, amb: 13, fire: 13 };
  // Is this kind of sign shown at the present scale?
  const worth = k => ST.zoom >= (NEAR_ENOUGH[k] ?? 11);
  // The order in which the signs of places take their room
  const RANK = ['mine', 'water', 'shelter', 'camp', 'head', 'peak'], rankOf = k => { const i = RANK.indexOf(k); return i < 0 ? RANK.length : i; };

  // Draws hospitals, AEDs and the like
  function drawHelp(g, toPx, w, h) {
    helpSoon(mapCenter(baseSpot())); if (!HP.l) return; g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of HP.l) { const [x, y] = toPx(p.lat, p.lon); if (x < 0 || y < 0 || x > w || y > h) continue; if (!worth(p.k)) continue; const [s, , col] = HELPK[p.k], W = s.length > 1 ? 30 : 21; if (!room(x, y, W / 2)) continue; g.globalAlpha = p.priv ? .5 : 1; g.fillStyle = col; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.rect(x - W / 2, y - 10.5, W, 21); g.fill(); g.stroke(); g.fillStyle = '#ffffff'; g.font = `700 ${s.length > 1 ? 11 : 13}px Inter, sans-serif`; g.fillText(s, x, y + .5); }
    g.restore();
  }
  // ---------- WHAT FLIES HERE: by the aircraft's own radio; helicopters first, and one that circles is told of ----------
  const AIR = { P: null, at: 0, err: 0, busy: false, tr: new Map(), c: null };
  // Asks for the airplanes near, at most every twelve seconds, and keeps the last two minutes of each one's way
  function airSoon(c) {
    if (ST.quiet || !host().planes || AIR.busy || document.hidden) return; const moved = AIR.c && PMRoute.dist(AIR.c, c) > 20000; if (Date.now() - AIR.at < 12000 && !moved || Date.now() - AIR.at < 3000) return;
    AIR.busy = true; AIR.at = Date.now(); AIR.c = { lat: c.lat, lon: c.lon };
    host().planes(c.lat, c.lon).then(P => {
      AIR.P = P; AIR.err = 0; DEEP.skyList(P.l, P.at);
      for (const x of P.l) if (Number.isFinite(x.lat) && Number.isFinite(x.track) && x.alt_baro !== 'ground' && x.seen_pos < 60) { const l = AIR.tr.get(x.hex) || [], q = P.at - x.seen_pos * 1000; if (!l.length || q - l[l.length - 1].t > 3000) l.push({ t: q, lat: x.lat, lon: x.lon, dir: x.track }); AIR.tr.set(x.hex, l.filter(z => P.at - z.t < 900000)); }
      for (const [k, l] of AIR.tr) if (!l.length || P.at - l[l.length - 1].t > 120000) AIR.tr.delete(k);
    }, () => { AIR.err = Date.now(); }).then(() => { AIR.busy = false; scheduleDraw(); if (host().view === 'map') { updateMapDom(true); if (ST.mapDrawer === 'air') render(); } setTimeout(() => { if (ST.ov.air && host().view === 'map') scheduleDraw(); }, 12100); });
  }
  /** Those in the air now; after two minutes with no answer, none. */
  function airNow(spot) { if (!AIR.P || Date.now() - AIR.P.at > 120000 || !host().planesNow) return []; return host().planesNow(AIR.P, { lat: spot.lat, lon: spot.lon }).map(q => ({ ...q, ring: q.heli ? PMField.circles(AIR.tr.get(q.hex) || []) : null })); }
  // An airplane's name, by its flight, its tail or its number, and its height
  const airName = q => q.call || q.reg || String(q.hex).toUpperCase(), airHigh = q => q.ft != null ? `${(Math.round(q.ft / 100) * 100).toLocaleString('en-US')} ${t('ft', 'רגל')}` : '';
  // What an aircraft's sign or owner says that it is for
  const AROLE = { med: () => t('ambulance', 'אמבולנס'), resc: () => t('rescue', 'חילוץ'), police: () => t('police', 'משטרה'), fire: () => t('fire', 'כיבוי') };
  // The nearest low aircraft, as a small label over the map
  function airState(spot) {
    if (AIR.err && (!AIR.P || Date.now() - AIR.P.at > 60000)) return `<b class="tv-late">${t('No answer', 'אין מענה')}</b>`; if (!AIR.P) return t('Listening…', 'מאזין…');
    const l = airNow(spot), h = l.filter(q => q.heli).length; return t(`${l.length} in the air, ${h} ${h === 1 ? 'helicopter' : 'helicopters'}`, `${l.length} באוויר, מהם ${h} מסוקים`);
  }
  // The sheet of aircraft
  function airHtml(spot) {
    const l = airNow(spot), top = [...l.filter(q => q.hex === ST.airHex), ...l.filter(q => q.hex !== ST.airHex && (q.sos || q.ring || q.role)), ...l.filter(q => q.hex !== ST.airHex && !q.sos && !q.ring && !q.role && q.heli), ...l.filter(q => q.hex !== ST.airHex && !q.sos && !q.ring && !q.role && !q.heli)].slice(0, 12);
    return `${AIR.err && !l.length ? `<p><b class="tv-late">${t('No answer. It is asked again by itself.', 'אין מענה. השאלה נשלחת שוב מעצמה.')}</b></p>` : !AIR.P ? `<p>${t('Listening…', 'מאזין…')}</p>` : !l.length ? `<p>${t('None heard here now.', 'לא נשמעו כאן עכשיו.')}</p>` : ''}${top.map(q => `<div class="tv-help"><span><b><bdi dir="ltr">${esc(airName(q))}</bdi>${q.heli ? `, ${t('helicopter', 'מסוק')}` : ''}${q.role ? `, ${AROLE[q.role]()}` : ''}</b>${q.kind || q.mil ? `<small><bdi>${esc(q.kind)}</bdi>${q.mil ? ` · ${t('listed as military', 'רשום כצבאי')}` : ''}</small>` : ''}<small><bdi>${fmtDist(q.km * 1000)}</bdi> <bdi>${cardinal(q.az)}</bdi>${airHigh(q) ? ` · <bdi>${airHigh(q)}</bdi>` : ''}</small>${q.sos ? `<small><b class="tv-late">${t('It sends the distress signal', 'משדר אות מצוקה')}</b></small>` : ''}${q.ring ? `<small><b class="tv-late">${t(`Circling one place for ${Math.max(1, Math.round((Date.now() - q.ring.since) / 60000))} min`, `חג סביב מקום אחד ${Math.max(1, Math.round((Date.now() - q.ring.since) / 60000))} דק׳`)}</b></small>` : ''}</span><button type="button" data-tv-air-go="${esc(q.hex)}">${t('Show', 'הצג')}</button></div>`).join('')}
      <p class="small dim">${t('From the aircraft’s own radio, heard by volunteers’ antennas', 'מן הרדיו של כלי הטיס עצמו, שנקלט באנטנות של מתנדבים')}${AIR.P ? ` (<bdi>${esc(AIR.P.by)}</bdi>)` : ''}. ${t('Low flight behind hills is often not heard, and some police and military aircraft do not send. Who flies it and why is not known. A helicopter that circles may be police, news, a rescue or a survey.', 'טיסה נמוכה מאחורי הרים לרוב אינה נקלטת, וחלק מכלי הטיס של המשטרה והצבא אינם משדרים. לא ידוע מי מטיס ולמה. מסוק שחג במקום יכול להיות של משטרה, חדשות, חילוץ או מדידה.')}</p>`;
  }
  // Draws the aircraft where they are by now, with the way they came
  function drawAir(g, toPx, w, h, rot) {
    const spot = baseSpot(); airSoon(mapCenter(spot)); g.save(); AIR.px = [];
    for (const q of airNow(spot)) {
      if (q.ring) { const [x, y] = toPx(q.ring.lat, q.ring.lon), e = toPx(q.ring.lat + q.ring.r / 111195, q.ring.lon), r = Math.max(14, Math.hypot(e[0] - x, e[1] - y)); for (const [c, lw] of [['#ffffff', 5], ['#b3261e', 2.4]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(c === '#ffffff' ? [] : [6, 5]); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); } g.setLineDash([]); }
      const [x, y] = toPx(q.lat, q.lon); if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue; AIR.px.push([x, y, q.hex]); const col = q.sos ? '#d0271d' : q.role ? '#1f5fbf' : q.heli ? '#c75a00' : q.mil ? '#4a5a2a' : '#55534c';
      g.save(); g.translate(x, y); g.rotate(((q.dir || 0) + rot) * Math.PI / 180); g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; g.fillStyle = col; g.lineWidth = 3.5; g.beginPath();
      if (q.heli) { g.moveTo(0, -9); g.lineTo(5, 0); g.lineTo(1.6, 5); g.lineTo(1.6, 14); g.lineTo(-1.6, 14); g.lineTo(-1.6, 5); g.lineTo(-5, 0); g.closePath(); g.stroke(); g.fill(); for (const [c, lw] of [['#ffffff', 5], [col, 2.4]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(-10, -11); g.lineTo(10, 7); g.moveTo(10, -11); g.lineTo(-10, 7); g.stroke(); } }
      else { g.moveTo(0, -11); g.lineTo(2.4, -3); g.lineTo(11, 3); g.lineTo(11, 5.5); g.lineTo(2.2, 3); g.lineTo(1.6, 8); g.lineTo(4.5, 11); g.lineTo(-4.5, 11); g.lineTo(-1.6, 8); g.lineTo(-2.2, 3); g.lineTo(-11, 5.5); g.lineTo(-11, 3); g.lineTo(-2.4, -3); g.closePath(); g.stroke(); g.fill(); }
      g.restore(); if (q.heli || q.sos || q.mil || q.role || q.hex === ST.airHex || ST.zoom >= 13) drawPill(g, `${q.role ? `${AROLE[q.role]()} ` : ''}\u2068${airName(q)}\u2069${airHigh(q) ? ` \u2068${airHigh(q)}\u2069` : ''}`, x, y + 24, w, h, { bg: 'rgba(14,14,13,.9)', border: q.sos || q.ring ? '#ff8a7a' : q.heli ? '#ffb15e' : '#8a8780', fg: q.sos || q.ring ? '#ff8a7a' : '#f0efea', boxH: 18 });
    }
    g.restore();
  }

  // ---------- WHAT THE GROUND HIDES, and ONE'S PLACE WITH NO GPS ----------
  const SEE = { key: '', r: null, busy: false, err: false };
  // Can one see this point from here? Takes the heights between and looks along them. Not beyond forty kilometers.
  async function seeWork(a, p) {
    const key = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`, m = PMRoute.dist(a, p); Object.assign(SEE, { key, r: null, err: false, busy: true, a, p, far: m > 40000 }); render(); if (SEE.far) { SEE.busy = false; render(); return; }
    const step = Math.max(20, m / 600); try { const h = await host().heights(PMRoute.sample([a, p], step), step); if (SEE.key === key) { SEE.r = PMField.sight(a, p, h, { step }); SEE.err = !SEE.r; } } catch (e) { if (SEE.key === key) SEE.err = true; }
    if (SEE.key === key) { SEE.busy = false; if (host().view === 'map') render(); }
  }
  // The answer in words
  function seeHtml(p) {
    if (SEE.key !== `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`) return ''; const r = SEE.r;
    return `<p class="tv-planline">${SEE.busy ? t('Reading the ground…', 'קורא את פני השטח…') : SEE.far ? t('Over 25 miles: too far to tell.', 'מעל 40 ק״מ: רחוק מכדי לקבוע.') : !r ? `<b class="tv-late">${t('The heights did not come.', 'הגבהים לא הגיעו.')}</b>` : `${r.close ? `<b class="tv-late">${t('Too close to tell: the heights may be 10 m off.', 'קרוב מכדי לקבוע: הגבהים עשויים לסטות ב־10 מ׳.')}</b> ` : ''}${r.seen ? `<b>${t('The ground does not hide it', 'הקרקע אינה מסתירה אותה')}</b>, ${t('the line of sight passes', 'קו הראייה עובר')} <bdi>${fmtAlt(r.clear)}</bdi> ${t('over the ground at', 'מעל הקרקע, אחרי')} <bdi>${fmtDist(r.at?.m)}</bdi>` : `<b class="tv-late">${t('The ground hides it', 'הקרקע מסתירה אותה')}</b> ${t('at', 'אחרי')} <bdi>${fmtDist(r.at.m)}</bdi>. ${t('Something there would have to stand', 'כדי להיראות, על דבר שם להתנשא')} <bdi>${fmtAlt(r.need)}</bdi> ${t('high to be seen', 'מעל הקרקע')}`}.${r.gap > 0 ? ` <b class="tv-late">${t('Some heights are missing.', 'חלק מהגבהים חסרים.')}</b>` : ''} ${t('Bare ground only: trees and buildings are not counted, and the heights are not exact. Eyes', 'קרקע חשופה בלבד: עצים ובניינים אינם נמנים, והגבהים אינם מדויקים. עיניים')} <bdi>${useUS() ? `5.6 ${t('ft', 'רגל')}` : `1.7 ${t('m', 'מ׳')}`}</bdi> ${t('up.', 'מעל הקרקע.')}`}</p>`;
  }
  // Draws the line of sight, and what stands in it
  function drawSee(g, toPx) { const r = SEE.r; if (!r || !ST.pick || ST.pick.me || SEE.key !== `${ST.pick.lat.toFixed(5)},${ST.pick.lon.toFixed(5)}`) return; const A = toPx(SEE.a.lat, SEE.a.lon), B = toPx(SEE.p.lat, SEE.p.lon), C = r.seen ? B : toPx(r.at.lat, r.at.lon); g.save(); g.lineCap = 'round'; for (const [p, q, c, da] of [[A, C, '#17743a', []], [C, B, '#b3261e', [5, 7]]]) { if (p === q) continue; for (const [k, lw, d] of [['#ffffff', 6, []], [c, 3, da]]) { g.strokeStyle = k; g.lineWidth = lw; g.setLineDash(d); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } } g.restore(); }

  // ---------- the route card ----------
  // Its places in order, paces to 100 m as the walker counted them, and the north it is written by. src/card-core.js does the reckoning.
  const CARD = (() => { const q = safeJson(LS_CARD, null), ok = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon); return { pts: Array.isArray(q?.pts) ? q.pts.filter(ok) : [], pace: PMCard.paceOf(q?.pace), north: PMCard.NORTHS.includes(q?.north) ? q.north : 'mag', bad: '' }; })();
  // Keeps the points, the pace and the north chosen
  const cardKeep = () => saveJson(LS_CARD, { pts: CARD.pts, pace: CARD.pace, north: CARD.north });
  // The place of the card that the map leads to
  const cardTarget = () => { const i = CARD.pts.findIndex(p => p.id === ST.targetId); return i < 0 ? null : { ...CARD.pts[i], name: cardName(i), card: true }; };
  // The angles between the norths at a place. The world's model is asked, not the compass, since the place may be far from the phone.
  const cardNorths = p => ({ decl: wmmNow(p)?.D, conv: gridConvAt(p) });
  // The legs of the card, in the north chosen
  const cardLegs = () => PMCard.legs(CARD.pts, cardNorths, CARD.pace);
  // An azimuth as the user reads them, in degrees or mils, with the sign of its north
  const azWord = (a, north) => (Number.isFinite(a) ? `${ang(a)}${ST.mil ? ` ${t('mils', 'אלפיות')}` : ''} ${{ mag: t('mag', 'מגנטי'), grid: t('grid', 'רשת'), true: t('true', 'אמיתי') }[north]}` : '—');
  // Adds a place at the end. The first is where one sets out.
  function cardAdd(p, name) { if (CARD.pts.length >= 30) return; CARD.pts.push({ id: `c${Date.now()}`, lat: p.lat, lon: p.lon, name: name || '' }); CARD.bad = ''; cardKeep(); }
  // The name of a place on the card: its own, or its number
  const cardName = i => CARD.pts[i]?.name || (i ? `${t('Point', 'נקודה')} ${i}` : t('Start', 'התחלה'));
  // A place as a grid of ten meters, the one that is read out
  const cardGrid = p => { const u = PMMgrs.toUtm(p.lat, p.lon); return u ? PMMgrs.formatMgrs(u, 8) : ''; };
  // The card in words, to send or to copy onto paper
  function cardText() {
    const l = cardLegs(); return [t('Route card', 'כרטיס ניווט'), `${cardName(0)}: ${cardGrid(CARD.pts[0])}`, ...l.map((q, i) => `${i + 1}. ${azWord(q.az[CARD.north], CARD.north)}, ${fmtDist(q.m)}${q.paces != null ? `, ${q.paces} ${t('paces', 'צעדים')}` : ''} → ${cardName(i + 1)}: ${cardGrid(q.to)} (${t('back', 'חזרה')} ${azWord(q.back[CARD.north], CARD.north)})`), `${t('In all', 'סך הכול')}: ${fmtDist(l.length ? l[l.length - 1].sum : 0)}`, 'WGS 84'].join('\n');
  }
  // The sheet of the card
  function cardHtml(spot) {
    const l = cardLegs(), n = CARD.north, seg = (list, attr, on) => `<div class="tv-seg">${list.map(([k, w]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === on}">${w}</button>`).join('')}</div>`;
    const place = i => `<div class="cd-pt"><span><b><bdi>${esc(cardName(i))}</bdi></b><small dir="ltr">${esc(cardGrid(CARD.pts[i]))}</small></span><button type="button" class="tv-ib" data-cd-x="${i}" aria-label="${t('Remove', 'הסר')} ${esc(cardName(i))}">${ico('x')}</button></div>`;
    return `${seg([['mag', t('Magnetic', 'מגנטי')], ['grid', t('Grid', 'רשת')], ['true', t('True', 'אמיתי')]], 'data-cd-north', n)}${seg([['0', t('Degrees', 'מעלות')], ['1', t('Mils', 'אלפיות')]], 'data-cd-mil', ST.mil ? '1' : '0')}
      ${CARD.pts.length ? `<div class="cd">${place(0)}${l.map((q, i) => `<div class="cd-leg"><b><bdi>${ang(q.az[n] ?? NaN).replace(/^NaN.*/, '—')}</bdi></b><b><bdi>${fmtDist(q.m)}</bdi></b><span>${t('back', 'חזרה')} <bdi>${ang(q.back[n] ?? NaN).replace(/^NaN.*/, '—')}</bdi>${q.paces != null ? `<br><bdi>${q.paces}</bdi> ${t('paces', 'צעדים')}` : ''}</span><button type="button" data-cd-go="${esc(q.to.id)}">${q.to.id === ST.targetId ? t('Stop', 'עצור') : t('Go', 'נווט')}</button></div>${place(i + 1)}`).join('')}</div>
        ${l.length ? `<p>${t('In all', 'סך הכול')}: <b><bdi>${fmtDist(l[l.length - 1].sum)}</bdi></b> ${t('in straight lines', 'בקווים ישרים')}</p>` : ''}` : `<p>${t('Set out from here, or hold a finger on the map and press “Add to card”.', 'צא מכאן, או החזק אצבע על המפה ולחץ ״הוסף לכרטיס״.')}</p>`}
      ${CARD.pts.length ? `<h4>${t('Next point, from', 'הנקודה הבאה, מתוך')} <bdi>${esc(cardName(CARD.pts.length - 1))}</bdi></h4><div class="cd-add"><label>${t('Azimuth', 'אזימוט')} (${{ mag: t('magnetic', 'מגנטי'), grid: t('grid', 'רשת'), true: t('true', 'אמיתי') }[n]}, ${ST.mil ? t('mils', 'אלפיות') : t('degrees', 'מעלות')})<input id="cd-az" type="number" inputmode="decimal" min="0" max="${ST.mil ? 6400 : 360}" step="any"></label><label>${t('Distance, meters', 'מרחק, מטרים')}<input id="cd-m" type="number" inputmode="decimal" min="1" step="any"></label></div>` : ''}
      <div class="tv-acts">${CARD.pts.length ? `<button type="button" class="pri" id="cd-polar">${t('Add', 'הוסף')}</button>` : `<button type="button" class="pri" id="cd-here"${spot.saved ? ' disabled' : ''}>${t('Set out from here', 'צא מכאן')}</button>`}<button type="button" id="cd-type">${t('Add a grid', 'הוסף לפי רשת')}</button></div>
      <div class="cd-add"${CARD.grid ? '' : ' hidden'} id="cd-gridbox"><label>${t('Grid (MGRS)', 'רשת (MGRS)')}<input id="cd-grid" type="text" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(CARD.grid || '')}"></label><button type="button" id="cd-grid-ok">${t('Add', 'הוסף')}</button></div>
      <p id="cd-bad" class="tv-late" role="status">${esc(CARD.bad)}</p>
      <div class="cd-add"><label>${t('Your paces to 100 m', 'צעדיך ל־100 מ׳')}<input id="cd-pace" type="number" inputmode="numeric" min="40" max="200" value="${CARD.pace ?? ''}" placeholder="—"></label></div><p class="small dim">${t('Walk a measured 100 m and count each time the left foot lands. Slopes, sand, dark and a load change it.', 'לכו 100 מ׳ מדודים וספרו כל דריכה של רגל שמאל. שיפוע, חול, חושך ומשא משנים את המספר.')}</p>
      ${CARD.pts.length ? `<div class="tv-acts"><button type="button" id="cd-show">${t('Show on the map', 'הצג במפה')}</button><button type="button" id="cd-share">${t('Share', 'שתף')}</button><button type="button" id="cd-clear">${CARD.sure ? t('Press again to clear', 'לחץ שוב למחיקה') : t('Clear', 'נקה')}</button></div>` : ''}
      <p class="small dim">${t('Works with no signal. The lines are straight: cliffs, water and private land on them are not checked. Magnetic north is from the World Magnetic Model; steel and power lines affect a compass.', 'פועל ללא רשת. הקווים ישרים: מצוקים, מים ושטח פרטי שעליהם אינם נבדקים. הצפון המגנטי הוא לפי המודל המגנטי העולמי; ברזל וקווי מתח משפיעים על מצפן.')}</p>`;
  }
  // Draws the legs of the card, with the azimuth and the length written on each that has room
  function drawCard(g, toPx, w, h) {
    if (!CARD.pts.length) return; const q = CARD.pts.map(p => toPx(p.lat, p.lon)), l = cardLegs(); g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
    for (const [c, lw] of [['#0e0e0d', 6.5], ['#ffffff', 3]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    q.forEach(([x, y], i) => { g.fillStyle = '#ffffff'; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = '#0e0e0d'; g.font = '700 12px Inter,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i ? String(i) : t('S', 'ה'), x, y + .5); }); g.restore();
    l.forEach((e, i) => { const [a, b] = [q[i], q[i + 1]]; if (e.to.id !== ST.targetId && Math.hypot(b[0] - a[0], b[1] - a[1]) > 130) legWord(g, a, b, `\u2068${azWord(e.az[CARD.north], CARD.north)}\u2069  \u2068${fmtDist(e.m)}\u2069`); });
  }
  // Words along a line, never upside down
  function legWord(g, a, b, s) {
    let r = Math.atan2(b[1] - a[1], b[0] - a[0]); if (r > Math.PI / 2 || r <= -Math.PI / 2) r += Math.PI;
    g.save(); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.rotate(r); g.font = '600 13px Inter,"Noto Sans Hebrew",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineJoin = 'round'; g.strokeStyle = '#0e0e0d'; g.lineWidth = 4; g.strokeText(s, 0, -6); g.fillStyle = '#ffffff'; g.fillText(s, 0, -6); g.restore();
  }
  // Ties the buttons of the card
  function bindCard(el, spot) {
    const on = (q, f) => { const b = el.querySelector(q); if (b) b.onclick = f; }, all = (k, f) => el.querySelectorAll(`[data-cd-${k}]`).forEach(b => { b.onclick = () => f(b.getAttribute(`data-cd-${k}`)); }), val = id => { const v = document.getElementById(id)?.value.trim(); return v ? Number(v) : NaN; };
    // What was refused is said, and what was typed stays
    const bad = s => { CARD.bad = s; const e = document.getElementById('cd-bad'); if (e) e.textContent = s; };
    all('north', k => { CARD.north = k; cardKeep(); render(); });
    all('mil', k => { ST.mil = k === '1'; try { localStorage.setItem(LS_MIL, k); } catch (e) {} render(); });
    all('x', i => { const p = CARD.pts.splice(+i, 1)[0]; if (p?.id === ST.targetId) setTarget(''); cardKeep(); render(); });
    all('go', id => { setTarget(ST.targetId === id ? '' : id); render(); });
    on('#cd-here', () => { cardAdd(spot); render(); });
    on('#cd-polar', () => {
      const a = val('cd-az'), m = val('cd-m'), top = ST.mil ? 6400 : 360, last = CARD.pts[CARD.pts.length - 1];
      if (!(a >= 0 && a <= top)) return bad(t(`The azimuth must be from 0 to ${top}.`, `האזימוט צריך להיות בין 0 ל־${top}.`)); if (!(m > 0 && m <= 100000)) return bad(t('The distance must be from 1 to 100,000 meters.', 'המרחק צריך להיות בין 1 ל־100,000 מטרים.'));
      const az = PMCard.toTrue(a * 360 / top, CARD.north, cardNorths(last)), p = PMCard.polar(last, az, m); if (!p) return bad(t('That north is not known here.', 'הצפון הזה אינו ידוע כאן.')); cardAdd(p); render();
    });
    on('#cd-type', () => { const b = document.getElementById('cd-gridbox'); if (b) { b.hidden = !b.hidden; if (!b.hidden) document.getElementById('cd-grid')?.focus(); } });
    on('#cd-grid-ok', () => { const u = PMMgrs.parseMgrs(document.getElementById('cd-grid')?.value), p = u && (Number.isFinite(u.lat) ? u : PMMgrs.fromUtm(u)); if (!p) return bad(t('That is not a whole grid. An example: 18T WL 8629 0001', 'זו אינה רשת שלמה. דוגמה: 18T WL 8629 0001')); cardAdd(p); render(); });
    const pc = el.querySelector('#cd-pace'); if (pc) pc.onchange = () => { CARD.pace = PMCard.paceOf(pc.value); cardKeep(); WK.w.use(stepLen()); CARD.bad = pc.value.trim() && !CARD.pace ? t('A pace count is from 40 to 200.', 'ספירת צעדים היא בין 40 ל־200.') : ''; render(); };
    on('#cd-show', () => { ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; const la = CARD.pts.map(p => p.lat), lo = CARD.pts.map(p => p.lon), mid = l => (Math.min(...l) + Math.max(...l)) / 2; ST.panLat = mid(la); ST.panLon = mid(lo); const wide = Math.max(1, ...CARD.pts.map(p => PMTravel.meters(p, { lat: ST.panLat, lon: ST.panLon }))); ST.zoom = Math.max(3, Math.min(17, Math.floor(Math.log2(156543 * Math.cos(ST.panLat * Math.PI / 180) * 130 / wide)))); render(); });
    on('#cd-share', () => sharePlace(cardText()));
    on('#cd-clear', () => { if (!CARD.sure) { CARD.sure = true; setTimeout(() => { CARD.sure = false; }, 6000); return render(); } CARD.sure = false; if (CARD.pts.some(p => p.id === ST.targetId)) setTarget(''); CARD.pts = []; cardKeep(); render(); });
  }

  // The landmarks from which one finds oneself with no GPS
  const FIXM = () => (ST.marks ||= []);
  // Where two or more of their directions cross
  const markFix = () => PMField.resect(FIXM().filter(m => Number.isFinite(m.brg)));
  // The sheet Where am I, with no GPS
  function marksHtml() {
    const l = FIXM(), hd = ST.ori.on && Number.isFinite(ST.ori.heading) ? ST.ori.heading : null, err = ST.ori.on ? errOf(ST.ori) : null, r = markFix(), n = l.filter(m => Number.isFinite(m.brg)).length;
    const more = `<div class="tv-acts"><button type="button" data-rd-go="trailfix">${t('I am on a trail', 'אני על שביל')}</button><button type="button" data-rd-go="sun">${t('Direction by the sun', 'כיוון לפי השמש')}</button></div><div class="tv-acts"><button type="button" data-rd-go="tall">${t('Landmarks around', 'נקודות ציון בסביבה')}</button></div>`;
    return `${more}<ol class="tv-list"><li>${t('Find on the map two things that you also see: a peak, a tower, a crossing. Hold a finger on each and press “I see it”.', 'מצא במפה שני דברים שאתה גם רואה: פסגה, מגדל, צומת. החזק אצבע על כל אחד ולחץ ״אני רואה אותה״.')}</li><li>${t('Point the top of the phone at it and press “Take”.', 'כוון את ראש הטלפון אליו ולחץ ״קבע״.')}</li></ol>
      ${l.map((m, i) => `<div class="tv-help"><span><b>${t('Landmark', 'נקודת ציון')} ${i + 1}</b><small><bdi dir="ltr">${m.lat.toFixed(4)}, ${m.lon.toFixed(4)}</bdi></small></span><input type="number" inputmode="decimal" min="0" max="360" step="any" data-tv-mark-n="${i}" value="${Number.isFinite(m.brg) ? +m.brg.toFixed(1) : ''}" placeholder="°" aria-label="${t('Bearing from true north, in degrees', 'כיוון מהצפון האמיתי, במעלות')}" style="width:96px;padding-inline:8px;flex:none"><button type="button" class="${Number.isFinite(m.brg) ? '' : 'pri'}" data-tv-mark-take="${i}" ${hd == null ? 'disabled' : ''}>${t('Take', 'קבע')}</button><button type="button" class="tv-ib" data-tv-mark-x="${i}" aria-label="${t('Remove', 'הסר')}">${ico('x')}</button></div>`).join('')}
      <p>${t('The phone points at', 'הטלפון מכוון אל')} <b><bdi id="tv-mark-h">${hd == null ? '—' : `${Math.round(hd) % 360}°`}</bdi></b>${err != null ? ` (<bdi>±${Math.round(err)}°</bdi>)` : ''}. ${t('A bearing from another compass can be typed, counted from true north.', 'אפשר להקליד כיוון ממצפן אחר, כשהוא נמדד מן הצפון האמיתי.')}</p>
      ${r ? `<p><b>${t('You are here', 'אתה כאן')}: <bdi dir="ltr">${esc(PMMgrs.formatMgrs(PMMgrs.toUtm(r.lat, r.lon), Math.max(8, r.per)))}</bdi></b><br><bdi dir="ltr">${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}</bdi><br>${t('Each degree of error in the compass moves it by up to', 'כל מעלה של טעות במצפן מזיזה את המקום עד')} <bdi>${fmtDist(r.per)}</bdi>${err != null ? `; ${t('with the error the phone reports, up to', 'בטעות שהטלפון מדווח, עד')} <b><bdi>${fmtDist(r.per * Math.max(1, err))}</bdi></b>` : ''}.${r.cut < 30 ? ` <b class="tv-late">${t('The two directions are too much alike. Take a landmark more to the side.', 'שני הכיוונים דומים מדי. בחר נקודת ציון יותר לצד.')}</b>` : ''}${r.miss != null ? ` ${t('The bearings disagree by up to', 'הכיוונים חלוקים ביניהם עד')} <bdi>${r.miss.toFixed(1)}°</bdi>.` : ''}</p><div class="tv-acts"><button type="button" class="pri" id="tv-mark-show">${t('Show on the map', 'הצג במפה')}</button>${baseSpot().saved ? `<button type="button" id="tv-mark-stand">${t('Use as my position', 'שימוש כמיקום שלי')}</button>` : ''}<button type="button" id="tv-mark-clear">${t('Start over', 'התחל מחדש')}</button></div>` : n > 1 ? `<p><b class="tv-late">${t('These bearings do not cross in front of you. Check the landmarks and take them again.', 'הכיוונים אינם נפגשים. בדוק את נקודות הציון וקבע שוב.')}</b></p>` : ''}
      <p class="small dim">${t('Works with no GPS and no signal, on a map that is already on the phone. Keep away from cars, steel and magnets. Best when the two directions are about a quarter turn apart; a third landmark shows an error.', 'פועל ללא GPS וללא רשת, על מפה שכבר בטלפון. התרחק ממכוניות, מברזל וממגנטים. עדיף ששני הכיוונים יהיו במרחק של כרבע סיבוב זה מזה; נקודה שלישית מגלה טעות.')}</p>`;
  }
  const WN = { st: null, stAt: 0, stErr: false, l: null, id: '', at: 0, err: false, busy: false };
  // Asks for the storm warnings of the whole country, at most every three minutes
  function stormsSoon() { if (!host().storms || Date.now() - WN.stAt < 180000) return; WN.stAt = Date.now(); host().storms().then(l => { WN.st = l; WN.stErr = false; }, () => { WN.st = null; WN.stErr = true; WN.stAt = Date.now() - 120000; }).then(() => { scheduleDraw(); if (host().view === 'map') updateMapDom(true); }); }
  function warnHere(p) { // what is in force where one is; asked again every ten minutes, and on moving by about a kilometer
    if (!host().warnings || !inUsBounds(p.lat, p.lon)) return; const id = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`; if (WN.busy || WN.id === id && Date.now() - WN.at < (WN.err ? 60000 : 600000)) return; WN.busy = true;
    host().warnings([p]).then(l => { WN.l = l; WN.err = false; }, () => { WN.l = null; WN.err = true; }).then(() => { WN.busy = false; WN.id = id; WN.at = Date.now(); if (host().view === 'map') updateMapDom(true); });
  }
  // Only the warnings that have not ended
  const inForce = l => (l || []).filter(a => a.end > Date.now());
  // A warning where one is, as a small label over the map
  function warnChip(spot) {
    if (!inUsBounds(spot.lat, spot.lon) || !host().warnings) return ''; warnHere(spot); if (WN.err) return `<span class="tv-chip warn">${t('Warnings not checked', 'האזהרות לא נבדקו')}</span>`;
    const l = inForce(WN.l); return l.length ? `<span class="tv-chip warn"><bdi>${esc(l[0].n)}</bdi>${l.length > 1 ? ` +${l.length - 1}` : ''}</span>` : '';
  }
  // Why there may be no warnings to see
  function warnState(spot) {
    if (!host().warnings) return `<b class="tv-late">${t('Weather is off in Settings', 'מזג האוויר כבוי בהגדרות')}</b>`; if (!inUsBounds(spot.lat, spot.lon)) return t('For the US only', 'לארה״ב בלבד');
    return WN.err ? `<b class="tv-late">${t('Not checked: no answer', 'לא נבדק: אין מענה')}</b>` : WN.l ? t(`${inForce(WN.l).length} in force where you are`, `${inForce(WN.l).length} בתוקף במקום שלך`) : t('Asking…', 'שואל…');
  }
  // Draws the warned areas and the wildfires
  function drawWarn(g, toPx, fromPx, w, h, z) {
    stormsSoon(); g.save(); g.lineJoin = 'round'; const said = new Set(), names = [];
    for (const s of WN.st || []) if (s.end > Date.now()) for (const r of s.r) { const q = r.map(c => toPx(c[1], c[0])); if (!q.some(c => c[0] > -w && c[0] < 2 * w && c[1] > -h && c[1] < 2 * h)) continue; g.beginPath(); q.forEach((c, i) => { if (i) g.lineTo(c[0], c[1]); else g.moveTo(c[0], c[1]); }); g.closePath(); g.fillStyle = '#ffb300'; g.globalAlpha = .16; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#0e0e0d'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#ffb300'; g.lineWidth = 2.6; g.stroke(); const v = q.map(c => [Math.max(70, Math.min(w - 70, c[0])), Math.max(130, Math.min(h - 60, c[1]))]); names.push([s.name, v.reduce((a, c) => a + c[0], 0) / v.length, v.reduce((a, c) => a + c[1], 0) / v.length]); } // one color and a name: the green of a flood would look like open land
    for (const [n, x, y] of names) if (n) drawPill(g, n, x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#ffb300', fg: '#ffcf66', boxH: 18 });
    const c = [fromPx(0, 0), fromPx(w, 0), fromPx(0, h), fromPx(w, h)], b = [Math.min(...c.map(q => q[0])), Math.min(...c.map(q => q[1])), Math.max(...c.map(q => q[0])), Math.max(...c.map(q => q[1]))];
    if (z >= 9 && host().wind && inUsBounds((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)) for (const key of PMLand.cellsIn('fire', b)) { const q = landSquare('fire', '', key); if (!q?.u) continue; if (!q.u.length) continue; const bx = PMLand.cellBox('fire', key), put = cellPut(bx, toPx); q.p ??= PMLand.paths(q.u, bx);
      g.fillStyle = '#d9480f'; g.globalAlpha = .3; g.fill(put(q.p.fill), 'evenodd'); g.globalAlpha = 1; g.strokeStyle = '#7a1f00'; g.lineWidth = 2.4; g.stroke(put(q.p.line));
      for (const f of q.u) { if (said.has(f.name)) continue; said.add(f.name); const [x, y] = toPx(f.r[0][1] / 1e5, f.r[0][0] / 1e5); drawPill(g, `${f.name || t('Wildfire', 'שריפה')}${f.pc != null ? ` ${Math.round(f.pc)}%` : ''}`, x, y - 14, w, h, { bg: 'rgba(14,14,13,.9)', border: '#ff9f5a', fg: '#ff9f5a', boxH: 18 }); } }
    g.restore();
  }
  async function planWarn(r) { // the US only; at most five places along the way
    if (!inUsBounds(r.pts[0].lat, r.pts[0].lon) || !host().warnings) return { off: true }; const n = Math.min(5, 1 + Math.ceil(r.m / 4000)), at = Array.from({ length: n }, (_, i) => r.pts[Math.round(i * (r.pts.length - 1) / Math.max(1, n - 1))]), out = { l: null, f: null };
    try { out.l = await host().warnings([...new Map(at.map(p => [`${p.lat.toFixed(2)},${p.lon.toFixed(2)}`, p])).values()]); } catch (e) {}
    try { const keys = [...new Set(r.pts.map(p => PMLand.cellKey('fire', p.lat, p.lon)))], c = await Promise.all(keys.map(k => landRead('fire', '', k))); if (c.every(q => q?.u)) out.f = [...new Set(c.flatMap(q => q.u).filter(f => r.pts.some(p => PMLand.within(f, p.lat, p.lon))).map(f => f.name || t('Wildfire', 'שריפה')))]; } catch (e) {}
    return out;
  }
  // Warnings and fires on the route
  function planWarnHtml() {
    const q = PL.warn; if (!q) return ''; if (q.off) return `<h4>${t('Official warnings', 'אזהרות רשמיות')}</h4><p><b class="tv-late">${t('Not checked: only for the US, and only with the weather on in Settings.', 'לא נבדק: רק לארה״ב, ורק כשמזג האוויר פועל בהגדרות.')}</b></p>`; const l = inForce(q.l), day = m => new Date(m).toDateString() === new Date().toDateString() ? '' : ` ${new Date(m).toLocaleDateString(loc(), { weekday: 'short' })}`;
    return `<h4>${t('Official warnings', 'אזהרות רשמיות')}</h4>${q.f?.length ? `<p><b class="tv-late">${t('The way goes through a wildfire', 'הדרך עוברת בתוך שריפה')}: <bdi>${q.f.map(esc).join(', ')}</bdi></b></p>` : q.f === null ? `<p><b class="tv-late">${t('Wildfires not checked.', 'שריפות לא נבדקו.')}</b></p>` : ''}${q.l === null ? `<p><b class="tv-late">${t('Not checked: the National Weather Service did not answer.', 'לא נבדק: שירות מזג האוויר לא ענה.')}</b></p>` : l.length ? `<ul class="tv-list">${l.map(a => `<li><b class="tv-late"><bdi>${esc(a.n)}</bdi></b> ${t('until', 'עד')} <bdi>${esc(fmtTime(a.end))}${day(a.end)}</bdi>${a.i ? `<br><small><bdi>${esc(a.i.replace(/\s+/g, ' ').slice(0, 260))}${a.i.length > 260 ? '…' : ''}</bdi></small>` : ''}</li>`).join('')}</ul>` : `<p>${t('None in force along the way right now.', 'אין כרגע אזהרות לאורך הדרך.')}</p>`}<p class="small dim">${t('National Weather Service, which also passes on evacuations, chemical spills, shelter-in-place and police warnings when the authorities send them through it. Fires: National Interagency Fire Center.', 'שירות מזג האוויר האמריקני, המעביר גם פינויים, דליפות חומרים מסוכנים והוראות שהייה ואזהרות משטרה כשהרשויות שולחות אותן דרכו. שריפות: National Interagency Fire Center.')}</p>`;
  }

  // ---------- AN AREA FOR USE WITH NO SIGNAL ----------
  const AR = { km: 3, list: null, say: '', busy: false, err: '' };
  // The parts of a saved area, in words
  const AWORD = { help: () => t('hospitals and AEDs', 'בתי חולים ודפיברילטורים'), danger: () => t('danger areas', 'אזורי סכנה'), trails: () => t('trails, water and cliffs', 'שבילים, מים ומצוקים'), heights: () => t('heights', 'גבהים'), land: () => t('public land', 'קרקע ציבורית'), lots: () => t('property lines', 'קווי מגרשים'), map: () => t('map pictures', 'תמונות המפה'), places: () => t('landmarks', 'ציוני דרך'), roads: () => t('roads for cars', 'דרכים לרכב') };
  // Half the width of a saved area, in meters and in words
  const areaM = () => useUS() ? { 2: 1, 3: 2, 5: 3, 8: 5 }[AR.km] * 1609.344 : AR.km * 1000, areaSay = k => useUS() ? `${{ 2: 1, 3: 2, 5: 3, 8: 5 }[k]} ${t('mi', 'מייל')}` : `${k} ${t('km', 'ק״מ')}`;
  // The box of a saved area round a point
  const areaBox = c => PMRoute.box([c], areaM());
  // Which map pictures to save for an area: as close as fits into 1200 of them. Only USGS maps, whose terms allow it.
  function areaTiles(b) { const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; let id = activeLayer(...c); if (PMTopo.LAYERS[id]?.scope !== 'us') { if (!inUsBounds(...c)) return null; id = 'topo'; } let top = 15, p; do { p = PMTopo.plan({ south: b[0], west: b[1], north: b[2], east: b[3] }, 9, top, id); } while (p.count > 1200 && --top > 12); return p; }
  // The sheet Save an area
  function areaHtml(spot) {
    const c = mapCenter(spot), b = areaBox(c), us = inUsBounds(c.lat, c.lon);
    if (!AR.list && host().areas) host().areas().then(l => { AR.list = l; if (ST.mapDrawer === 'area') render(); });
    return `<p>${t('Keeps the middle of the map on this phone: routes that follow trails, heights, water, cliffs and land work there with no signal.', 'שומר בטלפון את אמצע המפה: דרכים לאורך שבילים, גבהים, מים, מצוקים וקרקע פועלים שם ללא רשת.')}</p>
      <div class="tv-seg" role="group" aria-label="${t('How far from the middle', 'מרחק מהאמצע')}">${[2, 3, 5, 8].map(k => `<button type="button" data-tv-akm="${k}" aria-pressed="${AR.km === k}" class="${AR.km === k ? 'sel' : ''}" ${AR.busy ? 'disabled' : ''}><bdi>${areaSay(k)}</bdi></button>`).join('')}</div>
      ${us && PMLand.statesAt(b).length ? `<button type="button" class="tv-sw" id="tv-area-lots" aria-pressed="${!!ST.areaLots}"><span>${t('Property lines too (can be large in a town)', 'גם קווי מגרשים (גדול בתוך עיר)')}</span><i></i></button>` : ''}
      <button type="button" class="tv-sw" id="tv-area-auto" aria-pressed="${safeJson(LS_AUTO, true) !== false}"><span>${t('Save the area around me by itself, on Wi-Fi', 'שמור לבד את האזור סביבי, ב־Wi-Fi')}</span><i></i></button>
      <div class="tv-acts"><button type="button" class="pri" id="tv-area-go" ${AR.busy ? 'disabled' : ''}>${AR.busy ? t('Saving…', 'שומר…') : t('Save this area', 'שמור אזור זה')}</button></div>
      ${AR.say || AR.err ? `<p role="status" id="tv-area-say">${AR.err ? `<b class="tv-late">${esc(AR.err)}</b>` : esc(AR.say)}</p>` : ''}
      ${(AR.list || []).map(a => `<div class="tv-place"><span><b>${esc(a.name)}</b><small>${a.auto ? `${t('Saved by itself', 'נשמר לבד')} · ` : ''}${esc(new Date(a.at).toLocaleDateString(loc()))} · ${Object.keys(a.has).map(k => AWORD[k]()).join(', ')}</small>${a.miss.length ? `<small><b class="tv-late">${t('Missing', 'חסר')}: ${a.miss.map(k => AWORD[k]()).join(', ')}</b></small>` : ''}</span><button type="button" data-tv-area-see="${esc(a.id)}">${t('Show', 'הצג')}</button><button type="button" data-tv-area-del="${esc(a.id)}" aria-label="${t('Delete', 'מחק')} ${esc(a.name)}">✕</button></div>`).join('')}
      <p class="small dim">${t('Weather, radar and closures are never saved: they are only true for their hour. Look at them before you leave.', 'מזג אוויר, מכ״ם וסגירות אינם נשמרים: הם נכונים רק לשעתם. בדוק אותם לפני היציאה.')}</p>`;
  }
  /** Keeps the area round the traveler, or round a route he starts, by itself: on Wi-Fi only, once, with nothing shown. */
  async function autoArea(p, box) {
    const net = globalThis.navigator?.connection; if (!isNative() || !host().areaSave || AR.busy || safeJson(LS_AUTO, true) === false || !p || p.saved || !(p.acc < 300) || net?.type !== 'wifi' || net.saveData) return;
    const b = box || PMRoute.box([p], 3000), need = box || PMRoute.box([p], 1000), id = b.join(); if (PMRoute.boxKm2(b) > 300 || AR.auto === id && Date.now() - AR.autoAt < 3600000) return; AR.auto = id; AR.autoAt = Date.now();
    try {
      if ((await host().areas()).some(a => PMRoute.holds(a.b, need) && a.has.trails && Date.now() - a.at < 60 * 86400000) || AR.busy) return; AR.busy = true;
      const c = { lat: (b[0] + b[2]) / 2, lon: (b[1] + b[3]) / 2 }, us = inUsBounds(c.lat, c.lon);
      await host().areaSave(typeof PMMgrs !== 'undefined' ? PMMgrs.formatMgrs(PMMgrs.toUtm(c.lat, c.lon), 500) : `${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}`, b, { us, lots: false, auto: true }, () => {});
      const q = areaTiles(b); if (q && cp()?.Travel?.downloadTiles && !((ST.storageInfo?.topo || 0) > 3e8)) await cp().Travel.downloadTiles({ layer: q.layer.id, tiles: q.tiles.map(x => ({ z: x.z, x: x.x, y: x.y, url: PMTopo.urlOf(q.layer.id, x.z, x.x, x.y) })), wifi: true });
    } catch (e) {} finally { AR.busy = false; AR.list = null; if (host().view === 'map' && ST.mapDrawer === 'area') render(); }
  }
  // Saves an area: trails, heights, land, help and dangers, and the pictures of the map
  async function areaGo(spot) {
    const c = mapCenter(spot), b = areaBox(c), us = inUsBounds(c.lat, c.lon); AR.busy = true; AR.err = ''; AR.say = t('Starting…', 'מתחיל…'); render();
    const name = typeof PMMgrs !== 'undefined' ? `${PMMgrs.formatMgrs(PMMgrs.toUtm(c.lat, c.lon), 500)} ±${areaSay(AR.km)}` : `${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}`;
    try {
      const a = await host().areaSave(name, b, { us, lots: !!ST.areaLots }, (k, i, n) => { AR.say = `${AWORD[k]()}${n ? ` ${i}/${n}` : '…'}`; const e = document.getElementById('tv-area-say'); if (e) e.textContent = AR.say; });
      const p = areaTiles(b), T = cp()?.Travel; let pics = '';
      if (p && T?.downloadTiles) { const r = await T.downloadTiles({ layer: p.layer.id, tiles: p.tiles.map(q => ({ z: q.z, x: q.x, y: q.y, url: PMTopo.urlOf(p.layer.id, q.z, q.x, q.y) })), wifi: false }).catch(() => null); pics = r ? t(` ${r.queued} map pictures go on loading by themselves.`, ` ${r.queued} תמונות מפה ממשיכות להיטען מעצמן.`) : ''; }
      if (!pics) pics = t(' The pictures of the map itself are not saved here.', ' תמונות המפה עצמן אינן נשמרות כאן.');
      AR.say = a.miss.length ? '' : t('Saved.', 'נשמר.') + pics; AR.err = a.miss.length ? t(`Saved without ${a.miss.map(k => AWORD[k]()).join(', ')}: no answer. Try again later.`, `נשמר ללא ${a.miss.map(k => AWORD[k]()).join(', ')}: לא התקבלה תשובה. נסה שוב מאוחר יותר.`) + pics : '';
    } catch (e) { AR.say = ''; AR.err = t('Nothing was saved. Is there a signal?', 'לא נשמר דבר. האם יש רשת?'); }
    AR.busy = false; AR.list = null; if (host().view === 'map') render();
  }

  // ---------- WEATHER ON THE MAP: the rain radar and the wind ----------
  // ---- live traffic ----
  // Its key is the user's own, typed on the phone and kept there by itself: not in the settings file, not in a report.
  const LS_TT = 'pm-tomtom', TF = { key: '', at: 0, bad: '', busy: false, say: '', slot: 0, spots: new Map() }; try { TF.key = localStorage.getItem(LS_TT) || ''; } catch (e) {}
  // The colors of the traffic, and what they mean
  const trafCol = [['#2bc82b', () => t('near its clear speed', 'קרוב למהירות הפנויה')], ['#ffff37', () => t('slower', 'איטי')], ['#ff2323', () => t('very slow', 'איטי מאוד')], ['#777777', () => t('closed', 'סגור')]];
  // Asks TomTom about one point, and learns whether the key is good
  async function trafAsk(p) { const r = await host().request(PMTravel.trafPoint(p, TF.key), { timeoutMs: 20000 }); if (r.status === 401 || r.status === 403) { TF.bad = 'key'; throw new Error('key'); } if (r.status === 429) { TF.bad = 'full'; throw new Error('full'); } TF.bad = ''; if (r.status === 400 || r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return PMTravel.trafRead(await r.json(), p); }
  // Tries a key before it is kept. When TomTom cannot be reached it is kept untried, and that is said.
  async function trafSave(v, p) { v = v.trim(); if (!v || TF.busy) return; TF.busy = true; TF.say = t('Trying the key…', 'בודק את המפתח…'); const was = TF.key; TF.key = v; render(); try { await trafAsk(p); try { localStorage.setItem(LS_TT, v); } catch (e) {} TF.say = ''; } catch (e) { const no = e.message === 'key'; if (no) { TF.key = was; TF.bad = ''; } else try { localStorage.setItem(LS_TT, v); } catch (x) {} TF.say = no ? t('TomTom did not accept this key.', 'TomTom לא קיבלו מפתח זה.') : t('Kept, but it could not be tried just now.', 'נשמר, אך לא ניתן היה לבדוק אותו כעת.'); } TF.busy = false; scheduleDraw(); render(); }
  // The traffic in the sheet of layers: the key, and what the colors mean
  function trafHtml() {
    if (!ST.ov.traf) return ''; const open = openHtml(mapCenter(baseSpot())), say = TF.say ? `<p class="small" role="status">${TF.say}</p>` : '';
    if (!TF.key) return `${open}<p class="small">${t('For far more roads, in many countries: a free TomTom account, no card. Sign up at', 'לדרכים רבות בהרבה, בארצות רבות: חשבון חינם של TomTom, בלי כרטיס אשראי. ההרשמה ב־')} <a href="https://developer.tomtom.com/" target="_blank" rel="noopener">developer.tomtom.com</a>${t(' and paste its key here.', ', משם מעתיקים את המפתח ומדביקים כאן.')}</p><div class="tv-flds"><label class="tv-fld"><span>${t('Your TomTom key', 'מפתח ה־TomTom שלך')}</span><input id="tv-tt" type="password" dir="ltr" autocomplete="off" spellcheck="false"></label><button type="button" id="tv-tt-go"${TF.busy ? ' disabled' : ''}>${t('Use this key', 'להשתמש במפתח')}</button>${say}<p class="small dim">${t('It stays on this phone only.', 'הוא נשאר בטלפון זה בלבד.')}</p></div>`;
    return `${open}<div class="tv-leg">${trafCol.map(([c, n]) => `<span><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><path d="M0 6H30" stroke="#000" stroke-width="7"/><path d="M0 6H30" stroke="${c}" stroke-width="5"/></svg>${n()}</span>`).join('')}</div><p class="small dim">${t('A road with no color is not measured now; it does not mean that it is clear. Hold a finger on a road for its speed. Traffic: TomTom.', 'דרך בלי צבע אינה נמדדת עכשיו; אין זה אומר שהיא פנויה. להחזיק אצבע על דרך כדי לראות את מהירותה. תנועה: TomTom.')}</p>${say}<button type="button" id="tv-tt-off">${t('Remove my TomTom key', 'הסר את מפתח ה־TomTom')}</button>`;
  }
  // What the map knows of the traffic just now, as a small label
  function trafState() {
    if (!ST.ov.traf) return ''; const warn = x => `<b class="tv-late">${x}</b>`; if (!TF.key) { const n = [...BUS.l.values()].length, c = openReg(mapCenter(baseSpot())) ? cityNow().length : 0; return n || c ? `${[c ? t(`${c} roads measured`, `${c} דרכים נמדדות`) : '', n ? t(`${n} buses`, `${n} אוטובוסים`) : ''].filter(Boolean).join(', ')}` : BUS.busy || CITY.busy ? `${t('Traffic…', 'תנועה…')}` : warn(t('Here it needs a free key, below', 'כאן נדרש מפתח חינם, למטה')); } if (TF.bad === 'key') return warn(t('TomTom does not accept the key', 'TomTom אינם מקבלים את המפתח')); if (TF.bad === 'full') return warn(t('Today’s free traffic is used up', 'מכסת התנועה החינמית נגמרה'));
    if (!TF.at) return navigator.onLine === false ? warn(t('Traffic needs a signal', 'לתנועה נדרשת קליטה')) : TF.failed ? warn(t('The traffic did not load', 'התנועה לא נטענה')) : `${t('Traffic…', 'תנועה…')}`; return `${t('Measured at', 'נמדדה בשעה')} <bdi>${esc(fmtTime(TF.at))}</bdi>`;
  }
  // ---- what needs no key: buses as they move, and New York's road sensors ----
  const BUS = { l: new Map(), at: 0, busy: false, ok: 0, feeds: [], err: 0 }, CITY = { l: null, at: 0, busy: false, err: 0, reg: '' }, inNyc = c => c.lat > 40.45 && c.lat < 40.95 && c.lon > -74.3 && c.lon < -73.65;
  // which open sensors measure here: New York City, around Minneapolis, all of Finland
  const inFi = c => c.lat > 59.7 && c.lat < 70.2 && c.lon > 20.5 && c.lon < 31.7, openReg = c => inNyc(c) && host().citySpeeds ? 'ny' : inMn(c) && host().stateSpeeds ? 'mn' : inFi(c) && host().finSpeeds ? 'fi' : '';
  // Whose road sensors are read in each region, and after how long a measurement is too old
  const REGS = { ny: () => ['NYC DOT', t('New York City’s sensors', 'חיישני העיר ניו יורק'), 1200000], mn: () => ['MnDOT', t('Minnesota’s sensors', 'חיישני מינסוטה'), 600000], fi: () => ['Fintraffic / Digitraffic, CC BY 4.0', t('Finland’s sensors', 'חיישני פינלנד'), 1200000] };
  // ---- what is usual here at this hour (src/usual-core.js), and the posted limit ----
  const USU = { m: null, busy: false, saved: 0, seen: new Map() }, WKND = /^(Asia\/(Jerusalem|Tel_Aviv|Gaza|Hebron|Riyadh|Qatar|Bahrain|Kuwait|Muscat|Amman|Damascus|Baghdad|Dhaka)|Africa\/(Cairo|Algiers|Tripoli|Khartoum))$/, wknd = () => WKND.test(host().loc?.tz || '') ? [5, 6] : [0, 6];
  // Reads from the phone what is usual on the roads
  function usuSoon() { if (USU.m || USU.busy || typeof PMUsual === 'undefined') return; if (!host().mem) { USU.m = {}; return; } USU.busy = true; host().mem.get('usual').then(m => { USU.m = m || {}; }, () => { USU.m = {}; }).then(() => { USU.busy = false; learned(); }); }
  // each reading is learned once
  function learnOne(id, v, at) { if (USU.seen.get(id) === at) return; USU.seen.set(id, at); if (USU.seen.size > 8000) USU.seen.clear(); PMUsual.learn(USU.m, id, v, at, wknd()); }
  // Teaches the phone what is usual: each road and hour measured now, and once a minute writes it down
  function learned() { usuSoon(); if (!USU.m) return; for (const q of cityNow()) learnOne(`${CITY.reg}:${q.id ?? `${q.pts?.[0]?.lat.toFixed(4)},${q.pts?.[0]?.lon.toFixed(4)}`}`, q.v, q.t); for (const q of BUS.l.values()) { const p = q.dir != null && PMBus.pace(q.tr); if (p) learnOne(PMUsual.cell(q.lat, q.lon, q.dir), p.v, q.t); } if (Date.now() - USU.saved > 60000 && host().mem) { USU.saved = Date.now(); PMUsual.trim(USU.m, Date.now()); host().mem.set('usual', USU.m).catch(() => {}); } }
  // The speed limits, by square, and whether they are wanted now
  const LIM = new Map(), limOn = () => typeof PMUsual !== 'undefined' && !!host().limits && (ST.ov.lim || PL.go != null && byCar());
  // The limits of one square of about four kilometers. The square is asked for and not the place itself.
  function limSquare(p) { const q = PMUsual.square(p), c = LIM.get(q.k); if (c && (c.l || c.busy || Date.now() - c.at < 60000)) return c; if (navigator.onLine === false && c) return c; const n = { at: Date.now(), busy: true, l: null }; LIM.set(q.k, n); if (LIM.size > 24) LIM.delete(LIM.keys().next().value); host().limits(q).then(l => { n.l = l; }, () => { n.err = true; }).then(() => { n.busy = false; n.at = Date.now(); scheduleDraw(); if (host().view === 'map') updateMapDom(true); }); return n; }
  // The limit on the road one drives, in one's direction
  const limKnown = (p, dir) => { if (typeof PMUsual === 'undefined') return null; const c = LIM.get(PMUsual.square(p).k); return c?.l ? PMUsual.here(c.l, p, dir)?.lim || null : null; };
  // A limit in words
  const limSay = l => l ? l.none ? t('no limit', 'בלי הגבלה') : `<bdi>${l.n} ${l.u === 'km/h' ? t('km/h', 'קמ״ש') : l.u}</bdi>` : '';
  /** The sign and one's own speed, while one drives */
  function limChip(spot) {
    if (!limOn() || ST.pick || spot.saved || !(spot.speed > 3) || spot.acc > 40 || spot.bearing == null) return ''; const c = limSquare(spot); if (!c.l) return ''; const q = PMUsual.here(c.l, spot, spot.bearing), l = q?.lim; if (!l || l.none) return ''; const mph = l.u === 'mph', own = Math.round(spot.speed * (mph ? 2.23694 : l.u === 'kn' ? 1.94384 : 3.6)), over = own > l.n * 1.05 + 1;
    return `<span class="tv-lim${mph ? ' us' : ''}${over ? ' over' : ''}" role="img" aria-label="${t(`Limit ${l.n}, you ${own}`, `מותר ${l.n}, אתם ${own}`)}"><i>${mph ? '<small>LIMIT</small>' : ''}${l.n}</i><b dir="ltr">${own}</b></span>`;
  }
  // Draws the limits along the roads
  function drawLim(g, toPx, w, h) {
    if (!ST.ov.lim || ST.zoom < 15 || typeof PMUsual === 'undefined' || !host().limits) return; const c = mapCenter(baseSpot()), q = limSquare(c); for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = { lat: c.lat + dy * .012, lon: c.lon + dx * .012 }; if (PMUsual.square(p).k !== PMUsual.square(c).k && !q.busy) limSquare(p); }
    const used = []; g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const s of LIM.values()) for (const r of s.l || []) { const l = r.f || r.b; if (!l || l.none) continue; const pts = r.g.map(p => toPx(p.lat, p.lon)).filter(([x, y]) => x > 16 && y > 70 && x < w - 16 && y < h - 16); if (!pts.length) continue; const [x, y] = pts[pts.length >> 1]; if (used.some(u => Math.hypot(u[0] - x, u[1] - y) < (u[2] === l.n ? 130 : 50)) || !room(x, y, 12)) continue; used.push([x, y, l.n]);
      g.fillStyle = '#fff'; g.strokeStyle = l.u === 'mph' ? '#111' : '#c8102e'; g.lineWidth = l.u === 'mph' ? 1.6 : 3; g.beginPath(); if (l.u === 'mph') g.rect(x - 11, y - 11, 22, 22); else g.arc(x, y, 11.5, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#111'; g.font = `700 ${l.n > 99 ? 10 : 12}px Inter, sans-serif`; g.fillText(String(l.n), x, y + .5); if (used.length > 70) break; } g.restore();
  }
  // The limits in the sheet of layers
  function limHtml() { if (!ST.ov.lim) return ''; const c = typeof PMUsual !== 'undefined' && LIM.get(PMUsual.square(mapCenter(baseSpot())).k); return `${ST.zoom < 15 ? `<p><b class="tv-late">${t('Come closer to see the limits.', 'יש להתקרב כדי לראות את המהירויות המותרות.')}</b></p>` : c?.busy ? `<p>${t('Asking the map…', 'שואל את המפה…')}</p>` : c?.err && !c.l ? `<p><b class="tv-late">${t('OpenStreetMap did not answer.', 'OpenStreetMap לא ענה.')}</b></p>` : ''}<p class="small dim">${t('Posted limits, as volunteers wrote them down in OpenStreetMap; each sign in the unit of its country. A road with no number has none written there: its limit is not known here. The sign on the road decides, also at works and by changing signs.', 'מהירויות מותרות כפי שרשמו מתנדבים ב־OpenStreetMap; כל תמרור ביחידה של ארצו. לדרך בלי מספר לא נרשמה מהירות, והיא אינה ידועה כאן. התמרור שבדרך קובע, גם בעבודות ובשלטים מתחלפים.')}</p>`; }
  // The colors of a road that is slow, heavy or open, and the middle of a measured road with its direction
  const JC = { slow: '#ff2323', heavy: '#ffd23f', open: '#2bc82b' }, midOf = q => q.pts ? { p: q.pts[q.pts.length >> 1], dir: PMRoute.bearing(q.pts[Math.max(0, (q.pts.length >> 1) - 1)], q.pts[q.pts.length >> 1]) } : { p: q, dir: null };
  /** One measured road: against what is usual, else the limit; and whether the buses on it tell the same */
  function weigh(q) { if (typeof PMUsual === 'undefined') return {}; const id = `${CITY.reg}:${q.id ?? `${q.pts?.[0]?.lat.toFixed(4)},${q.pts?.[0]?.lon.toFixed(4)}`}`, m = midOf(q), u = USU.m && PMUsual.usual(USU.m, id, Date.now(), wknd()), l = u || !q.pts ? null : limKnown(m.p, m.dir), bus = q.pts && PMBus.pace ? PMUsual.agree(q.pts, q.v, [...BUS.l.values()].map(b => ({ lat: b.lat, lon: b.lon, dir: b.dir, v: PMBus.pace(b.tr)?.v ?? null }))) : { n: 0, k: '' }; return { u, l, j: PMUsual.judge(q.v, u, l?.v), bus, days: USU.m ? PMUsual.days(USU.m, id, Date.now(), wknd()) : 0 }; }
  // What is known of the road under a tapped point: its limit, and the speed measured on it beside the usual
  function pickOpen(p) {
    if (!ST.ov.traf && !ST.ov.lim || typeof PMUsual === 'undefined') return ''; const out = [], lc = ST.ov.lim && LIM.get(PMUsual.square(p).k), r = lc?.l && PMUsual.here(lc.l, p, null, 30);
    if (ST.ov.lim) out.push(`<p class="tv-planline">${t('Limit', 'מהירות מותרת')}: ${r?.road && (r.road.f || r.road.b) ? `<b>${r.road.f && r.road.b && r.road.f.v !== r.road.b.v ? `${limSay(r.road.f)} / ${limSay(r.road.b)}` : limSay(r.road.f || r.road.b)}</b>${r.road.name ? `, <bdi>${esc(r.road.name)}</bdi>` : ''}${r.road.sign ? `. ${t('Changing signs there can say otherwise', 'שלטים מתחלפים שם עשויים להורות אחרת')}` : ''}${r.road.when ? `. ${t('At some hours', 'בשעות מסוימות')}: <bdi>${esc(r.road.when.slice(0, 80))}</bdi>` : ''}` : r?.two ? t('two roads lie here; zoom in and tap one', 'שתי דרכים כאן; יש להתקרב ולהקיש על אחת') : r?.road ? t('none written for this road', 'לא נרשמה לדרך זו') : lc?.busy ? t('asking…', 'שואל…') : t('no road here', 'אין כאן דרך')}</p>`);
    if (ST.ov.traf) { const q = cityNow().map(x => ({ x, d: x.pts ? PMRoads.on(x.pts, p, 60)?.off ?? 1e9 : PMTravel.meters(p, x) })).filter(x => x.d < (x.x.pts ? 60 : 600)).sort((a, b) => a.d - b.d)[0]?.x; if (q) { const w = weigh(q), by = REGS[CITY.reg]?.(); out.push(`<p class="tv-planline">${t('Measured', 'נמדד')}: <b${w.j?.k === 'slow' ? ' class="tv-late"' : ''}><bdi>${fmtSpeed(q.v)}</bdi></b>${q.name ? `, <bdi>${esc(q.name)}</bdi>` : ''}. ${w.u ? `${t('Usual at this hour', 'הרגיל בשעה זו')}: <bdi>${fmtSpeed(w.u.v)}</bdi> (${t(`${w.u.days} days`, `${w.u.days} ימים`)})` : w.l ? `${t('Limit', 'מהירות מותרת')}: ${limSay(w.l)}. ${t(`What is usual is not known yet (${w.days} of 3 days)`, `הרגיל עוד לא ידוע (${w.days} מתוך 3 ימים)`)}` : t(`What is usual at this hour is not known yet (${w.days} of 3 days)`, `הרגיל בשעה זו עוד לא ידוע (${w.days} מתוך 3 ימים)`)}. ${w.bus.k === 'agree' ? `<b>${t(`${w.bus.n} bus${w.bus.n > 1 ? 'es' : ''} there tell the same`, w.bus.n > 1 ? `${w.bus.n} אוטובוסים שם מעידים כך` : 'אוטובוס אחד שם מעיד כך')}</b>` : w.bus.k === 'doubt' ? `<b class="tv-late">${t('Buses there move faster: the sensor may be wrong', 'אוטובוסים שם נוסעים מהר יותר: ייתכן שהחיישן טועה')}</b>` : t('One source only', 'מקור אחד בלבד')}. <span class="dim"><bdi>${esc(fmtTime(q.t))}</bdi>, ${by?.[0] || ''}</span></p>`); } }
    return out.join('');
  }
  // Asks for buses and road sensors round a point, wherever someone gives them openly
  function openSoon(c) {
    if (ST.quiet) return;
    usuSoon(); const reg = openReg(c); if (reg !== CITY.reg) { CITY.reg = reg; CITY.l = null; CITY.at = 0; CITY.err = 0; }
    if (navigator.onLine === false || document.hidden) return; const now = Date.now(), done = () => { scheduleDraw(); if (host().view === 'map') updateMapDom(true); };
    if (host().busFeed && typeof PM_BUS !== 'undefined' && !BUS.busy) { const fs = PMBus.feedsAt(PM_BUS, c.lat, c.lon), key = fs.map(f => f[1]).join(), moved = key !== BUS.key; if (fs.length && (moved || now - BUS.at > 25000)) { BUS.key = key; BUS.busy = true; BUS.at = now; if (moved) BUS.l.clear(); BUS.feeds = fs.map(f => f[0]);
      Promise.all(fs.map(f => host().busFeed(f[1]).then(l => { BUS.ok = Date.now(); BUS.err = 0; for (const q of l) if (Date.now() - q.t < 300000 && Math.abs(q.lat - c.lat) < .6 && Math.abs(q.lon - c.lon) < .8) { const k = `${f[1]}|${q.id}`, was = BUS.l.get(k); BUS.l.set(k, { ...q, by: f[0], tr: PMBus.add(was?.tr || [], q) }); } }, () => { BUS.err = Date.now(); }))).then(() => { for (const [k, q] of BUS.l) if (Date.now() - q.t > 300000) BUS.l.delete(k); BUS.busy = false; learned(); done(); }); } else if (!fs.length) { BUS.key = ''; BUS.feeds = []; BUS.l.clear(); } }
    if (reg && !CITY.busy && now - CITY.at > 120000) { CITY.busy = true; CITY.at = now; ({ ny: () => host().citySpeeds(), mn: () => host().stateSpeeds('MN'), fi: () => host().finSpeeds() })[reg]().then(l => { if (CITY.reg === reg) { CITY.l = l; CITY.err = 0; } }, () => { if (CITY.reg === reg) CITY.err = Date.now(); }).then(() => { CITY.busy = false; learned(); done(); }); }
  }
  // The measured roads that are still fresh
  const cityNow = () => (CITY.l || []).filter(q => Date.now() - q.t < (REGS[CITY.reg]?.()[2] || 1200000));
  // Draws measured roads and moving buses
  function drawOpen(g, toPx, w, h, rot) {
    openSoon(mapCenter(baseSpot())); g.save(); g.lineJoin = g.lineCap = 'round'; const used = []; const free = (x, y) => { if (used.some(u => Math.abs(u[0] - x) < 58 && Math.abs(u[1] - y) < 24)) return false; used.push([x, y]); return true; };
    for (const q of cityNow()) { const l = (q.pts || [q]).map(p => toPx(p.lat, p.lon)); if (!l.some(([x, y]) => x > -40 && y > -40 && x < w + 40 && y < h + 40)) continue; const W_ = weigh(q), col = JC[W_.j?.k] || '#8ec5ff', odd = W_.bus?.k === 'doubt';
      if (q.pts) for (const [c, lw] of [['#0e0e0d', 7], [col, 4]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(odd && c === col ? [7, 7] : []); g.beginPath(); l.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } else { g.fillStyle = col; g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.beginPath(); g.arc(l[0][0], l[0][1], 6, 0, 7); g.fill(); g.stroke(); } g.setLineDash([]);
      const m = l.filter(([x, y]) => x > 30 && y > 60 && x < w - 30 && y < h - 20), p = m[m.length >> 1]; if (p && ST.zoom >= (q.pts ? 11 : 9)) { const y = p[1] + (q.pts ? 0 : q.dir === 2 ? 18 : -18); if (free(p[0], y)) drawPill(g, `\u2068${fmtSpeed(q.v)}\u2069`, p[0], y, w, h, { bg: 'rgba(14,14,13,.92)', border: col, fg: '#f0efea', boxH: 18 }); } }
    for (const q of BUS.l.values()) { const [x, y] = toPx(q.lat, q.lon); if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue; const p = PMBus.pace(q.tr), v = p?.v, ub = v != null && q.dir != null && USU.m && typeof PMUsual !== 'undefined' ? PMUsual.usual(USU.m, PMUsual.cell(q.lat, q.lon, q.dir), Date.now(), wknd()) : null, col = v == null ? '#8a8780' : ub ? JC[PMUsual.judge(v, ub)?.k] || '#2bc82b' : v < 2 ? '#ff2323' : v < 5 ? '#ffd23f' : '#2bc82b'; g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = '#0e0e0d'; g.lineWidth = 1.5; if (q.dir != null) { g.rotate((q.dir + rot) * Math.PI / 180); g.beginPath(); g.moveTo(0, -9); g.lineTo(5.5, 6); g.lineTo(-5.5, 6); g.closePath(); } else { g.beginPath(); g.arc(0, 0, 5, 0, 7); } g.stroke(); g.fill(); g.restore();
      if (v != null && ST.zoom >= 14 && free(x, y - 18)) drawPill(g, `${q.line ? `\u2068${q.line}\u2069 ` : ''}\u2068${fmtSpeed(v)}\u2069`, x, y - 18, w, h, { bg: 'rgba(14,14,13,.92)', border: col, fg: '#f0efea', boxH: 18 }); }
    g.restore();
  }
  // What is measured here with no key, and by whom
  function openHtml(c) {
    const n = cityNow().length, old = (CITY.l || []).length - n, tri = k => `<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 1L12 13H2Z" fill="${k}"/></svg>`, P = [];
    if (BUS.feeds.length) P.push(`<div class="tv-leg"><span>${tri('#2bc82b')}${t('bus, over', 'אוטובוס, מעל')} <bdi>${fmtSpeed(5)}</bdi>${''}</span><span>${tri('#ffd23f')}${t('slower', 'איטי')}</span><span>${tri('#ff2323')}${t('barely moving', 'כמעט עומד')}</span><span>${tri('#8a8780')}${t('not known yet', 'עוד לא ידוע')}</span></div><p class="small dim">${t('Buses: their own places, and their pace over the last five minutes, stops included. So a slow bus may only be at a stop, but where buses move well the road is open. From', 'אוטובוסים: מקומם שלהם, וקצבם בחמש הדקות האחרונות, כולל תחנות. לכן אוטובוס איטי אולי רק עומד בתחנה, אבל במקום שאוטובוסים נעים היטב הדרך פתוחה. מאת')} <bdi>${BUS.feeds.map(esc).join(', ')}</bdi>.</p>`);
    else P.push(`<p class="small dim">${t('No open bus feed is known here.', 'אין כאן מקור פתוח ידוע של אוטובוסים.')}</p>`);
    const by = REGS[openReg(c)]?.(); if (by) P.push(`<div class="tv-leg">${[['open', t('as usual', 'כרגיל')], ['heavy', t('slower than usual', 'איטי מן הרגיל')], ['slow', t('less than half', 'פחות ממחצית')]].map(([k, n_]) => `<span><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><path d="M0 6H30" stroke="#000" stroke-width="7"/><path d="M0 6H30" stroke="${JC[k]}" stroke-width="5"/></svg>${n_}</span>`).join('')}<span><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><path d="M0 6H30" stroke="#8ec5ff" stroke-width="5"/></svg>${t('measured, usual not known', 'נמדד, הרגיל לא ידוע')}</span></div><p class="small dim">${CITY.l ? `${by[1]}: ${t(`${n} readings of the last minutes`, `${n} מדידות מן הדקות האחרונות`)}${old > 0 ? `; ${t(`${old} older ones are not drawn`, `${old} ישנות יותר אינן מצוירות`)}` : ''}. ${by[0]}.` : CITY.err ? `${by[1]}: ${t('no answer', 'אין מענה')}.` : `${by[1]}…`}</p>`);
    P.push(`<p class="small dim">${t('What is usual is learned on this phone, for each road, each hour, workdays and weekends apart, while this layer is open, and is told only after three days. Before that a road is held against its speed limit, where one is known. Dashed: the buses there tell otherwise than the sensor. Hold a finger on a road to see how sure it is.', 'הרגיל נלמד בטלפון זה, לכל דרך ולכל שעה, ימי חול וסופי שבוע לחוד, בזמן שהשכבה פתוחה, ונאמר רק אחרי שלושה ימים. לפני כן הדרך נמדדת מול המהירות המותרת, אם היא ידועה. קו מקווקו: האוטובוסים שם מעידים אחרת מן החיישן. להחזיק אצבע על דרך כדי לראות עד כמה זה בטוח.')}</p>`); return P.join('');
  }
  // the point under the finger: the speed that was measured on the road there
  function pickTraf(p) {
    if (!ST.ov.traf || !TF.key) return ''; const k = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`; let q = TF.spots.get(k); if (!q || Date.now() - q.at > 90000) { q = { at: Date.now(), r: undefined }; TF.spots.set(k, q); if (TF.spots.size > 60) TF.spots.delete(TF.spots.keys().next().value); trafAsk(p).then(r => { q.r = r; }, () => { q.r = false; }).then(() => { if (host().view === 'map' && ST.pick) render(); }); }
    const r = q.r, say = x => `<p class="tv-planline">${t('Traffic', 'תנועה')}: ${x}</p>`; if (r === undefined) return say(t('asking…', 'שואל…')); if (r === false) return say(`<b class="tv-late">${t('TomTom did not answer', 'TomTom לא ענו')}</b>`); if (!r || r.far != null && r.far > 60) return say(t('no measured road here', 'אין כאן דרך נמדדת')); if (r.shut) return say(`<b class="tv-late">${t('closed', 'סגור')}</b>`);
    return say(`<b${r.free && r.v < r.free * .5 ? ' class="tv-late"' : ''}><bdi>${fmtSpeed(r.v)}</bdi></b>${r.free ? `, ${t('when clear', 'כשפנוי')} <bdi>${fmtSpeed(r.free)}</bdi>` : ''}${r.sure != null && r.sure < .7 ? `. ${t('Partly from its usual hours, not all measured now', 'בחלקו מן השעות הרגילות, לא הכול נמדד עכשיו')}` : ''} <span class="dim"><bdi>${esc(fmtTime(q.at))}</bdi>, TomTom</span>`);
  }
  // The loss of the GPS makes no event of its own, so it is looked for
  { let was = null; const look = setInterval(() => { if (document.hidden || host().view !== 'map') return; const k = !!baseSpot().saved; if (k !== was) { was = k; scheduleDraw(); updateMapDom(true); } }, 3000); look.unref?.(); }
  { const beat = setInterval(() => { if (host().view !== 'map' || document.hidden) return; if (ST.ov.traf) scheduleDraw(); updateMapDom(true); }, 30000); beat.unref?.(); /* the tests, in Node, may end */ }

  const WXM = { rad: null, radAt: 0, radErr: false, wind: new Map() };
  // the paths of storms: the strong ones that NOAA follows, and the rain nearest to you, each with its hours (src/storm-core.js)
  const STP = { l: [], at: 0, busy: false };
  // Asks for the paths of strong storms, at most every two minutes
  function stormSoon() { if (!host().stormPaths || STP.busy || Date.now() - STP.at < 120000) return; STP.busy = true; STP.at = Date.now(); host().stormPaths().then(l => { STP.l = l; }, () => {}).then(() => { STP.busy = false; scheduleDraw(); if (host().view === 'map') updateMapDom(true); }); }
  // Draws the path of each storm
  function drawStorms(g, toPx) { stormSoon(); if (typeof PMStorm === 'undefined') return; for (const q of STP.l) if (Date.now() - q.t < 1500000) PMStorm.draw(g, (a, b) => toPx(a, b), q, x => fmtTime(x), { size: 13, w: 2.5, col: q.near && q.near.km < 8 && q.near.min < 60 ? '#ffb4a8' : '#ffffff' }); if (SC.hand && Date.now() - SC.hand.t < 54e5) PMStorm.draw(g, (a, b) => toPx(a, b), SC.hand, x => fmtTime(x), { size: 14, w: 4 }); }
  // A storm that comes near within an hour and a half, as a small label
  const stormChip = () => { const n = STP.l.filter(q => q.near && q.near.km < 12 && q.near.min < 90 && q.near.t > Date.now()).sort((a, b) => a.near.t - b.near.t)[0]; return n ? `<span class="tv-chip warn">${t(n.any ? 'Storm here about' : 'Rain here about', n.any ? 'סופה כאן בערך ב־' : 'גשם כאן בערך ב־')} <bdi>${esc(fmtTime(n.near.t))}</bdi></span>` : ''; };
  // ---------- the radar in its own blocks (src/scope-core.js) ----------
  const SC = { now: null, old: null, src: '', id: '', at: 0, busy: false, err: '', p: null, tiles: new Map(), v: null, hand: null }; // now, old: two sweeps; v: the way of the rain round you; hand: the path that was asked for with a finger
  // Asks for the sweep that covers the middle of the map, and for one some ten minutes older. True when there is one to draw
  function scopeSoon(c) {
    if (!host().scope) return false; const far = !SC.p || PMScope.dist(SC.p, c) > (SC.now?.rays ? 120 : 250);
    if (!ST.quiet && !SC.busy && (far || Date.now() - SC.at > (SC.err ? 60000 : 150000))) { SC.busy = true; host().scope(c).then(r => { SC.now = r.now; SC.old = r.old; SC.src = r.src; SC.err = ''; SC.v = null; SC.tiles.clear(); }, e => { SC.err = String(e.message || e); if (far || SC.now && Date.now() - SC.now.t > 18e5) SC.now = null; }).then(() => { SC.p = c; SC.at = Date.now(); SC.busy = false; scheduleDraw(); if (host().view === 'map') updateMapDom(true); }); }
    return !!SC.now && !far;
  }
  // One square of the map painted from the sweep. At most two new ones each time, so that the map stays quick
  function scopeTile(s, z, tx, ty) {
    const n = 2 ** z, k = `${s.t}/${z}/${tx}/${ty}`, hit = SC.tiles.get(k); if (hit) return hit; if (ty < 0 || ty >= n) return null; if (SC.slow > 1) { scheduleDraw(); return null; } SC.slow = (SC.slow || 0) + 1; if (SC.slow === 1) setTimeout(() => { SC.slow = 0; scheduleDraw(); }, 0);
    const c = document.createElement('canvas'), N = 512; c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N), any = PMScope.paint(s, z, ((tx % n) + n) % n, ty, N, d.data), e = { img: any ? c : null }; if (any) g.putImageData(d, 0, 0); if (SC.tiles.size > 60) SC.tiles.delete(SC.tiles.keys().next().value); SC.tiles.set(k, e); return e;
  }
  // The way of the rain round a place, worked out once for each sweep and each place
  function rainWay(p) { if (!SC.now || !SC.old) return null; if (SC.v && SC.v.t === SC.now.t && PMScope.dist(SC.v.p, p) < 15) return SC.v.v; const v = PMScope.motion(SC.old, SC.now, p); SC.v = { t: SC.now.t, p: { lat: p.lat, lon: p.lon }, v }; return v; }
  // What the next hour brings where you are: null when the sweep does not reach you
  function comesHere() { const p = baseSpot(); if (!SC.now || Date.now() - SC.now.t > 15e5 || PMScope.at(SC.now, p.lat, p.lon) === undefined) return null; const v = rainWay(p); return { v, ...(v ? PMScope.comes(SC.now, v, p) : { now: PMScope.at(SC.now, p.lat, p.lon) ?? null, on: null }) }; }
  // How strong, in words
  const FORCE = { light: () => t('light rain', 'גשם קל'), rain: () => t('rain', 'גשם'), heavy: () => t('heavy rain', 'גשם חזק'), core: () => t('very heavy rain, maybe hail', 'גשם חזק מאוד, אולי ברד') };
  // Over the map: when it reaches you
  function comeChip() { const q = comesHere(); if (!q || q.on == null || q.on - Date.now() < 12e4) return ''; const k = PMScope.force(q.top); return `<span class="tv-chip${k === 'light' ? '' : ' warn'}">${t(`${FORCE[k]()} here about`, `${FORCE[k]()} כאן בערך ב־`).replace(/^./, c => c.toUpperCase())} <bdi>${esc(fmtTime(q.on))}</bdi></span>`; }
  // The same in full, for the sheet of layers
  function comesSay() {
    const q = comesHere(); if (!q) return ''; if (!q.v) return `<p>${q.now >= 20 ? t('There is rain over you now. Which way it goes cannot be told yet.', 'יורד כעת גשם מעליך. עדיין לא ניתן לומר לאן הוא הולך.') : t('No rain near you whose way could be told.', 'אין בסביבתך גשם שניתן לומר לאן הוא הולך.')}</p>`;
    const go = `${t('It goes', 'הוא הולך')} ${cardinal(PMStorm.brg(q.v))}, <bdi>${fmtSpeed(PMStorm.speed(q.v) / 3.6)}</bdi>.`; return `<p>${q.on == null ? t('If it goes on as it goes, no rain passes over you in the next hour.', 'אם ימשיך כפי שהוא, לא יעבור מעליך גשם בשעה הקרובה.') : `${q.on - Date.now() < 12e4 ? t('It rains over you now', 'יורד גשם מעליך כעת') : `${t('It reaches you about', 'יגיע אליך בערך ב־')} <b><bdi>${esc(fmtTime(q.on))}</bdi></b>`}: ${FORCE[PMScope.force(q.top)]()}, ${t('strongest about', 'החזק ביותר בערך ב־')} <bdi>${esc(fmtTime(q.topAt))}</bdi>${q.off ? `, ${t('over by about', 'נגמר בערך ב־')} <bdi>${esc(fmtTime(q.off))}</bdi>` : ''}.`} ${go}</p>`;
  }
  // Under the layer: which radar, when, what it says for you, and the colors
  function radarHtml() {
    const s = SC.now, l = []; for (let z = 5; z < 75; z += 2.5) l.push(`<i style="background:rgb(${PMScope.color(z).slice(0, 3)})"></i>`);
    return `${comesSay()}<p class="small dim">${s ? `${esc(SC.src)}, <bdi>${esc(fmtTime(s.t))}</bdi>. ${s.rays ? t('Each block is what the radar measured there: half a degree wide and 250 m long.', 'כל ריבוע הוא מה שהמכ״ם מדד שם: חצי מעלה רוחב ו־250 מ׳ אורך.') : t('Blocks of about one kilometer.', 'ריבועים של כקילומטר.')}` : WXM.rad ? `${t('Radar', 'מכ״ם')}: ${esc(WXM.rad.src)}` : ''}</p><div class="rs-scale" aria-hidden="true">${l.join('')}</div><div class="rs-nums"><span>5</span><span>20</span><span>35</span><span>50</span><span>65 dBZ</span></div><p class="small dim">${t('Hold a finger on a storm and press “Where does it go” to see its path with the hours. Storms turn, grow and die, so nothing is told beyond an hour.', 'החזק אצבע על סופה ולחץ ״לאן היא הולכת״ כדי לראות את נתיבה עם השעות. סופות פונות, גדלות ונעלמות, ולכן דבר אינו נאמר מעבר לשעה.')}</p>`;
  }
  // The storm under a finger. Its own radar is asked for when the sweep on the phone does not reach there: zoomed far out the map shows the picture of the whole country, and no sweep is loaded.
  const HIT = { k: '', busy: false, say: '', bad: false };
  const hitKey = p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  async function pathFrom(p) {
    const k = hitKey(p), end = (say, bad) => { if (HIT.k !== k) return; Object.assign(HIT, { busy: false, say, bad: !!bad }); if (host().view === 'map') render(); };
    Object.assign(HIT, { k, busy: true, say: '', bad: false }); render();
    // what a fingertip covers: 24 points of the screen, in km; at least 15 km, since a storm is not a point, and no more than 60
    const tip = Math.min(60, Math.max(15, 24 * 156.543 * Math.cos(p.lat * Math.PI / 180) / 2 ** ST.zoom)), fresh = SC.now && Date.now() - SC.now.t < 15e5 && PMScope.at(SC.now, p.lat, p.lon) !== undefined;
    let now = fresh ? SC.now : null, old = fresh ? SC.old : null, lost = false; if (!now && host().scope) try { const r = await host().scope({ lat: p.lat, lon: p.lon }); now = r.now; old = r.old; } catch (e) { lost = true; }
    const at = now && PMScope.wet(now, p, tip); let v = at && old ? PMScope.motion(old, now, at, 40) || PMScope.motion(old, now, at, 80) : null, from = at, t0 = now?.t, by = 'sweep';
    if (!v && host().stormCells) { const l = await host().stormCells().catch(() => []), c = l.map(q => ({ q, d: PMScope.dist(q, p) })).sort((a, b) => a.d - b.d)[0]; if (c && c.d <= Math.max(40, tip)) { v = c.q; from = at || c.q; t0 = c.q.t; by = 'cell'; } }
    if (HIT.k !== k) return; // another point was pressed meanwhile
    if (!v) return end(!host().scope ? t('Weather is switched off in Settings.', 'מזג האוויר כבוי בהגדרות.') : lost ? t('The radar did not answer. Try again in a minute.', 'המכ״ם לא ענה. נסה שוב בעוד דקה.') : at ? t('There is rain here, but two sweeps of the radar are not alike enough to tell its way.', 'יורד כאן גשם, אך שתי סריקות של המכ״ם אינן דומות דיין כדי לומר לאן הוא הולך.') : t(`The radar sees no rain within ${fmtDist(tip * 1000)} of this point.`, `המכ״ם אינו רואה גשם עד ${fmtDist(tip * 1000)} מהנקודה.`), true);
    const q = { lat: from.lat, lon: from.lon, e: v.e, n: v.n, t: t0, by }, n = PMStorm.near(q, baseSpot()), still = PMStorm.speed(q) < 3; SC.hand = { ...q, near: n }; ST.ov.rain = true; saveJson(LS_OV, ST.ov);
    const go = still ? t('It hardly moves.', 'היא כמעט אינה זזה.') : `${t('It goes', 'הוא הולך')} ${cardinal(PMStorm.brg(q))}, <bdi>${fmtSpeed(PMStorm.speed(q) / 3.6)}</bdi>.`;
    const me = still ? '' : !n || n.min > 90 ? t('It does not come toward you.', 'היא אינה באה לעברך.') : n.km < 3 ? t(`It passes over you about ${fmtTime(n.t)}.`, `היא עוברת מעליך בערך ב־${fmtTime(n.t)}.`) : t(`Nearest to you about ${fmtTime(n.t)}: ${fmtDist(n.km * 1000)} away.`, `הכי קרוב אליך בערך ב־${fmtTime(n.t)}: במרחק ${fmtDist(n.km * 1000)}.`);
    end(`${go} ${me}`); if (!still) { ST.follow = false; showLine([q, ...PMStorm.ticks(q)]); ST.byHand = true; render(); } // near enough to read the hours on the line
  }
  const hitHtml = p => (HIT.k !== hitKey(p) ? '' : `<p class="tv-planline" role="status" id="tv-hit">${HIT.busy ? t('Asking the radar…', 'שואל את המכ״ם…') : HIT.bad ? `<b class="tv-late">${HIT.say}</b>` : `<b>${HIT.say}</b>`}</p>`);

  // ---------- clouds from space ----------
  const CL = { u: null, max: 6, t: null, src: '', k: '', at: 0, busy: false, err: '' };
  // The satellite that stands over this part of the earth, and its newest picture
  function cloudSoon(c) { if (!host().clouds) return null; const k = host().clouds.which(c.lon); if (!ST.quiet && !CL.busy && (CL.k !== k || Date.now() - CL.at > (CL.err ? 60000 : 600000))) { CL.busy = true; host().clouds(k).then(r => { Object.assign(CL, r, { err: '' }); }, e => { CL.err = String(e.message || e); if (CL.k !== k) { CL.u = null; CL.t = null; } }).then(() => { CL.k = k; CL.at = Date.now(); CL.busy = false; scheduleDraw(); if (host().view === 'map') updateMapDom(true); }); } return CL.u && CL.k === k ? CL : null; }
  // Asks which radar picture is the newest, every five minutes
  function radarSoon() { if (!host().radar || Date.now() - WXM.radAt < 300000) return; WXM.radAt = Date.now(); host().radar().then(r => { WXM.rad = r; WXM.radErr = !r; scheduleDraw(); if (host().view === 'map') updateMapDom(true); }).catch(() => { WXM.radErr = true; WXM.radAt = Date.now() - 240000; if (host().view === 'map') updateMapDom(true); }); }
  /** The wind forecast for a place at a moment: {ws km/h, wd degrees it comes from, wg}. Undefined while it is asked for, null when there is none. */
  function windAt(p, ms = Date.now()) {
    if (!host().wind) return null; const k = `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`; let q = WXM.wind.get(k);
    if (!q || Date.now() - q.at > 1800000) { q = { at: Date.now(), l: q?.l }; WXM.wind.set(k, q); host().wind(+p.lat.toFixed(2), +p.lon.toFixed(2)).then(l => { q.l = l; }, () => { q.l ??= null; q.at = Date.now() - 1740000; }).then(() => { scheduleDraw(); if (host().view === 'map') { updateMapDom(true); if (ST.pick || ST.mapDrawer === 'route') render(); } }); }
    if (!q.l) return q.l; let b = null; for (const x of q.l) if (Number.isFinite(x.ws) && Number.isFinite(x.wd) && (!b || Math.abs(x.t - ms) < Math.abs(b.t - ms))) b = x; return b && Math.abs(b.t - ms) <= 3600000 ? b : null;
  }
  // The wind in words
  const windWords = q => `${t('Wind', 'רוח')} <bdi>${fmtSpeed(q.ws / 3.6)}</bdi> ${t('from', 'מ־')}${he() ? '' : ' '}${cardinal(q.wd)}`;
  // Draws the wind as a small arrow
  function drawWind(g, gx, gy, rotDeg, spot) {
    const q = windAt(spot); if (!q || q.ws < 1) return; const a = (q.wd + 180 + rotDeg - 90) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
    for (const [col, lw] of [['rgba(14,14,13,.75)', 7], ['#ffffff', 3]]) { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; for (const r of [34, 58, 82, 106]) { const x = gx + ux * r, y = gy + uy * r, s = 5 + r / 11; g.beginPath(); g.moveTo(x - ux * s * .7 - uy * s, y - uy * s * .7 + ux * s); g.lineTo(x, y); g.lineTo(x - ux * s * .7 + uy * s, y - uy * s * .7 - ux * s); g.stroke(); } }
  }

  // Whom the map leads to: a chosen place, or back to where the way began.
  function navTarget(spot, guide) {
    const way = planNav(spot);
    if (way) return way;
    const tgt = targetWpt();
    if (tgt) return { name: tgt.name, lat: tgt.lat, lon: tgt.lon, m: PMTravel.meters(spot, tgt), brg: PMTravel.bearingTo(spot, tgt) };
    if (ST.traceBack && guide.ok) return { name: t('Start', 'ההתחלה'), lat: guide.start.lat, lon: guide.start.lon, m: guide.directM, brg: guide.directBearing, trailM: guide.fromTrack ? guide.trailM : null };
    return null;
  }
  const aimed = () => !ST.follow && ST.byHand; // moved by hand, so the middle of the map is meant; after the app itself fits the way on the screen, you still are
  const guideNow = spot => PMTravel.returnGuide(ST.rec.pts, spot, { origin: ST.sessionStart, headingDeg: activeHeading(spot), mode: ST.mode });
  // How far to turn from the way one faces: right is above zero
  const turnTo = (brg, hdg) => (Number.isFinite(brg) && Number.isFinite(hdg) ? ((brg - hdg + 540) % 360) - 180 : null);
  // That turn in words
  const turnWords = (d, mil) => {
    if (d == null) return t('No compass direction yet', 'אין עדיין כיוון מהמצפן');
    if (Math.abs(d) <= 3) return t('Straight ahead', 'ישר לפניך');
    const a = mil ? `${Math.round(Math.abs(d) * 6400 / 360)} ${t('mils', 'אלפיות')}` : `${Math.round(Math.abs(d))}°`;
    return d > 0 ? t(`Turn right ${a}`, `פנה ימינה ${a}`) : t(`Turn left ${a}`, `פנה שמאלה ${a}`);
  };
  // The grid in two parts: its square, and the place inside it
  const gridParts = mgrs => { const p = String(mgrs || '—').trim().split(/\s+/); return p.length >= 3 ? [p.slice(0, 2).join(' '), p.slice(2).join(' ')] : ['', p.join(' ')]; };

  /** Light left at a place: {k: 'day' to sunset | 'dusk' to the end of civil twilight, sun 6 degrees down | 'night' to the first light, ms: when, left: ms} */
  function lightLeft(spot, now = Date.now()) {
    const alt = ms => PMTravel.sunAlt(spot.lat, spot.lon, ms), cross = (h, up, from, till) => PMTravel.sunCross(spot.lat, spot.lon, h, up, from, till), DAY = 86400000;
    const a = alt(now), sh = cross(PMTravel.EDGE, false, now, now + DAY), nz = cross(PMTravel.EDGE, true, now, now + DAY);
    if (sh && (!nz || sh < nz)) return { k: 'day', ms: sh, left: sh - now }; if (a >= -6 && a < 5) { const d = cross(-6, false, now, now + 10800000); if (d && (!nz || d < nz)) return { k: 'dusk', ms: d, left: d - now }; } const f = a < -6 ? cross(-6, true, now, now + 86400000) : nz; return f ? { k: a < -6 ? 'night' : 'dawn', ms: f, left: f - now } : null;
  }
  let lightAt = '', lightIs = null;
  // The daylight that is left, for the strip under the map; reckoned three times a minute
  function lightNow(spot) { const k = `${spot.lat.toFixed(2)},${spot.lon.toFixed(2)},${Math.floor(Date.now() / 20000)}`; if (k !== lightAt) { lightAt = k; lightIs = lightLeft(spot); } return lightIs; }
  // The same, with its name, for the strip one sees while led somewhere
  function lightCell(spot) { const q = lightNow(spot); if (!q) return [t('Daylight', 'אור יום'), '—']; const v = fmtMin(q.left / 1000); return [{ day: `${t('Daylight, to sunset', 'אור יום, עד השקיעה')} ${fmtTime(q.ms)}`, dusk: `${t('Last light, to', 'אור אחרון, עד')} ${fmtTime(q.ms)}`, night: `${t('Dark, first light', 'חושך, אור ראשון')} ${fmtTime(q.ms)}`, dawn: `${t('Sunrise', 'הזריחה')} ${fmtTime(q.ms)}` }[q.k], v]; }
  // Back to the page More, when the sheet that was closed had been opened there
  function toMore() { if (ST.from !== 'hub') return false; ST.from = ''; host().goPage?.('travel/hub', true); return true; }
  // What is left of the whole way, in the one line under the next turn
  const navLeft = nav => { const m = nav.leftM ?? nav.trailM; return m == null || Math.abs(m - nav.m) < 1 ? '' : `<bdi>${fmtDist(m)}</bdi> ${t('to go', 'נותרו')}`; };
  // While one is led somewhere: the bearing, what is left, and the light
  function mapStats(spot, nav) {
    const [sq, dig] = gridParts(datumOf(spot).mgrs);
    return [
      [t('Bearing, true', 'אזימוט אמיתי'), Number.isFinite(nav.brg) ? `${Math.round(nav.brg)}° ${cardinal(nav.brg)}` : '—'],
      nav.leftM != null ? [t('Left to go', 'נותר'), fmtDist(nav.leftM)] : nav.trailM != null ? [t('By your track', 'לאורך המסלול'), fmtDist(nav.trailM)] : [`${t('Grid', 'רשת')} ${sq}`, dig],
      lightCell(spot)
    ];
  }

  /*
   * What stands over the map: the limit on this road, and one line, the most urgent there is. Where there are more, a button tells how many and opens them.
   * How many aircraft there are, how old the radar is and the like is said under each layer (layerState).
   */
  function mapChips(spot, guide, nav) {
    const l = [], warn = s => l.push(`<span class="tv-chip warn">${s}</span>`), lim = limChip(spot) || '';
    if (UNDO.f && Date.now() < UNDO.till) l.push(`<button type="button" class="tv-chip" id="tv-undo">${UNDO.say} <b>${t('Undo', 'בטל')}</b></button>`);
    { const c = WATCH.chip(); if (c) l.push(c); } { const c = trustChip(); if (c) l.push(c); } { const k = DEEP.bad(); if (k) l.unshift(`<button type="button" class="tv-chip warn" data-rd-go="signed">${DEEP.warn(k)}</button>`); } if (HOLD.p) l.unshift(`<button type="button" class="tv-chip warn" data-rd-go="check">${t('PRACTICE: the GPS is wrong on purpose', 'תרגול: ה־GPS שגוי בכוונה')}</button>`);
    // twice the GPS circle: Android's holds only 68 times in 100
    if (PL.go != null && !spot.saved) { const off = planOff(spot); if (off > Math.max(50, 2 * (spot.acc || 0))) warn(`${t('Off the route by', 'מחוץ לדרך ב־')} <bdi>${fmtDist(off)}</bdi>`); }
    { const c = WATCH.sightChip(); if (c) l.push(c); } if (ST.ov.rain) { const c = comeChip() || stormChip(); if (c) l.push(c); } if (ST.ov.warn) { const c = warnChip(spot); if (c) l.push(c); }
    if (spot.saved) l.push(`<span class="tv-chip${spot.net ? '' : ' warn'}" id="${spot.net ? 'tv-bynet' : spot.raw ? 'tv-byraw' : spot.steps != null ? 'tv-bysteps' : spot.last ? 'tv-lost' : 'tv-saved'}"><bdi>${sourceSay(spot, true)}</bdi></span>`);
    else if (Number.isFinite(spot.acc) && spot.acc > 25) warn(`${t('Position good to', 'דיוק המיקום')} <bdi>±${fmtDist(spot.acc)}</bdi>`);
    if (ST.ov.rain && !SC.now && WXM.rad && Date.now() - WXM.rad.t > 1800000) warn(`${t('Old radar picture:', 'תמונת מכ״ם ישנה:')} <bdi>${esc(fmtTime(WXM.rad.t))}</bdi>`);
    if (ST.bare) return lim + (l.find(q => / warn"| bad"|tv-undo/.test(q)) || '');
    if (ST.lastMsg && ST.lastMsg !== ST.msgWas) { ST.msgWas = ST.lastMsg; ST.msgAt = Date.now(); setTimeout(() => { if (host().view === 'map') updateMapDom(true); }, 6200); }
    if (ST.lastMsg && Date.now() - (ST.msgAt || 0) < 6000) l.splice(l[0]?.includes('tv-undo') ? 1 : 0, 0, `<span class="tv-chip" role="status">${esc(ST.lastMsg)}</span>`);
    const more = l.length > 1 ? `<button type="button" class="tv-chip" id="tv-chips-more" aria-expanded="${!!ST.chipsAll}" aria-label="${ST.chipsAll ? t('Show less', 'הצג פחות') : t(`${l.length - 1} more`, `עוד ${l.length - 1}`)}">${ST.chipsAll ? '−' : `+${l.length - 1}`}</button>` : '';
    return lim + (ST.chipsAll ? l.join('') + more : (l[0] || '') + more) + (ST.ov.prov && !ST.mapDrawer && !quiet() && Object.keys(ST.sources).length ? keyHtml() : '');
  }
  // What the colors of the crossing mean: closed, only the dots; open, every source with its error, and a button that takes the crossing off the map
  function keyHtml() {
    const on = Object.entries(PROVC).filter(([k]) => ST.sources[k] || k !== 'radio' && k !== 'web'), dot = c => `<i style="background:${c}"></i>`; if (!ST.keyAll) return `<button type="button" class="tv-chip tv-key" id="tv-key" aria-expanded="false" aria-label="${t('What the colors mean', 'מה אומרים הצבעים')}">${on.map(([, c]) => dot(c)).join('')}</button>`;
    return `<button type="button" class="tv-chip tv-key open" id="tv-key" aria-expanded="true">${on.map(([k, c]) => { const p = ST.sources[k], ok = p && Date.now() - p.t < 60000; return `<span>${dot(c)}${{ gps: 'GPS', network: 'Wi-Fi', fused: t('Fused', 'משולב'), own: t('Raw', 'גולמי'), radio: t('Signals', 'אותות'), web: 'beaconDB' }[k]} <bdi>${ok ? `±${fmtDist(p.acc)}` : '—'}</bdi></span>`; }).join('')}</button><button type="button" class="tv-chip" id="tv-key-off">${t('Take it off the map', 'הסר מהמפה')}</button>`;
  }

  // ---------- clearing, and taking it back ----------
  const UNDO = { f: null, say: '', till: 0 }, LS_WIPED = 'pm-travel-wiped';
  // Says what was cleared, and for twelve seconds how to have it back
  function undoable(say, f) { UNDO.say = say; UNDO.f = f; UNDO.till = Date.now() + 12000; setTimeout(() => { if (Date.now() >= UNDO.till) { UNDO.f = null; if (host().view === 'track') render(); else if (host().view === 'map') updateMapDom(true); } }, 12100); }
  // Takes the route off the map
  function wipeRoute() { const was = { pts: PL.pts, like: PL.like, mode: PL.mode }; PL.pts = []; PL.like = null; PL.on = false; PL.go = null; if (/^(route|ways|legs)$/.test(ST.mapDrawer)) ST.mapDrawer = ''; undoable(t('Route cleared.', 'הדרך נמחקה.'), () => { Object.assign(PL, was); planChanged(true); }); planChanged(true); render(); }
  // Takes the recorded track off the phone. What the phone wrote down itself up to now is not read in again
  function wipeTrack() { if (ST.recording) return; const pts = ST.rec.pts.slice(), from = ST.sessionStart; ST.rec.clear(); saveTrack(); ST.sessionStart = null; ST.traceBack = false; saveJson(LS_WIPED, pts.reduce((m, p) => Math.max(m, p.t || 0), 0)); undoable(t('Track cleared.', 'המסלול נמחק.'), () => { ST.rec.pts.push(...pts); ST.sessionStart = from; saveJson(LS_WIPED, 0); saveTrack(); }); render(); }

  // A point on the map, or your own place, as others need to hear it
  function placeText(p) {
    const u = typeof PMMgrs !== 'undefined' ? PMMgrs.toUtm(p.lat, p.lon) : null;
    const acc = p.me && Number.isFinite(p.acc) ? p.acc : null;
    return [
      p.me ? t('My position', 'המיקום שלי') : t('Point on the map', 'נקודה במפה'),
      u ? `MGRS / USNG: ${PMMgrs.formatMgrs(u, acc || 8)}` : '',
      `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`,
      `${PMTravel.formatDMS(p.lat, true)} ${PMTravel.formatDMS(p.lon, false)}`,
      'WGS 84',
      p.me ? [acc != null ? `±${Math.round(acc)} m` : '', p.saved ? `${t('not a live GPS position:', 'לא מיקום GPS חי:')} ${sourceSay(p)}` : '', p.t ? new Date(p.t).toISOString().slice(0, 16) + 'Z' : ''].filter(Boolean).join(' · ') : ''
    ].filter(Boolean).join('\n');
  }
  // The sheet of a tapped point
  function pickHtml(spot) {
    const p = ST.pick.me ? { ...spot, me: true } : ST.pick;
    const u = typeof PMMgrs !== 'undefined' ? PMMgrs.toUtm(p.lat, p.lon) : null;
    const m = p.me ? 0 : PMTravel.meters(spot, p), b = p.me ? null : PMTravel.bearingTo(spot, p), hdg = activeHeading(spot);
    const act = (...l) => { const b = l.filter(Boolean); return b.length ? `<div class="tv-acts">${b.join('')}</div>` : ''; }, but = (id, name) => `<button type="button" ${id}>${name}</button>`, part = (name, body) => (body ? `<h4>${name}</h4>${body}` : '');
    const wind = windAt(p), where = p.me ? (p.saved ? sourceSay(p) : Number.isFinite(p.acc) ? t(`GPS good to ±${Math.round(p.acc)} m`, `דיוק GPS: ±${Math.round(p.acc)} מ׳`) : '') : `<bdi>${fmtDist(m)}</bdi>, <bdi>${Math.round(b)}° ${cardinal(b)}</bdi>${hdg != null ? `. ${turnWords(turnTo(b, hdg))}` : ''}`;
    // Above: what the point is and the three things most done with it. That much stays when the sheet is pulled down. Below, to scroll: all the rest, by what it is for.
    return `<div class="tv-sheet-head"><div><h3>${p.me ? t('Your position', 'המיקום שלך') : p.name ? `<bdi>${esc(p.name)}</bdi>` : t('This point', 'הנקודה')}</h3><p class="tv-pickway">${where}</p></div><button type="button" class="tv-ib" id="tv-pick-x" aria-label="${t('Close', 'סגור')}">${ico('x')}</button></div>
      <div class="tv-acts">${p.me ? '' : `<button type="button" class="pri" id="tv-pick-go">${t('Go to it', 'נווט')}</button>`}<button type="button" id="tv-pick-save">${t('Mark', 'סמן')}</button><button type="button" ${p.me ? 'class="pri" ' : ''}id="tv-pick-share">${t('Share', 'שתף')}</button></div>
      <div class="tv-map-drawer" id="tv-map-drawer">
      <div class="tv-pick" dir="ltr"><b>${esc(u ? PMMgrs.formatMgrs(u, p.me && p.acc || 8) : '—')}</b><span>${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</span><span>${esc(PMTravel.formatDMS(p.lat, true))} ${esc(PMTravel.formatDMS(p.lon, false))}</span>${p.me ? '' : `<span>${Math.round(b * 6400 / 360) % 6400} ${t('mils', 'אלפיות')}</span>`}</div>
      ${pickTraf(p)}${pickOpen(p)}${pickLand(p)}${p.me ? '' : seeHtml(p)}${wind ? `<p class="tv-planline">${windWords(wind)} (${t('forecast', 'תחזית')})</p>` : ''}
      ${p.me ? '' : `${hitHtml(p)}${ST.ov.rain ? act(but('id="tv-pick-storm"', t('Where does this storm go?', 'לאן הסופה הזאת הולכת?'))) : ''}
      ${part(t('Ways to it', 'דרכים אליה'), act(but('id="tv-pick-car"', t('By car', 'ברכב')), but('id="tv-pick-walk"', t('On foot', 'ברגל')), but('id="tv-pick-over"', t('Over open ground', 'בשטח פתוח'))))}
      ${part(t('On your route', 'בדרך שלך'), PL.pts.length > 1 ? act(but('data-tr-here="1"', t('Pass here', 'לעבור כאן')), but('data-tr-notroad="1"', t('Avoid this street', 'להימנע מהרחוב'))) : '')}
      ${spot.saved ? act(but('id="tv-pick-stand"', t('I am at this point', 'אני בנקודה הזאת'))) : ''}<button type="button" class="tv-sw" id="tv-pick-all" aria-expanded="${!!ST.pickAll}"><span>${t('More for this point', 'עוד לנקודה זו')}</span>${ico(ST.pickAll ? 'up' : 'down')}</button>
      ${ST.pickAll ? `${part(t('What is seen', 'מה נראה'), act(but('id="tv-pick-see"', t('Hidden from me?', 'מוסתרת ממני?')), but('id="tv-pick-brg"', t('I see it', 'אני רואה אותה')), but('id="tv-pick-shed"', t('What is seen from here', 'מה נראה מכאן'))) + act(but('id="tv-pick-hide"', t('Stay out of its sight', 'להסתתר ממנה'))))}
      ${part(t('Plan with it', 'תכנון לפיה'), act(but('id="tv-pick-card"', t('Add to card', 'הוספה לכרטיס')), but('id="tv-pick-leave"', t('Leave the car near it', 'להשאיר רכב בקרבתה')), but('id="tv-pick-shut"', t('Blocked here', 'חסום כאן'))))}
      ${part(t('When you need it', 'בשעת הצורך'), act(but('data-rd-point="1"', t('Ways out, signal, river, tides', 'יציאה, קליטה, נהר, גאות')), but('id="tv-pick-seek"', t('Search for someone from here', 'חיפוש אדם מכאן'))))}${ME.l ? '' : act(measureHtml(p))}` : ''}${ME.l ? measureHtml(p) : ''}`}${host().usePlace && host().loc && !p.saved && PMTravel.meters(host().loc, p) > 300 ? act(but('id="tv-pick-use"', t('Open the map here from now on', 'פתח כאן את המפה מעתה'))) : ''}</div>`;
  }

  let mapDomAt = 0;
  // Changes the words over the map without drawing the page anew, at most four times a second
  function updateMapDom(all) {
    if (typeof document === 'undefined') return; bendShow();
    const spot = baseSpot(), hdg = activeHeading(spot);
    drawStrip(hdg);
    if (!all && Date.now() - mapDomAt < 250) return;
    mapDomAt = Date.now();
    if (Date.now() - (AR.look || 0) > 60000 && !spot.saved) { AR.look = Date.now(); autoArea(spot); }
    const guide = guideNow(spot), nav = navTarget(spot, guide);
    const put = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
    const st = document.getElementById('tv-map-stats');
    if (!nav) POS.panelUpdate(spot, aimed() ? mapCenter(spot) : null);
    if (ST.mapDrawer === 'layers') document.querySelectorAll?.('[data-tv-say]').forEach(e => { const v = layerState(e.dataset.tvSay, spot); if (e._h !== v) { e._h = v; e.innerHTML = v; } });
    if (nav && st?.children) mapStats(spot, nav).forEach(([k, v], i) => { const c = st.children[i]; if (c?.querySelector) { put(c.querySelector('.k'), k); put(c.querySelector('.v'), v); } });
    const ch = document.getElementById('tv-map-chips');
    if (ch) { const html = mapChips(spot, guide, nav); if (ch._h !== html) { ch._h = html; ch.innerHTML = html; bindChips(ch); } }
    { const e = document.getElementById('tv-coming'), v = e && COMING ? COMING.card() : ''; if (e && e._h !== v) { e._h = v; e.innerHTML = v; } }
    if (ST.mapDrawer === 'marks') { put(document.getElementById('tv-mark-h'), ST.ori.on && Number.isFinite(ST.ori.heading) ? `${Math.round(ST.ori.heading) % 360}°` : '—'); if (ST.ori.on && Number.isFinite(ST.ori.heading)) document.querySelectorAll?.('[data-tv-mark-take]').forEach(b => { b.disabled = false; }); }
    if (nav) {
      const d = navTurn(nav, hdg);
      put(document.getElementById('tv-nav-m'), fmtDist(nav.m)); put(document.getElementById('tv-nav-turn'), nav.car ? '' : turnWords(d)); { const e = document.getElementById('tv-nav-left'), v = e ? navLeft(nav) : ''; if (e && e._h !== v) { e._h = v; e.innerHTML = v; } }
      { const a = document.getElementById('tv-ahead'), h = a ? aheadHtml() : ''; if (a && a._h !== h) { a._h = h; a.innerHTML = h; bindAhead(); } }
      document.getElementById('tv-nav-arrow')?.setAttribute?.('transform', `rotate(${(d ?? nav.brg ?? 0).toFixed(1)} 42 42)`);
    }
  }

  // The strip of directions at the top: what is ahead stands in the middle
  function drawStrip(hdg) {
    const c = document.getElementById('tv-strip'); if (!c?.getContext) return;
    const rect = c.getBoundingClientRect(), w = Math.round(rect.width) || 280, h = Math.round(rect.height) || 56, dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (h > 90) { // the round one: north, the quarters, the sun and the moon; the number stands in the middle
      const r = Math.min(w, h) / 2 - 12, a0 = hdg ?? 0; g.save(); g.translate(w / 2, h / 2); g.globalAlpha = hdg == null ? .5 : 1; g.fillStyle = 'rgba(14,14,13,.9)'; g.beginPath(); g.arc(0, 0, r + 11, 0, Math.PI * 2); g.fill();
      for (let a = 0; a < 360; a += 15) { g.save(); g.rotate((a - a0) * Math.PI / 180); const big = a % 90 === 0; g.strokeStyle = a ? big ? '#f0efea' : '#77766f' : '#ff8a7a'; g.lineWidth = big ? 2.4 : 1.3; g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r + (big ? 9 : 5)); g.stroke(); if (big) { g.fillStyle = a ? '#f0efea' : '#ff8a7a'; g.font = '700 14px Inter, sans-serif'; g.fillText(cardinal(a), 0, -r + 18); } g.restore(); }
      drawSunMoon(g, baseSpot(), -a0, r); g.fillStyle = '#ffffff'; g.font = '700 19px Inter, sans-serif'; g.fillText(hdg == null ? '—' : `${Math.round(hdg) % 360}°`, 0, 1); g.beginPath(); g.moveTo(0, -r + 2); g.lineTo(-6, -r - 9); g.lineTo(6, -r - 9); g.closePath(); g.fill(); g.restore(); return;
    }
    if (hdg == null) { g.fillStyle = '#f0efea'; g.font = '600 16px Inter, sans-serif'; g.fillText(t('Compass', 'מצפן'), w / 2, h / 2); return; }
    const px = 3;
    for (let a = Math.ceil((hdg - w / 2 / px) / 5) * 5; a <= hdg + w / 2 / px; a += 5) {
      const x = w / 2 + (a - hdg) * px, az = ((a % 360) + 360) % 360, big = az % 45 === 0, mid = az % 15 === 0;
      g.strokeStyle = az === 0 ? '#ff8a7a' : big ? '#f0efea' : '#77766f'; g.lineWidth = big ? 2 : 1.3;
      g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - (big ? 12 : mid ? 8 : 5)); g.stroke();
      if (big && Math.abs(x - w / 2) > 66) { g.fillStyle = az === 0 ? '#ff8a7a' : '#d8d7d0'; g.font = `${az === 0 ? 700 : 600} 14px Inter, sans-serif`; g.fillText(cardinal(az), x, h - 21); }
    }
    for (const q of sunMoon(baseSpot())) { const x = w / 2 + turnTo(q.az, hdg) * px; if (q.alt > -.5 && x > 10 && x < w - 10 && Math.abs(x - w / 2) > 62) { g.save(); g.translate(x, h - 37); bead(g, q.k, 8); g.restore(); } }
    g.fillStyle = '#ffffff'; g.font = '700 23px Inter, sans-serif'; g.fillText(`${Math.round(hdg) % 360}° ${cardinal(hdg)}`, w / 2, 20);
    g.beginPath(); g.moveTo(w / 2, h - 15); g.lineTo(w / 2 - 6, h - 5); g.lineTo(w / 2 + 6, h - 5); g.closePath(); g.fill();
  }

  // Moves the map so that the track, the route and the goal are all in view
  function fitMapToRoute() {
    const spot = baseSpot(), guide = guideNow(spot), nav = navTarget(spot, guide), pts = [...ST.rec.pts, spot];
    if (nav) pts.push(nav);
    if (PL.on || PL.go != null) pts.push(...planLine());
    const c = document.getElementById('tv-map'), rect = c?.getBoundingClientRect?.(), cen = mapCenter(spot);
    const fv = PMTravel.fitView(pts, rect?.width || 360, rect?.height || 440, PMTopo.tileXY, MIN_ZOOM, maxZoomFor(activeLayer(cen.lat, cen.lon)), 70);
    if (!fv || pts.length <= 1) return;
    ST.follow = false; ST.byHand = false; ST.turn = false; ST.panLat = fv.centerLat; ST.panLon = fv.centerLon; ST.zoom = fv.zoom;
  }

  // Android's sources of positions, each in its color
  // ---- the position worked out here from the raw distances (src/fix-core.js) ----
  const OWN = { nav: null, at: 0, r: null, asked: 0, busy: false, err: '' }; // nav: the orbits; r: the last answer
  // Asks for the orbits, once in an hour, when the crossing is shown
  async function ownOrbits() {
    if (OWN.busy || !host().orbits || Date.now() - OWN.asked < (OWN.err ? 60000 : 36e5)) return; OWN.busy = true; OWN.asked = Date.now();
    try { OWN.nav = await host().orbits(); OWN.err = ''; } catch (e) { OWN.err = String(e.message || e); } finally { OWN.busy = false; updateMapDom(true); }
  }
  // Works it out from one set of measurements
  function ownFix(d) {
    if (!ST.ov.prov && TR.v.k === 'ok' && !(host().view === 'position' && ST.posPart === 'sat')) return; ownOrbits(); const t = d.clock?.gps, s = baseSpot(); if (!OWN.nav || !Number.isFinite(t)) { OWN.r = !OWN.nav ? null : { why: 'clock' }; return; }
    const r = PMFix.solve(d.meas, t, OWN.nav, { lat: s.lat, lon: s.lon, alt: s.alt || 0 }); OWN.r = r; OWN.at = Date.now(); if (!r.why && r.acc != null) ST.sources.own = { k: 'own', lat: r.lat, lon: r.lon, acc: r.acc, t: Date.now() }; else delete ST.sources.own; trustNow();
  }
  // How that is doing, in words
  const ownSay = () => (OWN.r && !OWN.r.why ? t(`${OWN.r.n} satellites${OWN.r.two ? `, ${OWN.r.two} also on L5` : ''}, they agree to ${fmtDist(OWN.r.rms)}`, `${OWN.r.n} לוויינים${OWN.r.two ? `, ${OWN.r.two} גם ב־L5` : ''}, בהתאמה של ${fmtDist(OWN.r.rms)}`) : OWN.busy ? t('fetching the orbits of the satellites', 'מביא את מסלולי הלוויינים') : OWN.err && !OWN.nav ? t('the orbits did not load; they need internet', 'המסלולים לא נטענו; דרוש אינטרנט') : OWN.r?.why === 'few' ? t('too few satellites with a distance', 'מעט מדי לוויינים עם מרחק') : OWN.r?.why === 'orbits' ? t('the orbits are too old', 'המסלולים ישנים מדי') : OWN.r?.why ? t('the distances do not give a position', 'המרחקים אינם נותנים מיקום') : t('waiting for the satellites', 'ממתין ללוויינים'));
  const PROVC = { gps: '#69db7c', network: '#c38bff', fused: '#5aa9ff', own: '#ffb03b', radio: '#ff7ad9', web: '#8be9e0' };
  // Draws where each of them puts the phone, with its own error to scale. A reading over a minute old is left out.
  /*
   * The crossing of the distances. Each satellite's distance is a sphere about it; at the size of a street its edge on the ground is a straight line across the direction to the satellite.
   * The line lies where that one distance puts it, at the height and the clock of the position worked out, so lines that miss the middle show by how much that satellite disagrees.
   */
  function drawLines(g, toPx, mPerPx) {
    const r = OWN.r; if (!r?.sats || Date.now() - OWN.at > 10000) return; const half = Math.max(40, 70 * mPerPx), names = { 1: 'G', 6: 'E', 5: 'C' }, end = [];
    for (const s of r.sats) {
      if (s.shift == null || Math.abs(s.shift) > 40 * half) continue; const m = PMCard.polar(r, s.shift < 0 ? s.az + 180 : s.az, Math.abs(s.shift)), a = PMCard.polar(m, s.az + 90, half), b = PMCard.polar(m, s.az - 90, half), p = toPx(a.lat, a.lon), q = toPx(b.lat, b.lon);
      g.setLineDash(s.out ? [4, 5] : []); for (const [c, lw] of [['rgba(14,14,13,.8)', 4], [s.out ? '#ff8a8a' : constelStyle(s.c).color, 2]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } end.push([p, `${names[s.c]}${s.id}`]);
    }
    g.setLineDash([]); g.font = '600 12px Inter,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const put = []; for (const [[x, y], n] of end) { if (put.some(o => Math.hypot(o[0] - x, o[1] - y) < 22)) continue; put.push([x, y]); g.strokeStyle = '#0e0e0d'; g.lineWidth = 4; g.strokeText(n, x, y); g.fillStyle = '#ffffff'; g.fillText(n, x, y); }
  }
  // How the satellites stand on the map: about you as in the sky, as lines, or not at all
  const LS_SATAS = 'pm-travel-satas', SATAS = { sky: () => t('Around you', 'סביבך'), lines: () => t('As lines', 'כקווים'), none: () => t('Hide', 'הסתר') };
  /*
   * The satellites about you, each in its true direction. The ring is the horizon and you are the point overhead, so the nearer a mark is to you the higher that satellite stands. It is a picture of the sky: its size says nothing of meters.
   * A large mark is heard strongly. Full: in use. Hollow: heard and not in use. Crossed out in red: left out by the sum made here, since its distance did not agree.
   */
  function drawSky(g, x, y, rot) {
    const l = (ST.sats || []).filter(s => s.az >= 0 && s.az <= 360 && s.el >= 0 && s.el <= 90 && s.cn0 > 0), R = 104; if (!l.length) return; const bad = new Set(OWN.r?.sats && Date.now() - OWN.at < 10000 ? OWN.r.sats.filter(s => s.out).map(s => `${s.c}:${s.id}`) : []), by = new Map();
    for (const s of l) { const k = `${s.c}:${s.id}`, o = by.get(k); if (!o || s.cn0 > o.cn0) by.set(k, { ...s, used: s.used || !!o?.used }); else if (s.used) o.used = true; }
    for (const [c, lw] of [['rgba(14,14,13,.7)', 3.5], ['rgba(240,239,234,.75)', 1.2]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.stroke(); }
    for (const [k, s] of [...by].sort((a, b) => a[1].used - b[1].used)) {
      const a = (s.az + rot - 90) * Math.PI / 180, r = R * (90 - s.el) / 90, px = x + r * Math.cos(a), py = y + r * Math.sin(a), z = Math.max(3.5, Math.min(8, 3.5 + (s.cn0 - 15) * .16)), c = constelStyle(s.c).color;
      g.fillStyle = '#0e0e0d'; g.beginPath(); g.arc(px, py, z + 2, 0, Math.PI * 2); g.fill(); if (bad.has(k)) { g.strokeStyle = '#ff8a8a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px - z, py - z); g.lineTo(px + z, py + z); g.moveTo(px + z, py - z); g.lineTo(px - z, py + z); g.stroke(); continue; }
      g.beginPath(); g.arc(px, py, s.used ? z : z - 1, 0, Math.PI * 2); if (s.used) { g.fillStyle = c; g.fill(); } else { g.strokeStyle = c; g.lineWidth = 1.6; g.stroke(); }
    }
  }
  // Draws where each source puts the phone, with its own error to scale. That of the raw distances is an oval, as the satellites make it
  function drawSources(g, toPx, mPerPx, rot) {
    g.save(); if (ST.satAs === 'lines') drawLines(g, toPx, mPerPx);
    for (const [k, c] of Object.entries(PROVC)) {
      const p = ST.sources[k]; if (!p || Date.now() - p.t > 60000) continue;
      const [x, y] = toPx(p.lat, p.lon), r = p.acc / mPerPx;
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 2.5;
      const ov = k === 'own' && OWN.r?.oval; if (r > 5) { g.beginPath(); if (ov) g.ellipse(x, y, ov.a / mPerPx, ov.b / mPerPx, (ov.dir + rot - 90) * Math.PI / 180, 0, Math.PI * 2); else g.arc(x, y, r, 0, Math.PI * 2); g.globalAlpha = .18; g.fill(); g.globalAlpha = 1; g.stroke(); }
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#0e0e0d'; g.lineWidth = 1.5; g.stroke();
    }
    g.restore();
  }
  // ---- the photograph on the map: the newest official one, or an earlier one chosen by the user ----
  const WB = { l: null, err: 0, busy: false }; // the editions of the world picture
  // Which photograph is meant at a place: {q: official source, year}, {naip} in the rest of the United States, {ed: an edition}, or {} for the world's newest
  function picNow(c) {
    const [k, v] = ST.when.split(':'), q = PMAerial.at(c.lat, c.lon);
    if (k === 'ed') return { ed: v }; if (k === 'yr' && q?.years?.includes(Number(v))) return { q, year: v };
    return q ? { q } : inUsBounds(c.lat, c.lon) ? { naip: true } : {};
  }
  // ---------- the newest clear picture from space (src/fresh-core.js) ----------
  const FR = { l: null, c: null, at: 0, err: 0, busy: false, day: '', view: 'eye' };
  PMTopo.LAYERS.fresh = { id: 'fresh', name: 'Satellite, newest clear', he: 'לוויין, החדש והבהיר', scope: 'atlas', more: true, kind: 'space', url: '', minZoom: PMFresh.MIN, maxZoom: PMFresh.TOP, license: 'Copernicus Sentinel-2, Microsoft Planetary Computer', bytesGuess: 90000 };
  // Asks which passes there were, when the map has gone some 20 km from where it was asked last. After no answer a minute passes.
  function freshSoon(c) {
    if (!host().fresh || FR.busy || Date.now() - FR.err < 60000 || FR.c && PMTravel.meters(FR.c, c) < 20000 && Date.now() - FR.at < 216e5) return; FR.busy = true;
    host().fresh(c).then(l => { FR.l = l; FR.c = { lat: c.lat, lon: c.lon }; FR.at = Date.now(); FR.err = 0; }, () => { FR.err = Date.now(); }).then(() => { FR.busy = false; scheduleDraw(); if (ST.mapDrawer === 'layers') render(); });
  }
  const freshDay = c => (FR.l && (PMFresh.days(FR.l, c).find(q => q.day === FR.day) || PMFresh.best(FR.l, c))) || null, freshUrl = (z, x, y) => PMFresh.url(FR.l, freshDay(mapCenter(baseSpot()))?.day, z, x, y, FR.view);
  // A day of the calendar, short
  const dayWord = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(loc(), { month: 'short', day: 'numeric', timeZone: 'UTC' });
  // Under the row of base maps: of which day the picture is, and the other days
  function freshHtml(c) {
    freshSoon(c); if (!FR.l) return `<p class="small dim">${FR.err ? t('No answer. Is there a signal?', 'אין תשובה. יש קליטה?') : t('Asking…', 'שואל…')}</p>`; const d = PMFresh.days(FR.l, c), now = freshDay(c); if (!now) return `<p>${t('No pass over this place in the last 90 days.', 'לא היה מעבר מעל המקום הזה ב־90 הימים האחרונים.')}</p>`;
    return `<div class="tv-flds"><label class="tv-fld"><span>${t('Day of the picture', 'יום התמונה')}</span><select id="tv-fresh">${d.map(q => `<option value="${q.day}"${q.day === now.day ? ' selected' : ''}>${dayWord(q.day)}, ${t(`clouds ${Math.round(q.cloud)}%`, `עננים ${Math.round(q.cloud)}%`)}</option>`).join('')}</select></label><label class="tv-fld"><span>${t('Colors', 'צבעים')}</span><select id="tv-freshv">${[['eye', t('As the eye sees', 'כפי שהעין רואה')], ['plants', t('Plants red, water dark', 'צמחייה באדום, מים כהים')], ['dry', t('Burned and bare ground', 'קרקע שרופה וחשופה')]].map(([k, n]) => `<option value="${k}"${FR.view === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      ${FR.view === 'plants' ? `<p class="small">${t('The redder, the more living leaves. Brown or gray is dry, bare or built. Clear water is almost black.', 'ככל שאדום יותר, כך יש יותר עלים חיים. חום או אפור: יבש, חשוף או בנוי. מים צלולים כמעט שחורים.')}</p>` : FR.view === 'dry' ? `<p class="small">${t('Green is living plants, brown or reddish is burned, dry or bare ground, blue-black is water.', 'ירוק: צמחייה חיה. חום או אדמדם: קרקע שרופה, יבשה או חשופה. כחול־שחור: מים.')}</p>` : ''}
      <p class="small dim">${t('Each dot is 10 meters, so houses show as specks. The clouds are counted over some 110 kilometers, not over this place alone.', 'כל נקודה היא 10 מטרים, ולכן בתים נראים ככתמים. העננים נמדדו על פני כ־110 קילומטר, ולא רק מעל המקום הזה.')}</p>`;
  }
  // The daily picture of the whole earth is coarse; this says so, and offers the sharper one
  const coarseHtml = () => `<p class="small dim">${t('Taken yesterday over the whole earth, 375 meters a dot: good for clouds, smoke and snow, and blurred from near.', 'צולם אתמול מעל כל כדור הארץ, 375 מטר לנקודה: טוב לעננים, לעשן ולשלג, ומטושטש מקרוב.')}</p><button type="button" id="tv-sharper">${t('A sharper one: satellite, newest clear', 'חד יותר: לוויין, החדש והבהיר')}</button>`;
  // The small picture of a base map in the row
  function thumbOf(id, z, x, y) { if (id === 'fresh') { if (!FR.l) { freshSoon(mapCenter(baseSpot())); return ''; } return freshUrl(z, x, y) || ''; } if (id !== 'vector') return PMTopo.urlOf(id, z, x, y); const e = getTile(`vec:${z}/${x}/${y}`); if (!e?.ok) { const q = vecSquare(vecAt(z, x, y)[0]); if (q?.p && !q.told) { q.told = true; q.p.then(() => { if (q.d && ST.mapDrawer === 'layers') render(); }); } return ''; } return e.small ||= e.img.toDataURL('image/jpeg', .8); }
  // Under the row of base maps: whose photograph it is, and the choice of an earlier one
  function picHtml(c) {
    if (!WB.l && !WB.busy && Date.now() - WB.err > 60000 && host().editions) { WB.busy = true; host().editions().then(l => { WB.l = l; }, () => { WB.err = Date.now(); }).then(() => { WB.busy = false; if (ST.mapDrawer === 'layers') render(); }); }
    const p = picNow(c), here = PMAerial.at(c.lat, c.lon), opt = (v, n) => `<option value="${v}"${ST.when === v ? ' selected' : ''}>${n}</option>`, years = new Map();
    for (const e of WB.l || []) { const y = e.day.slice(0, 4); years.set(y, [...(years.get(y) || []), e]); }
    const whose = p.ed ? `Esri World Imagery, ${WB.l?.find(e => e.id === p.ed)?.day || ''}` : p.q ? `${esc(p.q.by)}${p.year || p.q.year ? `, ${p.year || p.q.year}` : ''}` : p.naip ? 'USGS, USDA NAIP' : 'Esri World Imagery';
    return `<div class="tv-flds"><label class="tv-fld"><span>${t('Which photograph', 'איזה תצלום')}</span><select id="tv-when">${opt('', t('The newest and sharpest here', 'החדש והחד ביותר כאן'))}
      ${here?.years ? `<optgroup label="${t(`${esc(here.name)}, by year of flight`, `${esc(here.name)}, לפי שנת הטיסה`)}">${here.years.map(y => opt(`yr:${y}`, y)).join('')}</optgroup>` : ''}
      ${[...years].map(([y, l]) => `<optgroup label="${t(`The world, editions of ${y}`, `העולם, מהדורות ${y}`)}">${l.map(e => opt(`ed:${e.id}`, e.day)).join('')}</optgroup>`).join('')}</select></label></div>
      <p class="small dim">${t('Shown here', 'מוצג כאן')}: <bdi>${whose}</bdi>. ${p.ed ? t('The day is that of the edition. The flight or satellite pass was earlier, sometimes by years.', 'היום הוא של המהדורה. הטיסה או מעבר הלוויין היו לפני כן, לפעמים בשנים.') : ''}${WB.err && !WB.l ? t('The list of earlier editions did not load.', 'רשימת המהדורות הקודמות לא נטענה.') : ''}</p>`;
  }
  // How a layer that is on is doing: when it was measured, or why there is nothing to see
  function layerState(k, spot) {
    if (!ST.ov[k]) return '';
    const closer = z => (ST.zoom < z ? t('Come closer to see it', 'יש להתקרב כדי לראות') : '');
    switch (k) {
      case 'rain': return SC.now ? `${t('Picture of', 'תמונה מ־')} <bdi>${esc(fmtTime(SC.now.t))}</bdi>` : WXM.rad ? `${t('Picture of', 'תמונה מ־')} <bdi>${esc(fmtTime(WXM.rad.t))}</bdi>` : !host().radar ? t('Weather is off in Settings', 'מזג האוויר כבוי בהגדרות') : WXM.radErr ? `<b class="tv-late">${t('It did not load', 'לא נטען')}</b>` : t('Asking…', 'שואל…');
      case 'wind': { const q = windAt(spot); return q ? windWords(q) : q === null ? t('No forecast', 'אין תחזית') : t('Asking…', 'שואל…'); }
      case 'traf': return trafState();
      case 'air': return airState(spot);
      case 'calls': return TOOLS.callsState();
      case 'months': return `${t('dark blue: water all year; pale: some months only', 'כחול כהה: מים כל השנה; בהיר: בחלק מהחודשים')}. ${PMWorld.LAYERS.months.by}`;
      case 'overture': { const l = [...OVT.values()]; return `${closer(14)} ${l.some(q => q.roads) ? t(`${l.reduce((m, q) => m + (q.roads?.length || 0), 0)} roads in magenta are not on the drawn map. House numbers from near.`, `${l.reduce((m, q) => m + (q.roads?.length || 0), 0)} דרכים במג׳נטה אינן במפה המצוירת. מספרי בתים מקרוב.`) : l.some(q => q.fail) ? t('No answer', 'אין מענה') : ''} Overture Maps`; }
      case 'trees': return `${t('tree cover as it was in the year 2000', 'כיסוי העצים כפי שהיה בשנת 2000')}. ${PMWorld.LAYERS.trees.by}`;
      case 'heat': return `${t('seen from space on', 'נראה מן החלל ב־')} <bdi dir="ltr">${PMWorld.dayOf(Date.now())}</bdi>; ${t('also factories and gas flares, and none under clouds', 'גם מפעלים ולפידי גז, ואין מתחת לעננים')}. ${PMWorld.LAYERS.heat.by}`;
      case 'alerts': return WATCH.state();
      case 'animals': return WATCH.wildState();
      case 'sight': return WATCH.sightState();
      case 'clouds': return CL.t ? `${t('Picture of', 'תמונה מ־')} <bdi>${esc(fmtTime(CL.t))}</bdi>` : CL.err ? `<b class="tv-late">${t('It did not load', 'לא נטען')}</b>` : t('Asking…', 'שואל…');
      case 'warn': return warnState(spot);
      case 'land': case 'lots': return landState(spot, k);
      case 'prov': { const n = Object.keys(ST.sources).length; return n ? closer(16) || t(`${n} answer`, `${n} עונים`) : isNative() ? t('Waiting for them', 'ממתין להם') : t('Only in the Android app', 'רק ביישום האנדרואיד'); }
      case 'spots': return closer(13);
      case 'help': return HP.err ? `<b class="tv-late">${t('OpenStreetMap did not answer', 'OpenStreetMap לא ענה')}</b>` : closer(13);
      default: return '';
    }
  }
  // The short names of the base maps
  const SHORT = { vector: () => t('Drawn, offline', 'מצוירת, ללא רשת'), fresh: () => t('Satellite, newest clear', 'לוויין, החדש והבהיר'), sharp: () => t('Sharpest', 'הכי חד'), worldRelief: () => t('Relief', 'תבליט'), topo: () => t('Topo', 'טופו'), imagery: () => t('Aerial', 'אוויר'), relief: () => t('Relief', 'תבליט'), worldTopo: () => t('World topo', 'טופו עולמי'), worldSat: () => t('World aerial', 'אוויר עולמי'), opentopo: () => t('Contours', 'קווי גובה') };
  // The sheet of layers
  function mapLayersHtml(spot, layerId) {
    const cen = mapCenter(spot), z = Math.min(13, Math.max(8, ST.zoom - 1)), [tx, ty] = PMTopo.tileXY(cen.lat, cen.lon, z);
    const us = inUsBounds(cen.lat, cen.lon);
    // Each group: its name, and its layers as [key, name, what to show below it while it is on]
    const groups = [
      [t('Names and roads', 'שמות ודרכים'), [['labels', t('Place names', 'שמות מקומות')], ['roads', t('Roads and trails', 'דרכים ושבילים')], ['overture', t('Roads the map lacks, addresses', 'דרכים שחסרות במפה, כתובות')], ['trails', t('Marked trails', 'שבילים מסומנים'), () => `<button type="button" data-tv-drawer="trails">${t('Kind, and list of those here', 'סוג, ורשימת השבילים כאן')}</button>`], ...(us ? [['forest', t('Trails of the Forest Service', 'שבילי שירות היערות')], ['parks', t('Trails of the National Parks', 'שבילי הפארקים הלאומיים')]] : []), ['horse', t('Riding trails', 'שבילי רכיבה')], ['snow', t('Ski slopes and tracks', 'מסלולי סקי')], ['sea', t('Sea marks', 'סימוני ים')], ['wild', t('Protected areas of the world', 'שטחים מוגנים בעולם'), () => `<p class="small dim">UNEP-WCMC, IUCN: Protected Planet, WDPA</p>`], ['airroads', t('Roads seen from the air', 'דרכים שנראו מן האוויר'), () => `<button type="button" data-tv-drawer="airroads">${t('Fetch them for this part of the map', 'הורדה לחלק זה של המפה')}</button>`], ...(us ? [['hydro', t('Streams and water', 'נחלים ומים')]] : [])]],
      [t('Places', 'מקומות'), [['found', t('What you searched for', 'מה שחיפשת'), () => `<button type="button" data-tv-drawer="objects">${t('Find things', 'חיפוש דברים')}</button>`], ['spots', t('Water, shelters, camps, trailheads, peaks', 'מים, מחסות, חניונים, ראשי שבילים, פסגות'), spotsHtml], ['animals', t('Animals and plants seen', 'בעלי חיים וצמחים שנצפו'), () => `<button type="button" data-tv-drawer="animals">${t('Kind, and list', 'סוג, ורשימה')}</button>`], ['help', t('Hospitals, fire, police, AEDs', 'בתי חולים, כיבוי, משטרה, דפיברילטורים')]]],
      [t('Alerts and weather', 'התרעות ומזג אוויר'), [['alerts', t('Alerts of every kind', 'התרעות מכל סוג'), () => `<button type="button" data-tv-drawer="alerts">${t('List, and the sources', 'רשימה, והמקורות')}</button>`], ['sight', t('Fog, smoke, sand, dust', 'ערפל, עשן, חול, אבק'), () => `<button type="button" data-tv-drawer="sight">${t('How far you can see', 'מרחק הראייה')}</button>`], ['rain', t('Rain radar, and where storms go', 'מכ״ם גשם, ולאן הסופות הולכות'), radarHtml], ['clouds', t('Clouds from space', 'עננים מהחלל'), () => `<p class="small dim">${esc(CL.src || '')}. ${t('By their warmth: colored or white tops are the cold, high ones. Each block is one point of the satellite.', 'לפי חומם: צבעוני או לבן הוא ענן קר וגבוה. כל ריבוע הוא נקודה אחת של הלוויין.')}</p>`], ['wind', t('Wind direction', 'כיוון הרוח'), () => `<p class="small dim">${t('Open-Meteo forecast, 10 m above the ground. Valleys and woods turn it.', 'תחזית Open-Meteo, 10 מ׳ מעל הקרקע. עמקים ויערות משנים אותה.')}</p>`], ...(us ? [['warn', t('Warnings and wildfires', 'אזהרות ושריפות')]] : [])]],
      [t('On the road and in the air', 'בדרך ובאוויר'), [['lim', t('Speed limits', 'מהירות מותרת'), limHtml], ['traf', t('Traffic now', 'התנועה עכשיו'), trafHtml], ['air', t('Helicopters and airplanes', 'מסוקים ומטוסים'), () => `<button type="button" data-tv-drawer="air">${t('List of those near here', 'רשימת הקרובים')}</button>`], ['calls', t('Fire and police calls', 'קריאות כיבוי ומשטרה'), () => `<button type="button" data-tv-drawer="calls">${t('List of calls', 'רשימת הקריאות')}</button>`]]],
      [t('The ground', 'הקרקע'), [['steep', t('How steep the ground is', 'תלילות הקרקע'), steepHtml], ['months', t('Where water comes and goes', 'היכן מים באים והולכים')], ['trees', t('Trees', 'עצים')], ['heat', t('Fires and heat, worldwide', 'שריפות וחום, בכל העולם')], ['flood', t('Where rivers flood, worldwide', 'היכן נהרות עולים על גדותיהם, בכל העולם'), () => `<p class="small dim">${t('Once in fifty years on average, by a model in squares of about a kilometer (European Commission, JRC; shown by UNOSAT). Small streams, dams and dikes are not in it.', 'בממוצע פעם בחמישים שנה, לפי מודל בריבועים של כקילומטר (הנציבות האירופית, JRC; מוצג על ידי UNOSAT). נחלים קטנים, סכרים וסוללות אינם כלולים.')}</p>`], ...(us ? [['floodus', t('Floods worked out by the USGS', 'שיטפונות שחישב ה־USGS'), () => `<p class="small dim">${t('Only along some rivers, at the highest water that was worked out. No color does not mean no flood.', 'רק לאורך חלק מהנהרות, בגובה המים המרבי שחושב. היעדר צבע אינו אומר שאין שיטפון.')}</p>`]] : []), ...(us ? [['land', t('Public land', 'קרקע ציבורית')], ['lots', t('Property lines', 'קווי מגרשים'), landLegend]] : [])]],
      [t('Directions and lines', 'כיוונים וקווים'), [['prov', t('Satellites and sources', 'לוויינים ומקורות'), () => `<div class="tv-seg" role="group" aria-label="${t('Satellites', 'לוויינים')}">${Object.entries(SATAS).map(([k, n]) => `<button type="button" data-tv-satas="${k}" aria-pressed="${ST.satAs === k}">${n()}</button>`).join('')}</div><div class="tv-leg">${Object.entries(PROVC).map(([k, c]) => `<span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="${c}" stroke-width="3"/></svg>${POS.SOURCES[k]()}</span>`).join('')}</div><p class="small dim">${t('Each circle is the error that Android gives for that source: 68 of 100 times you are inside it. The oval is the error of the position worked out here: it is long in the direction that the satellites leave weak.', 'כל עיגול הוא הטעות שאנדרואיד מוסר למקור: 68 מתוך 100 פעמים אתה בתוכו. האליפסה היא הטעות של המיקום שחושב כאן: היא ארוכה בכיוון שבו הלוויינים חלשים.')}</p><p class="small dim">${ST.satAs === 'sky' ? t('The ring is the horizon and you stand under its middle. Each mark is a satellite in its true direction: near you it is high in the sky, near the ring it is low. A large mark is heard strongly, a hollow one is not in use, a red cross was left out. The ring shows the sky, not a distance on the ground.', 'הטבעת היא האופק ואתה עומד תחת מרכזה. כל סימן הוא לוויין בכיוונו האמיתי: קרוב אליך הוא גבוה בשמים, קרוב לטבעת הוא נמוך. סימן גדול נקלט חזק, סימן חלול אינו בשימוש, ואיקס אדום הושמט. הטבעת מראה את השמים ולא מרחק על הקרקע.') : ST.satAs === 'none' ? '' : t('Each line is one satellite: its measured distance puts you somewhere on that line. Where the lines cross is the position worked out here. A dashed line was left out, since it did not agree with the others. Orbits: BKG, IGS.', 'כל קו הוא לוויין אחד: המרחק שנמדד אליו ממקם אותך על הקו. חיתוך הקווים הוא המיקום שחושב כאן. קו מקווקו הושמט, כי לא התאים לאחרים. מסלולים: BKG, IGS.')}</p>`], , ['sun', t('Line to the sun, to set the map by', 'קו אל השמש, לכיוון המפה לפיה')], ['mgrs', t('MGRS / USNG grid', 'רשת MGRS')], ['rings', t('Distance rings', 'טבעות מרחק')], ['solar', t('Night shade', 'צל הלילה')]]]
    ];
    // One layer: a switch, how it is doing just now, and what belongs to it
    const layer = ([k, n, more]) => `<button type="button" class="tv-sw" data-tv-ov="${k}" aria-pressed="${!!ST.ov[k]}"><span>${n}<small data-tv-say="${k}">${layerState(k, spot)}</small></span><i></i></button>${ST.ov[k] && more ? more() : ''}`;
    return `<div class="tv-acts"><button type="button" id="tv-ov-off">${t('Turn all layers off', 'כבה את כל השכבות')}</button><button type="button" id="tv-bare">${t('Only the map', 'רק המפה')}</button></div><div class="tv-bases" role="group" aria-label="${t('Base map', 'מפת בסיס')}">${bases(us, layerId).map(L => `<button type="button" data-tv-layer="${esc(L.id)}" class="${layerId === L.id ? 'sel' : ''}" aria-pressed="${layerId === L.id}"><i style="background-image:url('${esc(thumbOf(L.id, z, Math.floor(tx), Math.floor(ty)))}')"></i>${esc(layerWord(L))}</button>`).join('')}</div><button type="button" data-tv-drawer="atlas">${t(`More maps of this place: ${PMAtlas.at(cen.lat, cen.lon).length}`, `עוד מפות של המקום: ${PMAtlas.at(cen.lat, cen.lon).length}`)}</button>
      ${layerId === 'sharp' ? picHtml(cen) : layerId === 'fresh' ? freshHtml(cen) : layerId === 'at-today' ? coarseHtml() : ''}
      ${layer(['split', t('Two maps at once', 'שתי מפות יחד'), () => `<label class="tv-fld"><span>${t('The second map', 'המפה השנייה')}</span><select id="tv-layer2">${bases(us, layerId, true).filter(L => L.id !== layerId).map(L => `<option value="${esc(L.id)}"${L.id === secondLayer(cen, layerId) ? ' selected' : ''}>${esc(layerWord(L))}</option>`).join('')}</select></label>`])}
      ${groups.map(([n, l]) => { const on = l.filter(q => ST.ov[q[0]]).length; return `<h4>${n}${on ? ` <small>${t(`${on} on`, `${on} פעילות`)}</small>` : ''}</h4>${l.map(layer).join('')}`; }).join('')}
      <button type="button" data-tv-drawer="area">${t('Save this area for use with no signal', 'שמור אזור זה לשימוש ללא רשת')}</button>
      ${layerId === 'sharp' ? '' : `<p class="small dim">${esc((PMTopo.LAYERS[layerId] || PMTopo.LAYERS.topo).license)}</p>`}<p class="small dim">${t('Outlines of the official photographs: Editor Layer Index, CC BY-SA 3.0.', 'תחומי התצלומים הרשמיים: Editor Layer Index, CC BY-SA 3.0.')}</p>`;
  }

  // The sheet My places
  function mapWaypointsHtml(spot, guide) {
    const line = (p, id) => { const m = PMTravel.meters(spot, p), b = PMTravel.bearingTo(spot, p); return `<small><bdi>${fmtDist(m)}</bdi>${m >= 1 ? ` · <bdi>${Math.round(b)}° ${cardinal(b)}</bdi>` : ''}${typeof PMMgrs !== 'undefined' ? ` · <bdi>${PMMgrs.formatMgrs(PMMgrs.toUtm(p.lat, p.lon), 8)}</bdi>` : ''}</small>`; };
    const rows = ST.waypoints.map(w => `<div class="tv-place"><span><input data-tv-wpt-name="${esc(w.id)}" value="${esc(w.name)}" aria-label="${t('Name of this place', 'שם המקום')}"><select data-tv-wpt-sym="${esc(w.id)}" aria-label="${t('What it is', 'מה זה')}">${Object.entries(MK).map(([k, v]) => `<option value="${k}"${(MK[w.sym] ? w.sym : 'trail') === k ? ' selected' : ''}>${v[1]()}</option>`).join('')}</select>${line(w)}</span>
        <button type="button" data-tv-wpt-go="${esc(w.id)}">${w.id === ST.targetId ? t('Stop', 'עצור') : t('Go', 'נווט')}</button>
        <button type="button" data-rd-mark="${esc(w.id)}">${t('Photo, note', 'תמונה, הערה')}${PMKit.live(w, Date.now()) ? '' : ` <b class="tv-late">${t('ran out', 'פג')}</b>`}</button>
        <button type="button" data-tv-wpt-pan="${esc(w.id)}">${t('Show', 'הצג')}</button>
        <button type="button" data-tv-wpt-del="${esc(w.id)}" aria-label="${t('Delete', 'מחק')} ${esc(w.name)}">✕</button></div>`).join('');
    const known = (host().places || []).map((p, i) => ({ ...p, i })).filter(p => !ST.waypoints.some(w => PMTravel.meters(w, p) < 60));
    return `${guide.ok ? `<div class="tv-place"><span><b>${t('Where you started', 'נקודת ההתחלה')}</b>${line(guide.start)}</span><button type="button" id="tv-map-back-btn2">${ST.traceBack ? t('Stop', 'עצור') : t('Go', 'נווט')}</button></div>` : ''}
      ${rows || `<p class="small dim">${t('Nothing marked yet. Press Mark spot, or hold a finger on the map.', 'עדיין לא סומן דבר. לחץ על סימון, או החזק אצבע על המפה.')}</p>`}
      ${known.length ? `<h4>${t('Saved places', 'מקומות שמורים')}</h4>${known.map(p => `<div class="tv-place"><span><b>${esc(p.name)}</b>${line(p)}</span><button type="button" data-tv-known="${p.i}">${t('Go', 'נווט')}</button></div>`).join('')}` : ''}
      <div class="tv-flds"><label class="tv-fld"><span>${t('Go to a grid (MGRS / USNG)', 'מעבר לרשת (MGRS)')}</span><input id="tv-mgrs-in" dir="ltr" placeholder="${esc(exampleOf('grid'))}" value="${esc(ST.mgrsQuery)}"></label><button type="button" id="tv-mgrs-go">${t('Show', 'הצג')}</button></div>
      ${ST.mgrsBad ? `<p class="small" role="status">${t('That is not a full grid. Write the zone, the square and an even number of digits.', 'הרשת אינה מלאה. כתוב אזור, ריבוע ומספר זוגי של ספרות.')}</p>` : ''}`;
  }

  // The map's page: the canvas, the bar above it, the buttons beside it and the sheet below
  function mapHtml(spot) {
    const guide = guideNow(spot), nav = navTarget(spot, guide), hdg = activeHeading(spot);
    const cen = mapCenter(spot), layerId = activeLayer(cen.lat, cen.lon);
    const close = `<button type="button" class="tv-ib" id="tv-drawer-x" aria-label="${t('Close', 'סגור')}">${ico('x')}</button>`;
    const sheet = (name, body) => `<div class="tv-sheet-head"><h3>${name}</h3>${close}</div><div class="tv-map-drawer" id="tv-map-drawer">${body}</div>`;
    let dock;
    if (TOUR.busy()) dock = TOUR.dock();
    else if (ST.pick) dock = pickHtml(spot);
    else if (ST.mapDrawer === 'route') dock = sheet(t('Your route', 'הדרך שלך'), planHtml());
    else if (ST.mapDrawer === 'ways') dock = sheet(t('Compare ways', 'השוואת דרכים'), WAYS.html());
    else if (ST.mapDrawer === 'legs') dock = sheet(t('By azimuth and distance', 'לפי אזימוט ומרחק'), GUIDE.legsHtml());
    else if (ST.mapDrawer === 'trails') dock = sheet(t('Marked trails', 'שבילים מסומנים'), GUIDE.trailsHtml());
    else if (ST.mapDrawer === 'help') dock = sheet(t('Help nearby', 'עזרה בסביבה'), helpHtml(spot));
    else if (TOUR.SHEETS[ST.mapDrawer]) { const q = TOUR.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (OVER.SHEETS[ST.mapDrawer]) { const q = OVER.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (FIND.SHEETS[ST.mapDrawer]) { const q = FIND.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (WATCH.SHEETS[ST.mapDrawer]) { const q = WATCH.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (DEEP.SHEETS[ST.mapDrawer]) { const q = DEEP.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (INSIDE?.SHEETS[ST.mapDrawer]) { const q = INSIDE.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (SPOT?.SHEETS[ST.mapDrawer]) { const q = SPOT.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (EYES?.SHEETS[ST.mapDrawer]) { const q = EYES.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (HERE?.SHEETS[ST.mapDrawer]) { const q = HERE.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (COMING?.SHEETS[ST.mapDrawer]) { const q = COMING.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (READY.SHEETS[ST.mapDrawer]) { const q = READY.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (TOOLS.SHEETS[ST.mapDrawer]) { const q = TOOLS.SHEETS[ST.mapDrawer]; dock = sheet(q[0](), q[1]()); }
    else if (PL.on) dock = planDock();
    else if (ST.mapDrawer === 'area') dock = sheet(t('Area with no signal', 'אזור ללא רשת'), areaHtml(spot));
    else if (ST.mapDrawer === 'air') dock = sheet(t('In the air near here', 'באוויר בסביבה'), airHtml(spot));
    else if (ST.mapDrawer === 'find') dock = sheet(t('Find a place', 'חיפוש מקום'), findHtml(spot));
    else if (ST.mapDrawer === 'card') dock = sheet(t('Route card', 'כרטיס ניווט'), cardHtml(spot));
    else if (ST.mapDrawer === 'marks') dock = sheet(t('Where am I, with no GPS', 'היכן אני, ללא GPS'), marksHtml());
    else if (ST.mapDrawer === 'layers') dock = sheet(t('Layers', 'שכבות'), mapLayersHtml(spot, layerId));
    else if (ST.mapDrawer === 'waypoints') dock = sheet(t('My places', 'המקומות שלי'), mapWaypointsHtml(spot, guide));
    else {
      const d = nav ? navTurn(nav, hdg) : null;
      dock = `${nav ? `<div class="tv-nav">
          <button type="button" class="tv-nav-open" id="tv-nav-open" aria-expanded="${!!ST.navMore}"><svg viewBox="0 0 84 84" width="60" height="60" aria-hidden="true"><circle cx="42" cy="42" r="40" fill="#1f1f1c"/><path d="M42 1v9" stroke="#f0efea" stroke-width="3"/><g id="tv-nav-arrow" transform="rotate(${(d ?? nav.brg ?? 0).toFixed(1)} 42 42)"><path d="M42 14 58 62 42 53 26 62z" fill="#ff8a7a"/></g></svg>
          <span class="tv-nav-say"><span class="k">${esc(nav.name)}</span><b id="tv-nav-m">${fmtDist(nav.m)}</b><span id="tv-nav-turn" class="turn">${nav.car ? '' : turnWords(d)}</span>${ST.navMore ? '' : `<span class="k" id="tv-nav-left">${navLeft(nav)}</span>`}</span></button>
          ${PL.go != null ? `<button type="button" class="tv-ib" id="tv-nav-voice" aria-pressed="${VO.on}" aria-label="${t('Spoken directions', 'הוראות בקול')}">${ico(VO.on ? 'voice' : 'mute')}</button>` : ''}
          <button type="button" class="tv-ib" id="tv-nav-x" aria-label="${t('Stop going there', 'הפסק ניווט')}">${ico('x')}</button></div>` : ''}
        ${nav ? `<div id="tv-ahead">${aheadHtml()}</div>` : ''}${nav ? !ST.navMore ? '' : `<button type="button" class="tv-stats" id="tv-map-stats" aria-label="${t('Your position. Open to share it', 'המיקום שלך. פתח כדי לשתף')}">${mapStats(spot, nav).map(([k, v]) => `<span><span class="k">${esc(k)}</span><span class="v" dir="ltr">${esc(v)}</span></span>`).join('')}</button>` : POS.panelHtml(spot, aimed() ? cen : null)}
        ${!nav && PL.pts.length > 1 ? `<div class="tv-way"><span>${t('Your route', 'הדרך שלך')}: <bdi>${fmtDist(PL.r?.m ?? PMTravel.trackLength(planLine()))}</bdi>${PL.r ? `, <bdi>${fmtMin(PL.r.sec)}</bdi> ${byCar() ? t('by car', 'ברכב') : byBike() ? t('by bicycle', 'באופניים') : t('on foot', 'ברגל')}` : ''}</span><button type="button" id="tv-plan-wipe" aria-label="${t('Clear the route', 'מחק את הדרך')}">✕</button><button type="button" class="pri" id="tv-plan-go">${t('Start', 'התחל')}</button></div>` : ''}
        ${!nav && !ST.recording && ST.rec.pts.length > 1 ? `<div class="tv-way"><span>${t('Your track', 'המסלול שלך')}: <bdi>${fmtDist(PMTravel.trackLength(ST.rec.pts))}</bdi></span>${guide.ok && guide.directM >= 30 ? `<button type="button" id="tv-map-back-btn">↩ ${t('Go back', 'חזרה')}</button>` : ''}<button type="button" id="tv-track-wipe" aria-label="${t('Clear the track', 'מחק את המסלול')}">✕</button></div>` : ''}
        ${nav && ST.navMore ? TOUR.switchHtml() : ''}${(nav ? !ST.navMore : !prefs.get().btns) ? '' : `<div class="tv-acts${nav ? '' : ' four'}">
          <button type="button" class="${!nav && PL.pts.length > 1 ? '' : 'pri'}" id="tv-map-drop">${aimed() ? t('Mark center', 'סמן מרכז') : nav ? t('Mark spot', 'סמן נקודה') : t('Mark', 'סמן')}</button>
          <button type="button" id="tv-map-rec" class="${ST.recording ? 'rec' : ''}" aria-pressed="${ST.recording}">${ST.recording ? t('Stop', 'עצור') : t('Record', 'הקלט')}</button>
          ${nav ? '' : `<button type="button" id="tv-plan-btn">${t('Route', 'דרך')}</button>`}
          <button type="button" id="tv-map-more">${t('More', 'עוד')}</button>
        </div>`}`;
    }
    // A sheet has a handle and three heights: low (its head and main buttons), half, and high. The map keeps more than half of the screen until the user wants it otherwise.
    const drawn = dock.startsWith('<div class="tv-sheet-head"'), planning = PL.on && !drawn; if (drawn) dock = `<button type="button" class="tv-grab" id="tv-grab" aria-label="${ST.sheetAt === 'high' ? t('Make this smaller', 'הקטן') : t('Make this larger', 'הגדל')}"><i></i></button>${dock}`;
    if (ST.bare) return `<div class="tv-full tv-map-shell full tv-bare" id="tv-map-shell"><div class="tv-map-box">
        <canvas id="tv-map" data-flex-h="1" role="img" aria-label="${t('Map with your position', 'מפה עם המיקום שלך')}"></canvas>
        <div class="tv-map-top" id="tv-map-top"><div class="tv-chips"><div id="tv-map-chips">${mapChips(spot, guide, nav)}</div></div></div>
        <button type="button" class="tv-ib tv-show" id="tv-bare" aria-label="${t('Show the buttons', 'הצג את הכפתורים')}">${ico('eye')}</button></div></div>`;
    return `<div class="tv-full tv-map-shell full" id="tv-map-shell">
      <div class="tv-map-box">
        <canvas id="tv-map" data-flex-h="1" role="img" aria-label="${t('Map with your position. Hold a finger on it for the grid, distance and direction of a point', 'מפה עם המיקום שלך. החזק אצבע כדי לקבל רשת, מרחק וכיוון של נקודה')}"></canvas>
        <canvas id="tv-bend" hidden role="img" aria-label="${t('The next turn, drawn large', 'הפנייה הבאה, מוגדלת')}"></canvas>
        <div class="tv-map-top" id="tv-map-top">
          <div class="tv-topbar">${planning ? `<button type="button" class="tv-ib tv-back" aria-label="${t('Back to the map', 'חזרה למפה')}">${ico('back')}</button>` : ''}
          ${drawn || planning || prefs.get().top === 'none' ? '' : `<button type="button" class="tv-strip${prefs.get().top === 'dial' ? ' dial' : ''}" id="tv-open-cmp" aria-label="${t('Open the compass', 'פתח את המצפן')}"><canvas id="tv-strip"></canvas></button>`}</div>
          <div class="tv-chips"><div id="tv-map-chips">${mapChips(spot, guide, nav)}</div></div>
          <div id="tv-coming" role="status">${COMING?.card() || ''}</div><div id="tv-eyes">${EYES?.card() || ''}</div>
        </div>
        <div class="tv-map-zoom" id="tv-map-zoom">
          ${ST.pick || ST.mapDrawer || PL.on ? '' : `<button type="button" class="tv-ib${ST.mapDrawer === 'find' ? ' on' : ''}" data-tv-drawer="find" aria-label="${t('Find a place', 'חיפוש מקום')}">${ico('find')}</button>`}
          ${ST.pick || ST.mapDrawer ? '' : `<button type="button" class="tv-ib" data-tv-drawer="layers" aria-label="${t('Layers', 'שכבות')}">${ico('layers')}</button>`}
          ${ST.ov.split && !ST.pick && !ST.mapDrawer && !PL.on ? `<button type="button" class="tv-ib${ST.two.free ? ' on' : ''}" id="tv-two" aria-pressed="${ST.two.free}" aria-label="${ST.two.free ? t('Move both maps together', 'הזז את שתי המפות יחד') : t('Move each map by itself', 'הזז כל מפה לבדה')}">${ico(ST.two.free ? 'unlink' : 'link')}</button>` : ''}
          <button type="button" class="tv-ib${ST.follow ? ' on' : ''}${ST.follow && ST.turn ? ' turn' : ''}" id="tv-center-gps" aria-label="${!ST.follow ? t('Center on me', 'מרכז עליי') : ST.turn ? t('North up', 'צפון למעלה') : t('Turn the map the way I face', 'סובב את המפה לכיוון שלי')}">${ico('me', ST.follow)}</button>
        </div>
      </div>
      <div class="tv-map-dock${drawn ? ` sheet ${ST.sheetAt || 'half'}` : planning ? ' planning' : ''}">${dock}</div>
    </div>`;
  }

  // Where a map looks: its middle, how near, and whether it goes with you
  const CAM = ['follow', 'turn', 'byHand', 'panLat', 'panLon', 'zoom'], camNow = () => Object.fromEntries(CAM.map(k => [k, ST[k]]));
  // The two maps change places: what the buttons and the numbers mean is always the one that was touched last
  function camSwap() { const o = ST.two.other; ST.two.other = camNow(); Object.assign(ST, o); }
  // A finger on one of two free maps makes it the one that is moved
  function touchPane(x, y) { const T = ST.two; if (!ST.ov.split || !T.free || !T.at) return; const i = T.at(x, y); if (i === T.act) return; if (!T.other) T.other = camNow(); camSwap(); T.act = i; scheduleDraw(); updateMapDom(true); }
  // Draws the whole map, from the bottom up: pictures, layers, track, route, marks, you
  function drawMap() {
    const c = document.getElementById('tv-map');
    const P = hiDpi(c); if (!P) return;
    const { g, w, h } = P, safe = measureCanvasInsets(c, w, h), cen = mapCenter(baseSpot()), first = activeLayer(cen.lat, cen.lon);
    if (!ST.ov.split) { drawPane(g, w, h, first, safe); return; }
    // Two maps of the same place, one under the other, or side by side where the picture is wide
    const wide = w > h, pw = wide ? Math.floor(w / 2) - 1 : w, ph = wide ? h : Math.floor(h / 2) - 1, dx = wide ? pw + 2 : 0, dy = wide ? 0 : ph + 2, second = secondLayer(cen, first), px = [], air = [], free = ST.two.free;
    if (free && !ST.two.other) ST.two.other = camNow();
    [[0, 0, first], [dx, dy, second]].forEach(([x, y, id], i) => {
      const away = free && i !== ST.two.act; if (away) { camSwap(); ST.quiet = true; } // the map that was not touched looks where it was left, and asks for nothing new
      g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.translate(x, y);
      try { drawPane(g, pw, ph, id, { left: safe.left, top: i && !wide ? 16 : safe.top, right: i || !wide ? safe.right : 16, bottom: i || wide ? safe.bottom : 36 }); } finally { if (away) { camSwap(); ST.quiet = false; } }
      const L = PMTopo.LAYERS[id]; drawPill(g, id === 'sharp' ? t('Aerial photo', 'תצלום אוויר') : layerWord(L), pw / 2, ph - 14, pw, ph, free && i === ST.two.act ? { bg: '#f0efea', border: '#0e0e0d', fg: '#0e0e0d', boxH: 20 } : { bg: 'rgba(14,14,13,.85)', border: '#55554f', fg: '#f0efea', boxH: 20 });
      g.restore(); px.push([x, y, ST.fromPx, ST.toPx]); air.push(...(AIR.px || []).map(q => [q[0] + x, q[1] + y, q[2]]));
    });
    g.fillStyle = '#f0efea'; if (wide) g.fillRect(pw, 0, 2, h); else g.fillRect(0, ph, w, 2);
    // A finger is read by the map that it touches
    ST.two.at = (x, y) => ((wide ? x > pw : y > ph) ? 1 : 0); const under = (x, y) => px[ST.two.at(x, y)];
    ST.fromPx = (x, y) => { const q = under(x, y); return q[2](x - q[0], y - q[1]); };
    ST.toPx = (la, lo, near) => { const q = near ? under(...near) : px[0], [x, y] = q[3](la, lo); return [x + q[0], y + q[1]]; };
    if (ST.ov.air) AIR.px = air;
  }
  // The name of a base map, short
  const layerWord = L => (L ? (L.id === 'fresh' && freshDay(mapCenter(baseSpot())) ? `${t('Satellite', 'לוויין')}, ${dayWord(freshDay(mapCenter(baseSpot())).day)}` : SHORT[L.id] ? SHORT[L.id]() : he() ? L.he : L.name) : '');
  // The base maps offered: the short list, the one in use, and for the second map also all that are published for the place
  const bases = (us, now, all) => { const l = PMTopo.bases(us), c = mapCenter(baseSpot()), more = [now, 'fresh', ST.layer2, ...(all ? PMAtlas.at(c.lat, c.lon).map(q => q.id) : []), ...FIND.state.MINE.map(q => q.id)].filter((id, i, a) => PMTopo.LAYERS[id]?.more && a.indexOf(id) === i); return [...l, ...more.map(id => PMTopo.LAYERS[id])]; };
  // The second map: the one chosen, or a photograph beside a drawn map and a drawn map beside a photograph
  const PHOTO = ['sharp', 'imagery', 'worldSat'];
  // The layer of the second map: the one chosen, or else a topographic map beside a photo and a photo beside a map
  function secondLayer(cen, first) {
    const us = inUsBounds(cen.lat, cen.lon), ok = id => { const L = PMTopo.LAYERS[id]; return L && id !== first && (us ? L.scope !== 'abroad' : L.scope !== 'us'); };
    return ok(ST.layer2) ? ST.layer2 : PHOTO.includes(first) ? (us ? 'topo' : 'worldTopo') : 'sharp';
  }

  // Draws one map, w by h, with one base map
  function drawPane(g, w, h, layerId, safe) {
    const spot = baseSpot();
    const cen = mapCenter(spot);
    const z = clampZoom(ST.zoom);

    g.clearRect(0, 0, w, h);
    g.fillStyle = '#09111c';
    g.fillRect(0, 0, w, h);

    // Web Mercator projection helpers
    const n = 2 ** z;
    const [cxT, cyT] = PMTopo.tileXY(cen.lat, cen.lon, z);
    const pxOriginX = w / 2 - cxT * 256;
    const pxOriginY = h / 2 - cyT * 256;
    // With the map turned, everything turns about the middle of the picture; words stay upright.
    const faces = activeHeading(spot), rotDeg = ST.turn && ST.follow && faces != null ? -faces : 0, rot = rotDeg * Math.PI / 180, cosR = Math.cos(rot), sinR = Math.sin(rot);
    const toPx = (la, lo) => {
      const [tx, ty] = PMTopo.tileXY(la, lo, z), dx = pxOriginX + tx * 256 - w / 2, dy = pxOriginY + ty * 256 - h / 2;
      return [w / 2 + dx * cosR - dy * sinR, h / 2 + dx * sinR + dy * cosR];
    };
    const fromPx = (x, y) => {
      const dx = x - w / 2, dy = y - h / 2;
      return PMTopo.latLon((w / 2 + dx * cosR + dy * sinR - pxOriginX) / 256, (h / 2 - dx * sinR + dy * cosR - pxOriginY) / 256, z);
    };
    ST.fromPx = fromPx; ST.toPx = toPx;
    const half = rot ? Math.hypot(w, h) / 2 : 0, bx0 = rot ? w / 2 - half : 0, bx1 = rot ? w / 2 + half : w, by0 = rot ? h / 2 - half : 0, by1 = rot ? h / 2 + half : h;
    g.save(); g.translate(w / 2, h / 2); g.rotate(rot); g.translate(-w / 2, -h / 2);

    // Subtle offline topological contour grid pattern as immediate vector fallback under/behind tiles
    g.strokeStyle = 'rgba(127,209,199,0.06)';
    g.lineWidth = 1;
    for (let gx = (pxOriginX % 64 + 64) % 64 + Math.floor(bx0 / 64) * 64; gx < bx1; gx += 64) { g.beginPath(); g.moveTo(gx, by0); g.lineTo(gx, by1); g.stroke(); }
    for (let gy = (pxOriginY % 64 + 64) % 64 + Math.floor(by0 / 64) * 64; gy < by1; gy += 64) { g.beginPath(); g.moveTo(bx0, gy); g.lineTo(bx1, gy); g.stroke(); }

    // Draw base tile layer + optional tile overlays
    const x0 = Math.floor((bx0 - pxOriginX) / 256), x1 = Math.floor((bx1 - pxOriginX) / 256);
    const y0 = Math.floor((by0 - pxOriginY) / 256), y1 = Math.floor((by1 - pxOriginY) / 256);
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    const root = ST.storageInfo?.root, file = (id, zz, x, y) => root && globalThis.Capacitor?.convertFileSrc ? globalThis.Capacitor.convertFileSrc(`file://${root}/${id}/${zz}/${x}/${y}.tile`) : null;
    /**
     * One layer. Every tile is drawn at its own sharpness, or, until it comes or where there is none, as a piece of the next one down. url(z, x, y); top: the sharpest there is; low: how many steps down may stand in.
     * seen: a list in which it is written how many steps down each place was drawn, or 'no' where nothing came. may(key, k): whether a place may be drawn k steps down.
     */
    const drawLayer = (url, top, low, seen, may) => {
      for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
        if (ty < 0 || ty >= n) continue; const wx = ((tx % n) + n) % n, key = `${tx}:${ty}`; let ask = true, wait = false;
        for (let k = Math.max(0, z - top), k0 = k; k <= k0 + low && z - k >= 0; k++) {
          if (may && !may(key, k)) break;
          const u = url(z - k, wx >> k, ty >> k); if (!u) continue; const e = ask ? getTile(u) : tileCache.get(u);
          if (e?.ok) { const q = e.img.naturalWidth / 2 ** k, d = rot ? 257 : 256; g.drawImage(e.img, (wx & (2 ** k - 1)) * q, (ty & (2 ** k - 1)) * q, q, q, Math.round(pxOriginX + tx * 256), Math.round(pxOriginY + ty * 256), d, d); if (seen) seen.set(key, k); break; }
          if (e && !e.fail) wait = true;
          ask = ask && !!e?.fail; // what is still on its way is not asked for twice
        }
        if (seen && !seen.has(key) && !wait) seen.set(key, 'no');
      }
    };
    const usHere = inUsBounds(cen.lat, cen.lon), L = PMTopo.LAYERS[layerId];
    const PIC = layerId === 'sharp' ? picNow(cen) : null; // which photograph is meant: the official one, an earlier year, or an edition of the world's
    const SEEN = new Map(); // what came of the map itself
    if (online && PIC?.ed) drawLayer((zz, x, y) => PMAerial.editionUrl(PIC.ed, zz, x, y), 20, 6, SEEN);
    else if (online && L?.more) { drawLayer((zz, x, y) => PMTopo.drawUrl(usHere ? 'topo' : 'worldTopo', zz, x, y), 16, 4); if (layerId === 'fresh') freshSoon(cen); drawLayer((zz, x, y) => layerId === 'fresh' ? freshUrl(zz, x, y) : PMTopo.urlOf(layerId, zz, x, y), L.maxZoom, 5, SEEN); } // it may cover only a part: the usual map shows round it
    else if (online && layerId !== 'vector') drawLayer((zz, x, y) => PMTopo.drawUrl(layerId, zz, x, y), PMTopo.deepZoom(layerId), 6, SEEN);
    // The drawn map stands by itself, with a signal or without. With none it also lies under every other map, where it is on the phone.
    const drawn = layerId === 'vector' || !online && !!host().square; if (drawn) drawLayer((zz, x, y) => `vec:${zz}/${x}/${y}`, 18, 4, layerId === 'vector' ? SEEN : null);
    // The official photograph lies over the world's, which shows at its edges and until it comes. Farther out than zoom 13 it adds nothing.
    if (online && PIC?.naip && z >= 13) drawLayer((zz, x, y) => zz < 13 ? null : PMTopo.drawUrl('imagery', zz, x, y), 19, 3);
    if (online && PIC?.q && z >= 13) drawLayer((zz, x, y) => zz < 13 ? null : PMAerial.url(PIC.q, zz, x, y, PIC.year), PIC.q.z, 3);
    // What was saved on the phone stands in only where the map itself is missing. Of the same map a sharper saved piece takes the place of a blurred one; another map shows only where nothing came at all.
    { const id = L?.scope === 'us' ? layerId : usHere ? 'topo' : '', same = id === layerId; if (id) drawLayer((zz, x, y) => file(id, zz, x, y), 15, 7, null, (key, k) => { const q = SEEN.get(key); return layerId === 'vector' ? q === 'no' : !online || q === 'no' || same && (q === undefined || k < q); }); }
    const over = (id, low) => drawLayer((zz, x, y) => PMTopo.overlayUrl(id, zz, x, y), PMTopo.OVERLAYS[id].maxZoom, low);
    TOOLS.drawUnder(g, toPx);
    if (online && ST.ov.hydro && usHere) over('hydro', 3);
    if (online && ST.ov.roads) over('roads', 2);
    if (online && ST.ov.trails) over(GUIDE.state.kind, 3);
    if (online) for (const k of ['flood', 'floodus', 'wild', 'horse', 'snow', 'sea', 'forest', 'parks']) if (ST.ov[k] && (usHere || PMTopo.OVERLAYS[k].scope === 'world')) over(k, 3);
    if (online && ST.ov.traf && TF.key) { // while the new picture is on its way the one before it stays, for six minutes and no longer
      const n = 2 ** z, sl = PMTravel.trafSlot(Date.now()); let all = true, seen = false, bad = false; g.save(); g.globalAlpha = .9;
      for (let tx = Math.floor(x0); tx <= Math.floor(x1); tx++) for (let ty = Math.floor(y0); ty <= Math.floor(y1); ty++) { if (ty < 0 || ty >= n) continue; const X = ((tx % n) + n) % n, u = i => PMTravel.trafTile(z, X, ty, TF.key, sl - i); let e = getTile(u(0)); if (e?.fail) bad = true; if (!e?.ok) { all = false; e = [1, 2].map(i => tileCache.get(u(i))).find(q => q?.ok); } if (e?.ok) { seen = true; g.drawImage(e.img, pxOriginX + tx * 256, pxOriginY + ty * 256, 256, 256); } }
      g.restore(); if (all && seen && TF.slot !== sl) { TF.slot = sl; TF.at = Date.now(); TF.failed = false; setTimeout(() => updateMapDom(true), 0); } else if (bad && !seen && !TF.failed) { TF.failed = true; TF.at = 0; setTimeout(() => updateMapDom(true), 0); if (!TF.bad) trafAsk(cen).catch(() => {}).then(() => updateMapDom(true)); }
    }
    for (const k of ['trees', 'months', 'heat']) if (online && ST.ov[k]) { g.save(); if (k !== 'heat') g.globalAlpha = .55; drawLayer((zz, x, y) => PMWorld.url(k, zz, x, y), PMWorld.LAYERS[k].top, 3); g.restore(); } // src/world-core.js
    if (online && ST.ov.labels) over('labels', 2);

    if (ST.ov.clouds) { const q = cloudSoon(cen); if (q && online) { const zr = Math.min(z, q.max), k = 2 ** (z - zr), S = 256 * k; g.save(); g.globalAlpha = .6; g.imageSmoothingEnabled = false; for (let tx = Math.floor(x0 / k); tx <= Math.floor(x1 / k); tx++) for (let ty = Math.floor(y0 / k); ty <= Math.floor(y1 / k); ty++) { const m = 2 ** zr; if (ty < 0 || ty >= m) continue; const e = getTile(q.u(zr, ((tx % m) + m) % m, ty)); if (e?.ok) g.drawImage(e.img, pxOriginX + tx * S, pxOriginY + ty * S, S, S); } g.restore(); } }
    if (ST.ov.rain && z >= 7 && scopeSoon(cen)) {
      const s = SC.now; g.save(); g.globalAlpha = .72; g.imageSmoothingEnabled = false; for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) { const c = scopeTile(s, z, tx, ty); if (c?.img) g.drawImage(c.img, Math.round(pxOriginX + tx * 256), Math.round(pxOriginY + ty * 256), rot ? 257 : 256, rot ? 257 : 256); } g.restore();
    } else if (ST.ov.rain) {
      radarSoon(); const r = WXM.rad;
      if (r && online) { const zr = Math.min(z, r.max), k = 2 ** (z - zr), S = 256 * k; g.save(); g.globalAlpha = .62; g.imageSmoothingEnabled = false; for (let tx = Math.floor(x0 / k); tx <= Math.floor(x1 / k); tx++) for (let ty = Math.floor(y0 / k); ty <= Math.floor(y1 / k); ty++) { const q = 2 ** zr; if (ty < 0 || ty >= q) continue; const e = getTile(r.u(zr, ((tx % q) + q) % q, ty)); if (e?.ok) g.drawImage(e.img, pxOriginX + tx * S, pxOriginY + ty * S, S, S); } g.restore(); }
    }
    g.restore();

    if (layerId === 'vector') vecNames(g, w, h, z, x0, x1, y0, y1, toPx, rot);
    if (ST.ov.overture) drawOverture(g, w, h, z, x0, x1, y0, y1, toPx);

    // Solar day/night terminator wash when enabled
    if (ST.ov.solar) {
      const s = sunAtSpot(cen.lat, cen.lon);
      if (s && s.alt < -6) {
        g.fillStyle = 'rgba(6,12,24,0.28)';
        g.fillRect(0, 0, w, h);
      }
    }

    // MGRS / UTM Military Grid lines (auto-spacing 10km / 1km / 100m by zoom)
    if (ST.ov.mgrs && typeof PMMgrs !== 'undefined') {
      const step = z >= 19 ? 10 : z >= 15 ? 100 : z >= 11 ? 1000 : 10000;
      const cor = [fromPx(0, 0), fromPx(w, 0), fromPx(0, h), fromPx(w, h)], las = cor.map(q => q[0]), los = cor.map(q => q[1]);
      const nw = [Math.max(...las), Math.min(...los)], se = [Math.min(...las), Math.max(...los)];
      const uCen = PMMgrs.toUtm(cen.lat, cen.lon);
      if (uCen && Math.abs(cen.lat) < 80) {
        const uNW = PMMgrs.toUtm(nw[0], Math.max(-180, Math.min(180, nw[1])));
        const uSE = PMMgrs.toUtm(se[0], Math.max(-180, Math.min(180, se[1])));
        const eMin = Math.floor(Math.min(uCen.east - 12 * step, (uNW?.zone === uCen.zone ? uNW.east : uCen.east - 8 * step)) / step) * step;
        const eMax = Math.ceil(Math.max(uCen.east + 12 * step, (uSE?.zone === uCen.zone ? uSE.east : uCen.east + 8 * step)) / step) * step;
        const nMin = Math.floor(Math.min(uCen.north - 10 * step, (uSE?.zone === uCen.zone ? uSE.north : uCen.north - 6 * step)) / step) * step;
        const nMax = Math.ceil(Math.max(uCen.north + 10 * step, (uNW?.zone === uCen.zone ? uNW.north : uCen.north + 6 * step)) / step) * step;

        g.strokeStyle = 'rgba(242,198,109,0.40)';
        g.font = 'bold 10px sans-serif';
        if ((eMax - eMin) / step <= 32) {
          for (let e = eMin; e <= eMax; e += step) {
            const p0 = PMMgrs.fromUtm({ ...uCen, east: e, north: nMin }), p1 = PMMgrs.fromUtm({ ...uCen, east: e, north: nMax });
            if (!p0 || !p1) continue;
            const [xA, yA] = toPx(p0.lat, p0.lon), [xB, yB] = toPx(p1.lat, p1.lon);
            g.lineWidth = e % (step * 10) === 0 ? 1.5 : 0.8;
            g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
            if (!rot && !ST.mapDrawer && xB > safe.left && xB < w - safe.right) {
              const lbl = String(Math.floor((e % 100000) / step)).padStart(step === 10 ? 4 : step === 100 ? 3 : step === 1000 ? 2 : 1, '0');
              g.fillStyle = 'rgba(11,17,25,0.78)'; g.fillRect(xB - 14, h - safe.bottom - 6, 28, 13);
              g.fillStyle = '#f2c66d'; g.textAlign = 'center'; g.fillText(lbl, xB, h - safe.bottom + 4);
            }
          }
        }
        if ((nMax - nMin) / step <= 32) {
          for (let nr = nMin; nr <= nMax; nr += step) {
            const p0 = PMMgrs.fromUtm({ ...uCen, east: eMin, north: nr }), p1 = PMMgrs.fromUtm({ ...uCen, east: eMax, north: nr });
            if (!p0 || !p1) continue;
            const [xA, yA] = toPx(p0.lat, p0.lon), [xB, yB] = toPx(p1.lat, p1.lon);
            g.lineWidth = nr % (step * 10) === 0 ? 1.5 : 0.8;
            g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
            if (!rot && !ST.mapDrawer && yA > safe.top && yA < h - safe.bottom) {
              const lbl = String(Math.floor((nr % 100000) / step)).padStart(step === 10 ? 4 : step === 100 ? 3 : step === 1000 ? 2 : 1, '0');
              g.fillStyle = 'rgba(11,17,25,0.78)'; g.fillRect(4, yA - 7, 30, 13);
              g.fillStyle = '#f2c66d'; g.textAlign = 'left'; g.fillText(lbl, 7, yA + 3);
            }
          }
        }
      }
    }

    // Recorded track polyline with dark contrast halo and directional chevrons
    const pts = ST.rec.pts;
    if (pts.length >= 2) {
      g.lineCap = 'round';
      for (const pass of ['halo', 'stroke']) {
        g.lineWidth = pass === 'halo' ? (ST.traceBack ? 6 : 5.2) : (ST.traceBack ? 3.4 : 3);
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1], p1 = pts[i];
          const [xA, yA] = toPx(p0.lat, p0.lon), [xB, yB] = toPx(p1.lat, p1.lon);
          if (pass === 'halo' && p1.suspect) continue;
          if (pass === 'halo') {
            g.strokeStyle = 'rgba(8,14,24,0.82)';
            g.setLineDash([]);
          } else {
            const sa = PMTravel.sunAlt(p1.lat, p1.lon, p1.t || Date.now());
            g.strokeStyle = p1.suspect ? '#ff8a8a' : ST.traceBack ? '#78dba0' : (sa != null ? PMTravel.depthColor(sa) : '#7fd1c7');
            g.setLineDash(p1.suspect ? [4, 4] : []);
          }
          g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
        }
      }
      g.setLineDash([]);

      // Directional chevrons along the track (reversed when Way Back mode highlights return along trail)
      let lastArrow = null;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1], p1 = pts[i];
        if (p1.suspect) continue;
        const [xA, yA] = toPx(p0.lat, p0.lon), [xB, yB] = toPx(p1.lat, p1.lon);
        const mx = (xA + xB) / 2, my = (yA + yB) / 2;
        if (mx < 8 || mx > w - 8 || my < 8 || my > h - 8) continue;
        const dSeg = Math.hypot(xB - xA, yB - yA);
        if (dSeg < 12) continue;
        if (lastArrow && Math.hypot(mx - lastArrow[0], my - lastArrow[1]) < 42) continue;
        const ang = ST.traceBack ? Math.atan2(yA - yB, xA - xB) : Math.atan2(yB - yA, xB - xA);
        drawArrowHead(g, mx, my, ang, 7, ST.traceBack ? '#78dba0' : '#f0efea', '#0e0e0d');
        lastArrow = [mx, my];
      }
    }

    // Tactical Range Rings + Cardinal markers around GPS fix
    const [gx, gy] = toPx(spot.lat, spot.lon);
    const sb = PMTopo.scaleBar(cen.lat, z, 100);
    if (useUS()) {
      const ft = .3048, mi = 1609.344, l = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].map(q => [q * ft, `${q} ${t('ft', 'רגל')}`]).concat([.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].map(q => [q * mi, `${q} ${t('mi', 'מייל')}`]));
      const q = l.filter(k => k[0] / sb.mPerPx <= 110).pop() || l[0]; sb.px = q[0] / sb.mPerPx; sb.say = q[1];
    } else if (units().dist === 'nmi' && 100 * sb.mPerPx > 900) { const l = [.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].map(q => [q * 1852, `${q} ${t('NM', 'מייל ימי')}`]), q = l.filter(k => k[0] / sb.mPerPx <= 110).pop() || l[0]; sb.px = q[0] / sb.mPerPx; sb.say = q[1]; }
    if (ST.ov.rings) {
      const mPerPx = sb.mPerPx;
      const ringRadii = [100, 500, 1000, 4000];
      g.textAlign = 'left'; g.font = '10px sans-serif';
      for (const rm of ringRadii) {
        const rPx = rm / mPerPx;
        if (rPx < 14 || rPx > Math.max(w, h) * 1.1) continue;
        g.strokeStyle = rm === 4000 ? 'rgba(255,159,90,0.65)' : 'rgba(120,219,160,0.45)';
        g.setLineDash(rm === 4000 ? [5, 4] : []);
        g.lineWidth = 1.2;
        g.beginPath(); g.arc(gx, gy, rPx, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        g.fillStyle = rm === 4000 ? '#ff9f5a' : '#78dba0';
        g.fillText(rm >= 1000 ? `${rm / 1000}km` : `${rm}m`, gx + rPx * 0.71 + 3, gy - rPx * 0.71);
      }
    }

    // Direct Return-to-Start line ("where you started & how to get back")
    const hdgDeg = activeHeading(spot);
    const guide = PMTravel.returnGuide(pts, spot, { origin: ST.sessionStart, headingDeg: hdgDeg, mode: ST.mode });
    const homeward = ST.traceBack && !targetWpt();
    if (guide.ok && (guide.fromTrack || homeward)) {
      const [sx, sy] = toPx(guide.start.lat, guide.start.lon);
      if (homeward && guide.directM >= 3) {
        const seg = clipSeg(gx, gy, sx, sy, safe.left, safe.top, w - safe.right, h - safe.bottom);
        const ang = Math.atan2(sy - gy, sx - gx);
        const distTxt = fmtDist(guide.directM);
        const brgTxt = `${Math.round(guide.directBearing)}° ${cardinal(guide.directBearing)}`;
        const retLbl = `↩ \u2068${distTxt}\u2069 · \u2068${brgTxt}\u2069`;
        if (seg) {
          g.lineCap = 'round';
          g.strokeStyle = 'rgba(8,14,24,0.82)'; g.lineWidth = 5; g.setLineDash([9, 6]);
          g.beginPath(); g.moveTo(seg.x0, seg.y0); g.lineTo(seg.x1, seg.y1); g.stroke();
          g.strokeStyle = ST.traceBack ? '#78dba0' : '#f2c66d'; g.lineWidth = ST.traceBack ? 3.2 : 2.5;
          g.beginPath(); g.moveTo(seg.x0, seg.y0); g.lineTo(seg.x1, seg.y1); g.stroke();
          g.setLineDash([]);

          const segLen = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0);
          if (segLen >= 24) {
            const ax = seg.clip1 ? seg.x1 : seg.x1 - Math.cos(ang) * 14;
            const ay = seg.clip1 ? seg.y1 : seg.y1 - Math.sin(ang) * 14;
            drawArrowHead(g, ax, ay, ang, 10, ST.traceBack ? '#78dba0' : '#f2c66d', '#0e0e0d');
          }
          if (segLen >= 140) {
            drawArrowHead(g, seg.x0 + (seg.x1 - seg.x0) * 0.35, seg.y0 + (seg.y1 - seg.y0) * 0.35, ang, 8.5, ST.traceBack ? '#78dba0' : '#f2c66d', '#0e0e0d');
          }
          if (segLen >= 42) {
            drawPill(g, retLbl, (seg.x0 + seg.x1) / 2, (seg.y0 + seg.y1) / 2, w, h, {
              bg: 'rgba(13,19,30,0.92)',
              border: ST.traceBack ? '#78dba0' : '#f2c66d',
              fg: ST.traceBack ? '#78dba0' : '#f2c66d'
            });
          }
        } else {
          // Both GPS and Start are outside current viewport: draw an edge pointer from screen center toward Start
          const ray = clipSeg(w / 2, h / 2, sx, sy, safe.left, safe.top, w - safe.right, h - safe.bottom);
          if (ray) {
            drawArrowHead(g, ray.x1, ray.y1, ang, 10, '#f2c66d', '#0e0e0d');
            drawPill(g, `↩ ${t('Start', 'התחלה')} · ${distTxt} · ${brgTxt}`, ray.x1, ray.y1 - 16, w, h, {
              bg: 'rgba(13,19,30,0.92)', border: '#f2c66d', fg: '#f2c66d'
            });
          }
        }
      }

      // Start point badge when inside or near viewport
      if (sx > -30 && sx < w + 30 && sy > -30 && sy < h + 30) {
        g.fillStyle = 'rgba(105,219,124,0.22)';
        g.beginPath(); g.arc(sx, sy, 14, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#69db7c';
        g.strokeStyle = '#0e0e0d';
        g.lineWidth = 2;
        g.fillRect(sx - 7, sy - 7, 14, 14);
        g.strokeRect(sx - 7, sy - 7, 14, 14);
        g.fillStyle = '#0e0e0d'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t('S', 'ה'), sx, sy + 0.5);
        const stLbl = `${t('Start', 'התחלה')}${guide.start.t ? ` · ${fmtTime(guide.start.t)}` : ''}`;
        drawPill(g, stLbl, sx, sy + 20, w, h, { bg: 'rgba(9,15,25,0.9)', border: '#69db7c', fg: '#78dba0', boxH: 17 });
      }
    }

    if (ST.ov.sun && !quiet()) { // turned until this line points at the sun, the map lies true, with no magnet in it
      const s = sunAtSpot(spot.lat, spot.lon); if (s && s.alt > 1 && Number.isFinite(s.az)) for (const [az, col, dash, len, word] of [[s.az, '#ffd54a', [], 150, '☉'], [s.az + 180, '#3a3a36', [5, 5], 110, t('shadow', 'צל')]]) { const a = (az + rotDeg - 90) * Math.PI / 180, x = gx + Math.cos(a) * len, y = gy + Math.sin(a) * len; for (const [c, lw] of [[word === '☉' ? '#0e0e0d' : '#ffffff', 6], [col, 3]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(dash); g.beginPath(); g.moveTo(gx, gy); g.lineTo(x, y); g.stroke(); } g.setLineDash([]); drawPill(g, word === '☉' ? `☉ ${Math.round(s.az)}°` : word, x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#ffd54a', fg: '#ffd54a', boxH: 18 }); }
    }
    if (ST.ov.steep) drawSteep(g, toPx, fromPx, w, h, z);
    if (ST.ov.land || ST.ov.lots) drawLand(g, toPx, fromPx, w, h, z);
    if (ST.ov.warn) drawWarn(g, toPx, fromPx, w, h, z);
    if (ST.ov.rain) drawStorms(g, toPx);
    ROOM.length = 0; { const [x, y] = toPx(spot.lat, spot.lon); room(x, y, 30); } // you, and the arrow of the way you face, stay clear
    for (const m of liveMarks()) { const [x, y] = toPx(m.lat, m.lon); ROOM.push([x, y, 12]); } // so do your own marks
    if (ST.ov.help) drawHelp(g, toPx, w, h); drawLim(g, toPx, w, h); if (ST.ov.spots) drawSpots(g, toPx, w, h); drawCard(g, toPx, w, h); drawMeasure(g, toPx, w, h);
    INSIDE?.draw(g, toPx, w, h); SPOT?.draw(g, toPx, w, h); COMING?.draw(g, toPx, w, h); READY.draw(g, toPx, w, h); DEEP.draw(g, toPx, w, h); FIND.draw(g, toPx, w, h); OVER.draw(g, toPx, w, h); WATCH.draw(g, toPx, w, h); TOOLS.drawOver(g, toPx, w, h); TOUR.draw(g, toPx, w, h); drawPlan(g, toPx, w, h); if (PL.go == null && (PL.on || ST.mapDrawer === 'ways')) WAYS.draw(g, toPx); drawSee(g, toPx); if (ST.ov.traf) drawOpen(g, toPx, w, h, rotDeg); if (ST.ov.air) drawAir(g, toPx, w, h, rotDeg);
    for (const m of ST.marks || []) { const [x, y] = toPx(m.lat, m.lon); if (Number.isFinite(m.brg)) { const a = (m.brg + 180 + rotDeg - 90) * Math.PI / 180, sg = clipSeg(x, y, x + 6000 * Math.cos(a), y + 6000 * Math.sin(a), 0, 0, w, h); if (sg) for (const [c, lw] of [['#ffffff', 5], ['#1f3f8f', 2.4]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash([]); g.beginPath(); g.moveTo(sg.x0, sg.y0); g.lineTo(sg.x1, sg.y1); g.stroke(); } } drawPill(g, `${t('Landmark', 'נקודת ציון')} ${ST.marks.indexOf(m) + 1}`, x, y - 16, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8fb0ff', fg: '#f0efea', boxH: 18 }); }

    // Active course line to target waypoint
    const tgt = targetWpt();
    if (tgt) {
      const [tx, ty] = toPx(tgt.lat, tgt.lon);
      const tSeg = clipSeg(gx, gy, tx, ty, 14, 14, w - 14, h - 14);
      if (tSeg) {
        g.strokeStyle = '#ff746c'; g.lineWidth = 2; g.setLineDash([6, 4]);
        g.beginPath(); g.moveTo(tSeg.x0, tSeg.y0); g.lineTo(tSeg.x1, tSeg.y1); g.stroke();
        g.setLineDash([]);
        if (Math.hypot(tSeg.x1 - tSeg.x0, tSeg.y1 - tSeg.y0) >= 44) {
          const td = PMTravel.meters(spot, tgt), tb = PMTravel.bearingTo(spot, tgt);
          drawPill(g, `\u2068${tgt.name.slice(0, 12)}\u2069 · \u2068${fmtDist(td)}\u2069 · \u2068${tgt.card ? azWord(PMCard.from(tb, CARD.north, cardNorths(spot)), CARD.north) : `${Math.round(tb)}°`}\u2069`, (tSeg.x0 + tSeg.x1) / 2, (tSeg.y0 + tSeg.y1) / 2, w, h, {
            bg: 'rgba(13,19,30,0.9)', border: '#ff746c', fg: '#ff9b95', boxH: 17
          });
        }
      }
    }

    // The way by steps, from the place where it began
    if (spot.steps) { const q = WK.w.at(); if (q) { const l = [q.from, ...q.line].map(p => toPx(p.lat, p.lon)); g.save(); g.lineJoin = 'round'; for (const [c, lw, da] of [['#0e0e0d', 5, []], ['#ffffff', 2.4, [3, 4]]]) { g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(da); g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } g.setLineDash([]); g.beginPath(); g.arc(...l[0], 5, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = '#0e0e0d'; g.lineWidth = 2; g.stroke(); g.restore(); } }
    // The error of the position, the way you face, and you
    drawSignals(g, toPx, sb.mPerPx, w, h);
    const still = quiet(); if (ST.ov.prov && !still && (!ST.mapDrawer || ST.mapDrawer === 'layers')) drawSources(g, toPx, sb.mPerPx, rotDeg); if (ST.ov.prov && !still && !ST.mapDrawer && ST.satAs === 'sky') drawSky(g, gx, gy, rotDeg);
    if (Number.isFinite(spot.acc) && spot.acc > 0 && !(ST.ov.prov && !still && ST.sources.gps)) {
      const rAcc = spot.acc / sb.mPerPx; // to scale, however large: a circle made smaller would promise what the GPS does not
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.strokeStyle = 'rgba(14,14,13,0.65)';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(gx, gy, rAcc, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    if (hdgDeg != null) {
      // the beam is as wide as the phone's own error; with no error known there is only a line
      const hr = (hdgDeg + rotDeg - 90) * Math.PI / 180, eb = ST.ori.on ? errOf(ST.ori) : Number.isFinite(spot.bacc) ? spot.bacc : null, wide = eb != null ? Math.max(4, eb) * Math.PI / 180 : 0;
      const aligned = guide.ok && guide.turnDeg != null && Math.abs(guide.turnDeg) <= 18;
      g.save();
      g.fillStyle = aligned && ST.traceBack ? 'rgba(105,219,124,0.28)' : 'rgba(14,14,13,0.30)';
      if (wide) { g.beginPath(); g.moveTo(gx, gy); g.arc(gx, gy, 64, hr - wide, hr + wide); g.closePath(); g.fill(); }
      g.strokeStyle = aligned && ST.traceBack ? 'rgba(105,219,124,0.8)' : '#0e0e0d';
      g.lineWidth = 2.6; g.setLineDash([]);
      g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(hr) * 62, gy + Math.sin(hr) * 62); g.stroke();
      g.setLineDash([]);
      g.restore();
    }
    if (ST.ov.wind) drawWind(g, gx, gy, rotDeg, spot);
    // You: an arrowhead the way you face; with no direction known a ring, which points nowhere
    g.save(); g.translate(gx, gy); g.lineJoin = 'round';
    if (hdgDeg != null) {
      g.rotate((hdgDeg + rotDeg) * Math.PI / 180);
      g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 7); g.lineTo(-12, 13); g.closePath();
      g.strokeStyle = spot.saved ? '#0e0e0d' : '#ffffff'; g.lineWidth = 6; g.stroke(); g.fillStyle = spot.saved ? '#ffffff' : '#0e0e0d'; g.fill(); // white inside: not live
    } else {
      for (const [col, lw] of [['#ffffff', 8], ['#0e0e0d', 3.5]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = '#0e0e0d'; g.beginPath(); g.arc(0, 0, 2.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();

    // Waypoint markers + MGRS Pin
    const allPins = [...liveMarks(), ...(ST.mgrsPin ? [{ ...ST.mgrsPin, name: 'MGRS', isMgrs: true }] : [])];
    for (const wp of allPins) {
      const [px, py] = toPx(wp.lat, wp.lon);
      if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
      g.fillStyle = wp.id === ST.targetId ? '#ff746c' : wp.isMgrs ? '#f2c66d' : '#69db7c';
      g.strokeStyle = '#0e0e0d'; g.lineWidth = 2;
      { const k = MK[wp.sym]?.[0]; g.beginPath(); g.arc(px, py, k ? 10 : 6, 0, Math.PI * 2); if (k === '!') g.fillStyle = '#f2c66d'; g.fill(); g.stroke(); if (k) { g.fillStyle = '#0e0e0d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${k.length > 1 ? 9.5 : 12}px Inter, sans-serif`; g.fillText(k, px, py + .5); } }
      drawPill(g, wp.name.slice(0, 14), px, py - 15, w, h, {
        bg: 'rgba(9,15,25,0.88)',
        border: wp.id === ST.targetId ? '#ff746c' : 'rgba(255,255,255,0.2)',
        boxH: 16
      });
    }

    // The held point, and a cross in the middle once the map was moved off you
    const cross = (x, y, col) => { for (const [k, lw] of [['rgba(14,14,13,.75)', 4.5], [col, 2]]) { g.strokeStyle = k; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 13, y); g.lineTo(x - 4, y); g.moveTo(x + 4, y); g.lineTo(x + 13, y); g.moveTo(x, y - 13); g.lineTo(x, y - 4); g.moveTo(x, y + 4); g.lineTo(x, y + 13); g.stroke(); } };
    if (ST.pick && !ST.pick.me) cross(...toPx(ST.pick.lat, ST.pick.lon), '#ff8a7a');
    else if (aimed()) cross(w / 2, h / 2, '#ffffff');

    // Scale bar bottom-left + North & Declination badge bottom-right (clear of top HUD & side buttons)
    const sbW = Math.round(sb.px) + 16;
    g.fillStyle = 'rgba(11,17,25,0.86)'; g.fillRect(10, h - 28, sbW, 20);
    g.strokeStyle = '#f0efea'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(16, h - 13); g.lineTo(16 + sb.px, h - 13); g.stroke();
    g.fillStyle = '#f0efea'; g.font = '11px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(sb.say ? sb.say : sb.m >= 1000 ? `${sb.m / 1000} km` : `${sb.m} m`, 16, h - 17);

    // north on the map
    const nx = 10 + sbW + 18, ny = h - 18;
    g.fillStyle = 'rgba(11,17,25,0.86)'; g.beginPath(); g.arc(nx, ny, 12, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(nx, ny); g.rotate(rot); g.fillStyle = '#ff8a7a'; g.beginPath(); g.moveTo(0, -9); g.lineTo(4.5, 0); g.lineTo(-4.5, 0); g.closePath(); g.fill();
    g.fillStyle = '#f0efea'; g.beginPath(); g.moveTo(0, 9); g.lineTo(4.5, 0); g.lineTo(-4.5, 0); g.closePath(); g.fill(); g.restore();
  }

  // ---------- COMPASS (travel/compass): one dial, two faces ----------
  const BAD_ERR = 179.5; // Google Play services: "This method returns 180 in the case that the estimated heading error is invalid." (DeviceOrientation reference)
  const errOf = ori => (ori.held ? ori.held.err : !ori.cal && Number.isFinite(ori.err) && ori.err < BAD_ERR ? ori.err : null);
  // Is the magnetic field bent here? Compared with what it should be at this place, in strength and in slant.
  const bentNow = (ori, wmm) => (typeof PMHead !== 'undefined' && Number.isFinite(ori.field) && Number.isFinite(ori.dip) && wmm ? PMHead.field(ori.field, ori.dip, ori.expField ?? wmm.F / 1000, ori.expDip ?? wmm.I) : null);
  // The heading from magnetic north, as measured, or reckoned back from the true one
  const magOf = (ori, decl) => (Number.isFinite(ori.magHeading) ? ori.magHeading : Number.isFinite(ori.heading) && Number.isFinite(decl) ? ((ori.heading - decl) % 360 + 360) % 360 : null);
  // An angle in degrees or in mils
  const ang = a => (ST.mil ? `${Math.round(a * 6400 / 360) % 6400}` : `${Math.round(a) % 360}°`);

  // What the compass can point to: the goal, and the sun and moon while they are up
  function cmpTargets(spot) {
    const nav = navTarget(spot, guideNow(spot)), sun = sunAtSpot(spot.lat, spot.lon), moon = host().moon ? host().moon(spot.lat, spot.lon, Date.now()) : null;
    const out = [];
    if (nav && Number.isFinite(nav.brg)) out.push({ k: 'nav', name: nav.name, az: nav.brg, col: '#ff8a7a', sub: fmtDist(nav.m) });
    if (sun && sun.alt > 0 && Number.isFinite(sun.az)) out.push({ k: 'sun', name: t('Sun', 'שמש'), az: sun.az, col: '#ffe08a', sub: t('Line it up with the real sun to check', 'כוון לשמש עצמה כדי לבדוק') });
    if (moon && moon.alt > 0 && Number.isFinite(moon.az)) out.push({ k: 'moon', name: t('Moon', 'ירח'), az: moon.az, col: '#cfdcf0', sub: t('Line it up with the real moon to check', 'כוון לירח עצמו כדי לבדוק') });
    return out;
  }
  // The one it points to now. With no goal it is none, until the sun or the moon is chosen: an arrow that nobody asked for is taken for north
  const cmpPick = list => list.find(x => x.k === ST.cmpTo) || null;

  // How far the compass can be trusted, in words
  function cmpStatus(ori, wmm) {
    if (!Number.isFinite(ori.heading)) return ['wait', ori.on ? t('Waiting for the phone’s sensors', 'ממתין לחיישני הטלפון') : t('The compass is off', 'המצפן כבוי')];
    if (ori.held) { const e = ori.held.err, near = e != null ? ` ±${Math.round(e)}°` : ''; return [e != null && e < 15 ? 'good' : 'warn', GY.k.isSet() ? t(`By the hills and the gyroscope${near}`, `לפי הגבעות והג׳ירוסקופ${near}`) : t(`Iron is near. The gyroscope has kept the direction for ${Math.round(ori.held.s)} s${near}`, `יש ברזל בקרבת מקום. הג׳ירוסקופ שומר על הכיוון כבר ${Math.round(ori.held.s)} שנ׳${near}`)]; }
    if (ori.cal) return ['good', t(`Set by you ${Math.round((Date.now() - ori.cal.at) / 60000)} min ago, by the sky, a street or a walk`, `כוון על ידך לפני ${Math.round((Date.now() - ori.cal.at) / 60000)} דק׳, לפי השמים, רחוב או הליכה`)];
    const e = errOf(ori), bent = bentNow(ori, wmm)?.bent;
    const err = e != null ? t(`Good to about ±${Math.round(e)}°`, `דיוק: כ־±${Math.round(e)}°`) : t('Error not known yet. Turn the phone in a figure 8', 'הטעות עדיין לא ידועה. סובב את הטלפון בצורת 8');
    return [bent || e == null || e > 25 ? 'warn' : 'good', bent ? `${err}. ${t('Metal or a magnet may be near', 'ייתכן שיש מתכת או מגנט בקרבת מקום')}` : err];
  }

  // The compass's page
  function compassHtml(spot) {
    const face = ST.cmpFace, list = cmpTargets(spot), to = cmpPick(list), wmm = wmmNow(spot), ori = ST.ori, [cls, say] = cmpStatus(ori, wmm);
    const head = `<div class="tv-topbar"><button type="button" class="tv-ib tv-back" aria-label="${ST.cmpInfo ? t('Back to the compass', 'חזרה למצפן') : t('Back to the map', 'חזרה למפה')}">${ico('back')}</button>`;
    if (ST.cmpInfo) return `<div class="tv-full tv-cmp info">${head}<h3>${t('The numbers', 'המספרים')}</h3></div><div class="tv-scroll">${numbersHtml(spot, wmm)}</div></div>`;
    return `<div class="tv-full tv-cmp">${head}
        <div class="tv-seg" role="group" aria-label="${t('Kind of compass', 'סוג המצפן')}"><button type="button" data-tv-face="to" aria-pressed="${face === 'to'}">${t('Compass', 'מצפן')}</button><button type="button" data-tv-face="two" aria-pressed="${face === 'two'}">${t('True & magnetic', 'אמיתי ומגנטי')}</button><button type="button" data-tv-face="sat" aria-pressed="${face === 'sat'}">${t('Satellites', 'לוויינים')}</button></div>
        <button type="button" class="tv-ib" id="tv-cmp-info" aria-label="${t('The numbers, explained', 'המספרים, מוסברים')}">?</button></div>
      ${face !== 'two' ? `<div class="tv-hdg"><b id="tv-cmp-true" dir="ltr">—</b><span id="tv-cmp-card"></span></div>` : `<div id="tv-cmp-gauge">${gaugesSvg(spot, wmm)}</div>`}
      ${face === 'sat' ? `${POS.faceHtml()}</div>` : `<div class="tv-dial"><canvas id="tv-cmp" data-flex-h="1" role="img" aria-label="${face === 'to' ? t('Compass with an arrow to the chosen direction', 'מצפן עם חץ לכיוון שנבחר') : t('Compass with a ring for true north, a ring for magnetic north, and a level', 'מצפן עם טבעת לצפון אמיתי, טבעת לצפון מגנטי ופלס')}"></canvas></div>
      ${face === 'two' ? `<div class="tv-cmp-big"><div><div id="tv-cmp-true" class="v" style="color:#9fd05a" dir="ltr">—</div><div class="k">${t('True', 'אמיתי')}</div></div><div><div id="tv-cmp-mag" class="v" style="color:#e8dc4a" dir="ltr">—</div><div class="k">${t('Magnetic', 'מגנטי')}</div></div><div><div id="tv-cmp-decl" class="v" style="color:#7cc4f2" dir="ltr">—</div><div class="k">${t('Declination', 'נטייה')}</div></div><button type="button" id="tv-cmp-mil" aria-label="${ST.mil ? t('Show degrees', 'הצג מעלות') : t('Show mils (6400)', 'הצגת אלפיות (6400)')}"><b>${ST.mil ? '360°' : '6400'}</b>${ST.mil ? t('degrees', 'מעלות') : t('mils', 'אלפיות')}</button></div>` : ''}
      <div class="tv-turn"><b id="tv-cmp-turn"${to ? ` style="color:${to.col}"` : ''}></b><span id="tv-cmp-sub"></span></div>
      <div class="tv-acts tv-to" role="group" aria-label="${t('Point to', 'הצבע אל')}">${list.map(x => `<button type="button" data-tv-to="${x.k}" class="${x === to ? 'pri' : ''}" aria-pressed="${x === to}">${esc(x.name)}</button>`).join('')}</div>
      ${ori.on ? '' : `<div class="tv-acts"><button type="button" class="pri" id="tv-ori-on">${t('Turn on the compass', 'הפעל את המצפן')}</button></div>`}<p class="small dim" id="tv-cmp-sm"><bdi>${sunMoonSay(spot)}</bdi></p><p id="tv-cmp-status" class="tv-status ${cls}" role="status">${say}</p>
    </div>`}`;
  }

  // Two small dials: how stormy the earth's field is, and how far the field here is from what the model expects
  function gaugesSvg(spot, wmm) {
    const ori = ST.ori, kp = Number.isFinite(host().kp?.kp) ? host().kp.kp : null, an = PMTravel.magneticAnomalyPct(ori.field, ori.expField ?? (wmm ? wmm.F / 1000 : null));
    const one = (x, frac, col, name, val, a, b) => {
      const p = (r, f) => { const q = (-160 + 140 * f) * Math.PI / 180; return `${(x + r * Math.cos(q)).toFixed(1)} ${(66 + r * Math.sin(q)).toFixed(1)}`; };
      return `<path d="M${p(46, 0)} A46 46 0 0 1 ${p(46, 1)}" fill="none" stroke="#55554f" stroke-width="3" stroke-linecap="round"/>${frac != null ? `<path d="M${p(24, frac)} L${p(50, frac)}" stroke="${col}" stroke-width="4" stroke-linecap="round"/>` : ''}
        <text x="${x}" y="68" text-anchor="middle" font-size="15" font-weight="700" fill="#f0efea">${val}</text><text x="${x}" y="84" text-anchor="middle" font-size="11.500" fill="#c9c8c1">${name}</text>
        <text x="${x - 50}" y="64" text-anchor="end" font-size="11" fill="#a9a8a1">${a}</text><text x="${x + 50}" y="64" text-anchor="start" font-size="11" fill="#a9a8a1">${b}</text>`;
    };
    return `<svg viewBox="0 0 360 90" direction="ltr" role="img" aria-label="${t('Magnetic storm index, and the field here against the model', 'מדד סערה מגנטית, והשדה כאן מול המודל')}">${one(88, kp != null ? Math.min(9, kp) / 9 : null, kp >= 5 ? '#ff8a7a' : '#9fd98a', t('Magnetic storm', 'סערה מגנטית'), kp != null ? `Kp ${kp.toFixed(1)}` : '—', '0', '9')}
      ${one(272, an != null ? (Math.max(-50, Math.min(50, an)) + 50) / 100 : null, an != null && Math.abs(an) > 100 / 6 ? '#ff8a7a' : '#9fd98a', t('Field against model', 'השדה מול המודל'), an != null ? fmtSigned(an, 0, '%') : '—', '−50', '+50')}</svg>`;
  }

  // All the numbers of the compass, each with its source
  function numbersHtml(spot, wmm) {
    const ori = ST.ori, conv = gridConvAt(spot), decl = Number.isFinite(ori.declination) ? ori.declination : wmm?.D ?? null;
    const e = errOf(ori), expF = ori.expField ?? (wmm ? wmm.F / 1000 : null), expI = ori.expDip ?? wmm?.I, dip = Number.isFinite(ori.dip) && Number.isFinite(expI) ? ori.dip - expI : null, mag = magOf(ori, decl);
    const ew = v => (Number.isFinite(v) ? `${Math.abs(v).toFixed(1)}° ${v < 0 ? t('west', 'מערבה') : t('east', 'מזרחה')}` : '—');
    const n = (k, v, txt, src) => `<div class="tv-num"><b>${k}</b><strong dir="auto">${v}</strong><p>${txt} <span>${src}</span></p></div>`;
    const andr = t('Source: Android (Google Play services).', 'מקור: אנדרואיד (Google Play services).'), wm = t('Source: WMM2025, NOAA and NGA.', 'מקור: WMM2025, NOAA ו־NGA.');
    return `${n(t('Direction error', 'טעות הכיוון'), e != null ? `±${e.toFixed(0)}°` : t('not known yet', 'עדיין לא ידועה'), t('Half the width of the cone the true direction should lie in. Until the phone has been turned enough it has no figure to give.', 'חצי הרוחב של הטווח שבו אמור להימצא הכיוון האמיתי. עד שמסובבים את הטלפון די הצורך אין לו מספר לתת.'), andr)}
      ${n(t('Field angle', 'זווית השדה'), Number.isFinite(ori.dip) ? `${ori.dip.toFixed(0)}°` : '—', `${t('How steeply the magnetic field dips into the ground.', 'כמה תלול השדה המגנטי נכנס לאדמה.')} ${Number.isFinite(expI) ? t(`Earth’s own field here: ${expI.toFixed(0)}°.`, `השדה של כדור הארץ כאן: ${expI.toFixed(0)}°.`) : ''} ${dip != null && Math.abs(dip) > 8 ? t('They do not match, so metal, a magnet or an uncalibrated sensor is affecting it.', 'אין התאמה: מתכת, מגנט או חיישן לא מכויל משפיעים עליו.') : ''}`, wm)}
      ${n(t('Field strength', 'עוצמת השדה'), Number.isFinite(ori.field) ? `<bdi>${ori.field.toFixed(1)} µT</bdi>` : '—', Number.isFinite(expF) ? t(`Earth’s own field here: ${expF.toFixed(1)} µT.`, `השדה של כדור הארץ כאן: ${expF.toFixed(1)} µT.`) : '', wm)}
      ${n(t('Sensor grade', 'ציון החיישן'), ori.accuracy != null ? `${ori.accuracy} / 3` : '—', t('The phone’s opinion of its own calibration. It does not check for metal near by.', 'דעת הטלפון על הכיול של עצמו. אין בה בדיקה של מתכת בסביבה.'), t('Source: Android sensor accuracy.', 'מקור: דיוק החיישן של אנדרואיד.'))}
      ${n(t('True and magnetic', 'אמיתי ומגנטי'), Number.isFinite(ori.heading) ? `<bdi>${Math.round(ori.heading) % 360}° / ${mag != null ? `${Math.round(mag) % 360}°` : '—'}</bdi>` : '—', t('Where the top edge of the phone points, counted from the pole and from where a needle points.', 'לאן פונה הקצה העליון של הטלפון, מהקוטב ומהמקום שאליו פונה מחט.'), andr)}
      ${n(t('Declination', 'נטייה מגנטית'), ew(decl), t('How far a magnetic needle here points from true north.', 'כמה סוטה כאן מחט מגנטית מהצפון האמיתי.'), wm)}
      ${n(t('Grid to magnetic', 'מהרשת למגנטי'), wmm && conv != null ? ew(wmm.D - conv) : '—', t('For a paper map and a needle: the angle between the map’s grid lines and magnetic north.', 'למפת נייר ומחט: הזווית בין קווי הרשת לצפון המגנטי.'), t('Source: WMM2025 and UTM.', 'מקור: WMM2025 ו־UTM.'))}
      ${n(t('Mils', 'אלפיות'), '6400', t('A circle divided into 6400 parts, the NATO standard. One mil is about 1 m wide at 1 km.', 'מעגל המחולק ל־6400 חלקים, תקן נאט״ו. אלפית אחת היא כמטר במרחק קילומטר.'), '')}
      ${n(t('Level', 'פלס'), Number.isFinite(ori.tilt) ? `${ori.tilt.toFixed(0)}°` : '—', t('How far the phone is from lying flat. Flat is best for a direction.', 'כמה רחוק הטלפון ממצב שטוח. לכיוון, שטוח עדיף.'), '')}
      ${n(t('Magnetic storm', 'סערה מגנטית'), Number.isFinite(host().kp?.kp) ? `Kp ${host().kp.kp.toFixed(1)}` : '—', t('Highest of the last 3 hours, measured. Storms start at Kp 5.', 'הגבוה ב־3 השעות האחרונות, נמדד. סערה מתחילה ב־Kp 5.'), t('Source: NOAA SWPC.', 'מקור: NOAA SWPC.'))}
      ${calculatorHtml(spot, wmm)}`;
  }

  // The magnetic field for the place and day written in the calculator
  function computeCalculator(wmmFallback) {
    if (typeof PMWmm === 'undefined') return { now: wmmFallback, sv: null, decYear: 2026 };
    const la = Number(ST.calc.lat), lo = Number(ST.calc.lon);
    const spot = baseSpot();
    const lat = Number.isFinite(la) && ST.calc.lat !== '' ? Math.max(-89.9, Math.min(89.9, la)) : spot.lat;
    const lon = Number.isFinite(lo) && ST.calc.lon !== '' ? Math.max(-180, Math.min(180, lo)) : spot.lon;
    const hKm = Number.isFinite(Number(ST.calc.altKm)) ? Math.max(-1, Math.min(850, Number(ST.calc.altKm))) : 0;
    const ms = Date.parse(ST.calc.date) || Date.now();
    const d = new Date(ms);
    const y0 = d.getUTCFullYear();
    const decYear = y0 + (ms - Date.UTC(y0, 0, 1)) / (365.25 * 86400000);
    const f0 = PMWmm.field(lat, lon, hKm, decYear);
    const f1 = PMWmm.field(lat, lon, hKm, Math.min(2029.99, decYear + 1));
    const dtY = Math.max(0.01, f1.year - f0.year);
    const sv = {
      dD: (f1.D - f0.D) / dtY,
      dI: (f1.I - f0.I) / dtY,
      dF: (f1.F - f0.F) / dtY,
      dH: (f1.H - f0.H) / dtY,
      dX: (f1.X - f0.X) / dtY,
      dY: (f1.Y - f0.Y) / dtY,
      dZ: (f1.Z - f0.Z) / dtY
    };
    const gc = typeof PMMgrs !== 'undefined' ? PMMgrs.gridConvergence(lat, lon) : null;
    return { now: f0, sv, lat, lon, hKm, decYear, gc };
  }

  // The calculator itself
  function calculatorHtml(spot, wmm) {
    const calcRes = computeCalculator(wmm), f = calcRes.now, sv = calcRes.sv;
    return `
      <div class="tv-card">
        <h3 class="lh">${t('WMM2025 Magnetic Field Calculator (2025–2029)', 'מחשבון השדה המגנטי העולמי WMM2025')}</h3>
        <div class="tv-flds">
          <label class="tv-fld"><span>${t('Latitude (°)', 'קו רוחב (°)')}</span><input id="tv-calc-lat" type="number" step="0.0001" min="-89.9" max="89.9" value="${esc(ST.calc.lat !== '' ? ST.calc.lat : spot.lat.toFixed(4))}"></label>
          <label class="tv-fld"><span>${t('Longitude (°)', 'קו אורך (°)')}</span><input id="tv-calc-lon" type="number" step="0.0001" min="-180" max="180" value="${esc(ST.calc.lon !== '' ? ST.calc.lon : spot.lon.toFixed(4))}"></label>
          <label class="tv-fld"><span>${t('Altitude (km MSL)', 'גובה (ק״מ)')}</span><input id="tv-calc-alt" type="number" step="0.01" min="-1" max="850" value="${esc(ST.calc.altKm)}"></label>
          <label class="tv-fld"><span>${t('Date', 'תאריך')}</span><input id="tv-calc-date" type="date" min="2025-01-01" max="2029-12-31" value="${esc(ST.calc.date)}"></label>
        </div>
        <div class="btns">
          <button type="button" id="tv-calc-here">${t('Use Current Location', 'השתמש במיקום נוכחי')}</button>
          <button type="button" class="pri" id="tv-calc-run">${t('Calculate Field', 'חשב שדה מגנטי')}</button>
        </div>
        ${f ? `<div class="scroll"><table>
          <thead><tr><th>${t('Component', 'רכיב')}</th><th>${t('Value', 'ערך')}</th><th>${t('Annual Change / yr', 'שינוי שנתי')}</th></tr></thead>
          <tbody>
            <tr><td><b>${t('Declination (D)', 'נטייה מגנטית (D)')}</b></td><td dir="ltr">${fmtSigned(f.D, 2, '°')} (${f.D >= 0 ? 'E' : 'W'})</td><td dir="ltr">${sv ? fmtSigned(sv.dD * 60, 1, '′/yr') : '—'}</td></tr>
            <tr><td><b>${t('Inclination / Dip (I)', 'נטייה אנכית / Dip (I)')}</b></td><td dir="ltr">${fmtSigned(f.I, 2, '°')}</td><td dir="ltr">${sv ? fmtSigned(sv.dI * 60, 1, '′/yr') : '—'}</td></tr>
            <tr><td>${t('Total Field (F)', 'שדה כולל (F)')}</td><td dir="ltr">${f.F.toFixed(0)} nT (${(f.F / 1000).toFixed(2)} µT)</td><td dir="ltr">${sv ? fmtSigned(sv.dF, 1, ' nT/yr') : '—'}</td></tr>
            <tr><td>${t('Horizontal Intensity (H)', 'עוצמה אופקית (H)')}</td><td dir="ltr">${f.H.toFixed(0)} nT</td><td dir="ltr">${sv ? fmtSigned(sv.dH, 1, ' nT/yr') : '—'}</td></tr>
            <tr><td>${t('North Component (X)', 'רכיב צפוני (X)')}</td><td dir="ltr">${f.X.toFixed(0)} nT</td><td dir="ltr">${sv ? fmtSigned(sv.dX, 1, ' nT/yr') : '—'}</td></tr>
            <tr><td>${t('East Component (Y)', 'רכיב מזרחי (Y)')}</td><td dir="ltr">${f.Y.toFixed(0)} nT</td><td dir="ltr">${sv ? fmtSigned(sv.dY, 1, ' nT/yr') : '—'}</td></tr>
            <tr><td>${t('Down Component (Z)', 'רכיב אנכי מטה (Z)')}</td><td dir="ltr">${f.Z.toFixed(0)} nT</td><td dir="ltr">${sv ? fmtSigned(sv.dZ, 1, ' nT/yr') : '—'}</td></tr>
            <tr><td>${t('Grid Convergence / G-M Angle', 'התכנסות רשת / G-M')}</td><td dir="ltr">${fmtSigned(calcRes.gc, 2, '°')}</td><td dir="ltr">${calcRes.gc != null ? `G-M ${fmtSigned(f.D - calcRes.gc, 2, '°')}` : '—'}</td></tr>
          </tbody>
        </table></div>` : ''}
      </div>
    `;
  }

  // The sun and the moon now, those that stand above the horizon: [{k, az, alt, lit}]
  function sunMoon(spot) { const s = sunAtSpot(spot.lat, spot.lon), m = host().moon?.(spot.lat, spot.lon, Date.now()); return [s && { k: 'sun', az: s.az, alt: s.alt }, m && { k: 'moon', az: m.az, alt: m.alt, lit: m.frac }].filter(q => q && Number.isFinite(q.az)); }
  // One of them as a mark: the sun with rays, the moon as a sickle
  function bead(g, k, r) {
    g.fillStyle = '#0e0e0d'; g.beginPath(); g.arc(0, 0, r + 2.5, 0, Math.PI * 2); g.fill(); if (k === 'sun') { g.strokeStyle = '#ffd34d'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * r * .72, Math.sin(a) * r * .72); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); } g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(0, 0, r * .55, 0, Math.PI * 2); g.fill(); return; }
    g.fillStyle = '#dfe8f7'; g.beginPath(); g.arc(0, 0, r * .85, Math.PI * .5, Math.PI * 1.5, true); g.quadraticCurveTo(r * .55, 0, 0, r * .85); g.fill();
  }
  // Both on the rim of the dial, each where it stands. Point the phone at the real one: when the mark is at the top, the compass is right
  function drawSunMoon(g, spot, rot, R) { for (const q of sunMoon(spot)) if (q.alt > -.5) { g.save(); g.rotate((q.az + rot) * Math.PI / 180); g.translate(0, -R); g.rotate(-(q.az + rot) * Math.PI / 180); bead(g, q.k, 10); g.restore(); } }
  // The same in words, under the dial
  const sunMoonSay = spot => sunMoon(spot).map(q => `${q.k === 'sun' ? t('Sun', 'שמש') : t('Moon', 'ירח')} ${q.alt > -.5 ? `${ang(q.az)}, ${t(`${Math.round(q.alt)}° up`, `${Math.round(q.alt)}° מעל האופק`)}` : t('below the horizon', 'מתחת לאופק')}`).join(' · ');

  // Draws the compass
  function drawCompass() {
    const c = document.getElementById('tv-cmp');
    if (!c) { const e = document.getElementById('tv-cmp-true'), h = ST.ori.heading; if (e && Number.isFinite(h)) { e.textContent = `${Math.round(h) % 360}°`; const k = document.getElementById('tv-cmp-card'); if (k) k.textContent = `${cardinal(h)}, ${t('true north', 'מהצפון האמיתי')}`; } return; } // the face Satellites has the heading only
    const P = hiDpi(c); if (!P) return;
    const { g, w, h } = P, spot = baseSpot(), wmm = wmmNow(spot), ori = ST.ori, two = ST.cmpFace === 'two';
    const decl = Number.isFinite(ori.declination) ? ori.declination : (wmm?.D ?? null), on = Number.isFinite(ori.heading), hdg = on ? ori.heading : 0, rad = Math.PI / 180;
    const cx = w / 2, cy = h / 2 + 10, R = Math.min(w / 2 - 10, h / 2 - 22), to = cmpPick(cmpTargets(spot)), e = errOf(ori), F = 'Inter, sans-serif';
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); };
    // text and marks are set on a circle: turned to a direction, then drawn straight up from the middle
    const at = (az, f) => { g.save(); g.rotate(az * rad); f(); g.restore(); };
    const tick = (r1, r2, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(0, -r1); g.lineTo(0, -r2); g.stroke(); };
    const word = (s, r, font, col) => { g.fillStyle = col; g.font = `${font} ${F}`; g.fillText(s, 0, -r); };
    const tri = (tip, base, half, col, edge) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, -tip); g.lineTo(half, -base); g.lineTo(-half, -base); g.closePath(); g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = 2; g.stroke(); } };
    const card = he() ? ['צ', 'מז', 'ד', 'מע'] : ['N', 'E', 'S', 'W'];
    // the numbers round a ring: every 30 degrees, or every 400 mils
    const steps = ST.mil ? Array.from({ length: 16 }, (_, i) => [i * 22.5, String(i * 400)]) : Array.from({ length: 12 }, (_, i) => [i * 30, String(i * 30)]);
    const fine = ST.mil ? 64 : 72;
    g.save(); g.translate(cx, cy); g.globalAlpha = on ? 1 : .45;
    if (two) {
      disc(R, '#4e8a24'); disc(R * .73, '#d9cf2b'); disc(R * .40, '#0b0b0a');
      g.save(); g.rotate(-hdg * rad); // the ring of true north
      for (let i = 0; i < fine; i++) at(i * 360 / fine, () => tick(R * .985, R * (i % (fine / 8) === 0 ? .93 : .955), 'rgba(255,255,255,.85)', i % (fine / 8) === 0 ? 2 : 1));
      const near = a => to && Math.abs(turnTo(to.az, a)) < 11; // the mark of the place one looks for is not set on a number
      if (R > 58) for (const [a, s] of steps) if (a % 90 && !near(a)) at(a, () => word(s, R * .80, `600 ${Math.max(11, R * .068)}px`, '#ffffff'));
      [90, 180, 270].forEach((a, i) => at(a, () => word(card[i + 1], R * .84, `700 ${Math.max(16, R * .13)}px`, '#ffffff')));
      tri(R * .985, R * .76, R * .095, '#12512a', '#ffffff'); word(card[0], R * .82, `700 ${Math.max(12, R * .085)}px`, '#ffffff');
      if (to) at(to.az, () => { tri(R * 1.0, R * .75, R * .075, to.col, '#0e0e0d'); });
      g.restore();
      if (decl != null) {
        g.save(); g.rotate((decl - hdg) * rad); // the ring of magnetic north
        for (const [a, s] of steps) if (a % 90) at(a, () => { if (R > (ST.mil ? 150 : 112)) word(s, R * .48, `600 ${Math.max(10.5, R * .058)}px`, '#1b1a08'); else tick(R * .54, R * .46, '#1b1a08', 1.6); }); // on a small dial the numbers of the inner ring would run into each other
        [90, 180, 270].forEach((a, i) => at(a, () => word(card[i + 1], R * .60, `700 ${Math.max(14, R * .11)}px`, '#1b1a08')));
        tri(R * .715, R * .50, R * .09, '#b4400c', '#ffffff'); word('M', R * .56, `700 ${Math.max(11, R * .075)}px`, '#ffffff');
        g.restore();
        // the declination: from true north to magnetic north
        g.strokeStyle = '#1769b5'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R * .73, (-90 - hdg) * rad, (-90 - hdg + decl) * rad, decl < 0); g.stroke();
      }
      // the level: the bubble runs to the side that is high
      const L = R * .36;
      g.strokeStyle = '#c9c8c1'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-L * .7, 0); g.lineTo(L * .7, 0); g.moveTo(0, -L * .7); g.lineTo(0, L * .7); g.stroke();
      let bx = ori.rx || 0, by = ori.ry || 0; const bl = Math.hypot(bx, by); if (bl > 1) { bx /= bl; by /= bl; }
      g.fillStyle = Number.isFinite(ori.tilt) && ori.tilt < 3 ? '#9fd98a' : '#0b0b0a'; g.strokeStyle = '#f0efea'; g.lineWidth = 2.4; g.beginPath(); g.arc(bx * L * .8, by * L * .8, Math.max(6, R * .05), 0, Math.PI * 2); g.fill(); g.stroke();
    } else {
      disc(R, '#151513'); g.strokeStyle = '#55554f'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
      if (on && e != null) { g.fillStyle = 'rgba(240,239,234,.12)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, (-90 - e) * rad, (-90 + e) * rad); g.closePath(); g.fill(); }
      g.save(); g.rotate(-hdg * rad);
      for (let i = 0; i < 72; i++) at(i * 5, () => tick(R * .985, R * (i % 6 ? .93 : .88), i === 0 ? '#ff8a7a' : i % 6 ? '#8d8c85' : '#f0efea', i % 6 ? 1.4 : 3));
      for (let a = 30; a < 360; a += 30) if (a % 90) at(a, () => word(String(a), R * .79, `500 ${Math.max(12, R * .088)}px`, '#c9c8c1'));
      card.forEach((s, i) => at(i * 90, () => word(s, R * .76, `700 ${Math.max(18, R * .16)}px`, i ? '#ffffff' : '#ff8a7a')));
      if (to) at(to.az, () => { g.lineCap = 'round'; tick(R * .1, R * .50, to.col, Math.max(5, R * .036)); tri(R * .66, R * .47, R * .10, to.col); });
      g.restore(); disc(Math.max(5, R * .04), '#f0efea');
    }
    drawSunMoon(g, spot, -hdg, R);
    g.restore();
    // what lies ahead: the top edge of the phone
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(cx, cy - R + 3); g.lineTo(cx - 8, cy - R - 13); g.lineTo(cx + 8, cy - R - 13); g.closePath(); g.fill();
    updateCompassDom(spot, wmm, decl, to);
  }

  let cmpDomAt = 0;
  // Changes the numbers round the compass, at most eight times a second
  function updateCompassDom(spot, wmm, decl, to) {
    if (typeof document === 'undefined' || Date.now() - cmpDomAt < 120) return;
    cmpDomAt = Date.now();
    const ori = ST.ori, on = Number.isFinite(ori.heading), mag = magOf(ori, decl), d = on && to ? turnTo(to.az, ori.heading) : null;
    const put = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
    put('tv-cmp-true', on ? (ST.cmpFace !== 'two' ? `${Math.round(ori.heading) % 360}°` : `${ang(ori.heading)} ${cardinal(ori.heading)}`) : '—');
    put('tv-cmp-card', on ? `${cardinal(ori.heading)} · ${t('true north', 'צפון אמיתי')}` : '');
    put('tv-cmp-mag', mag != null ? ang(mag) : '—');
    put('tv-cmp-decl', Number.isFinite(decl) ? (ST.mil ? `${Math.round(decl * 6400 / 360)}`.replace('-', '−') : fmtSigned(decl, 1, '°')) : '—');
    put('tv-cmp-turn', !to ? '' : d == null ? `${to.name} ${Math.round(to.az)}°` : Math.abs(d) <= 3 ? t('You’re facing it', 'אתה פונה אליו') : turnWords(d, ST.mil && ST.cmpFace === 'two'));
    put('tv-cmp-sub', to ? `${to.name} ${ST.cmpFace === 'two' ? ang(to.az) : `${Math.round(to.az)}°`} · ${to.sub}` : '');
    put('tv-cmp-sm', sunMoonSay(spot));
    const st = document.getElementById('tv-cmp-status');
    if (st) { const [cls, say] = cmpStatus(ori, wmm); if (st.textContent !== say) st.textContent = say; st.className = `tv-status ${cls}`; const b = document.getElementById('tv-cmp-sky'); if (b) b.hidden = cls !== 'warn'; }
    const ga = document.getElementById('tv-cmp-gauge');
    if (ga) { const s = gaugesSvg(spot, wmm); if (ga._s !== s) { ga._s = s; ga.innerHTML = s; } }
  }

  // ---------- SENSORS, GNSS & LOCATION WIRING ----------
  async function startGnss() {
    const P = cp();
    if (!P?.TravelGnss || ST.gnssStarted) return;
    ST.gnssStarted = true;
    try {
      const mL = await P.TravelGnss.addListener('meas', d => {
        if (!d) return;
        ST.meas = Array.isArray(d.meas) ? d.meas : [];
        ST.clock = d.clock || null;
        ownFix(d);
        const res = PMTravel.residualOf(ST.meas);
        if (res != null) ST.residual = res;
        { const l = ST.meas.filter(m => Number.isFinite(m.agc) && m.cn0 > 0 && !(m.mhz < 1300)), avg = k => l.reduce((a, m) => a + m[k], 0) / l.length, was = TR.radio.now()?.k; if (l.length) TR.radio.add(avg('agc'), avg('cn0')); if (was !== TR.radio.now()?.k) trustNow(); } // the first frequency, on which the jamming is
        scheduleDraw();
      });
      const sL = await P.TravelGnss.addListener('sats', d => {
        if (!d) return;
        ST.sats = Array.isArray(d.sats) ? d.sats : [];
        scheduleDraw();
      });
      const nL = await P.TravelGnss.addListener('nav', d => {
        if (!d) return; DEEP.nav(d);
        const k = `${d.c}:${d.id}:${d.type}`;
        const hit = ST.nav.find(x => x.key === k);
        if (hit) hit.count++;
        else ST.nav.unshift({ key: k, c: d.c, id: d.id, type: d.type, count: 1 });
        if (ST.nav.length > 40) ST.nav.length = 40;
      });
      const pL = await P.TravelGnss.addListener('source', d => { if (d?.k && Number.isFinite(d.lat) && Number.isFinite(d.lon)) { ST.sources[d.k] = { lat: d.lat, lon: d.lon, acc: d.acc ?? null, t: d.t || Date.now(), mock: !!d.mock }; if (d.k === 'gps' && d.t) { TR.skew = (d.t - Date.now()) / 1000; TR.skewAt = Date.now(); } trustNow(); scheduleDraw(); } });
      ST.listeners.push(mL, sL, nL, pL);
      await P.TravelGnss.start();
    } catch (e) {
      ST.gnssStarted = false;
    }
  }

  // The app is in front again. Android's side let the satellites go when the screen went dark, so they are asked for anew, and what was heard before is not shown as if it were now.
  async function wake() { if (!ST.gnssStarted) return; ST.sats = []; ST.meas = []; ST.sources = {}; TR.radio.clear(); await stopGnss(); await startGnss(); }
  // Lets the satellites go
  async function stopGnss() {
    const P = cp();
    for (const l of ST.listeners) { try { await l.remove(); } catch (e) {} }
    ST.listeners = [];
    if (ST.gnssStarted && P?.TravelGnss) { try { await P.TravelGnss.stop(); } catch (e) {} }
    ST.gnssStarted = false;
  }

  // The compass kept by the gyroscope while iron bends it, or after north was found by the hills: src/heading-core.js
  const GY = { k: PMHead.keeper(), g: null, at: 0, up: null }; // up: where up is, as the phone lies
  // Starts the compass: from Android's own reckoning, or in a browser from what it gives
  async function startOri() {
    const spot = baseSpot();
    const P = cp();
    if (P?.Orientation && isNative()) {
      try {
        const av = await P.Orientation.isAvailable();
        if (av?.available) {
          ST.ori.on = true;
          ST.ori.available = true;
          const screenDeg = () => (typeof screen !== 'undefined' ? screen.orientation?.angle || 0 : 0);
          const wrap360 = a => ((a % 360) + 360) % 360;
          const oL = await P.Orientation.addListener('orientation', d => {
            if (!d) return;
            const m = Array.isArray(d.matrix) ? d.matrix : null;
            if (m && typeof PMHead !== 'undefined' && !PMHead.turn(m)) return;
            let roll = ST.ori.roll, pitch = ST.ori.pitch, tilt = ST.ori.tilt, rx = ST.ori.rx, ry = ST.ori.ry;
            if (m && m.length >= 9) {
              const clamp = x => Math.max(-1, Math.min(1, x));
              roll = Math.asin(clamp(m[6])) * 180 / Math.PI;
              pitch = Math.asin(clamp(m[7])) * 180 / Math.PI;
              tilt = Math.acos(clamp(m[8])) * 180 / Math.PI;
              rx = clamp(m[6] * 2);
              ry = clamp(-m[7] * 2);
            }
            // Preserve slow telemetry metadata across fast 50 Hz attitude-only packets.
            const decl = Number.isFinite(d.declination) ? d.declination : ST.ori.declination;
            // "magnetic north" is believed only when it is said for three seconds on end: one bent moment must not turn the picture by the whole declination
            if (d.declState) ST.ori.naAt = d.declState === 'not-applied' ? ST.ori.naAt || Date.now() : 0;
            const declState = ST.ori.naAt && Date.now() - ST.ori.naAt > 3000 ? 'not-applied' : 'applied', cal = host().cal ? host().cal(baseSpot()) : null;
            const rawAz = m && typeof PMHead !== 'undefined' ? PMHead.compass(m, screenDeg()) : null;
            let hdg = ST.ori.heading, magH = ST.ori.magHeading;
            if (Number.isFinite(rawAz)) {
              // Android turns its compass to true north by the phone's position. While that is not believed, its own angle (the mean difference from the plain compass) is taken off again and that of the real place put on
              const theirs = goBy() !== 'gps' ? (Number.isFinite(d.diff) ? d.diff : ST.ori.diff) : null;
              if (Number.isFinite(theirs) && Number.isFinite(decl)) {
                magH = wrap360(rawAz - theirs);
                hdg = wrap360(magH + decl);
              } else if (declState === 'not-applied' && Number.isFinite(decl)) {
                magH = wrap360(rawAz);
                hdg = wrap360(rawAz + decl);
              } else {
                hdg = wrap360(rawAz);
                magH = Number.isFinite(decl) ? wrap360(rawAz - decl) : magH;
              }
            } else if (Number.isFinite(d.heading)) {
              hdg = declState === 'not-applied' && Number.isFinite(decl) ? wrap360(d.heading + decl) : wrap360(d.heading);
              magH = Number.isFinite(decl) ? wrap360(hdg - decl) : magH;
            }
            if (cal && Number.isFinite(rawAz)) { hdg = wrap360(hdg + cal.d); if (magH != null) magH = wrap360(magH + cal.d); }
            const gm = Array.isArray(d.gameMatrix) && PMHead.turn(d.gameMatrix) ? PMHead.compass(d.gameMatrix, screenDeg()) : null; let held = null;
            if (gm != null && Number.isFinite(hdg)) { GY.g = gm; GY.up = d.gameMatrix.slice(6, 9); GY.at = Date.now(); held = GY.k.add({ t: GY.at, h: hdg, g: gm, bent: !!bentNow(ST.ori, wmmNow(baseSpot()))?.bent, err: errOf(ST.ori) }); if (held) { hdg = held.h; magH = Number.isFinite(decl) ? wrap360(hdg - decl) : magH; } }
            Object.assign(ST.ori, {
              held, on: true, source: 'Fused Orientation Provider',
              heading: hdg, magHeading: magH,
              rvHeading: Number.isFinite(d.rvHeading) ? d.rvHeading : ST.ori.rvHeading,
              diff: Number.isFinite(d.diff) ? d.diff : ST.ori.diff,
              declination: decl, declState, cal,
              err: Number.isFinite(d.headingError) ? d.headingError : ST.ori.err,
              consErr: Number.isFinite(d.conservativeHeadingError) ? d.conservativeHeadingError : ST.ori.consErr,
              field: Number.isFinite(d.field) ? d.field : ST.ori.field,
              expField: Number.isFinite(d.expField) ? d.expField : ST.ori.expField,
              dip: Number.isFinite(d.dip) ? d.dip : ST.ori.dip,
              expDip: Number.isFinite(d.expDip) ? d.expDip : ST.ori.expDip,
              accuracy: Number.isFinite(d.magAccuracy) ? d.magAccuracy : ST.ori.accuracy,
              age: Number.isFinite(d.age) ? d.age : ST.ori.age,
              samples: Number.isFinite(d.samples) ? d.samples : ST.ori.samples,
              roll, pitch, tilt, rx, ry, at: Date.now()
            });
            WK.w.head(Date.now(), hdg, errOf(ST.ori)); // for the position by steps
            const seen = host().view === 'map' && !d.headingError && Number.isFinite(hdg) && Number.isFinite(ST.drawnHdg) ? Math.abs(((hdg - ST.drawnHdg + 540) % 360) - 180) : 9;
            if (seen >= .4) { ST.drawnHdg = hdg; scheduleDraw(); } // on the map a turn too small to see is not drawn
          });
          ST.oriListeners.push(oL);
          await P.Orientation.start({ lat: spot.lat, lon: spot.lon, alt: spot.alt || 0 });
          ST.oriStartedHere = true;
          render();
          return;
        }
      } catch (e) { /* fall back to web DeviceOrientationEvent */ }
    }

    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const res = await DeviceOrientationEvent.requestPermission();
          if (res !== 'granted') return;
        } catch (e) { return; }
      }
      ST.ori.on = true;
      ST.ori.source = 'DeviceOrientationEvent';
      let absSeen = false;
      ST.webOriHandler = e => {
        const isAbs = Number.isFinite(e.webkitCompassHeading) || e.absolute === true || e.type === 'deviceorientationabsolute';
        if (absSeen && !isAbs) return; // avoid relative events overwriting absolute heading with null
        if (isAbs) absSeen = true;
        const d = wmmNow(spot)?.D;
        let magH = ST.ori.magHeading, hdg = ST.ori.heading;
        if (Number.isFinite(e.webkitCompassHeading)) {
          magH = e.webkitCompassHeading;
          hdg = ((magH + (d || 0)) % 360 + 360) % 360;
        } else if (isAbs && Number.isFinite(e.alpha)) {
          const screenDeg = typeof screen !== 'undefined' ? screen.orientation?.angle || 0 : 0;
          const m = typeof PMHead !== 'undefined' && Number.isFinite(e.beta) ? PMHead.fromEuler(e.alpha, e.beta, e.gamma || 0) : null;
          const rawAz = m ? PMHead.compass(m, screenDeg) : ((360 - e.alpha) % 360 + 360) % 360;
          if (rawAz != null) {
            magH = rawAz;
            hdg = Number.isFinite(d) ? ((rawAz + d) % 360 + 360) % 360 : rawAz;
          }
        }
        const roll = Number.isFinite(e.gamma) ? e.gamma : ST.ori.roll;
        const pitch = Number.isFinite(e.beta) ? e.beta : ST.ori.pitch;
        const tilt = roll != null && pitch != null ? Math.hypot(roll, pitch) : ST.ori.tilt;
        Object.assign(ST.ori, {
          on: true, heading: hdg, magHeading: magH, declination: Number.isFinite(d) ? d : ST.ori.declination, roll, pitch, tilt,
          rx: roll != null ? Math.max(-1, Math.min(1, roll / 45)) : 0,
          ry: pitch != null ? Math.max(-1, Math.min(1, -pitch / 45)) : 0,
          err: Number.isFinite(e.webkitCompassAccuracy) && e.webkitCompassAccuracy >= 0 ? e.webkitCompassAccuracy : ST.ori.err,
          at: Date.now()
        });
        scheduleDraw();
      };
      window.addEventListener('deviceorientationabsolute', ST.webOriHandler, true);
      window.addEventListener('deviceorientation', ST.webOriHandler, true);
      ST.oriStartedHere = true;
      render();
    }
  }

  // Stops the compass
  async function stopOri() {
    for (const l of ST.oriListeners) { try { await l.remove(); } catch (e) {} }
    ST.oriListeners = [];
    if (ST.webOriHandler && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientationabsolute', ST.webOriHandler, true);
      window.removeEventListener('deviceorientation', ST.webOriHandler, true);
      ST.webOriHandler = null;
    }
    const P = cp();
    if (ST.oriStartedHere && P?.Orientation) { try { await P.Orientation.stop(); } catch (e) {} }
    ST.oriStartedHere = false;
    ST.oriTried = false;
    ST.ori.on = false; ST.ori.heading = null; ST.ori.magHeading = null; ST.ori.err = null; ST.ori.consErr = null; // an old direction must not pass for the present one
  }

  // Every position comes through here: it is judged, kept, followed along the route, and recorded
  function onFix(raw) {
    if (!raw || !Number.isFinite(raw.lat) || !Number.isFinite(raw.lon)) return;
    if (HOLD.p && !raw.saved) { raw = HOLD.p.put({ ...raw, t: raw.t || Date.now() }); if (!raw) return; } // the practice: a failure put in on purpose
    if (!raw.ext && TOOLS.outside()) return; // a receiver outside the phone gives the position now
    const prevTrusted = ST.lastTrusted;
    const gnss = PMTravel.gnssSummary(ST.sats, { meas: ST.meas, clock: ST.clock }, ST.nav);
    const sp = Number.isFinite(raw.speed) && raw.speed >= 0 ? raw.speed : null;
    const moving = sp == null || sp >= 0.5;
    const brgRaw = raw.bearing ?? raw.course ?? null;
    const baccRaw = Number.isFinite(raw.bacc) && raw.bacc >= 0 && raw.bacc <= 180 ? raw.bacc : null;
    const bearing = moving && Number.isFinite(brgRaw) && brgRaw >= 0 && brgRaw <= 360 ? brgRaw : null;
    const fix = {
      lat: raw.lat, lon: raw.lon,
      alt: raw.alt ?? raw.ele ?? null,
      acc: raw.acc ?? null, vacc: raw.vacc ?? null,
      speed: sp, sacc: raw.sacc ?? null,
      bearing, bacc: bearing != null ? baccRaw : null,
      t: raw.t || Date.now(),
      ext: raw.ext ? raw.kind : undefined,
      satsUsed: raw.ext ? raw.sats : gnss.totalSats ? gnss.usedSats : null,
      avgCn0: gnss.avgCn0Used ?? null
    };
    const chk = PMTravel.assessFix(prevTrusted, fix, {
      mode: ST.mode,
      maxAccM: ST.maxAccM,
      gnss,
      headingDeg: ST.ori.on ? ST.ori.heading : null,
      headingErr: ST.ori.on ? ST.ori.err : null
    });
    fix.suspect = chk.suspect;
    fix.reasons = chk.reasons;
    ST.fix = fix;
    ST.lastFixQuality = chk.status;
    ST.lastReasons = chk.reasons;
    if (!raw.saved) { const q = HOLD.w.add(fix); if (q) { HOLD.q = q; HOLD.at = Date.now(); } }
    trustNow(); // before this position is kept as a good one
    if (TR.v.k === 'bad') { HOLD.w.clear(); HOLD.q = null; } // a large failure is told already, and the way back from it is not a new one
    if (HOLD.p) { if (TR.v.k !== 'ok') HOLD.p.noticed(fix.t); fix.suspect = true; fix.reasons = [...new Set([...fix.reasons, 'practice'])]; }
    if (TR.v.k === 'bad' && goBy() !== 'gps') { fix.suspect = true; fix.reasons = [...new Set([...fix.reasons, 'gps_false'])]; }
    if (chk.ok && !fix.suspect) ST.lastTrusted = fix;
    TOOLS.seen(fix);
    if (lastKeep(fix)) stepsFix(fix); // by a rule of its own: a drive with the app set to walking is marked in the track, and is a true position all the same
    else ST.poorCount++;

    if (!raw.saved && !fix.suspect && ST.rec.pts.length === 0) {
      if (!ST.sessionStart) {
        ST.sessionStart = { lat: fix.lat, lon: fix.lon, alt: fix.alt, acc: fix.acc, t: fix.t };
      } else if (
        fix.t - ST.sessionStart.t < 20000 &&
        Number.isFinite(fix.acc) &&
        (!Number.isFinite(ST.sessionStart.acc) || fix.acc < ST.sessionStart.acc * 0.5) &&
        PMTravel.meters(ST.sessionStart, fix) <= Math.max(25, ST.sessionStart.acc || 0)
      ) {
        ST.sessionStart = { lat: fix.lat, lon: fix.lon, alt: fix.alt, acc: fix.acc, t: fix.t };
      }
    }

    if (rides(fix)) RIDE.move(fix.bearing, gyroNow(), Date.now());
    if (!fix.suspect) { planStep(fix); voFix(fix); watchAhead(fix); if (byCar() && PL.go != null && !PL.busy) { roadsLook(); heliLook(planLine(), PL.done || 0).catch(() => {}); } }
    if (ST.recording && !HOLD.p) {
      const prevN = ST.rec.pts.length;
      ST.rec.add(fix);
      if (ST.rec.pts.length !== prevN) saveTrack();
    }
    scheduleDraw();
  }

  // Takes what the phone recorded while the page was asleep
  async function pollNative() {
    const P = cp();
    if (!P?.Travel?.readTrack) return;
    try {
      const since = Math.max(ST.rec.pts.length ? ST.rec.pts[ST.rec.pts.length - 1].t : 0, Number(safeJson(LS_WIPED, 0)) || 0);
      const r = await P.Travel.readTrack({ since });
      if (r && typeof r.on === 'boolean') ST.recording = r.on;
      if (Array.isArray(r?.pts) && r.pts.length) {
        for (const p of r.pts) onFix(p);
      }
    } catch (e) {}
  }

  // Positions from the browser
  function startWatchPos() {
    if (ST.watchId != null || typeof navigator === 'undefined' || !navigator.geolocation) return;
    try {
      ST.watchId = navigator.geolocation.watchPosition(pos => {
        const c = pos.coords;
        onFix({
          lat: c.latitude, lon: c.longitude, alt: c.altitude,
          acc: c.accuracy, vacc: c.altitudeAccuracy,
          speed: c.speed, bearing: c.heading, t: pos.timestamp || Date.now()
        });
      }, () => {}, { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 });
    } catch (e) {}
  }

  // On a phone: the position runs whenever a page that shows it is open, if the user has allowed it before. Otherwise the button of one's own place asks.
  async function liveSoon() {
    if (ST.watchId != null || document.hidden) return; const G = cp()?.Geolocation; if (!isNative() || !G?.checkPermissions) return;
    try { const q = await G.checkPermissions(); if ((q.location === 'granted' || q.coarseLocation === 'granted') && !document.hidden) startWatchPos(); } catch (e) { /* location is switched off in the phone; the map says that there is no GPS */ }
  }
  // In a pocket the battery is spared. A track that is being recorded has a service of its own, which goes on.
  if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', () => { if (!isNative()) return; if (document.hidden) { stopWatchPos(); ST.liveAsked = false; } else if (['track', 'map', 'compass', 'position'].includes(host().view)) { ST.liveAsked = true; liveSoon(); } });

  // No more of them
  function stopWatchPos() {
    if (ST.watchId != null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(ST.watchId);
      ST.watchId = null;
    }
  }

  // ---------- EVENTS & CONTROLS BINDING ----------
  async function toggleTrackRecording() {
    const P = cp();
    if (ST.recording) {
      ST.recording = false;
      if (P?.Travel?.stopTrack) { try { await P.Travel.stopTrack(); } catch (e) {} }
      stopWatchPos();
      ST.lastMsg = t('Track recording stopped.', 'הקלטת המסלול נעצרה.');
      render();
      return;
    }
    if (P?.Travel?.askLocation) {
      try {
        const perm = await P.Travel.askLocation();
        if (!perm?.fine) {
          ST.lastMsg = t('Precise location permission is required to record a track.', 'נדרשת הרשאת מיקום מדויק להקלטת מסלול.');
          render();
          return;
        }
        await P.Travel.askNotify?.();
        await P.Travel.startTrack({ he: he(), fresh: ST.rec.pts.length === 0 });
        ST.recording = true;
        if (!ST.pollTimer) ST.pollTimer = setInterval(pollNative, 3000);
        startGnss();
        render();
        return;
      } catch (e) {
        ST.lastMsg = e.message || String(e);
      }
    }
    if (ST.rec.pts.length === 0 && ST.fix && !ST.fix.saved) {
      ST.rec.add(ST.fix);
      saveTrack();
    }
    ST.recording = true;
    startWatchPos();
    render();
  }

  // Gives a file to the user: on the phone through its sharing sheet, in a browser as a download, and if neither works by copying it
  async function exportFile(filename, mime, content) {
    const P = cp();
    if (isNative() && P?.Share?.share) {
      try {
        const file = await P.Apps?.writeFile?.({ name: filename, text: content }).catch(() => null);
        await P.Share.share(file?.uri ? { title: filename, files: [file.uri], dialogTitle: filename } : { title: filename, text: content, dialogTitle: filename });
        ST.lastMsg = t(`Shared ${filename} (${content.length.toLocaleString('en-US')} bytes).`, `קובץ ${filename} נשלח לשיתוף.`);
        render();
        return;
      } catch (e) {}
    }
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      ST.lastMsg = t(`Exported ${filename}.`, `יוצא ${filename}.`);
      render();
      return;
    } catch (e) {}
    try {
      await navigator.clipboard.writeText(content);
      ST.lastMsg = t(`Copied ${filename} to clipboard.`, `הועתק ${filename} ללוח.`);
      render();
    } catch (e) {}
  }

  // Makes a mark. Its name is what was typed, or what was found there, or a number. Eighty are kept.
  function dropWaypointAt(lat, lon, ele) {
    const nameEl = document.getElementById('tv-wpt-name');
    const symEl = document.getElementById('tv-wpt-sym');
    const rawName = (nameEl?.value || '').trim();
    const sym = symEl?.value || 'trail';
    const id = `w${Date.now()}`;
    const spots = ST.waypoints.map(w => Number((/^(?:Spot|נקודה) (\d+)$/.exec(w.name) || [])[1] || 0));
    const found = ST.pick?.name && PMTravel.meters(ST.pick, { lat, lon }) < 1 ? ST.pick.name : '', name = rawName || found || `${t('Spot', 'נקודה')} ${Math.max(0, ...spots) + 1}`;
    ST.waypoints.unshift({ id, name, sym, lat, lon, ele: Number.isFinite(ele) ? ele : null, t: Date.now() });
    if (ST.waypoints.length > 80) ST.waypoints.length = 80;
    saveWpts();
    ST.lastMsg = t(`Saved: ${name}`, `נשמר: ${name}`);
    render();
  }

  // Chooses the mark to go to, or none
  function setTarget(id) {
    PL.go = null;
    ST.targetId = id;
    ST.traceBack = false;
    try { localStorage.setItem(LS_TGT, id); } catch (e) {}
    if (id) { ST.mapDrawer = ''; ST.pick = null; ST.cmpTo = 'nav'; fitMapToRoute(); }
  }
  // Follows the track back to where it began
  function goBack(on) {
    ST.traceBack = on; if (on) PL.go = null;
    if (on) { ST.targetId = ''; try { localStorage.setItem(LS_TGT, ''); } catch (e) {} ST.mapDrawer = ''; ST.cmpTo = 'nav'; fitMapToRoute(); }
    render();
  }
  // Ties the buttons of what is told while driving
  function bindAhead() { const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; }; on('tv-ahead-take', () => { takeAhead(); render(); }); on('tv-ahead-two', () => { takeAhead(1); render(); }); on('tv-ahead-no', () => { WA.no = Math.min(1e6, WA.r?.alt?.gain || 0); render(); }); }
  // Ties the small labels over the map
  function bindChips(el) {
    { const c = el?.querySelector?.('#tv-trust'); if (c) c.onclick = () => { ST.posPart = 'pos'; host().goPage?.('travel/position', true); }; }
    const tap = (q, f) => { const b = el?.querySelector?.(q); if (b) b.onclick = f; }; tap('#wt-chip', () => { ST.mapDrawer = 'alerts'; ST.pick = null; PL.on = false; render(); }); tap('#tv-undo', () => { const f = UNDO.f; UNDO.f = null; f?.(); render(); }); tap('#tv-chips-more', () => { ST.chipsAll = !ST.chipsAll; updateMapDom(true); });
    tap('#tv-key', () => { ST.keyAll = !ST.keyAll; updateMapDom(true); }); tap('#tv-key-off', () => { ST.ov.prov = false; ST.keyAll = false; saveJson(LS_OV, ST.ov); render(); });
    const back = el.querySelector?.('#tv-map-back-btn');
    if (back) back.onclick = () => goBack(true);
    el.querySelectorAll?.('[data-tv-air]').forEach(b => { b.onclick = () => { ST.mapDrawer = 'air'; ST.pick = null; PL.on = false; render(); }; });
  }
  // Shares a position as words that anyone can open
  async function sharePlace(p) {
    const text = typeof p === 'string' ? p : placeText(p), P = cp();
    try {
      if (isNative() && P?.Share?.share) { await P.Share.share({ text, dialogTitle: t('Share this position', 'שיתוף המיקום') }); return; }
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); ST.lastMsg = t('Copied', 'הועתק'); render();
    } catch (e) { if (!/abort|cancel/i.test(`${e.name} ${e.message}`)) { ST.lastMsg = t('Sharing did not work here.', 'השיתוף לא הצליח כאן.'); render(); } }
  }

  // Ties every button of the page that was just drawn to what it does
  function bind(el, spot) {
    const on = (id, f) => { const b = el.querySelector(id); if (b) b.onclick = f; };
    bindChips(el); bindGrab(el);
    { const q = el.querySelector('#tv-hubq'); if (q) q.oninput = () => { const w = q.value.trim().toLowerCase(); let any = false; el.querySelectorAll('[data-hub]').forEach(s => { let n = 0; const all = !w || s.querySelector('h3').textContent.toLowerCase().includes(w); s.querySelectorAll('button').forEach(b => { b.hidden = !(all || b.textContent.toLowerCase().includes(w)); if (!b.hidden) n++; }); s.hidden = !n; any ||= !!n; }); el.querySelector('#tv-hubnone').hidden = any; }; }
    on('.tv-back', () => {
      if (host().view === 'compass') { if (ST.cmpInfo) { ST.cmpInfo = false; render(); } else host().goPage?.('travel/map', true); }
      else if (ST.pick || ST.mapDrawer || PL.on || ST.bare) { ST.bare = false; if (!ST.pick && !ST.mapDrawer) PL.on = false; ST.pick = null; ST.mapDrawer = ''; if (!toMore()) render(); }
    });
    on('#tv-open-cmp', () => host().goPage?.('travel/compass', true));
    on('#tv-ori-on', () => startOri()); // a browser may allow the sensors only after a press
    const planOpen = () => {
      PL.on = true; ST.pick = null; ST.mapDrawer = ''; ST.turn = false; setTarget('');
      if (!PL.pts.length && !spot.saved) PL.pts.push({ lat: spot.lat, lon: spot.lon }); // from where one stands, when the GPS knows it
      if (PL.pts.length > 1) { fitMapToRoute(); if (!PL.r) planChanged(true); }
    };
    el.querySelectorAll('[data-tv-akm]').forEach(b => { b.onclick = () => { AR.km = Number(b.dataset.tvAkm); render(); }; });
    on('#tv-area-auto', () => { saveJson(LS_AUTO, safeJson(LS_AUTO, true) === false); render(); });
    on('#tv-area-lots', () => { ST.areaLots = !ST.areaLots; render(); });
    on('#tv-area-go', () => { if (!AR.busy) areaGo(spot); });
    el.querySelectorAll('[data-tv-area-see]').forEach(b => { b.onclick = () => { const a = AR.list?.find(q => q.id === b.dataset.tvAreaSee); if (!a) return; ST.follow = false; ST.turn = false; ST.panLat = (a.b[0] + a.b[2]) / 2; ST.panLon = (a.b[1] + a.b[3]) / 2; ST.zoom = 13; ST.mapDrawer = ''; render(); }; });
    el.querySelectorAll('[data-tv-area-del]').forEach(b => { b.onclick = async () => { if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = t('Delete?', 'למחוק?'); return; } await host().areaDel(b.dataset.tvAreaDel); AR.list = null; AR.say = ''; AR.err = ''; render(); }; });
    on('#tv-bare', () => { ST.bare = !ST.bare; ST.pick = null; ST.mapDrawer = ''; render(); });
    el.querySelectorAll('[data-tv-help-go]').forEach(b => { b.onclick = () => { const p = HP.near?.[Number(b.dataset.tvHelpGo)]; if (!p) return; const id = `h${Date.now().toString(36)}`; ST.waypoints.push({ id, name: p.name || HELPK[p.k][1](), lat: p.lat, lon: p.lon, t: Date.now() }); saveWpts(); setTarget(id); ST.mapDrawer = ''; render(); }; });
    GUIDE.bind(el); TOOLS.bind(el); WATCH.bind(el); FIND.bind(el); OVER.bind(el); TOUR.bind(el); READY.bind(el); DEEP.bind(el); COMING?.bind(el); HERE?.bind(el); EYES?.bind(el); SPOT?.bind(el); INSIDE?.bind(el);
    el.querySelectorAll('[data-tv-dial]').forEach(b => { b.onclick = () => host().dial?.(b.dataset.tvDial); });
    on('#tv-help-again', () => { HP.err = 0; HP.b = null; helpSoon(mapCenter(spot)); render(); });
    on('#tv-plan-btn', () => { if (PL.on) PL.on = false; else planOpen(); render(); });
    el.querySelectorAll('[data-tv-plan]').forEach(b => { b.onclick = () => { planOpen(); host().goPage?.('travel/map', true); }; });
    el.querySelectorAll('[data-tv-alt]').forEach(b => { b.onclick = () => { const a = PL.alts?.[Number(b.dataset.tvAlt)]; if (!a) return; Object.assign(PL.pts[1], a); planChanged(true); render(); }; });
    el.querySelectorAll('[data-tv-pm]').forEach(b => { b.onclick = () => { if (PL.mode === b.dataset.tvPm) return; PL.mode = b.dataset.tvPm; PL.like = null; PL.pts = PL.pts.filter(p => !p.auto).map(p => ({ lat: p.lat, lon: p.lon })); planChanged(true); render(); }; });
    on('#tv-plan-undo', () => { PL.pts.pop(); planChanged(true); render(); });
    on('#tv-plan-done', () => { PL.on = false; render(); });
    on('#tv-plan-det', () => { ST.mapDrawer = 'route'; render(); });
    on('#tv-plan-more', () => { if (PL.pts.length > 1) { ST.mapDrawer = 'route'; render(); } });
    bindAhead(); el.querySelectorAll('[data-tv-511go]').forEach(b => { b.onclick = () => { const k = b.dataset.tv511go, v = el.querySelector(`[data-tv-511="${k}"]`)?.value.trim(); if (!v) return; K511[k] = v; saveJson(LS_511, K511); roadsLook(true); }; });
    on('#tv-plan-go', () => { const go = PL.go == null; WA.r = null; WA.at = 0; WA.no = 0; WA.buzz = ''; ST.navMore = false; ST.zoomHand = false; if (go) { autoArea(spot, PMRoute.box(PL.pts, 1000)); ST.mode = byCar() ? 'drive' : ST.mode === 'drive' ? 'walk' : ST.mode; } /* the speed of a car is no fault of the GPS then */ setTarget(''); PL.go = go ? 0 : null; PL.on = false; ST.mapDrawer = ''; ST.follow = true; ST.panLat = null; ST.panLon = null; if (isNative() && !ST.gnssStarted) startGnss(); else startWatchPos(); render(); });
    for (const k of ['#tv-plan-clear', '#tv-plan-wipe']) on(k, wipeRoute); on('#tv-track-wipe', wipeTrack); bindChips(el);
    el.querySelectorAll('[data-tv-satas]').forEach(b => { b.onclick = () => { ST.satAs = b.dataset.tvSatas; saveJson(LS_SATAS, ST.satAs); render(); }; });
    on('#tv-ov-off', () => { for (const k of Object.keys(ST.ov)) ST.ov[k] = false; saveJson(LS_OV, ST.ov); render(); });
    on('#tv-plan-snap', () => { PL.snap = !PL.snap; for (const p of PL.pts) { if (PL.snap) { delete p.via; delete p.steps; } else { p.via = null; p.steps = null; } } planChanged(true); });
    on('#tv-plan-open', () => { PL.open = !PL.open; for (const p of PL.pts) { delete p.via; delete p.steps; } planChanged(true); render(); });
    on('#tv-plan-gpx', () => exportFile(`route-${new Date().toISOString().slice(0, 10)}.gpx`, 'application/gpx+xml', PMRoute.gpx(planLine(), t('Route', 'דרך'), PL.h || undefined)));
    const lv = el.querySelector('#tv-plan-leave');
    if (lv) lv.onchange = () => { PL.leave = lv.value; savePlan(); render(); };
    on('#tv-map-more', () => host().goPage?.('travel/hub', true));
    // led somewhere, the numbers open your position; otherwise the line over them does, and each number opens its own part of the page Position
    if (el.querySelector('button#tv-map-stats')) on('#tv-map-stats', () => { ST.pick = { me: true }; render(); });
    on('#tv-two', () => { const T = ST.two; T.free = !T.free; T.other = T.free ? camNow() : null; if (!T.free) T.act = 0; saveJson('pm-travel-two', T.free); if (host().say) host().say(T.free ? t('Each map moves by itself. The one with the white name is moved by the buttons.', 'כל מפה זזה לבדה. הכפתורים מזיזים את זו ששמה לבן.') : t('Both maps move together.', 'שתי המפות זזות יחד.')); render(); });
    on('#ps-btns', () => { prefs.set({ btns: !prefs.get().btns }); render(); }); on('#ps-choose', () => host().goPage?.('settings', true));
    on('#ps-more', () => { ST.tilesOpen = !ST.tilesOpen; saveJson('pm-travel-tiles', ST.tilesOpen); render(); });
    on('#ps-head', () => { ST.pick = { me: true }; render(); });
    on('#ps-share', () => sharePlace({ ...baseSpot(), me: true }));
    on('#ps-start', () => { const s = baseSpot(); ST.sessionStart = { lat: s.lat, lon: s.lon, alt: s.alt, acc: s.acc, t: Date.now() }; host().say?.(t('The start is set here.', 'ההתחלה נקבעה כאן.')); render(); });
    POS.bind(el);
    on('#tv-drawer-x', () => { ST.mapDrawer = ''; if (!toMore()) render(); });
    on('#tv-nav-open', () => { ST.navMore = !ST.navMore; render(); });
    on('#tv-nav-voice', () => { VO.on = !VO.on; VO.err = false; saveJson(LS_VOICE, VO.on); if (!VO.on) GUIDE.hush(); else { const q = ST.fix && voNow(ST.fix); voSay(q ? VO.p.now(q) : ['Spoken directions are on.']); } render(); });
    on('#tv-nav-x', () => { setTarget(''); render(); });
    on('#tv-map-back-btn2', () => { if (ST.traceBack) { ST.traceBack = false; render(); } else goBack(true); });
    on('#tv-pick-x', () => { if (ST.camWas && ST.panLat === ST.pick?.lat && ST.panLon === ST.pick?.lon) Object.assign(ST, ST.camWas); ST.camWas = null; ST.pick = null; render(); });
    const picked = () => (ST.pick?.me ? { ...spot, me: true } : ST.pick);
    on('#tv-pick-share', () => sharePlace(picked()));
    on('#tv-pick-save', () => { const p = picked(); dropWaypointAt(p.lat, p.lon, p.me ? p.alt : null); ST.pick = null; render(); });
    el.querySelectorAll('[data-tv-known]').forEach(b => { b.onclick = () => { const p = host().places[+b.dataset.tvKnown]; ST.waypoints.unshift({ id: `w${Date.now()}`, name: p.name, sym: 'trail', lat: p.lat, lon: p.lon, ele: null, t: Date.now() }); saveWpts(); setTarget(ST.waypoints[0].id); render(); }; });
    on('#tv-pick-use', async () => {
      const p = picked(); ST.pick = null; ST.lastMsg = t('Setting the place…', 'קובע את המקום…'); render();
      try { const n = await host().usePlace(p); ST.lastMsg = t(`The map now opens at ${n}`, `המפה נפתחת מעתה ב${n}`); } catch (e) { ST.lastMsg = t('The place could not be set.', 'לא ניתן היה לקבוע את המקום.'); }
      render();
    });
    on('#tv-pick-see', () => { const p = picked(); seeWork({ lat: spot.lat, lon: spot.lon }, { lat: p.lat, lon: p.lon }); });
    on('#tv-pick-stand', () => { standHere(picked()); ST.pick = null; ST.follow = true; ST.byHand = false; ST.panLat = null; ST.panLon = null; render(); });
    on('#tv-pick-card', () => { const p = picked(); cardAdd(p, p.name); ST.pick = null; ST.mapDrawer = 'card'; render(); }); bindCard(el, spot); WAYS.bind(el);
    on('#tv-pick-brg', () => { const p = picked(), l = FIXM(); if (l.length >= 4) l.shift(); l.push({ lat: p.lat, lon: p.lon, brg: null }); ST.pick = null; ST.mapDrawer = 'marks'; render(); });
    on('#tv-mark-clear', () => { ST.marks = []; render(); });
    on('#tv-mark-stand', () => { const r = markFix(), err = ST.ori.on ? errOf(ST.ori) : null; if (!r) return; standHere(r, r.per * Math.max(1, err ?? 1)); ST.mapDrawer = ''; ST.follow = true; ST.byHand = false; ST.panLat = null; ST.panLon = null; render(); });
    on('#tv-mark-show', () => { const r = markFix(); if (!r) return; ST.mapDrawer = ''; ST.pick = { lat: r.lat, lon: r.lon }; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = r.lat; ST.panLon = r.lon; render(); });
    el.querySelectorAll('[data-tv-mark-take]').forEach(b => { b.onclick = () => { const m = FIXM()[+b.dataset.tvMarkTake]; if (m && ST.ori.on && Number.isFinite(ST.ori.heading)) { m.brg = ST.ori.heading; try { navigator.vibrate?.(20); } catch (e) {} render(); } }; });
    el.querySelectorAll('[data-tv-mark-n]').forEach(b => { b.onchange = () => { const m = FIXM()[+b.dataset.tvMarkN], v = b.value.trim() === '' ? NaN : Number(b.value); if (m) { m.brg = Number.isFinite(v) && v >= 0 && v <= 360 ? v % 360 : null; render(); } }; });
    el.querySelectorAll('[data-tv-mark-x]').forEach(b => { b.onclick = () => { FIXM().splice(+b.dataset.tvMarkX, 1); render(); }; });
    el.querySelectorAll('[data-tv-air-go]').forEach(b => { b.onclick = () => { const q = airNow(spot).find(x => x.hex === b.dataset.tvAirGo); if (!q) return; ST.airHex = q.hex; ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = q.lat; ST.panLon = q.lon; render(); }; });
    on('#tv-pick-all', () => { ST.pickAll = !ST.pickAll; saveJson('pm-pick-all', ST.pickAll); render(); });
    on('#tv-pick-over', () => OVER.go(picked())); on('#tv-pick-leave', () => OVER.leave(picked())); on('#tv-pick-shut', () => OVER.block(picked())); on('#tv-pick-hide', () => OVER.hide(picked()));
    on('#tv-pick-shed', () => FIND.shedFrom(picked())); on('#tv-pick-seek', () => FIND.seekFrom(picked()));
    on('#tv-pick-storm', () => pathFrom(picked()));
    on('#tv-pick-go', () => { const p = picked(); dropWaypointAt(p.lat, p.lon, null); ST.pick = null; setTarget(ST.waypoints[0].id); render(); });
    { const b = el.querySelector('[data-tv-split]'); if (b) b.onclick = () => { ST.ov.split = !ST.ov.split; saveJson(LS_OV, ST.ov); ST.mapDrawer = ''; ST.pick = null; host().goPage?.('travel/map', true); }; } // two maps at once, on or off
    el.querySelectorAll('[data-tv-open]').forEach(b => { b.onclick = () => { ST.mapDrawer = b.dataset.tvOpen; ST.from = host().view === 'hub' ? 'hub' : ST.from; ST.pick = null; if (host().view === 'map') render(); else host().goPage?.('travel/map', true); }; });
    el.querySelectorAll('[data-tv-numbers]').forEach(b => { b.onclick = () => { ST.cmpInfo = true; host().goPage?.('travel/compass', true); }; });
    el.querySelectorAll('[data-tv-wpt-sym]').forEach(b => { b.onchange = () => { const w = ST.waypoints.find(x => x.id === b.dataset.tvWptSym); if (w) { w.sym = b.value; saveWpts(); scheduleDraw(); } }; });
    { const q = el.querySelector('#tv-find-q'); if (q) { const f = () => findGo(q.value); on('#tv-find-go', f); q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); f(); } }; if (!FN.q && !FN.l) setTimeout(() => q.focus?.(), 60); } }
    el.querySelectorAll('[data-tv-find]').forEach(b => { b.onclick = () => { const p = FN.l?.[+b.dataset.tvFind]; if (p) findShow(p); }; });
    on('#tv-pol-go', () => { const b = parseFloat(el.querySelector('#tv-pol-b').value), m = parseFloat(el.querySelector('#tv-pol-m').value); FN.brg = el.querySelector('#tv-pol-b').value; FN.far = el.querySelector('#tv-pol-m').value; if (!(isFinite(b) && m > 0)) return; findShow({ ...PMGround.polar(spot, b, useUS() ? m * .9144 : m), name: `${b}° · ${m} ${useUS() ? t('yd', 'יארד') : t('m', 'מ׳')}` }); });
    on('#tv-pick-car', () => wayTo(picked(), 'car')); on('#tv-pick-walk', () => wayTo(picked(), 'walk'));
    on('#tv-me-add', () => { const p = picked(); (ME.l ||= []).push({ lat: p.lat, lon: p.lon }); render(); }); on('#tv-me-un', () => { ME.l?.pop(); if (!ME.l?.length) ME.l = null; render(); }); on('#tv-me-off', () => { ME.l = null; render(); });
    el.querySelectorAll('[data-tv-wpt-name]').forEach(b => { b.onchange = () => { const w = ST.waypoints.find(x => x.id === b.dataset.tvWptName), v = b.value.trim().slice(0, 60); if (w && v) { w.name = v; saveWpts(); } else if (w) b.value = w.name; }; });
    el.querySelectorAll('[data-tv-face]').forEach(b => { b.onclick = () => { ST.cmpFace = b.dataset.tvFace; try { localStorage.setItem(LS_FACE, ST.cmpFace); } catch (e) {} render(); }; });
    el.querySelectorAll('[data-tv-to]').forEach(b => { b.onclick = () => { ST.cmpTo = ST.cmpTo === b.dataset.tvTo ? '' : b.dataset.tvTo; render(); }; }); // a second tap takes the arrow away
    on('#tv-cmp-mil', () => { ST.mil = !ST.mil; try { localStorage.setItem(LS_MIL, ST.mil ? '1' : '0'); } catch (e) {} render(); });
    on('#tv-cmp-info', () => { ST.cmpInfo = true; render(); });
    el.querySelectorAll('[data-go]').forEach(b => {
      b.onclick = () => host().goPage?.(b.dataset.go, true);
    });

    const recBtn = el.querySelector('#tv-rec') || el.querySelector('#tv-hub-track');
    if (recBtn) recBtn.onclick = () => toggleTrackRecording();
    const mapRecBtn = el.querySelector('#tv-map-rec');
    if (mapRecBtn) mapRecBtn.onclick = () => toggleTrackRecording();

    const hubWpt = el.querySelector('#tv-hub-wpt');
    if (hubWpt) hubWpt.onclick = () => dropWaypointAt(spot.lat, spot.lon, spot.alt);

    el.querySelectorAll('[data-tv-mode]').forEach(b => {
      b.onclick = () => { ST.mode = b.dataset.tvMode; saveJson(LS_REC, { mode: ST.mode, acc: ST.maxAccM }); render(); };
    });

    const gpxInBtn = el.querySelector('#tv-gpx-in-btn');
    const gpxIn = el.querySelector('#tv-gpxin');
    if (gpxInBtn && gpxIn) {
      gpxInBtn.onclick = () => gpxIn.click();
      gpxIn.onchange = async e => {
        const f = e.target.files?.[0]; if (!f) return;
        const txt = await f.text();
        let d = null; try { d = await PMFiles.read(new TextEncoder().encode(txt)); } catch (e) { ST.lastMsg = t('This is no GPX file, or there is no place in it.', 'זה אינו קובץ GPX, או שאין בו מקומות.'); render(); return; }
        const parsed = d.lines[0]?.pts || [], wpts = d.points;
        if (parsed.length) { ST.rec.pts.length = 0; for (const p of parsed) ST.rec.pts.push(p); saveTrack(); }
        for (const w of wpts) ST.waypoints.push({ id: `w${Date.now()}${Math.random().toString(36).slice(2, 5)}`, name: w.name || t('Place', 'מקום'), sym: 'trail', lat: w.lat, lon: w.lon, ele: w.ele ?? null, t: Date.now() }); if (wpts.length) saveWpts();
        ST.lastMsg = t(`Imported ${parsed.length} track points and ${wpts.length} waypoints.`, `יובאו ${parsed.length} נקודות מסלול ו־${wpts.length} נקודות ציון.`);
        render();
      };
    }

    const gpxOut = el.querySelector('#tv-gpx-out');
    if (gpxOut) {
      gpxOut.onclick = () => {
        const baseGpx = typeof PMGpx !== 'undefined' && ST.rec.pts.length ? PMGpx.write({ name: 'track', pts: ST.rec.pts, t0: ST.rec.pts[0].t }) : '';
        const xml = PMTravel.waypointsToGpx(baseGpx, ST.waypoints);
        exportFile(`track-${new Date().toISOString().slice(0, 10)}.gpx`, 'application/gpx+xml', xml);
      };
    }

    const csvOut = el.querySelector('#tv-csv-out');
    if (csvOut) {
      csvOut.onclick = () => {
        const hdr = 'time_iso,status,reasons,lat,lon,ele_hae_m,geoid_n_m,alt_msl_m,acc_m,vacc_m,speed_ms,sacc_ms,course_deg,bacc_deg,sats_used,avg_cn0,mgrs\n';
        const rows = ST.rec.pts.map(p => {
          const n = typeof PMGeoid !== 'undefined' ? PMGeoid.at(p.lat, p.lon) : null;
          const msl = Number.isFinite(p.ele) && Number.isFinite(n) ? (p.ele - n).toFixed(2) : '';
          const mg = typeof PMMgrs !== 'undefined' ? PMMgrs.formatMgrs(PMMgrs.toUtm(p.lat, p.lon), p.acc || 8) : '';
          const rsn = Array.isArray(p.reasons) && p.reasons.length ? p.reasons.join('|') : '';
          const courseOut = (Number.isFinite(p.speed) && p.speed < 0.5) || !Number.isFinite(p.course) ? '' : p.course;
          const baccOut = courseOut === '' || !Number.isFinite(p.bacc) || p.bacc < 0 || p.bacc > 180 ? '' : p.bacc;
          return `${p.t ? new Date(p.t).toISOString() : ''},${p.suspect ? 'suspect' : 'ok'},${rsn},${p.lat},${p.lon},${p.ele ?? ''},${n != null ? n.toFixed(2) : ''},${msl},${p.acc ?? ''},${p.vacc ?? ''},${p.speed ?? ''},${p.sacc ?? ''},${courseOut},${baccOut},${p.satsUsed ?? ''},${p.avgCn0 != null ? p.avgCn0.toFixed(1) : ''},${mg}`;
        }).join('\n');
        exportFile(`track-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv', hdr + rows);
      };
    }

    const clrBtn = el.querySelector('#tv-clear');
    if (clrBtn) {
      clrBtn.onclick = wipeTrack;
    }

    const northUp = el.querySelector('#tv-northup');
    if (northUp) {
      northUp.onchange = () => {
        ST.northUp = northUp.checked;
        try { localStorage.setItem(LS_NORTHUP, ST.northUp ? '1' : '0'); } catch (e) {}
        drawSkyplot();
      };
    }

    const readEnvBtn = el.querySelector('#tv-read-env');
    if (readEnvBtn && host().readSensors) {
      readEnvBtn.onclick = async () => { await host().readSensors(); render(); };
    }

    // Map controls, fullscreen, return guide, pinch/wheel zoom + drag-to-pan
    const quickDrop = el.querySelector('#tv-map-drop');
    if (quickDrop) {
      quickDrop.onclick = () => {
        const c = aimed() ? mapCenter(spot) : baseSpot();
        dropWaypointAt(c.lat, c.lon, aimed() ? null : c.alt);
      };
    }
    el.querySelectorAll('[data-tv-drawer]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.tvDrawer;
        ST.mapDrawer = ST.mapDrawer === k ? '' : k;
        ST.pick = null;
        render();
      };
    });

    const cg = el.querySelector('#tv-center-gps');
    if (cg) {
      cg.onclick = () => { // away from you: come back. With you: turn the map the way you face, and back to north
        if (!ST.follow) { ST.follow = true; ST.zoomHand = false; ST.turn = false; ST.panLat = null; ST.panLon = null; } else ST.turn = !ST.turn;
        if (ST.turn && activeHeading(spot) == null) { ST.turn = false; ST.lastMsg = t('No direction from the phone yet.', 'אין עדיין כיוון מהטלפון.'); ST.msgWas = ''; }
        if (isNative() && !ST.gnssStarted) startGnss(); else startWatchPos();
        render();
      };
    }

    const dial = el.querySelector('#tv-cmp, .tv-dial #tv-skyplot');
    if (dial?.parentElement && typeof ResizeObserver !== 'undefined') { ST.mapRo?.disconnect?.(); ST.mapRo = new ResizeObserver(() => scheduleDraw()); ST.mapRo.observe(dial.parentElement); }
    const mapCanvas = el.querySelector('#tv-map');
    if (mapCanvas) {
      let drag = null, hold = 0, tapAt = 0;
      const unhold = () => { clearTimeout(hold); hold = 0; };
      const ptrs = new Map();
      let pinchDist0 = 0, pinchZoom0 = ST.zoom;
      mapCanvas.onpointerdown = e => {
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        mapCanvas.setPointerCapture?.(e.pointerId);
        unhold();
        if (ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          pinchDist0 = Math.hypot(b.x - a.x, b.y - a.y);
          pinchZoom0 = ST.zoom;
          drag = null;
          return;
        }
        const box = mapCanvas.getBoundingClientRect(), hx = e.clientX - box.left, hy = e.clientY - box.top; touchPane(hx, hy);
        hold = setTimeout(() => { // a finger held still names the point under it
          hold = 0; if (!ST.fromPx || drag?.moved || ptrs.size !== 1 || PL.on || TOUR.busy()) return;
          const [lat, lon] = ST.fromPx(hx, hy);
          ST.pick = { lat, lon: ((lon + 180) % 360 + 360) % 360 - 180 }; ST.mapDrawer = ''; drag = null; ptrs.clear();
          try { navigator.vibrate?.(15); } catch (x) {}
          render();
        }, 520);
        const held = PL.on && ST.toPx ? PL.pts.findIndex(p => { const [x, y] = ST.toPx(p.lat, p.lon, [hx, hy]); return Math.hypot(x - hx, y - hy) < 24; }) : -1;
        const cen = mapCenter(baseSpot());
        drag = { held, hx, hy, box, x: e.clientX, y: e.clientY, tx: PMTopo.tileXY(cen.lat, cen.lon, ST.zoom)[0], ty: PMTopo.tileXY(cen.lat, cen.lon, ST.zoom)[1], moved: false };
      };
      mapCanvas.onpointermove = e => {
        if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2 && pinchDist0 > 0) {
          const [a, b] = [...ptrs.values()];
          const ratio = Math.hypot(b.x - a.x, b.y - a.y) / pinchDist0;
          const nextZ = clampZoom(pinchZoom0 + Math.log2(Math.max(0.25, ratio)));
          if (nextZ !== ST.zoom) { ST.zoom = nextZ; ST.zoomHand = true; drawMap(); updateMapDom(); }
          return;
        }
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (!drag.moved) return;
        unhold();
        if (drag.held >= 0) { const [lat, lon] = ST.fromPx(e.clientX - drag.box.left, e.clientY - drag.box.top), p = PL.pts[drag.held], q = PL.pts[drag.held + 1]; Object.assign(p, { lat, lon, via: null, steps: null }); if (q) { q.via = null; q.steps = null; } PL.r = null; PL.met = null; drawMap(); return; }
        ST.follow = false; ST.byHand = true; ST.turn = false;
        const [lat, lon] = PMTopo.latLon(drag.tx - dx / 256, drag.ty - dy / 256, ST.zoom);
        ST.panLat = Math.max(-85, Math.min(85, lat));
        ST.panLon = ((lon + 180) % 360 + 360) % 360 - 180;
        drawMap();
        updateMapDom();
      };
      const endPtr = e => {
        unhold(); ptrs.delete(e.pointerId);
        if (PL.on && drag?.held >= 0 && drag.moved) { delete PL.pts[drag.held]?.auto; for (const i of [drag.held, drag.held + 1]) if (PL.pts[i]) { delete PL.pts[i].via; delete PL.pts[i].steps; } drag = null; pinchDist0 = 0; planChanged(true); return; }
        if (e.type === 'pointerup' && drag && !drag.moved && TOUR.busy() && ST.fromPx) { const [lat, lon] = ST.fromPx(drag.hx, drag.hy); drag = null; TOUR.touch(lat, lon); return; } // a corner of an area, or a street
        if (e.type === 'pointerup' && drag && !drag.moved && PL.on) { // a tap sets the next point of the route
          if (drag.held < 0 && ST.fromPx) { const [lat, lon] = ST.fromPx(drag.hx, drag.hy); PL.pts.push({ lat, lon }); drag = null; planChanged(); render(); return; }
        } else if (e.type === 'pointerup' && drag && !drag.moved && ST.toPx && [...PL.met || [], ...PL.zones || []].some(q => { const [x, y] = ST.toPx(q.lat, q.lon, [drag.hx, drag.hy]); return (q.kind === 'cliff' || q.over !== 'bridge') && Math.hypot(x - drag.hx, y - drag.hy) < 24; })) { // a warning sign says what it warns of
          ST.mapDrawer = 'route'; ST.pick = null; drag = null; render(); document.getElementById('tv-signs')?.scrollIntoView({ block: 'start' }); return;
        } else if (e.type === 'pointerup' && drag && !drag.moved && ST.ov.air && !ST.bare && AIR.px?.some(q => Math.hypot(q[0] - drag.hx, q[1] - drag.hy) < 22)) { // an aircraft says what it is
          ST.airHex = AIR.px.reduce((a, q) => Math.hypot(q[0] - drag.hx, q[1] - drag.hy) < Math.hypot(a[0] - drag.hx, a[1] - drag.hy) ? q : a)[2]; ST.mapDrawer = 'air'; ST.pick = null; drag = null; render(); return;
        } else if (e.type === 'pointerup' && drag && !drag.moved) { // two quick taps: closer
          if (e.timeStamp - tapAt < 320) { tapAt = 0; ST.zoomHand = true; ST.zoom = clampZoom(ST.zoom + 1); drawMap(); updateMapDom(); } else tapAt = e.timeStamp;
        }
        if (ptrs.size < 2) pinchDist0 = 0;
        if (ptrs.size === 0 && drag?.moved) render();
        if (ptrs.size === 0) drag = null;
      };
      mapCanvas.onpointerup = endPtr;
      mapCanvas.onpointercancel = endPtr;
      mapCanvas.onwheel = e => {
        e.preventDefault();
        const dz = e.deltaY < 0 ? 1 : -1, wb = mapCanvas.getBoundingClientRect(); touchPane(e.clientX - wb.left, e.clientY - wb.top);
        const nextZ = clampZoom(ST.zoom + dz);
        if (nextZ !== ST.zoom) { ST.zoom = nextZ; ST.zoomHand = true; drawMap(); updateMapDom(); }
      };
      ST.mapRo?.disconnect?.();
      if (typeof ResizeObserver !== 'undefined' && mapCanvas.parentElement) {
        ST.mapRo = new ResizeObserver(() => scheduleDraw());
        ST.mapRo.observe(mapCanvas.parentElement);
      }
    }

    { const w = el.querySelector('#tv-fresh'); if (w) w.onchange = () => { FR.day = w.value; render(); }; const v = el.querySelector('#tv-freshv'); if (v) v.onchange = () => { FR.view = v.value; render(); }; const b = el.querySelector('#tv-sharper'); if (b) b.onclick = () => { ST.layer = 'fresh'; try { localStorage.setItem(LS_LAYER, 'fresh'); } catch (e) {} render(); }; }
    { const w = el.querySelector('#tv-when'); if (w) w.onchange = () => { ST.when = w.value; try { localStorage.setItem(LS_WHEN, ST.when); } catch (e) {} render(); }; }
    el.querySelectorAll('[data-tv-layer]').forEach(b => {
      b.onclick = () => {
        ST.layer = b.dataset.tvLayer;
        try { localStorage.setItem(LS_LAYER, ST.layer); } catch (e) {}
        render();
      };
    });

    { const q = el.querySelector('#tv-layer2'); if (q) q.onchange = () => { ST.layer2 = q.value; try { localStorage.setItem(LS_LAYER2, q.value); } catch (e) {} render(); }; }
    el.querySelectorAll('[data-tv-ov]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.tvOv;
        ST.ov[k] = !ST.ov[k];
        saveJson(LS_OV, ST.ov);
        render();
      };
    });

    { const go = el.querySelector('#tv-tt-go'), off = el.querySelector('#tv-tt-off'); if (go) go.onclick = () => trafSave(el.querySelector('#tv-tt').value, mapCenter(spot)); if (off) off.onclick = () => { TF.key = ''; TF.at = 0; TF.bad = ''; TF.spots.clear(); try { localStorage.removeItem(LS_TT); } catch (e) {} render(); }; }
    const dropRet = el.querySelector('#tv-drop-reticle');
    if (dropRet) {
      dropRet.onclick = () => {
        const c = mapCenter(spot);
        dropWaypointAt(c.lat, c.lon, ST.follow ? spot.alt : null);
      };
    }
    const dropGps = el.querySelector('#tv-drop-gps');
    if (dropGps) dropGps.onclick = () => dropWaypointAt(spot.lat, spot.lon, spot.alt);

    el.querySelectorAll('[data-tv-wpt-go]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.tvWptGo;
        setTarget(ST.targetId === id ? '' : id);
        render();
      };
    });
    el.querySelectorAll('[data-tv-wpt-pan]').forEach(b => {
      b.onclick = () => {
        const w = ST.waypoints.find(x => x.id === b.dataset.tvWptPan);
        if (!w) return;
        ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = w.lat; ST.panLon = w.lon; ST.mapDrawer = '';
        render();
      };
    });
    el.querySelectorAll('[data-tv-wpt-del]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.tvWptDel;
        ST.waypoints = ST.waypoints.filter(x => x.id !== id); host().store?.del(`markpic:${id}`); // its photo goes with it
        if (ST.targetId === id) ST.targetId = '';
        saveWpts();
        render();
      };
    });

    const mgrsGo = el.querySelector('#tv-mgrs-go');
    if (mgrsGo) {
      mgrsGo.onclick = () => {
        const val = (el.querySelector('#tv-mgrs-in')?.value || '').trim();
        ST.mgrsQuery = val; ST.mgrsBad = false;
        const p = typeof PMMgrs !== 'undefined' ? PMMgrs.parseMgrs(val) : null;
        if (!p) { ST.mgrsPin = null; ST.mgrsBad = true; render(); return; }
        const cen = PMMgrs.toUtm(p.lat, p.lon);
        ST.mgrsPin = { lat: p.lat, lon: p.lon, mgrs: cen ? PMMgrs.formatMgrs(cen, 8) : val };
        ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; ST.mapDrawer = ''; ST.pick = { lat: p.lat, lon: p.lon };
        render();
      };
    }


    // Compass & WMM Calculator controls
    const calcHere = el.querySelector('#tv-calc-here');
    if (calcHere) {
      calcHere.onclick = () => {
        ST.calc = {
          lat: spot.lat.toFixed(4), lon: spot.lon.toFixed(4),
          altKm: Number.isFinite(spot.alt) ? (spot.alt / 1000).toFixed(2) : '0',
          date: new Date().toISOString().slice(0, 10)
        };
        render();
      };
    }
    const calcRun = el.querySelector('#tv-calc-run');
    if (calcRun) {
      calcRun.onclick = () => {
        ST.calc = {
          lat: el.querySelector('#tv-calc-lat')?.value ?? '',
          lon: el.querySelector('#tv-calc-lon')?.value ?? '',
          altKm: el.querySelector('#tv-calc-alt')?.value ?? '0',
          date: el.querySelector('#tv-calc-date')?.value || new Date().toISOString().slice(0, 10)
        };
        render();
      };
    }
  }

  // ---------- LIFECYCLE ----------
  function start() {
    if (isNative()) {
      startGnss();
      pollNative();
      if (!ST.pollTimer) ST.pollTimer = setInterval(pollNative, 3000);
    } else {
      startWatchPos();
    }
  }

  // Lets go of everything: sensors, satellites, position
  function stop() {
    stopOri();
    stopGnss();
    stopWatchPos();
    syncFullClass(false);
    ST.lastViewKey = '';
    ST.mapRo?.disconnect?.();
    if (ST.pollTimer) { clearInterval(ST.pollTimer); ST.pollTimer = null; }
  }

  // The map was left for another page: the compass stops and sheets close, and a recording goes on
  function onLeave() { window.PMHear?.leave();
    stopOri();
    ST.pick = null; ST.mapDrawer = ''; ST.cmpInfo = false; PL.on = false; ST.bare = false;
    syncFullClass(false);
    ST.lastViewKey = '';
    ST.mapRo?.disconnect?.();
  }

  // Draws the open page and starts what it needs
  /*
   * The page is also drawn anew when nobody asked for it: an answer comes, a clock runs. What is being typed just then stays, with the cursor: each field that holds something else than it was drawn with, as long as it is drawn the same again.
   * A tap or a finished field is an act, and what it draws stands as it is, so that "Add" still empties its fields.
   */
  let act = 0; if (typeof document !== 'undefined') for (const n of ['click', 'change', 'keydown']) document.addEventListener?.(n, e => { if (n === 'keydown' && e.key !== 'Enter') return; act++; setTimeout(() => { act--; }, 0); }, true);
  const FIELD = 'input[id]:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea[id]';
  function typed(el) { if (act || !el.querySelectorAll) return null; const l = [...el.querySelectorAll(FIELD)].filter(q => q.value !== q.defaultValue).map(q => [q.id, q.value, q.defaultValue]), f = document.activeElement, on = f?.id && el.contains?.(f) && f.matches(FIELD) ? f.id : ''; let at = null; try { at = on ? [f.selectionStart, f.selectionEnd] : null; } catch (e) { /* a field for numbers has no cursor to ask for */ } return { l, on, at }; }
  function retype(q) { if (!q) return; for (const [id, v, was] of q.l) { const n = document.getElementById(id); if (n && n.value !== v && n.defaultValue === was) n.value = v; } const n = q.on && document.getElementById(q.on); if (n) { n.focus({ preventScroll: true }); try { if (q.at?.[0] != null) n.setSelectionRange(...q.at); } catch (e) { /* as above */ } } }
  function render() {
    const el = typeof document !== 'undefined' && document.getElementById('travelbox');
    if (!el) return;
    const view = host().view || 'hub';
    const spot = baseSpot();
    { const k = ST.pick ? 'pick' : ST.mapDrawer; if (k !== ST.sheetOf) { ST.sheetOf = k; ST.sheetAt = 'half'; } } // another sheet opens at half
    if (view === 'map' && !ST.mapDrawer) ST.from = ''; // a sheet that was opened from More goes back there
    // The same page or sheet drawn again stays where the finger had it
    const same = ST.lastViewKey === view, pageY = same && typeof scrollY === 'number' ? scrollY : 0, keep = same && ST.lastSheet === ST.mapDrawer ? typed(el) : null, sheetY = same && ST.lastSheet === ST.mapDrawer ? document.getElementById('tv-map-drawer')?.scrollTop || 0 : 0; ST.lastSheet = ST.mapDrawer;

    if (ST.lastViewKey === 'compass' && view !== 'compass') ST.cmpInfo = false;
    ST.lastViewKey = view;
    syncFullClass(view === 'map' || view === 'compass');
    // On the page Position the age of the reading runs on by itself
    if (view === 'position') ST.posTick ||= setInterval(() => { if (host().view === 'position') scheduleDraw(); }, 1000); else if (ST.posTick) { clearInterval(ST.posTick); ST.posTick = 0; }

    if (view !== 'compass' && view !== 'map' && view !== 'position' && ST.oriStartedHere) stopOri();
    if (['track', 'map', 'compass', 'position'].includes(view)) {
      if (isNative() && !ST.gnssStarted) startGnss();
      if (!ST.liveAsked) { ST.liveAsked = true; liveSoon(); }
      if (!SG.asked) { SG.asked = true; if (isNative() && safeJson(LS_SIG, false) === true) sigToggle(); } // it listened when the app was closed
      if (!WK.ok) { WK.ok = { available: false, allowed: false, asking: true }; stepsOn(); }
      if (view === 'position' && isNative() && !ST.envRequested && host().readSensors && !host().sensors) {
        ST.envRequested = true;
        Promise.resolve(host().readSensors()).then(() => { if (host().view === 'position') render(); }).catch(() => {});
      }
    }
    if (['map', 'compass', 'position'].includes(view) && !ST.ori.on && !ST.oriTried) { ST.oriTried = true; setTimeout(() => { if (['map', 'compass', 'position'].includes(host().view) && document.getElementById('travelbox')?.offsetParent !== null && !ST.ori.on) startOri(); }, 0); }
    if (view === 'map' && isNative() && cp()?.Travel?.storage && Date.now() - ST.storageAt > 15000) {
      ST.storageAt = Date.now();
      cp().Travel.storage().then(s => { ST.storageInfo = s; if (host().view === 'map') render(); }).catch(() => {});
    }

    el.innerHTML = view === 'track'
      ? trackHtml(spot)
      : view === 'position'
      ? POS.html(spot)
      : view === 'map'
        ? mapHtml(spot)
        : view === 'compass'
          ? compassHtml(spot)
          : view === 'speed' && window.PMHear
            ? PMHear.html()
            : hubHtml();

    if (pageY && scrollY !== pageY) scrollTo(0, pageY); if (sheetY) { const d = document.getElementById('tv-map-drawer'); if (d) d.scrollTop = sheetY; }
    bind(el, spot); retype(keep); if (view === 'speed') window.PMHear?.bind(el); else window.PMHear?.leave();
    if (view === 'map' && PL.pts.length > 1 && !PL.r && !PL.busy && !PL.tried) { PL.tried = true; planChanged(true); }
    scheduleDraw(); if (view === 'map' && ST.pick && !ST.pick.me) keepSeen();
  }

  // The numbers under the map and the page Position (src/position-ui.js), with what they borrow from here
  // The ways to choose from (src/ways-ui.js)
  // The part of the map in view: [south, west, north, east]
  function mapView() { const c = mapCenter(baseSpot()), q = document.getElementById('tv-map')?.getBoundingClientRect(), d = 360 / 2 ** ST.zoom / 256, x = (q?.width || 390) / 2 * d, y = x * 1.3 * Math.cos(c.lat * Math.PI / 180); /* by the width alone, since a sheet changes the height */ return [c.lat - y, c.lon - x, c.lat + y, c.lon + x]; }
  // Whom to call, the spoken legs and the marked trails, with what they need of the map
  const GUIDE = PMGuide.make({ loc, t, esc, PL, ST, fmtDist, fmtAlt, fmtMin, cardinal, byCar, isNative, cp, render, he, load: safeJson, save: saveJson, line: planLine, norths: cardNorths, north: () => CARD.north, az: azWord, spot: baseSpot, view: () => mapView(), trails: (...a) => host().trails(...a), keep: () => saveJson(LS_OV, ST.ov), tell: s => { ST.lastMsg = s; ST.msgWas = ''; render(); },
    grid: p => (typeof PMMgrs !== 'undefined' && Math.abs(p.lat) < 80 ? PMMgrs.formatMgrs(PMMgrs.toUtm(p.lat, p.lon), p.acc || 8) : '') });
  // Brings a whole line into view
  // The map grows smaller when the card of a point opens: when the point would be covered, the map moves to it. Closed, the map is again where it was.
  function keepSeen() {
    const c = document.getElementById('tv-map'), r = c?.getBoundingClientRect?.(); if (!r?.height || !r.width || ST.pick.kept || !ST.toPx) return; ST.pick.kept = true;
    requestAnimationFrame(() => { if (!ST.pick || !ST.toPx) return; const [x, y] = ST.toPx(ST.pick.lat, ST.pick.lon); if (x > 40 && x < r.width - 70 && y > 50 && y < r.height - 40) return; ST.camWas = camNow(); ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = ST.pick.lat; ST.panLon = ST.pick.lon; scheduleDraw(); });
  }
  // The handle of a sheet: a tap goes to the next height, a pull sets it
  function bindGrab(el) {
    const b = el.querySelector('#tv-grab'), d = el.querySelector('.tv-map-dock'); if (!b || !d?.classList) return; const AT = ['low', 'half', 'high'], set = k => { ST.sheetAt = k; d.style.height = d.style.maxHeight = ''; d.classList.remove(...AT); d.classList.add(k); b.setAttribute('aria-label', k === 'high' ? t('Make this smaller', 'הקטן') : t('Make this larger', 'הגדל')); scheduleDraw(); };
    let y0 = null, h0 = 0, moved = false; const head = [b, el.querySelector('.tv-sheet-head')];
    for (const e of head) if (e) {
      e.onpointerdown = ev => { if (ev.target.closest('#tv-drawer-x,#tv-pick-x')) return; y0 = ev.clientY; h0 = d.getBoundingClientRect().height; moved = false; e.setPointerCapture?.(ev.pointerId); };
      e.onpointermove = ev => { if (y0 == null) return; const dy = ev.clientY - y0; if (!moved && Math.abs(dy) < 8) return; moved = true; d.style.maxHeight = 'none'; d.style.height = `${Math.max(90, Math.min(innerHeight - 70, h0 - dy))}px`; scheduleDraw(); };
      e.onpointerup = e.onpointercancel = ev => { if (y0 == null) return; const dy = ev.clientY - y0, h = h0 - dy; y0 = null; if (!moved) return; set(h > innerHeight * .64 ? 'high' : h < innerHeight * .3 ? 'low' : 'half'); setTimeout(() => { moved = false; }, 0); };
    }
    b.onclick = () => { if (!moved) set(ST.sheetAt === 'half' ? 'high' : 'half'); };
    // While a field is typed in, the sheet takes what the keyboard leaves. It gives that back a moment after, so that the button one taps next is still where it was.
    let soft = 0; d.addEventListener?.('focusin', e => { if (!e.target.matches('textarea,input:not([type=checkbox])')) return; clearTimeout(soft); d.classList.add('typing'); scheduleDraw(); }); d.addEventListener?.('focusout', () => { clearTimeout(soft); soft = setTimeout(() => { d.classList.remove('typing'); scheduleDraw(); }, 400); });
  }
  const showLine = line => {
    const c = document.getElementById('tv-map'), r = c?.getBoundingClientRect?.(), q = mapCenter(baseSpot()), v = PMTravel.fitView(line, r?.width || 360, r?.height || 300, PMTopo.tileXY, MIN_ZOOM, maxZoomFor(activeLayer(q.lat, q.lon)), 60); if (!v) return;
    v.centerLat += 32 * 156543 * Math.cos(v.centerLat * Math.PI / 180) / 2 ** v.zoom / 111195; // a little lower, clear of the words at the top
    ST.follow = false; ST.byHand = false; ST.turn = false; ST.panLat = v.centerLat; ST.panLon = v.centerLon; ST.zoom = v.zoom;
  };
  // The sheets that stand for themselves (tools-ui.js), with what they need of the map
  const TOOLS = PMTools.make({ packet: (m, now) => HERE?.packet(m, now), t, esc, ST, PL, fmtDist, cardinal, he, isNative, cp, render, load: safeJson, save: saveJson, time: fmtTime, line: planLine, spot: baseSpot, draw: scheduleDraw, store: { get: async k => (host().store ? host().store.get(k) : null), set: async (k, v) => host().store?.set(k, v), del: async k => host().store?.del(k) },
    heading: () => (ST.ori.on && Number.isFinite(ST.ori.heading) ? ST.ori.heading : null), compass: () => startOri(), center: () => mapCenter(baseSpot()), view: () => mapView(), osm: b => host().osm(b), calls: p => host().calls(p), parts: u => host().parts(u), stand: (p, acc) => standHere(p, acc), fix: f => onFix(f),
    show: p => { ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; if (ST.zoom < 16) ST.zoom = 16; render(); }, fit: l => { ST.follow = false; ST.byHand = true; showLine(l); }, keep: () => saveJson(LS_OV, ST.ov), out: (...a) => exportFile(...a), say: s => { if (host().say) host().say(s); }, pill: (g, s, x, y, w, h) => drawPill(g, s, x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8a8780', fg: '#f0efea', boxH: 18 }),
    addPlaces: l => { for (const p of l) ST.waypoints.push({ id: `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: p.name || t('Place', 'מקום'), sym: p.sym || 'trail', lat: p.lat, lon: p.lon, ele: Number.isFinite(p.ele) ? p.ele : null, t: Date.now() }); saveWpts(); } });
  // For before going, for when one is lost, and for what can be done from a point (src/ready-ui.js)
  const LEND = { loc, rtl, t, esc, ST, PL, fmtDist, fmtAlt, cardinal, he, isNative, cp, render, sourceSay, load: safeJson, save: saveJson, line: planLine, spot: baseSpot, draw: scheduleDraw, center: () => mapCenter(baseSpot()),
    osm: (...a) => host().osm(...a), heights: (...a) => host().heights(...a), near: (...a) => host().near(...a), tides: p => (host().tides ? host().tides(p) : Promise.reject(new Error('off'))), clock: (ms, tz) => fmtTime(ms, tz), river: p => (host().river ? host().river(p) : Promise.reject(new Error('off'))), areas: () => host().areas(), areaSave: (...a) => host().areaSave(...a), store: { get: k => host().store.get(k), set: (k, v) => host().store.set(k, v), del: k => host().store.del(k) },
    inUS: p => inUsBounds(p.lat, p.lon), listening: () => SG.on, heading: () => (ST.ori.on && Number.isFinite(ST.ori.heading) ? ST.ori.heading : null), headErr: () => (ST.ori.on ? errOf(ST.ori) : null), sun: (p, ms) => sunAtSpot(p.lat, p.lon, ms), pressure: () => host().baro?.p ?? host().sensors?.env?.pressure, trend: () => host().baro?.trend3h, norths: cardNorths, miles: () => !!host().us,
    marks: FIXM, saveMarks: saveWpts, keep: () => saveJson(LS_OV, ST.ov), stand: (p, acc) => standHere(p, acc), walkTo: p => wayTo(p, 'walk'), picked: () => ({ name: ST.pick?.name || '', lat: ST.pick.lat, lon: ST.pick.lon }),
    show: p => { ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; if (ST.zoom < 15) ST.zoom = 15; if (host().view !== 'map') host().goPage?.('travel/map', true); render(); },
    azWord: a => azWord(PMCard.from(a, CARD.north, cardNorths(baseSpot())), CARD.north), card: () => CARD.pts, cardLines: () => (CARD.pts.length > 1 ? cardText().split('\n') : []), setCard: l => { CARD.pts = []; l.forEach((p, i) => CARD.pts.push({ id: `c${Date.now()}${i}`, lat: p.lat, lon: p.lon, name: '' })); cardKeep(); },
    // The pictures of the map for a box: how many were asked for, or null when this map may not be kept
    pictures: async b => { const q = areaTiles(b), T = cp()?.Travel; if (!q || !T?.downloadTiles) return null; const r = await T.downloadTiles({ layer: q.layer.id, tiles: q.tiles.map(x => ({ z: x.z, x: x.x, y: x.y, url: PMTopo.urlOf(q.layer.id, x.z, x.x, x.y) })), wifi: false }).catch(() => null); return r ? r.queued : 0; },
    // For a printed map: the base map, its sharpest zoom, whose it is, and where one square of it may be found, on the web or on the phone
    layer: p => activeLayer(p.lat, p.lon), layerTop: p => Math.min(17, PMTopo.deepZoom(activeLayer(p.lat, p.lon))), credit: p => (PMTopo.LAYERS[activeLayer(p.lat, p.lon)] || PMTopo.LAYERS.topo).license || '',
    tile: (id, z, x, y) => [PMTopo.drawUrl(id, z, x, y), ST.storageInfo?.root && globalThis.Capacitor?.convertFileSrc ? globalThis.Capacitor.convertFileSrc(`file://${ST.storageInfo.root}/${id}/${z}/${x}/${y}.tile`) : null].filter(Boolean),
    // The areas of the routing engine that are on the phone, or null where there is no engine
    engine: async () => { const R = cp()?.Router; if (!isNative() || !R) return null; try { return ((await R.areas()).list || []).map(q => q.name); } catch (e) { return null; } },
    ages: agesOf, hold: HOLD, last: () => LAST.p, sats: () => ST.sats, trust: () => TR.v, datum: () => datumOf(baseSpot()), bent: () => bentNow(ST.ori, wmmNow(baseSpot())),
    // The practice ends: the GPS counts again, and what was met meanwhile is forgotten
    holdEnd: () => { HOLD.p = null; HOLD.q = null; HOLD.w.clear(); ST.fix = null; TR.v = { k: 'ok' }; TR.own = ''; updateMapDom(true); } };
  const READY = PMReady.make({ ...LEND, stepTrail: on => { if (on !== undefined) { SN.on = on; saveJson('pm-step-trail', on); SN.n = -1; } return SN.on; } });
  // What is coming (src/near-ui.js). The buses are those of the traffic layer
  const COMING = typeof PMComing === 'undefined' ? null : PMComing.make({ t, esc, ST, fmtDist, render, load: safeJson, save: saveJson, speed: fmtSpeed, height: fmtAlt, spot: baseSpot, day: ms => new Date(ms).toLocaleDateString(loc(), { month: 'short', day: 'numeric' }), news: (st, l) => host().roadNews(st, K511, l), keyPage: () => { ST.ov.traf = true; saveJson(LS_OV, ST.ov); ST.mapDrawer = 'layers'; render(); document.getElementById('tv-tt')?.scrollIntoView({ block: 'center' }); }, key: () => !!TF.key && TF.bad !== 'key', incidents: async p => { if (!TF.key) return null; const r = await host().request(PMNear.incidentUrl(p, TF.key), { timeoutMs: 20000 }); if (r.status === 401 || r.status === 403) TF.bad = 'key'; if (r.status === 429) TF.bad = 'full'; if (!r.ok) throw new Error(`HTTP ${r.status}`); return PMNear.incidents(await r.json()); }, keepOff: (n, l) => TOUR.keepOff(n, l), fit: l => { ST.follow = false; ST.byHand = true; if (l.length > 1) showLine(l); else { ST.panLat = l[0].lat; ST.panLon = l[0].lon; ST.zoom = 16; } ST.mapDrawer = ''; render(); }, listening: () => SG.on, heading: () => (ST.ori.on && Number.isFinite(ST.ori.heading) ? ST.ori.heading : null), things: q => host().things(q), store: { get: async k => host().store?.get(k), set: async (k, v) => host().store?.set(k, v) }, touch: () => { if (host().view === 'map') updateMapDom(true); },
    route: () => { if (PL.go == null) return null; const l = planLine(), q = l.length > 1 && planAt(ST.fix, l, PL.done); return q ? fromHere(l, q.m) : null; },
    buses: () => [...BUS.l].filter(([, q]) => q.dir != null).map(([id, q]) => ({ id, lat: q.lat, lon: q.lon, t: q.t, dir: q.dir, v: q.v ?? PMBus.pace(q.tr)?.v })), group: () => (TOOLS.sharing() ? [...TOOLS.state.G.g.who.values()] : []) });
  // What sends by Bluetooth and Wi-Fi close by (src/around-ui.js). The packets of the group come by TOOLS
  const HERE = typeof PMHere === 'undefined' ? null : PMHere.make({ feet: () => useUS(), t, esc, ST, fmtDist, render, isNative, speed: fmtSpeed, heading: LEND.heading, compass: () => startOri(), clock: ms => fmtTime(ms), dir: a => cardinal(a), file: exportFile, listening: () => SG.on, listen: () => sigToggle(), signals: () => SG.b.list(sigPos(), Date.now()), eyes: () => EYES?.now() || [],
    quick: async on => { try { return await cp()?.Signals?.quick?.({ on }); } catch (e) { return null; /* an older build: every three seconds */ } }, sharing: () => TOOLS.sharing(), me: () => TOOLS.state.G.me, send: m => TOOLS.send(m), group: () => (TOOLS.sharing() ? [...TOOLS.state.G.g.who.values()] : []) });
  // The air, and photographs from the street (src/spot-ui.js)
  const SPOT = typeof PMSpotUI === 'undefined' ? null : PMSpotUI.make({ t, esc, ST, fmtDist, render, cardinal, draw: scheduleDraw, time: fmtTime, center: () => mapCenter(baseSpot()), spot: baseSpot, day: ms => new Date(ms).toLocaleDateString(loc(), { year: 'numeric', month: 'short' }), breath: p => (host().breath ? host().breath(p) : Promise.reject(new Error('off'))), able: () => !!host().breath, street: (p, k) => host().street(p, k) });
  // The camera on its holder (src/eyes-ui.js). The lens as Android tells it: focal length and the size of the sensor in mm
  const EYES = typeof PMSee === 'undefined' ? null : PMSee.make({ feet: () => useUS(), t, esc, ST, fmtDist, render, speed: fmtSpeed, heat: async () => { try { return (await cp()?.Sensors?.heat?.())?.level ?? null; } catch (e) { return null; } }, lens: async () => { try { const q = await cp()?.Sensors?.lens?.(); return q?.f ? q : null; } catch (e) { return null; } } });
  // Plans of buildings and the floor one is on (src/indoor-ui.js)
  const INSIDE = typeof PMInside === 'undefined' ? null : PMInside.make({ t, esc, ST, fmtDist, render, load: safeJson, save: saveJson, height: fmtAlt, draw: scheduleDraw, center: () => mapCenter(baseSpot()), things: q => host().things(q), store: { get: async k => host().store?.get(k), set: async (k, v) => host().store?.set(k, v) },
    pressure: async () => { const B = cp()?.Barometer; if (!isNative() || !B?.read) return null; try { return (await B.read()).hPa; } catch (e) { return null; } }, look: p => { ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; if (ST.zoom < 19) ST.zoom = 19; render(); } });
  // The part of a line from so many meters on
  function fromHere(l, m) { let n = 0; for (let i = 1; i < l.length; i++) { const d = PMRoute.dist(l[i - 1], l[i]); if (n + d > m) { const u = (m - n) / d; return [{ lat: l[i - 1].lat + (l[i].lat - l[i - 1].lat) * u, lon: l[i - 1].lon + (l[i].lon - l[i - 1].lon) * u }, ...l.slice(i)]; } n += d; } return null; }
  const DEEP = PMDeep.make({ ...LEND, host, clock: ms => fmtTime(ms), height: fmtAlt, speed: fmtSpeed, warm: c => (units().temp === 'F' ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`), small: m => (useUS() ? `${(m * 3.28084).toFixed(1)} ${t('ft', 'רגל')}` : `${m.toFixed(1)} ${t('m', 'מ׳')}`),
    show: (p, z) => { LEND.show(p); if (z) { ST.zoom = z; render(); } },
    // Direction by the gyroscope from now on: north was found by the hills while the phone pointed to what its compass called `was`
    canHold: () => GY.g != null && Date.now() - GY.at < 2000, held: () => GY.k.isSet(), holdOff: () => GY.k.free(), holdBy: (az, was) => { if (GY.g == null || ST.ori.heading == null) return; const turned = ((ST.ori.heading - was + 540) % 360) - 180; GY.k.set(Date.now(), ((az + turned) % 360 + 360) % 360, GY.g, 2); } });
  // How old each thing is: what is live and on, and what is kept. old: the age past which it is told in red
  async function agesOf() {
    const H = 3600000, D = 24 * H, live = [], kept = [], s = baseSpot(), put = (l, name, at, old, more) => l.push({ name, at, old, more }); put(live, t('Your position', 'המיקום שלך'), s.t || null, 60000, s.saved ? sourceSay(s) : '');
    if (ST.ov.rain) put(live, t('Rain radar', 'מכ״ם גשם'), SC.now?.t || WXM.radAt || null, 20 * 60000); if (ST.ov.clouds) put(live, t('Clouds', 'עננים'), Number.isFinite(CL.t) ? CL.t : CL.at || null, H); if (ST.ov.wind) { const l = [...WXM.wind.values()].filter(q => q.l); put(live, t('Wind forecast', 'תחזית רוח'), l.length ? Math.max(...l.map(q => q.at)) : null, 2 * H); }
    if (ST.ov.warn) put(live, t('Storm warnings', 'אזהרות סערה'), WN.stAt && !WN.stErr ? WN.stAt : null, 10 * 60000); if (ST.ov.traf) put(live, t('Traffic', 'תנועה'), TF.at || null, 10 * 60000); if (ST.ov.air) put(live, t('Aircraft', 'כלי טיס'), AIR.at || null, 120000); if (ST.ov.heat) put(live, t('Fires and heat', 'שריפות וחום'), Date.parse(`${PMWorld.dayOf(Date.now())}T12:00Z`), 2 * D); if (ST.ov.prov && OWN.nav) put(live, t('Satellite orbits', 'מסלולי לוויינים'), OWN.asked || null, 3 * H);
    const st = host().store; if (!st) return { live, kept }; const say = b => `<bdi>${Math.round(PMRoute.boxKm2(b)).toLocaleString('en-US')}</bdi> ${t('km²', 'קמ״ר')}`, newest = async (key, name, old) => { const l = await st.get(key); if (Array.isArray(l) && l.length) put(kept, name, Math.max(...l.map(q => q.at || 0)) || null, old, l.length > 1 ? `${t('the oldest', 'הישן ביותר')} <bdi>${new Date(Math.min(...l.map(q => q.at || Date.now()))).toLocaleDateString(loc())}</bdi>` : ''); };
    for (const a of await host().areas()) put(kept, `${t('Area', 'אזור')}: ${a.name}`, a.at, 60 * D, say(a.b));
    await newest('travelosm', t('Trails and roads seen last', 'שבילים ודרכים שנצפו לאחרונה'), 30 * D); await newest('traveldng', t('Danger areas', 'אזורי סכנה'), 7 * D); await newest('travelhelp', t('Hospitals and help', 'בתי חולים ועזרה'), 30 * D); await newest('travelspots', t('Water, shelters, camps', 'מים, מחסות, חניונים'), 30 * D); await newest('travelroads', t('Roads for the car', 'כבישים לרכב'), 14 * D); await newest('near:fuel', t('Fuel and charging', 'דלק וטעינה'), 7 * D); await newest('near:tall', t('Landmarks', 'נקודות ציון'), 60 * D); await newest('near:mast', t('Masts', 'תרנים'), 60 * D);
    const R = cp()?.Router; if (isNative() && R) try { for (const q of (await R.areas()).list || []) put(kept, `${t('Routing area', 'אזור ניווט')} ${q.name}`, q.t || null, 90 * D); } catch (e) { /* the engine did not answer: it is left out */ }
    return { live, kept };
  }
  // Alerts, sightings and the way back by counting
  const WATCH = PMWatch.make({ t, esc, ST, fmtDist, isNative, render, host, load: safeJson, save: saveJson, time: fmtTime, cardinal, spot: baseSpot, draw: scheduleDraw, center: () => mapCenter(baseSpot()), land: p => (typeof PMCountry === 'undefined' ? null : PMCountry.at(p.lat, p.lon)?.iso || null), chips: () => { if (host().view === 'map') updateMapDom(true); }, compass: () => startOri(), stepsStart: () => stepsOn(true), stepsOk: () => WK.ok?.available !== false && WK.ok?.allowed !== false,
    say: s => { if (host().say) host().say(s); }, keep: () => saveJson(LS_OV, ST.ov), fit: l => { ST.follow = false; ST.byHand = true; showLine(l); render(); }, show: (p, z) => { ST.mapDrawer = ''; ST.follow = false; ST.byHand = true; ST.turn = false; ST.panLat = p.lat; ST.panLon = p.lon; ST.zoom = z; if (host().view !== 'map') host().goPage?.('travel/map', true); render(); }, pill: (g, s, x, y, w, h) => drawPill(g, s, x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8a8780', fg: '#f0efea', boxH: 18 }) });
  // More maps, things found, lists, sight from a place, and the search for a person
  const LENT = { min: fmtMin, grid: p => { try { return Math.abs(p.lat) < 80 ? PMMgrs.formatMgrs(PMMgrs.toUtm(p.lat, p.lon), 8) : ''; } catch (e) { return ''; } }, see: l => { ST.follow = false; ST.byHand = true; showLine(l); }, share: x => sharePlace(x), say: x => { if (host().say) host().say(x); }, drive: p => wayTo(p, 'car'), ground: b => OVER.fetchLand(b), t, esc, ST, PL, he, fmtDist, cardinal, render, host, load: safeJson, save: saveJson, spot: baseSpot, draw: scheduleDraw, line: planLine, view: () => mapView(), center: () => mapCenter(baseSpot()), alt: fmtAlt, speed: fmtSpeed, out: (...a) => exportFile(...a), keep: () => saveJson(LS_OV, ST.ov), land: p => (typeof PMCountry === 'undefined' ? null : PMCountry.at(p.lat, p.lon)?.iso || null),
    store: { get: async k => (host().store ? host().store.get(k) : null), set: async (k, v) => host().store?.set(k, v), del: async k => host().store?.del(k) }, base: () => { const c = mapCenter(baseSpot()); return activeLayer(c.lat, c.lon); }, setBase: id => { ST.layer = id || null; try { if (id) localStorage.setItem(LS_LAYER, id); else localStorage.removeItem(LS_LAYER); } catch (e) { /* kept for now only */ } render(); },
    show: p => findShow(p), goTo: p => { dropWaypointAt(p.lat, p.lon, null); if (p.name) { ST.waypoints[0].name = p.name; saveWpts(); } setTarget(ST.waypoints[0].id); Object.assign(ST, { mapDrawer: '', pick: null }); render(); }, stand: (p, acc) => { standHere(p, acc); Object.assign(ST, { mapDrawer: '', pick: null, follow: true, byHand: false, panLat: null, panLon: null }); render(); }, fit: l => { ST.follow = false; ST.byHand = true; ST.mapDrawer = ''; showLine(l); },
    follow: l => { PL.pts = l.map(p => ({ lat: p.lat, lon: p.lon, via: null })); PL.on = true; Object.assign(ST, { mapDrawer: '', pick: null }); planChanged(true); showLine(l); render(); }, pill: (g, s, x, y, w, h) => drawPill(g, s, x, y, w, h, { bg: 'rgba(14,14,13,.9)', border: '#8a8780', fg: '#f0efea', boxH: 18 }) };
  const FIND = PMFinder.make(LENT), OVER = PMGroundUI.make(LENT);
  // A route by one's own rules, and three kept beside one another (src/tour-ui.js)
  const TOUR = PMTourUI.make({ t, esc, ST, PL, fmtDist, fmtMin, byCar, us: useUS, load: safeJson, save: saveJson, render, draw: scheduleDraw, line: planLine, spot: baseSpot, keep: savePlan, fit: showLine, pill: LENT.pill, roads: p => host().roads(p), osm: b => host().osm(b), things: q => host().things(q), landmarks: async (b, tight) => (host().landmarks ? host().landmarks(b, tight) : null), phone: p => WAYS.phone(p), quick: p => WAYS.quick(p),
    picked: () => ({ name: ST.pick?.name || '', lat: ST.pick.lat, lon: ST.pick.lon }), changed: () => planChanged(true),
    // Another of the kept routes was taken: on the way one goes on along it at once
    switched: (go, name) => { if (!go) { PL.on = true; planChanged(true); showLine(planLine()); return; } PL.keep = true; planChanged(true); PL.on = false; ST.follow = true; ST.panLat = null; ST.panLon = null; ST.mode = byCar() ? 'drive' : ST.mode === 'drive' ? 'walk' : ST.mode; WA.r = null; WA.at = 0; VO.p.reset(); voSay([`Now on the ${name} route.`]); } });
  // The ways to compare, with what they need of the map
  const WAYS = PMWaysUI.make({ t, esc, PL, fmtDist, fmtAlt, fmtMin, byCar, isNative, cp, render, center: () => mapCenter(baseSpot()), heights: host().heights ? (...a) => host().heights(...a) : null, ask: u => host().ways(u), load: safeJson, save: saveJson,
    fit: showLine,
    shut: () => PL.avoid || [], took: () => { PL.on = true; ST.mapDrawer = ''; planChanged(true); render(); } });
  // The page Position and the numbers under the map (src/position-ui.js)
  const POS = PMPosition.make({ t, esc, ST, host, he, fmtPress, fmtDist, fmtAlt, fmtSpeed, fmtDeg, fmtSigned, fmtTime, fmtMin, cardinal, turnTo, turnWords, datumOf, wmmNow, gridConvAt, sunAtSpot, activeHeading, errOf, guideNow, drawSkyplot, constelStyle, isNative, baseSpot, sourceSay, own: () => ({ r: OWN.r, say: ownSay() }), showCrossing: () => { ST.ov.prov = true; saveJson(LS_OV, ST.ov); ST.follow = true; ST.byHand = false; ST.panLat = null; ST.panLon = null; ST.zoom = 19; ST.mapDrawer = ''; ST.pick = null; ownOrbits(); host().goPage?.('travel/map', true); }, sig: () => ({ on: SG.on, ok: SG.ok, busy: SG.busy, show: SG.show, list: SG.b.list(sigPos(), Date.now()), live: !!sigPos(), web: SG.web, at: ST.sources.radio, webAt: ST.sources.web }), askWeb, sigToggle, sigShow, walk: () => ({ ok: WK.ok, on: WK.on, len: WK.w.len(), at: WK.w.at(), from: WK.w.from(), steps: WK.w.steps(), blind: WK.w.at()?.blind ?? 0 }), stepsOn: () => stepsOn(true).then(() => render()), trust: () => ({ ...TR.v, by: goBy(), own: TR.own, skew: Date.now() - TR.skewAt < PMTrust.FRESH ? TR.skew : null, ready: TR.radio.ready() }), believe: k => { TR.own = k; scheduleDraw(); }, render, light: lightNow, load: () => safeJson(LS_VIEW, null), save: p => saveJson(LS_VIEW, p) });

  // The track and the position in short
  function homeCard() {
    const spot = baseSpot();
    const D = datumOf(spot);
    const stats = PMTravel.trackStats(ST.rec.pts);
    return {
      mgrs: D.mgrs,
      accM: D.accM,
      points: stats.points,
      distanceM: stats.distanceM,
      recording: ST.recording
    };
  }

  // What Settings may read and change
  const prefs = {
    get: () => ({ ...POS.prefs(), acc: ST.maxAccM, choices: POS.choices(), sample: k => POS.written(baseSpot(), k, 10) }),
    set: p => { if ('acc' in p) { ST.maxAccM = Number(p.acc) || 0; saveJson(LS_REC, { mode: ST.mode, acc: ST.maxAccM }); } if (['pos', 'tiles', 'place', 'top', 'btns'].some(k => k in p)) POS.setPrefs(p); }
  };

  // Is one on the way somewhere, recording or searching? Then the screen may stay on
  const underway = () => PL.go != null || ST.recording || !!ST.targetId || !!FIND.state.Q.p || !!EYES?.state.on || !!COMING?.siren.on;
  return { prefs, wake, lightLeft, underway, eyes: EYES, finder: FIND, over: OVER, render, homeCard, report, exportFile, onFix, baseSpot, signals: () => SG.b, own: () => ({ r: OWN.r, say: ownSay() }), planRun: () => planChanged(true), roadHtml, state: ST, start, stop, onLeave };
});
