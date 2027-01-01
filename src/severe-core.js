/*
 * Warnings and strong storms of the United States: their names in Hebrew, their outlines, and NOAA's ProbSevere. Reading only; the page does the asking.
 */
// The wrapper: in Node (the tests) this file is a module; in the app it hangs its functions on the page as PMSevere.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMSevere = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // The American warnings in Hebrew. The words are ours; the Weather Service writes only English and Spanish.
  const HAZ_HE = {'Tornado Warning':'אזהרת טורנדו', 'Severe Thunderstorm Warning':'אזהרת סופת רעמים חזקה', 'Flash Flood Warning':'אזהרת שיטפון פתע', 'Flood Warning':'אזהרת הצפה', 'Flood Advisory':'הודעה על הצפות', 'Special Marine Warning':'אזהרה מיוחדת לים', 'Snow Squall Warning':'אזהרת סופת שלג פתאומית', 'Extreme Wind Warning':'אזהרת רוח קיצונית', 'Dust Storm Warning':'אזהרת סופת אבק'};
  // The outlines of a shape, whether it is one area or many
  const ringsOf = g => g?.type === 'Polygon' ? g.coordinates : g?.type === 'MultiPolygon' ? g.coordinates.flat() : [];
  // NOAA ProbSevere v3: every storm on the radars, with the chance that in the next hour it brings large hail, damaging wind or a tornado. A new file every two minutes for the whole country, so no place is told; asked for every three.
  const PS_B = 'https://mrms.ncep.noaa.gov/ProbSevere/PROBSEVERE/', psTime = n => { const m = /(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)/.exec(n); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) : 0; };
  // ProbSevere's file made into a list: where each storm is, how it moves in meters a second, and the chance of hail, wind and tornado
  const psRead = j => (j.features || []).map(f => { const M = f.models || {}, P = f.properties || {}, v = (a, b) => { const x = parseFloat(M[a]?.PROB ?? P[b]); return x >= 0 && x <= 100 ? x : null; }, r = ringsOf(f.geometry), n = r[0]?.length || 1, e = parseFloat(P.MOTION_EAST), u = parseFloat(P.MOTION_SOUTH);
    return {r, lat:r[0]?.reduce((a, q) => a + q[1], 0)/n, lon:r[0]?.reduce((a, q) => a + q[0], 0)/n, any:v('probsevere', 'ProbSevere'), hail:v('probhail', 'ProbHail'), wind:v('probwind', 'ProbWind'), tor:v('probtor', 'ProbTor'), e, n:-u}; }).filter(q => isFinite(q.lat) && q.any != null); // motion: meters a second to the east and to the south
  return {HAZ_HE, ringsOf, PS_B, psTime, psRead};
});
