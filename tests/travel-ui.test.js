'use strict';
const assert = require('node:assert/strict');

// Minimal DOM & Storage shim to smoke-test every Travel sub-view in Node (EN & HE)
function makeEl(tag = 'div') {
  return {
    tagName: tag.toUpperCase(),
    _html: '',
    style: {},
    dataset: {},
    children: [],
    width: 300,
    height: 260,
    clientWidth: 360,
    getBoundingClientRect: () => ({ width: 360, height: 280, left: 0, top: 0 }),
    getContext: () => new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}) }),
    set innerHTML(v) { this._html = String(v); },
    get innerHTML() { return this._html; },
    querySelector: sel => sel === '#tv-wpt-name' ? { value: 'Camp Alpha' } : sel === '#tv-wpt-sym' ? { value: 'camp' } : null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    append: () => {},
    remove: () => {}
  };
}

const box = makeEl('div');
box.id = 'travelbox';
const store = new Map();
global.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
global.requestAnimationFrame = () => 0;
Object.defineProperty(global, 'navigator', { value: { onLine: false }, configurable: true });
global.document = {
  getElementById: id => (id === 'travelbox' ? box : makeEl()),
  createElement: tag => makeEl(tag)
};
global.window = global;

global.PMGeoid = require('../src/geoid-core.js');
global.PMMgrs = require('../src/mgrs-core.js');
global.PMWmm = require('../src/wmm-core.js');
global.PMHead = require('../src/heading-core.js');
global.PMGpx = require('../src/gpx-core.js');
global.PMTopo = require('../src/topo-core.js');
global.PMGnss = require('../src/gnss-core.js');
global.PMTravel = require('../src/travel-core.js');
global.PMHead = require('../src/heading-core.js');

global.PMRoute = require('../src/route-core.js');
global.PMField = require('../src/field-core.js');
global.PMLand = require('../src/land-core.js');
global.PMDrive = require('../src/drive-core.js');
global.PMRoads = require('../src/roads-core.js');
global.PMGround = require('../src/ground-core.js');
global.PMAerial = require('../src/aerial-core.js');
global.PMCrossing = require('../src/crossing-core.js');
global.PMCard = require('../src/card-core.js');
global.PMTrust = require('../src/trust-core.js');
global.PMSteps = require('../src/steps-core.js');
global.PMSignals = require('../src/signals-core.js');
global.PMFix = require('../src/fix-core.js');
global.PMPosition = require('../src/position-ui.js');
global.PMWays = require('../src/ways-core.js');
global.PMWaysUI = require('../src/ways-ui.js');
// The borders as the page has them: a script that puts itself on the page
global.PM_ECC = require('../src/emergency-data.js'); global.countryCoder = new Function(`${require('fs').readFileSync(`${__dirname}/../node_modules/@rapideditor/country-coder/dist/country-coder.iife.js`, 'utf8')};return countryCoder`)();
global.PMCountry = require('../src/country-core.js')(global.countryCoder, global.PM_ECC); global.PMSpeak = require('../src/speak-core.js'); global.PMFind ||= require('../src/find-core.js'); global.PMTour = require('../src/tour-core.js'); global.PMTourUI = require('../src/tour-ui.js'); global.PMBend = require('../src/bend-core.js'); global.PMPrompt = require('../src/prompt-core.js'); global.PMGuide = require('../src/guide-ui.js'); global.PMTools = require('../src/tools-ui.js'); global.PMScope = require('../src/scope-core.js'); global.PMSight = require('../src/sight-core.js'); global.PMAlerts = require('../src/alerts-core.js'); global.PMRetrace = require('../src/retrace-core.js'); global.PMWatch = require('../src/watch-ui.js'); global.PMAtlas = require('../src/atlas-core.js'); global.PMFind = require('../src/find-core.js'); global.PMView = require('../src/view-core.js'); global.PMSearch = require('../src/search-core.js'); global.PMTerrain = require('../src/terrain-core.js'); global.PMFinder = require('../src/find-ui.js'); global.PMGroundUI = require('../src/ground-ui.js'); global.PMCalls = require('../src/calls-core.js'); global.PMFiles = require('../src/files-core.js'); global.PMPaper = require('../src/paper-core.js'); global.PMJunction = require('../src/junction-core.js');
global.PMTiles = require('../src/tiles-core.js'); global.PMVector = require('../src/vector-core.js'); global.PMFresh ||= require('../src/fresh-core.js'); global.PMGaps = require('../src/gaps-core.js'); global.PMAir = require('../src/air-core.js'); global.PMTurn = require('../src/turn-core.js'); global.PMRidge = require('../src/ridge-core.js'); global.PMReplay = require('../src/replay-core.js'); global.PMOsnma = require('../src/osnma-core.js'); global.PMDeep = require('../src/deep-ui.js');
global.PMOut = require('../src/out-core.js'); global.PMCover = require('../src/cover-core.js'); global.PMKit = require('../src/kit-core.js'); global.PMWorld = require('../src/world-core.js'); global.PMHold = require('../src/hold-core.js'); global.PMReady = require('../src/ready-ui.js');
const UI = require('../src/travel-ui.js');

UI.state.rec.add({ lat: 50.7000, lon: 3.2000, t: Date.UTC(2026, 11, 28, 10, 0), acc: 4.5, alt: 52, vacc: 6, speed: 1.4, sacc: 0.2, bearing: 45, bacc: 5 });
UI.state.rec.add({ lat: 50.7025, lon: 3.2040, t: Date.UTC(2026, 11, 28, 10, 5), acc: 5.0, alt: 68, vacc: 7, speed: 1.6, sacc: 0.2, bearing: 52, bacc: 4 });
UI.state.fix = { lat: 50.7025, lon: 3.2040, alt: 68, acc: 5.0, vacc: 7, speed: 1.6, sacc: 0.2, bearing: 52, bacc: 4, t: Date.now() };
UI.state.sats = [
  { c: 1, id: 11, az: 107, el: 34, cn0: 40, used: true, mhz: 1575.42 },
  { c: 1, id: 11, az: 107, el: 34, cn0: 36, used: true, mhz: 1176.45 },
  { c: 6, id: 26, az: 82, el: 52, cn0: 37, used: true, mhz: 1575.42 },
  { c: 3, id: 24, az: 122, el: 47, cn0: 41, used: true, mhz: 1602.0 },
  { c: 5, id: 21, az: 222, el: 23, cn0: 43, used: false, mhz: 1575.42 }
];
UI.state.meas = [
  { c: 1, id: 11, cn0: 40, rate: -120.4, rateUnc: 0.15, adr: 5000.2, adrUnc: 0.01, state: 9, adrState: 1, mhz: 1176.45, code: 'Q' }
];
UI.state.clock = { timeNs: 123456789000, biasNs: 450000, driftNsS: -1.2 };
UI.state.ori = {
  ...UI.state.ori,
  on: true, source: 'Fused Orientation Provider',
  heading: 250.0, magHeading: 247.5, declination: 2.5,
  err: 12.4, consErr: 15.0, field: 49.8, expField: 49.1,
  dip: 65.2, expDip: 65.5, accuracy: 3, roll: 1.5, pitch: -2.0, tilt: 2.5, rx: 0.05, ry: 0.07
};
UI.state.waypoints = [{ id: 'w1', name: 'Trailhead', sym: 'trail', lat: 50.708, lon: 3.210, ele: 70, t: Date.now() }];
UI.state.targetId = 'w1';

for (const lang of [false, true]) {
  for (const view of ['hub', 'track', 'map', 'compass', 'position']) {
    global.PMTravelHost = {
      he: lang,
      esc: s => String(s ?? ''),
      loc: { name: 'Roubaix', lat: 50.7, lon: 3.2, elev: 36, tz: 'Europe/Paris' },
      NATIVE: false,
      view,
      us: false,
      skyline: () => 5,
      baro: { p: 995.94, t: Date.now(), trend3h: -2.1, climbM: 18, say: { txt: 'falling' } },
      kp: { kp: 2.3, g: 0 },
      solar: () => ({ alt: -15.2, az: 290 }),
      moon: () => ({ alt: 41.4, az: 174.7, frac: 0.72 }),
    };

    UI.render();
    const html = box.innerHTML;
    assert.ok(html.length > 400, `${lang ? 'he' : 'en'}/${view} rendered empty`);
    for (const bad of ['NaN', 'undefined', 'Infinity', 'Invalid Date', '[object Object]', '27.5°', 'Android 10', 'Test place', "owner's", 'owner’s']) {
      assert.equal(html.includes(bad), false, `${lang ? 'he' : 'en'}/${view} contained forbidden token: ${bad}`);
    }
    assert.equal(/>null</.test(html) || /\bnull\b/.test(html.replace(/aria-label="[^"]*"/g, '')), false, `${lang ? 'he' : 'en'}/${view} rendered raw null`);
  }
}

const hc = UI.homeCard();
assert.ok(hc.mgrs && hc.mgrs.startsWith('31U'));
assert.ok(hc.points === 2);

// Fullscreen tracking map defaults, return-to-start guidance, all in-map drawer views, and canvas return line
{
  const texts = [];
  let strokes = 0;
  const ctxMock = new Proxy({}, {
    get: (_, k) => {
      if (k === 'measureText') return s => ({ width: String(s || '').length * 6 });
      if (k === 'fillText') return txt => texts.push(String(txt));
      if (k === 'stroke') return () => { strokes++; };
      return () => {};
    }
  });
  const mapEl = makeEl('canvas');
  mapEl.id = 'tv-map';
  mapEl.dataset.flexH = '1';
  mapEl.getBoundingClientRect = () => ({ width: 390, height: 640, left: 0, top: 0 });
  mapEl.getContext = () => ctxMock;
  const origGetById = global.document.getElementById;
  const origRaf = global.requestAnimationFrame;
  global.document.getElementById = id => (id === 'tv-map' ? mapEl : origGetById(id));
  global.requestAnimationFrame = fn => { fn(); return 1; };

  global.PMTravelHost = { ...global.PMTravelHost, view: 'map', he: false };
  UI.render();
  assert.ok(box.innerHTML.includes('tv-map-shell full'), 'tracking map opens fullscreen by default');
  assert.equal(texts.some(x => x.startsWith('↩ ')), false, 'no way back drawn until it is asked for');
  UI.state.targetId = ''; UI.state.traceBack = true; UI.render();
  assert.ok(/tv-nav-m">[\d.]+ (m|km)</.test(box.innerHTML) && box.innerHTML.includes('id="tv-nav-left"') && !box.innerHTML.includes('tv-map-stats'), 'the way back in one row: distance, turn and what is left');
  UI.state.navMore = true; UI.render(); assert.ok(box.innerHTML.includes('By your track') && box.innerHTML.includes('tv-map-more'), 'opened: the numbers and the buttons'); UI.state.navMore = false; UI.render();
  assert.ok(texts.some(x => x.startsWith('Start')), 'Start marker label drawn on canvas');
  assert.ok(texts.some(x => x.startsWith('↩ ') && x.includes('°')), 'return distance and bearing pill drawn on canvas');
  assert.ok(strokes > 5, 'track and return line stroked on canvas');

  // Off-screen Start at close zoom AND when panned away still draws clipped/edge return guidance
  texts.length = 0;
  UI.state.zoom = 17;
  UI.state.follow = true;
  UI.render();
  assert.ok(texts.some(x => x.includes('↩ ') && x.includes('°')), 'off-screen start at zoom 17 draws clipped return label');

  texts.length = 0;
  UI.state.follow = false;
  UI.state.panLat = 50.72;
  UI.state.panLon = 3.22;
  UI.render();
  assert.ok(texts.some(x => x.includes('↩ ') && x.includes('°')), 'panned-away viewport draws edge return pointer');
  UI.state.follow = true; UI.state.panLat = null; UI.state.panLon = null; UI.state.zoom = 14;

  // All details drawers inside fullscreen map (EN + HE)
  for (const heFlag of [false, true]) {
    global.PMTravelHost = { ...global.PMTravelHost, view: 'map', he: heFlag };
    for (const d of ['layers', 'waypoints', 'legs', 'help', 'junction', 'files', 'paper', 'receiver', 'back', 'team', 'calls', 'airroads']) {
      UI.state.mapDrawer = d;
      UI.render();
      const html = box.innerHTML;
      assert.ok(html.includes('id="tv-map-drawer"'), `${heFlag ? 'he' : 'en'} drawer ${d} renders inside fullscreen map`);
      for (const bad of ['NaN', 'undefined', 'Infinity', '[object Object]']) {
        assert.equal(html.includes(bad), false, `drawer ${d} contained ${bad}`);
      }
    }
  }
  UI.state.mapDrawer = '';
  // A held point: its grid, direction and distance, in both languages, and what is shared
  for (const heFlag of [false, true]) {
    global.PMTravelHost = { ...global.PMTravelHost, view: 'map', he: heFlag };
    for (const pick of [{ lat: 50.71, lon: 3.21 }, { me: true }]) {
      UI.state.pick = pick; UI.render();
      assert.ok(box.innerHTML.includes('31U') && box.innerHTML.includes('tv-pick-share'));
      assert.equal(/NaN|undefined|null/.test(box.innerHTML.replace(/aria-label="[^"]*"/g, '')), false);
    }
  }
  UI.state.pick = null;
  // The map turned the way one faces: what lies ahead is drawn above the middle, and a place on the screen leads back to the same place on earth
  global.PMTravelHost = { ...global.PMTravelHost, view: 'map', he: false };
  const facing = UI.state.ori.heading; UI.state.ori.heading = 90; UI.state.turn = true; UI.render();
  const [aheadLat, aheadLon] = UI.state.fromPx(195, 100), here = UI.state.fix;
  assert.ok(Math.abs(global.PMTravel.bearingTo(here, { lat: aheadLat, lon: aheadLon }) - 90) < 0.5, 'facing east, east is up');
  UI.state.turn = false; UI.render();
  const [upLat, upLon] = UI.state.fromPx(195, 100);
  assert.ok(Math.min(...[0, 360].map(q => Math.abs(global.PMTravel.bearingTo(here, { lat: upLat, lon: upLon }) - q))) < 0.5, 'otherwise north is up');
  UI.state.ori.heading = facing;

  global.document.getElementById = origGetById;
  global.requestAnimationFrame = origRaf;
}

// The compass: both faces, degrees and mils, the numbers page; the heading is never hidden, and an unknown error is said to be unknown
{
  for (const heFlag of [false, true]) for (const face of ['to', 'two', 'sat']) for (const mil of [false, true]) for (const cmpInfo of [false, true]) {
    global.PMTravelHost = { ...global.PMTravelHost, view: 'compass', he: heFlag };
    Object.assign(UI.state, { cmpFace: face, mil, cmpInfo }); UI.render();
    assert.equal(/NaN|undefined|\bnull\b/.test(box.innerHTML.replace(/aria-label="[^"]*"/g, '')), false, `${face} ${mil} ${cmpInfo}`);
  }
  Object.assign(UI.state, { cmpFace: 'to', mil: false, cmpInfo: false });
  global.PMTravelHost = { ...global.PMTravelHost, view: 'compass', he: false };
  const status = () => { UI.render(); return /id="tv-cmp-status"[^>]*>([^<]*)/.exec(box.innerHTML)[1]; };
  assert.equal(status(), 'Good to about ±12°');
  UI.state.ori.err = 180; // Google's sign for "no valid figure", not half a circle of doubt
  assert.ok(status().startsWith('Error not known yet'));
  UI.state.ori.err = 12.4; UI.state.ori.field = 72; UI.state.ori.expField = 49.1;
  assert.ok(status().includes('Metal or a magnet may be near'), 'a bent field is said');
}
// Fast matrix-only FOP packets preserve slow telemetry (err, field, declination) and compute continuous heading
{
  let cb = null;
  const Orientation = {
    isAvailable: async () => ({ available: true }),
    addListener: async (_ev, fn) => { cb = fn; return { remove: async () => {} }; },
    start: async () => {},
    stop: async () => {}
  };
  UI.state.ori.on = false;
  global.PMTravelHost = { ...global.PMTravelHost, NATIVE: true, CP: { Orientation }, view: 'compass', tab: 'travel' };
  UI.state.oriTried = false;
  UI.render();
  (async () => {
    for (let i = 0; i < 20 && !cb; i++) await new Promise(r => setTimeout(r, 5));
    assert.ok(cb, 'Orientation listener registered');
    const m1 = global.PMHead.fromEuler(270, 0, 0).flat(); // 90 deg (East)
    cb({ matrix: m1, heading: 90, headingError: 11, declination: -12.5, declState: 'applied', field: 51.2, expField: 50.8, dip: 66, expDip: 66, magAccuracy: 3, samples: 25 });
    assert.ok(Math.abs(UI.state.ori.heading - 90) < 0.2);
    assert.equal(UI.state.ori.err, 11);
    const m2 = global.PMHead.fromEuler(260, 45, 0).flat(); // 100 deg tilted 45 deg, fast packet without metadata
    cb({ matrix: m2, age: 4 });
    assert.ok(Math.abs(UI.state.ori.heading - 100) < 0.5, 'fast matrix packet updates heading smoothly without snapping to 0');
    assert.equal(UI.state.ori.err, 11, 'fast packet preserves err');
    assert.equal(UI.state.ori.field, 51.2, 'fast packet preserves field');
    assert.equal(UI.state.ori.declination, -12.5, 'fast packet preserves declination');
    // a direction set by the sun on another page turns this compass too, and is named instead of the phone's own error
    global.PMTravelHost.cal = () => ({ d: -20, at: Date.now() - 120000 });
    cb({ matrix: m1, declState: 'applied', declination: -12.5 });
    assert.ok(Math.abs(UI.state.ori.heading - 70) < 0.2 && Math.abs(UI.state.ori.magHeading - 82.5) < 0.2, 'the correction of the finder is used');
    UI.render(); assert.ok(box.innerHTML.includes('Set by you 2 min ago'));
    global.PMTravelHost.cal = () => null;
    cb({ matrix: m1, declState: 'not-applied', declination: -12.5 });
    assert.ok(Math.abs(UI.state.ori.heading - 90) < 0.2, 'one word of "magnetic" does not turn the picture');
    UI.state.ori.naAt -= 4000; cb({ matrix: m1, declState: 'not-applied', declination: -12.5 });
    assert.ok(Math.abs(UI.state.ori.heading - 77.5) < 0.2, 'said for three seconds, it is taken');
    await UI.stop();
console.log('all travel-ui checks passed (EN + HE, 4 views)');
  })().catch(e => { console.error(e); process.exit(1); });
}
