/* The live position while you stand or walk, and what the satellites' signal strengths say about the skyline. Tested in tests/gnss-core.test.js.
 * A satellite is only a hint: signals bounce off walls, pass through leaves and bend round edges, and your own body weakens those behind you. */
// The wrapper lets this one file work both in Node (for the tests) and in the page (for the app).
(function (root, factory) {
  // Run the function that builds the module and keep what it returns.
  const api = factory();
  // In Node, hand the functions over to require().
  if (typeof module === 'object' && module.exports) module.exports = api;
  // In a browser, put them on the page as window.PMGnss.
  if (root) root.PMGnss = api;
// "globalThis" is the page in a browser and the global object in Node.
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Strict mode turns silent mistakes, like a misspelled variable, into errors.
  'use strict';
  // The numbers of the satellite systems: the speed of light, each system's frequencies, and Android's flags
  const
    // Multiply degrees by this to get radians, which Math.sin and Math.cos need.
    rad = Math.PI / 180,
    // Meters in one degree of latitude, and of longitude, on the WGS84 ellipsoid (NGA.STND.0036). The earth is a little flat at the poles, so both change with the latitude.
    mLat = la => 111132.954 - 559.822 * Math.cos(2 * la * rad) + 1.175 * Math.cos(4 * la * rad), mLon = la => 111412.84 * Math.cos(la * rad) - 93.5 * Math.cos(3 * la * rad) + 0.118 * Math.cos(5 * la * rad),
    // Puts an angle between -180 and 180, so that 359° and 1° come out 2° apart and not 358°.
    wrap = d => ((d + 540) % 360) - 180,
    // The middle value: sort a copy and take the one halfway. One wild reading cannot pull it, as it would an average.
    median = a => {
      // [...a] copies the list, so the caller's own order is left alone.
      const s = [...a].sort((x, y) => x - y);
      // ">> 1" halves and drops the fraction.
      return s[s.length >> 1];
    };
  // Meters between two places, by Pythagoras. A degree of longitude shrinks toward the poles, hence the cosine.
  // wrap: across the 180th meridian, 179.9999 and -179.9999 are neighbors.
  const metersApart = (a, b) => Math.hypot((a.lat - b.lat) * mLat(a.lat), wrap(a.lon - b.lon) * mLon(a.lat));
  // Averages the fixes since you last moved. The accuracy given is the usual one of those fixes, never better: fixes a second apart share their errors.
  function tracker() {
    // The fixes kept so far. Only the functions below can reach this list; that is called a closure.
    let l = [];
    // The average place of a list of fixes, in which the more accurate ones count for more.
    const mean = q => {
      // w adds up the weights; la and lo add up the weighted latitudes and longitudes.
      let w = 0, la = 0, lo = 0;
      for (const f of q) {
        // Twice as accurate counts four times as much. Nothing is believed to be better than 2 m.
        const k = 1 / Math.max(2, f.acc) ** 2;
        // Add this fix's weight, and its place times that weight.
        w += k;
        la += k * f.lat;
        // Longitudes are counted from the first fix, so that the two sides of the 180th meridian do not average to 0.
        lo += k * wrap(f.lon - q[0].lon);
      }
      // Dividing by the total weight gives the average.
      return { lat: la / w, lon: wrap(q[0].lon + lo / w) };
    };
    return {
      // Takes in one new fix and returns the best place now.
      add(f) {
        // Ignore a fix with a missing number, or one that may be off by more than 60 m.
        if (![f.lat, f.lon, f.acc].every(Number.isFinite) || f.acc > 60) return null;
        // The best accuracy so far; Infinity when there is nothing yet, so that anything beats it.
        const best = l.length ? Math.min(...l.map(x => x.acc)) : Infinity;
        // a much worse fix among good ones says nothing
        if (f.acc > best * 3 + 5) return this.now();
        // Keep it, and drop the oldest once there are more than 40.
        l.push(f);
        if (l.length > 40) l.shift();
        // walking: the last three together have left the average of the rest
        const last = l.slice(-3), was = l.slice(0, -3);
        if (last.length === 3 && was.length) {
          // d is how far the last three are from the rest; a is their usual accuracy.
          const d = metersApart(mean(last), mean(was)), a = median(last.map(x => x.acc));
          // Moved: farther than the error explains, and the three agree with each other. Start again from them.
          if (d > Math.max(5, 1.2 * a) && Math.max(...last.map(x => metersApart(x, mean(last)))) < d) l = last;
        }
        return this.now();
      },
      // The averaged place, how good it is (never better than 3 m), and how many fixes are in it. "..." copies lat and lon in.
      now() { return l.length ? { ...mean(l), acc: Math.max(3, Math.round(median(l.map(x => x.acc)))), n: l.length } : null; },
      // Forget everything.
      clear() { l = []; } };
  }
  // A phone hears a low satellite less well even under open sky, by about this many dB
  // At the horizon that is 11 dB; straight overhead it is nothing.
  const lowLoss = el => 11 * (1 - Math.sin(Math.max(0, el) * rad));
  // Collects signal strengths for some seconds and then says which satellites are heard clearly.
  function listener() {
    // A Map keeps one entry for each satellite and band, found again by its name.
    const m = new Map(),
      // A satellite not heard for this many milliseconds is forgotten. It went behind something, and what it was before says nothing of now.
      SILENT = 12000;
    return {
      // Takes in one list of satellites from the phone, about one a second.
      // now: when it came. Silence is measured from list to list and not by the clock, so what was last heard can still be read after the listening stops.
      add(list, now = Date.now()) {
        // Forget first, so that one who comes back after a long silence starts anew.
        for (const [k, o] of m) if (now - o.t > SILENT) m.delete(k);
        // "list || []" makes a missing list an empty one, so the loop simply does nothing.
        for (const s of list || []) {
          // Skip one that has no strength (cn0), is below the horizon (el), or has no direction (az).
          if (!(s.cn0 > 0) || !(s.el > 0) || !Number.isFinite(s.az)) continue;
          // Satellites speak on two bands, near 1575 and 1176 MHz, called 1 and 5 here. The name joins system, number and band.
          const band = s.mhz && s.mhz < 1300 ? 5 : 1, k = `${s.c}:${s.id}:${band}`;
          // Find its entry, or make one the first time it is heard.
          let o = m.get(k);
          if (!o) m.set(k, o = { c: s.c, id: s.id, band, v: [] });
          // Its latest direction and height.
          o.az = s.az;
          o.el = s.el;
          // When it was last heard.
          o.t = now;
          // Its strengths: the last 60 only.
          o.v.push(s.cn0);
          if (o.v.length > 60) o.v.shift();
        }
      },
      // each satellite once, by its better band; 'clear', 'weak' or 'unsure' against the strongest ones heard now
      sats() {
        const
          // Only those heard at least five times, each with its middle strength.
          all = [...m.values()].filter(o => o.v.length >= 5).map(o => ({ c: o.c, id: o.id, band: o.band, az: o.az, el: o.el, cn0: median(o.v) })),
          // out collects the answer; refs holds what a clear signal looks like on each band.
          out = new Map(), refs = {};
        for (const b of [1, 5]) {
          // The strengths on this band, corrected for height, strongest first.
          const n = all.filter(o => o.band === b).map(o => o.cn0 + lowLoss(o.el)).sort((x, y) => y - x);
          // Take the one a fifth of the way down: strong, but not the single lucky best.
          if (n.length >= 5) refs[b] = n[Math.floor(n.length * 0.2)];
        }
        for (const o of all) {
          const r = refs[o.band];
          // Nothing to compare with, or even the strong ones are faint (indoors): say nothing.
          if (r == null || r < 38) continue;
          const
            // How many dB it falls short of a clear signal at its height.
            miss = r - o.cn0 - lowLoss(o.el),
            // The satellite's name without the band, so that its two bands meet.
            k = `${o.c}:${o.id}`,
            // Under 7 dB short is clear, over 13 is weak, and between them we do not know.
            q = { ...o, miss, is: miss < 7 ? 'clear' : miss > 13 ? 'weak' : 'unsure' };
          // Keep the better of its two bands.
          if (!out.has(k) || miss < out.get(k).miss) out.set(k, q);
        }
        return [...out.values()];
      },
      // How loud it is altogether: the number of satellites, the strongest, and the best five.
      loud() {
        const l = [...m.values()].map(o => median(o.v)).sort((x, y) => y - x);
        // A Set keeps each name once, so a satellite on two bands counts once.
        return { n: new Set([...m.values()].map(o => `${o.c}:${o.id}`)).size, max: l[0] || 0, best: l.slice(0, 5) };
      },
      // Start listening again from nothing.
      clear() { m.clear(); } };
  }
  // Compares them with a skyline, lineAt(azimuth) in degrees. Near the line itself nothing is concluded, and one satellite alone is never enough.
  function check(sats, lineAt) {
    const
      // The skyline's highest or lowest point within 6° to either side: f is Math.max or Math.min.
      edge = (az, f) => f(...[-6, -3, 0, 3, 6].map(d => lineAt(az + d))),
      // Below 10° a signal is weak everywhere, so those are left out.
      L = sats.filter(s => s.el >= 10),
      // Three lists: those that fit the skyline, clear ones where we have a wall, and weak ones where we have open sky.
      agree = [], wall = [], open = [];
    for (const s of L) {
      const hi = edge(s.az, Math.max), lo = edge(s.az, Math.min);
      // Clear above the line, or weak below it: as expected.
      if (s.is === 'clear' && s.el > hi || s.is === 'weak' && s.el < lo) agree.push(s);
      // Clear although our skyline is more than 5° above it: perhaps that wall is not there.
      else if (s.is === 'clear' && s.el < lo - 5) wall.push(s);
      // Weak although it is more than 6° above our skyline: perhaps something is missing.
      else if (s.is === 'weak' && s.el > hi + 6) open.push(s);
    }
    const
      good = L.filter(s => s.is === 'clear'),
      // The biggest group of at least two satellites within 25° of one of them, or null.
      group = l => {
        let best = null;
        // Try each satellite as the middle of a group.
        for (const s of l) {
          const g = l.filter(q => Math.abs(wrap(q.az - s.az)) <= 25);
          if (g.length >= 2 && (!best || g.length > best.length)) best = g;
        }
        // Its size, average direction (counted from the first, so that north makes no jump), lowest and highest, and the satellites.
        return best && { n: best.length, az: (best[0].az + best.reduce((t, q) => t + wrap(q.az - best[0].az), 0) / best.length + 360) % 360, lo: Math.min(...best.map(q => q.el)), hi: Math.max(...best.map(q => q.el)), sats: best };
      };
    // something stands there only if no satellite just as low comes through clearly beside the weak ones
    const missing = group(open.filter(s => !good.some(q => q.el <= s.el + 3 && Math.abs(wrap(q.az - s.az)) < 12)));
    // "enough" says whether there were satellites enough to conclude anything at all.
    return { heard: L.length, enough: L.length >= 5 && good.length >= 3, agree: agree.length, of: agree.length + wall.length + open.length, missing, wall: group(wall) };
  }
  // How well the satellites fit a skyline: heard clearly where it is open, weakly where something stands in front. Near the line nothing is counted.
  function fit(sats, lineAt) {
    // The score so far.
    let s = 0;
    for (const q of sats) {
      if (q.el < 10) continue;
      const
        // The skyline at its direction and 2° to each side.
        l = [-2, 0, 2].map(d => lineAt(q.az + d)),
        // 1 if it should be in open sky, -1 if behind something, 0 if within 3° of the edge.
        v = q.el > Math.max(...l) + 3 ? 1 : q.el < Math.min(...l) - 3 ? -1 : 0;
      // Multiplying gives a point when both agree (1×1 or -1×-1) and takes one away when they do not. "unsure" counts a little as weak.
      s += v * (q.is === 'clear' ? 1 : q.is === 'weak' ? -1 : -0.3);
    }
    return s;
  }
  // GPS between buildings is often off across the street and hardly along it. Which nearby point do the satellites themselves fit?
  // (Shadow matching, after Groves.) here: {e, n} in meters; spots: [{e, n}]; line(spot) gives its skyline. null unless one place is clearly better.
  function place(sats, here, spots, line) {
    const S = sats.filter(q => q.el >= 10);
    // Too few satellites, or nearly all clear, cannot tell one side of a street from the other.
    if (S.length < 10 || S.filter(q => q.is !== 'clear').length < 3) return null;
    const
      // The score where GPS puts us.
      now = fit(S, line(here)),
      // The score (s) of every other point, and its distance from here (d).
      l = spots.map(p => ({ ...p, s: fit(S, line(p)), d: Math.hypot(p.e - here.e, p.n - here.n) }));
    if (!l.length) return null;
    const
      top = Math.max(...l.map(p => p.s)),
      // All that are nearly as good as the best, nearest first.
      good = l.filter(p => p.s >= top - 0.7).sort((a, b) => a.d - b.d);
    // Not much better than here, or hardly any distance away: leave the spot alone.
    if (top - now < 5 || good[0].d < 8) return null;
    // good places far from each other settle nothing
    if (good.some(p => Math.hypot(p.e - good[0].e, p.n - good[0].n) > 20)) return null;
    // The nearest good point, and by how much it is better.
    return { ...good[0], gain: top - now };
  }
  // The names other files may use.
  return { tracker, listener, check, fit, place, metersApart, lowLoss };
});
