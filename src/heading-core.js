// The shortest way between two places on the earth's true shape, and which way the phone points, found from the satellites while walking.
(function(root, make){ if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMHead = make(); })(typeof self !== 'undefined' ? self : this, function(){
  // The shape of the earth (WGS 84), and a turn brought between -180 and 180 degrees
  const R = Math.PI/180, a = 6378137, f = 1/298.257223563, b = a*(1 - f), e2 = f*(2 - f), wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  /** The shortest way over the ellipsoid (WGS 84): T. Vincenty, Survey Review 23 (1975), the inverse formula. {az: degrees from north at the start, m: meters}. */
  function geodesic(la1, lo1, la2, lo2){
    const U1 = Math.atan((1 - f)*Math.tan(la1*R)), U2 = Math.atan((1 - f)*Math.tan(la2*R)), L = wrap(lo2 - lo1)*R, s1 = Math.sin(U1), c1 = Math.cos(U1), s2 = Math.sin(U2), c2 = Math.cos(U2); let l = L, ss, cs, sg, sa, ca2, cm;
    for (let i = 0; i < 200; i++) { const sl = Math.sin(l), cl = Math.cos(l); ss = Math.hypot(c2*sl, c1*s2 - s1*c2*cl); if (!ss) return {az:0, m:0}; cs = s1*s2 + c1*c2*cl; sg = Math.atan2(ss, cs); sa = c1*c2*sl/ss; ca2 = 1 - sa*sa; cm = ca2 ? cs - 2*s1*s2/ca2 : 0;
      const C = f/16*ca2*(4 + f*(4 - 3*ca2)), was = l; l = L + (1 - C)*f*sa*(sg + C*ss*(cm + C*cs*(2*cm*cm - 1))); if (Math.abs(l - was) < 1e-12) break; if (i === 199) return null; }
    const u2 = ca2*(a*a - b*b)/(b*b), A = 1 + u2/16384*(4096 + u2*(-768 + u2*(320 - 175*u2))), B = u2/1024*(256 + u2*(-128 + u2*(74 - 47*u2))), ds = B*ss*(cm + B/4*(cs*(2*cm*cm - 1) - B/6*cm*(4*ss*ss - 3)*(4*cm*cm - 3)));
    return {az:(Math.atan2(c2*Math.sin(l), c1*s2 - s1*c2*Math.cos(l))/R + 360) % 360, m:b*A*(sg - ds)};
  }
  /** The way that keeps one compass direction all along (rhumb line), on the same ellipsoid. */
  function rhumb(la1, lo1, la2, lo2){
    const e = Math.sqrt(e2), q = p => Math.log(Math.tan(Math.PI/4 + p/2)) - e/2*Math.log((1 + e*Math.sin(p))/(1 - e*Math.sin(p))), M = p => a*(1 - e2)/Math.pow(1 - e2*Math.sin(p)**2, 1.5), p1 = la1*R, p2 = la2*R, dl = wrap(lo2 - lo1)*R, th = Math.atan2(dl, q(p2) - q(p1));
    // the length of the meridian between the two latitudes, by Simpson's rule
    let s = 0; const n = 200, h = (p2 - p1)/n; for (let i = 0; i <= n; i++) s += M(p1 + i*h)*(i === 0 || i === n ? 1 : i % 2 ? 4 : 2); s *= h/3;
    return {az:(th/R + 360) % 360, m:Math.abs(p2 - p1) < 1e-9 ? Math.abs(dl)*a*Math.cos(p1)/Math.sqrt(1 - e2*Math.sin(p1)**2) : Math.abs(s/Math.cos(th))};
  }
  /** Someone walks with the phone's top pointing ahead. Every second the satellites give the direction of the walk, from the Doppler shift of their signals, and the phone gives where it thinks it points; the difference is the phone's error. */
  function walk(){
    const l = [];
    return {
      /** v: meters a second. b: direction of the walk. sb: how sure the receiver is of it, in degrees (one sigma). h: where the phone says it points. */
      add(q){ if (!(q.v >= 0.7) || !isFinite(q.b) || !isFinite(q.h)) return false; l.push({...q, sb:Math.max(2, isFinite(q.sb) ? q.sb : 12/q.v)}); if (l.length > 40) l.shift(); return true; },
      /** d: how far to turn the phone's reading. err: how sure, in degrees. ok: enough, straight and steady. bent: the walk was not straight, or the signals bounce. */
      read(){
        const n = l.length; if (!n) return {n, d:0, err:180, ok:false, bent:false};
        const mean = g => { let x = 0, y = 0; for (const q of l) { const w = 1/(q.sb*q.sb); x += w*Math.cos(g(q)*R); y += w*Math.sin(g(q)*R); } return Math.atan2(y, x)/R; }, sd = (g, m) => { let s = 0, w = 0; for (const q of l) { const k = 1/(q.sb*q.sb); s += k*wrap(g(q) - m)**2; w += k; } return Math.sqrt(s/w); };
        const D = q => wrap(q.b - q.h), d = mean(D), s = sd(D, d), turn = sd(q => q.b, mean(q => q.b)), sb = 1/Math.sqrt(l.reduce((t, q) => t + 1/(q.sb*q.sb), 0)/n);
        // one second's reading leans on the one before it, so about every third counts as new
        const err = Math.max(1, Math.max(s, sb)/Math.sqrt(Math.max(1, n/3))), bent = n >= 5 && (s > 20 || turn > 25); return {n, d, err, bent, ok:n >= 10 && err <= 4 && !bent};
      },
      clear(){ l.length = 0; }
    };
  }
  /** Measured Earth field (b microtesla, dip below horizon) vs expected field here. bent: magnitude or dip deviates past sensor tolerance, indicating nearby ferromagnetic material or magnets. */
  function field(b, dip, eb, ed){ if (![b, dip, eb, ed].every(isFinite) || !(eb > 0)) return null; return {b, eb, off:(b - eb)/eb, dip:dip - ed, bent:Math.abs(b - eb)/eb > 1/6 || Math.abs(dip - ed) > 8}; }
  /** Two answers together: what the phone now holds is off by about e1, and a new measurement says turn by d, sure to e2. Each counts by its sureness. When they cannot both be right, the new one is taken alone. */
  function blend(d, e2, e1){ if (!(e1 > 0) || Math.abs(d) > 3*Math.hypot(e1, e2)) return {d, err:e2, both:false}; const w = e1*e1/(e1*e1 + e2*e2); return {d:d*w, err:Math.sqrt(1/(1/(e1*e1) + 1/(e2*e2))), both:true}; }
  /** Is this list of nine a true turn in space? Its rows must be one long, square to each other, and not a mirror image. */
  function turn(m){ if (!Array.isArray(m) || m.length !== 9 || !m.every(Number.isFinite)) return false; const r = [m.slice(0, 3), m.slice(3, 6), m.slice(6)], dot = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2], [x, y, z] = r;
    return r.every(v => Math.abs(dot(v, v) - 1) < .06) && Math.abs(dot(x, y)) < .03 && Math.abs(dot(x, z)) < .03 && Math.abs(dot(y, z)) < .03 && x[0]*(y[1]*z[2] - y[2]*z[1]) - x[1]*(y[0]*z[2] - y[2]*z[0]) + x[2]*(y[0]*z[1] - y[1]*z[0]) > 0; }
  // The turn from attitude P to attitude Q as an axis (seen from the ground) and an angle in radians: Q = turn · P. Both are lists of three rows.
  function between(P, Q){
    // D = Q · P with rows and columns exchanged; its lopsided part holds the axis times the sine, its diagonal the cosine
    const D = (i, j) => Q[i][0]*P[j][0] + Q[i][1]*P[j][1] + Q[i][2]*P[j][2], x = D(2, 1) - D(1, 2), y = D(0, 2) - D(2, 0), z = D(1, 0) - D(0, 1), n = Math.hypot(x, y, z);
    return {a:Math.atan2(n, D(0, 0) + D(1, 1) + D(2, 2) - 1), v:n > 1e-9 ? [x/n, y/n, z/n] : [0, 0, 1]};
  }
  // Attitude M turned by the angle a about the axis v (Rodrigues' formula), column by column
  function spin(M, v, a){
    const c = Math.cos(a), s = Math.sin(a), out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let j = 0; j < 3; j++) { const p = [M[0][j], M[1][j], M[2][j]], d = (v[0]*p[0] + v[1]*p[1] + v[2]*p[2])*(1 - c), x = [v[1]*p[2] - v[2]*p[1], v[2]*p[0] - v[0]*p[2], v[0]*p[1] - v[1]*p[0]]; for (let i = 0; i < 3; i++) out[i][j] = p[i]*c + x[i]*s + v[i]*d; }
    return out;
  }
  // The reading some 50 ms before the last, from which the present turning speed is taken; two readings next to each other would mostly show their noise
  const back = l => { const z = l[l.length - 1]; for (let i = l.length - 2; i >= 0; i--) if (z.t - l[i].t >= 45) return z.t - l[i].t < 150 ? l[i] : null; return null; };
  /** How fast the phone turns now, degrees a second. l: readings {t: milliseconds, m: attitude}, oldest first. */
  function speed(l){ const p = l.length > 1 && back(l); if (!p) return 0; const z = l[l.length - 1]; return between(p.m, z.m).a/R/(z.t - p.t)*1000; }
  /** The attitude at the moment t: between two readings by turning evenly from one to the other, and after the last (by 80 ms at most) by going on at the present speed. Null before the first. */
  function at(l, t){
    if (!l.length || t < l[0].t) return null; const z = l[l.length - 1];
    if (t >= z.t) { const p = l.length > 1 && back(l); if (!p) return z.m; const q = between(p.m, z.m); return spin(z.m, q.v, q.a*Math.min(80, t - z.t)/(z.t - p.t)); }
    let i = l.length - 2; while (l[i].t > t) i--; const q = between(l[i].m, l[i + 1].m); return spin(l[i].m, q.v, q.a*(t - l[i].t)/(l[i + 1].t - l[i].t));
  }
  /** W3C DeviceOrientation intrinsic Z-X'-Y'' Euler angles (degrees) as a 3x3 ENU rotation matrix. */
  function fromEuler(aDeg, bDeg, gDeg){
    if (![aDeg, bDeg, gDeg].every(Number.isFinite)) return null;
    const a = aDeg*R, b = bDeg*R, g = gDeg*R, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    return [[ca*cg - sa*sb*sg, -sa*cb, ca*sg + sa*sb*cg], [sa*cg + ca*sb*sg, ca*cb, sa*sg - ca*sb*cg], [-cb*sg, sb, cb*cg]];
  }
  /** Azimuth (0..360 deg clockwise from north) of screen-top / back-camera from a device-to-ENU rotation matrix (3x3 or flat 9) and screen rotation (deg). */
  function heading(m, screenDeg = 0){
    const row = Array.isArray(m?.[0]) ? i => m[i] : m && m.length >= 9 ? i => [m[i*3], m[i*3 + 1], m[i*3 + 2]] : null;
    if (!row) return null; const r0 = row(0), r1 = row(1), r2 = row(2), a = (screenDeg || 0)*R, sa = Math.sin(a), ca = Math.cos(a);
    const ux = r0[0]*sa + r0[1]*ca, uy = r1[0]*sa + r1[1]*ca, uz = r2[0]*sa + r2[1]*ca;
    // Blend in back camera (-z) only when screen top tilts upward; pitching top downward keeps u uncancelled.
    const wb = Math.max(0, uz), x = ux - wb*r0[2], y = uy - wb*r1[2];
    return Math.hypot(x, y) < 0.12 ? null : (Math.atan2(x, y)/R + 360) % 360;
  }
  /** The heading a compass shows: where the top edge of the phone points along the ground. `heading` leans toward the back camera as soon as the top is raised, which suits a picture of the sky; on a phone held at 40 degrees and tipped 9 to the side that alone read 6 degrees off. Here the camera takes over only when the phone stands up, from 55 to 75 degrees, where the top edge points at the sky and no longer along the ground. */
  function compass(m, screenDeg = 0){
    const r = Array.isArray(m?.[0]) ? m : m && m.length >= 9 ? [[m[0], m[1], m[2]], [m[3], m[4], m[5]], [m[6], m[7], m[8]]] : null; if (!r) return null;
    const a = (screenDeg || 0)*R, sa = Math.sin(a), ca = Math.cos(a), u = r.map(q => q[0]*sa + q[1]*ca), up = Math.asin(Math.max(-1, Math.min(1, u[2])))/R;
    const k = Math.max(0, Math.min(1, (up - 55)/20)), w = k*k*(3 - 2*k), lu = Math.hypot(u[0], u[1]), lz = Math.hypot(r[0][2], r[1][2]);
    const x = (lu ? u[0]/lu*(1 - w) : 0) - (lz ? r[0][2]/lz*w : 0), y = (lu ? u[1]/lu*(1 - w) : 0) - (lz ? r[1][2]/lz*w : 0);
    return Math.hypot(x, y) < .1 ? null : (Math.atan2(x, y)/R + 360) % 360;
  }
  /**
   * The compass kept by the gyroscope while iron bends it. A phone tells its turning in two ways: with the magnet, which knows north but is bent by iron, and by the gyroscope alone, which is smooth and knows no north.
   * While the field is the earth's own, the angle between the two is kept. When the field is bent, that angle is frozen and the gyroscope leads on.
   * How fast the gyroscope strays is not assumed but measured, as that angle moves while all is well; until a minute of that was seen nothing is said about the error.
   * add({t: ms, h: the compass, g: the gyroscope's own heading, bent, err: of the compass in degrees or null}): null while the compass leads, else {h, s: seconds since the field was bent, err: degrees or null}
   */
  function keeper(){
    let d = null, err = null, since = null, l = [], drift = null, calm = null, set = false;
    return {
      add(q){
        if (!Number.isFinite(q.h) || !Number.isFinite(q.g)) return null; const now = wrap(q.h - q.g);
        if (l.length && q.t - l[l.length - 1].t > 5000) { l = []; d = null; since = null; calm = null; set = false; } // the sensors slept, and the gyroscope began anew
        if (!q.bent && !set) {
          calm ??= q.t; if (since !== null && q.t - calm < 2000) return {h:((q.g + d) % 360 + 360) % 360, s:(q.t - since)/1000, err:err == null || drift == null ? null : err + drift*(q.t - since)/1000}; // two quiet seconds before the magnet is believed again
          since = null; d = d === null ? now : wrap(d + .05*wrap(now - d)); err = Number.isFinite(q.err) ? q.err : null; if (!l.length || q.t - l[l.length - 1].t >= 1000) { l.push({t:q.t, d}); while (l.length > 180) l.shift(); }
          const a = l[0], z = l[l.length - 1]; if (z.t - a.t > 60000) { const m = l[l.length >> 1]; drift = Math.max(Math.abs(wrap(z.d - a.d)), Math.abs(wrap(m.d - a.d)), Math.abs(wrap(z.d - m.d)))/((z.t - a.t)/2000); } return null;
        }
        if (set && l.length) l[l.length - 1].t = q.t; calm = null; if (d === null) return null; // iron from the beginning: there is nothing to go on
        since ??= q.t; if (l.length) l[l.length - 1].t = Math.max(l[l.length - 1].t, q.t - 1); return {h:((q.g + d) % 360 + 360) % 360, s:(q.t - since)/1000, err:err == null || drift == null ? null : err + drift*(q.t - since)/1000};
      },
      /** North was found in another way, by the sun or by hills: h is the true direction at this moment, g the gyroscope's, e how sure in degrees. From now on the gyroscope leads, until free() */
      set(t, h, g, e){ d = wrap(h - g); err = e; since = t; set = true; if (!l.length) l.push({t, d}); else l[l.length - 1].t = t; },
      free(){ set = false; since = null; },
      isSet: () => set,
      clear(){ d = err = since = drift = calm = null; set = false; l = []; }
    };
  }
  /**
   * The direction of a vehicle that has stopped. While it moves, the satellites say which way it goes; standing, they say nothing, and the compass is bent by the steel round it.
   * So the angle between the way it went and the gyroscope's own direction is kept, and the gyroscope, which iron does not touch, tells the turns from there on.
   * It ends when the phone is taken in the hand (tipped by more than 12 degrees), after six steps on foot, when the gyroscope fell silent, or after five minutes, in which it may have strayed.
   * Without a gyroscope the direction stays as it was, for as long.
   */
  function rider(){
    let d = null, b = null, t = 0, up = null, last = null, steps = 0;
    const tipped = (p, q) => Math.acos(Math.max(-1, Math.min(1, p[0]*q[0] + p[1]*q[1] + p[2]*q[2])))/R > 12, end = () => { d = b = up = last = null; steps = 0; };
    return {
      /** Once a second while it moves. brg: the way it goes; g: {h: the gyroscope's direction, up: where up is, as the phone lies} or null */
      move(brg, g, now){
        if (!isFinite(brg)) return; if (now - t > 5000 || up && g && tipped(up, g.up)) end();
        // in a bend the satellites come late, so there the angle found before is kept
        if (g) { const a = wrap(brg - g.h); if (d === null) d = a; else if (last !== null && Math.abs(wrap(g.h - last)) < 3) d = wrap(d + .3*wrap(a - d)); up = g.up; last = g.h; } else { d = null; up = null; last = null; }
        b = brg; t = now; steps = 0;
      },
      /** The direction now, or null when it cannot be told in this way */
      at(g, now){ if (b === null) return null; if (now - t > 300000 || d !== null && (!g || tipped(up, g.up))) { end(); return null; } return d === null ? b : ((g.h + d) % 360 + 360) % 360; },
      step(){ if (++steps >= 6) end(); },
      clear: end
    };
  }
  return {rider, keeper, at, speed, between, spin, turn, fromEuler, heading, compass, geodesic, rhumb, walk, field, blend, wrap};
});
