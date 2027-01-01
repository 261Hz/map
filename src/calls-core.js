/*
 * Fire and police calls that a few cities publish as they come in. It is where someone was sent, and not where the vehicles are now.
 * Medical calls are left out: they name someone's home, and no one on the road needs them.
 * Seattle: data.seattle.gov kzjm-xkqj. Austin: data.austintexas.gov wpu4-x69d and dx9v-zd7x. San Francisco: data.sf.gov gnap-fj3t, which the city clears of sensitive calls.
 * Tested in tests/calls.test.js on answers of December 31, 2026.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMCalls on the page
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.PMCalls = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Two hours: what is older is most likely over
  const OLD = 7200000, MED = /\b(aid|medic|medical|ems|nurse|overdose|amr|ambulance|sick|injur|person down|mutual aid, medical)/i;
  // The hour of a place without a zone beside it, as a moment. zone: 'America/Los_Angeles'
  function moment(s, zone) { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)/.exec(s || ''); if (!m) return NaN; if (/Z$/.test(s)) return Date.parse(s); const u = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]), off = at => { const q = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at).map(p => [p.type, +p.value])); return Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute, q.second) - at; }; return u - off(u - off(u)); }
  // One city: the box it lies in [south, west, north, east], its questions, and how its rows are read
  const LA = 'America/Los_Angeles', CITIES = [
    { name: 'Seattle Fire Department', box: [47.48, -122.46, 47.74, -122.22], ask: ['https://data.seattle.gov/resource/kzjm-xkqj.json?$limit=150&$order=datetime%20DESC'], read: q => ({ k: 'fire', what: q.type, where: q.address, lat: +q.latitude, lon: +q.longitude, t: moment(q.datetime, LA) }) },
    { name: 'Austin and Travis County', box: [30.0, -98.1, 30.65, -97.35], ask: ['wpu4-x69d', 'dx9v-zd7x'].map(id => `https://data.austintexas.gov/resource/${id}.json?$limit=150&$order=published_date%20DESC&$where=traffic_report_status='ACTIVE'`), read: q => ({ k: /fire/i.test(q.agency || '') ? 'fire' : 'road', what: q.issue_reported, where: q.address, lat: +q.latitude, lon: +q.longitude, t: moment(q.published_date, 'UTC') }) },
    { name: 'San Francisco', box: [37.70, -122.52, 37.84, -122.35], ask: ['https://data.sf.gov/resource/gnap-fj3t.json?$limit=200&$order=received_datetime%20DESC&$where=sensitive_call=false'], read: q => ({ k: /fire/i.test(q.agency || '') ? 'fire' : 'police', what: q.call_type_final_desc || q.call_type_original_desc, where: q.intersection_name, lat: +q.intersection_point?.coordinates?.[1], lon: +q.intersection_point?.coordinates?.[0], t: moment(q.received_datetime, LA) }) }
  ];
  // The city that a place lies in, or null
  const city = p => CITIES.find(c => p.lat >= c.box[0] && p.lat <= c.box[2] && p.lon >= c.box[1] && p.lon <= c.box[3]) || null;
  /** The calls of a city that are not old, the newest first. rows: what its answers hold, one after the other. */
  const read = (c, rows, now) => rows.map(c.read).filter(q => Number.isFinite(q.lat) && Number.isFinite(q.lon) && q.what && !MED.test(q.what) && now - q.t < OLD && now - q.t > -600000).sort((a, b) => b.t - a.t);
  return { city, read, moment, CITIES };
});
