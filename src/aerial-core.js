/*
 * The sharpest aerial photograph of a place, and the photographs of earlier years.
 * Countries and states publish their own pictures, often many times sharper than what is given for the whole world (src/aerial-data.js). Which of them reaches a place is looked up here.
 * Earlier years: Esri keeps every edition of its world picture since 2014 (Wayback), and New York State one set for each year of flight. Tested in tests/aerial.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMAerial on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./aerial-data.js'));
  else root.PMAerial = make(root.PM_AERIAL);
})(typeof self !== 'undefined' ? self : this, function (ALL) {
  'use strict';
  const W = 40075016.685578488; // the earth's girth in the map's own meters

  // Is the point inside this ring of [lon, lat, lon, lat, ...]? Counts how often a line going east crosses it.
  function inside(r, lat, lon) {
    let yes = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > lat) !== (r[j + 1] > lat) && lon < (r[j] - r[i]) * (lat - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) yes = !yes;
    return yes;
  }
  // How large a source's outline is, roughly: of two that reach a place, the smaller one is the more local
  const size = q => q.at.reduce((m, r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return m + Math.abs(a) / 2; }, 0);
  // The official source for a place, or null
  const at = (lat, lon) => ALL.filter(q => q.at.some(r => inside(r, lat, lon))).sort((a, b) => size(a) - size(b))[0] || null;

  // The address of one tile. Some services count rows from the south ({-y}), and some ask for a box in the map's meters instead of a tile's number.
  function url(q, z, x, y, year) {
    const n = 2 ** z, s = W / n, f = v => v.toFixed(3), box = [x * s - W / 2, W / 2 - (y + 1) * s, (x + 1) * s - W / 2, W / 2 - y * s].map(f).join(',');
    const put = { '{z}': z, '{x}': x, '{y}': y, '{-y}': n - 1 - y, '{bbox}': box, '{width}': 256, '{height}': 256, '{proj}': 'EPSG:3857', '{wkid}': 3857 };
    let u = q.url; if (year) u = u.replace('/Latest/', `/${year}/`);
    return u.replace(/\{-?\w+\}/g, k => put[k] ?? k);
  }

  /*
   * The editions of Esri's world picture, newest first: [{id, day}]. `config` is its own list. The day is that of the edition, not of the flight: a place may have had no new picture for years.
   */
  function editions(config) {
    return Object.entries(config || {}).map(([id, q]) => ({ id, day: /(\d{4}-\d\d-\d\d)/.exec(q?.itemTitle || '')?.[1] })).filter(q => q.day && /^\d+$/.test(q.id)).sort((a, b) => (a.day < b.day ? 1 : -1));
  }
  // A tile of one edition
  const editionUrl = (id, z, x, y) => `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${id}/${z}/${y}/${x}`;
  return { at, url, editions, editionUrl, inside, ALL, LIST: 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json' };
});
