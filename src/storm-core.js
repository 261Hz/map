/*
 * The path of a storm: where it will be, and when, if it goes on as it goes now. And when it comes nearest to a place.
 * The way itself is measured: from two radar pictures ten minutes apart (PMNear.motion), or by NOAA's own following of each storm (ProbSevere). Speeds are km an hour to the east (e) and to the north (n).
 * Storms are born, turn and die, so nothing here looks further than an hour.
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMStorm = f(); })(typeof self !== 'undefined' ? self : this, function () {
  const R = Math.PI/180, KM = 111.195, lonN = x => ((x + 540) % 360 + 360) % 360 - 180;
  /** A place moved by so many km to the east and to the north. */
  const move = (p, e, n) => { const lat = p.lat + n/KM; return {lat, lon:lonN(p.lon + e/(KM*Math.cos((p.lat + lat)/2*R)))}; };
  /** From a to b in km: {e, n}. */
  const between = (a, b) => ({e:lonN(b.lon - a.lon)*KM*Math.cos((a.lat + b.lat)/2*R), n:(b.lat - a.lat)*KM});
  const speed = q => Math.hypot(q.e, q.n), brg = q => (Math.atan2(q.e, q.n)/R + 360) % 360;
  /** The places after every so many minutes. q: {lat, lon, e, n, t}. */
  const ticks = (q, every = 15, many = 4) => Array.from({length:many}, (_, i) => { const m = every*(i + 1); return {...move(q, q.e*m/60, q.n*m/60), t:q.t + m*6e4, m}; });
  /** When the point that was marked comes nearest to a place, and how far it stays: {t, km, min}. null when it goes away from it, or stands. */
  function near(q, p) { const v = speed(q); if (v < 3) return null; const d = between(q, p), h = (d.e*q.e + d.n*q.n)/(v*v); if (h <= 0) return null; return {t:q.t + h*36e5, min:h*60, km:Math.hypot(d.e - q.e*h, d.n - q.n*h)}; }
  /** The end of the hour was pulled to another place: the way from there. */
  const pulled = (q, end, m = 60) => { const d = between(q, end); return {...q, e:d.e*60/m, n:d.n*60/m, by:'hand'}; };
  /** The line on a map: thin, white, with a stroke across it and the hour at each quarter. xy(lat, lon) -> [x, y]; say(t) -> the hour in words. Returns the end, to be pulled. */
  function draw(g, xy, q, say, o = {}) {
    // A storm that hardly moves has no line, and neither has one whose line would be a dot on the screen
    if (speed(q) < 3) return null; const l = [q, ...ticks(q, o.every, o.many)].map(p => xy(p.lat, p.lon)), a = l[0], z = l[l.length - 1], d = Math.hypot(z[0] - a[0], z[1] - a[1]); if (!(d > 6)) return z;
    // Draws the line with a short stroke for each step of time, and a longer one at its end; dark below and light above, so that it is seen on any map
    const u = [(z[0] - a[0])/d, (z[1] - a[1])/d], c = [-u[1], u[0]], T = ticks(q, o.every, o.many), w = o.w || 3, one = (col, k) => { g.strokeStyle = col; g.lineWidth = k; g.beginPath(); g.moveTo(...a); g.lineTo(...z); l.slice(1).forEach((p, i) => { const s = i === l.length - 2 ? 15 : 9; if (d/(l.length - 1) < 14 && i !== l.length - 2) return; g.moveTo(p[0] - c[0]*s, p[1] - c[1]*s); g.lineTo(p[0] + c[0]*s, p[1] + c[1]*s); }); g.stroke(); };
    g.save(); g.lineCap = 'butt'; g.lineJoin = 'round'; one('#0e0e0d', w + 3); one(o.col || '#ffffff', w); g.font = `600 ${o.size || 14}px Inter,system-ui,sans-serif`; g.textBaseline = 'middle'; g.direction = 'ltr'; let last = null;
    // the hours stand on the side of the line where they do not lie on it, the last one always, the others when there is room
    l.slice(1).map((p, i) => [p, i]).reverse().forEach(([p, i]) => { if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 34) return; last = p; const side = c[0] >= 0 ? 1 : -1, x = p[0] + c[0]*side*20, y = p[1] + c[1]*side*20, s = say(T[i].t); g.textAlign = 'left'; g.lineWidth = 4; g.strokeStyle = '#0e0e0d'; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = o.col || '#ffffff'; g.fillText(s, x, y); });
    g.restore(); return z;
  }
  return {move, between, speed, brg, ticks, near, pulled, draw};
});
