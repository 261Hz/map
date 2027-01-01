/*
 * What the voice says while one follows a route: the next turn in time for it, that one has left the route, and that the GPS cannot be gone by.
 * It speaks only when something changes, and each turn at most twice: early, and just before it. How early goes by time and not by distance, so that it fits a walk and a highway alike.
 * English only, like the phone's voice (SpeechPlugin.java). A name in letters that an English voice cannot read is left out, and the kind of road is said. Tested in tests/prompt.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMPrompt on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMPrompt = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Our own choices, in seconds: how long before a turn it is told, and told again by car; how long one has to be off the route; how long a state of the GPS has to last
  const EARLY = 30, LATE = 8, AWAY = 5000, STEADY = 3000;
  // The least speed to reckon with, in meters a second, so that one who waits at a light before the turn is told of it
  const LEAST = { car: 5, bike: 3, foot: 1.2 };
  // The eight directions in words
  const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'], cardinal = d => DIRS[Math.round((((d % 360) + 360) % 360) / 45) % 8];
  // Ways without a name, by what the map calls them
  const KIND = { straight: 'a straight line', open: 'open ground', path: 'a path', footway: 'a footway', track: 'a dirt road', steps: 'the steps', bridleway: 'a bridle path', cycleway: 'a bike path', motorway_link: 'the ramp', trunk_link: 'the ramp', primary_link: 'the ramp', service: 'a service road' };
  // Letters of other alphabets
  const OTHER = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
  // What one goes on, as it is said, or '' when there is nothing to call it. Of several numbers of one road the first is enough
  const road = s => { const n = (s.name || '').split(';')[0].trim(); return n && /\p{L}|\d/u.test(n) && !OTHER.test(n) ? n : KIND[s.kind] || ''; };

  /** A distance as it is said, rounded to what one can judge: feet and miles, or meters and kilometers */
  function far(m, us) {
    const f = m * 3.28084, big = (v, one, many) => { const k = Math.round(v * 10) / 10; return `${k} ${k === 1 ? one : many}`; };
    if (us) return f < 1000 ? `${Math.max(50, Math.round(f / 50) * 50)} feet` : big(m / 1609.344, 'mile', 'miles');
    return m < 95 ? `${Math.max(10, Math.round(m / 10) * 10)} meters` : m < 975 ? `${Math.round(m / 50) * 50} meters` : big(m / 1000, 'kilometer', 'kilometers');
  }
  /** What to do where the step s begins, or '' when one only goes on. before: the step that ends there */
  function act(s, before) {
    const on = road(s), onto = on ? ` onto ${on}` : '', a = s.turn;
    if (s.round) return before?.round ? '' : 'enter the roundabout'; if (before?.round) return `leave the roundabout${onto}`;
    if (a == null) return `head ${cardinal(s.dir)}${on ? ` on ${on}` : ''}`; if (Math.abs(a) < 20) return '';
    const side = a > 0 ? 'right' : 'left', b = Math.abs(a); return `${b > 170 ? 'turn around' : b > 135 ? `turn sharply ${side}` : b < 45 ? `bear ${side}` : `turn ${side}`}${onto}`;
  }
  // A sentence: a capital first and a full stop last
  const line = s => `${s[0].toUpperCase()}${s.slice(1)}.`;

  /**
   * The voice along one route. q: {steps: the pieces of the route as route-core.js gives them, go: the place of the next turn in them, from 0, left: meters to it, v: meters a second or null, mode: 'car' | 'bike' | 'foot', us: miles}.
   * Every call gives the sentences to say now, mostly none.
   */
  function make() {
    let said = new Map(), was = null, out = null, away = false, gps = 'ok', next = null, since = 0;
    // The step that begins at the next turn (none at the end of the route), and a name for that turn by which it is known again
    const goal = q => { const s = q.steps[q.go + 1]; return { s, key: s ? `${s.lat},${s.lon}` : 'end' }; }, pace = q => Math.max(LEAST[q.mode] || LEAST.foot, q.v || 0);
    // The turn in words, with the one after it when that follows at once
    const words = (q, i) => { const s = q.steps[i], a = s ? act(s, q.steps[i - 1]) : 'you reach the end of the route', n = s && q.steps[i + 1], b = a && n && s.m < LATE * pace(q) ? act(n, s) : ''; return b ? `${a}, then ${b}` : a; };
    return {
      turn(q) {
        const l = []; if (!q.steps?.length) return l; const { key } = goal(q), v = pace(q), car = q.mode === 'car';
        if (was === null) l.push(line(act({ ...q.steps[0], turn: null, round: false })));
        // On foot and by bicycle the place itself counts as the moment, since the position is no better than some steps
        else if (!car && q.go === was + 1 && q.steps[q.go]) { const a = words(q, q.go); if (a) l.push(line(a)); }
        was = q.go; const a = words(q, q.go + 1), n = said.get(key) || 0; if (!a) return l;
        if (car && key !== 'end' && n < 2 && q.left <= LATE * v) { said.set(key, 2); l.push(line(a)); }
        else if (n < 1 && q.left <= EARLY * v) { said.set(key, 1); l.push(`In ${far(q.left, q.us)}, ${a}.`); }
        return l;
      },
      /** The next turn that is one, whenever it comes: for when the voice is switched on */
      now(q) { if (!q.steps?.length) return []; let m = q.left; for (let i = q.go + 1; i <= q.steps.length; i++) { const a = words(q, i); if (a) return [`In ${far(m, q.us)}, ${a}.`]; m += q.steps[i].m; } return []; },
      /** off: meters from the route; most: from how many on it counts; t: now, in ms */
      off(off, most, t, us) {
        if (off > most) { out ??= t; if (!away && t - out >= AWAY) { away = true; return [`You are ${far(off, us)} off the route.`]; } } else { out = null; if (away && off < most / 2) { away = false; return ['You are back on the route.']; } } return [];
      },
      /** k: 'ok', 'jam' (the receiver shows signs of interference), 'false' (the GPS disagrees with the other sources) or 'lost' */
      gps(k, t) {
        if (k === gps) { next = null; return []; } if (k !== next) { next = k; since = t; } if (t - since < STEADY) return []; const back = k === 'ok'; gps = k; next = null;
        return [back ? 'The GPS is back.' : `${{ jam: 'Possible GPS interference', false: 'The GPS does not agree with the other sources', lost: 'No GPS' }[k]}. Turn directions are paused.`];
      },
      // A new route, or one found again
      reset() { said = new Map(); was = null; out = null; away = false; }
    };
  }
  return { make, act, far, road, cardinal, EARLY, LATE, LEAST };
});
