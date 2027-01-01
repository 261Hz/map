/*
 * All the maps of a place: official maps, trail maps, old maps, bare ground, sea and air charts (src/atlas-data.js), and maps that someone adds by address.
 * Which of them reach a place is told by their outlines. Each becomes a base map like those of src/topo-core.js. Tested in tests/atlas.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMAtlas on the page
  if (typeof module === 'object' && module.exports) module.exports = make(require('./atlas-data.js'), require('./topo-core.js'), require('./aerial-core.js'));
  else root.PMAtlas = make(root.PM_ATLAS, root.PMTopo, root.PMAerial);
})(typeof self !== 'undefined' ? self : this, function (ALL, T, A) {
  'use strict';
  const KINDS = ['trail', 'map', 'space', 'old', 'ground', 'way'];
  // How large an outline is, in degrees: of two maps the more local one comes first
  const size = q => (q.size ??= q.at.reduce((m, r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return m + Math.abs(a) / 2; }, 0));
  // The maps that reach a place, by kind and the more local first
  const at = (lat, lon) => ALL.filter(q => q.at.some(r => A.inside(r, lat, lon))).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || size(a) - size(b));
  // Does this map reach the place?
  const holds = (id, lat, lon) => { const q = ALL.find(x => x.id === id); return !q || q.at.some(r => A.inside(r, lat, lon)); };
  // A year stands beside the name only where the name has none
  const name = q => (q.year && !/\d{4}/.test(q.name) ? `${q.name} (${q.year})` : q.name);
  // A map as a base map. `more` keeps it out of the short list of base maps
  const layer = q => ({ id: q.id, name: name(q), he: name(q), scope: 'atlas', more: true, kind: q.kind, url: q.url, minZoom: q.min || 0, maxZoom: q.z, license: q.by || '', bytesGuess: 25000 });
  for (const q of ALL) T.LAYERS[q.id] = layer(q);

  /** An address that someone typed, as other programs write it, made into ours. Gives {url} or {why: http | form}. */
  function address(text) {
    let u = String(text).trim().replace(/^(tms|wms|xyz)(\[[^\]]*\])?:/i, '').replace(/\$\{/g, '{').replace(/\{switch:([^,}]+)[^}]*\}/, '$1').replace(/\{s\}/g, 'a').replace(/\{zoom\}/g, '{z}').replace(/\{bbox-epsg-3857\}/gi, '{bbox}').replace(/\{(r|ratio)\}|@2x(?=\.)/g, '');
    if (/^http:/i.test(u)) return { why: 'http' }; if (!/^https:\/\/[^/\s]+\/\S+$/i.test(u)) return { why: 'form' };
    if (/REQUEST=GetMap/i.test(u) && !u.includes('{bbox}')) { u = u.replace(/&?(bbox|width|height|srs|crs)=[^&]*/gi, ''); u += `&${/VERSION=1\.3/i.test(u) ? 'CRS' : 'SRS'}=EPSG:3857&BBOX={bbox}&WIDTH=256&HEIGHT=256`; }
    return u.includes('{bbox}') || u.includes('{z}') && u.includes('{x}') && /\{-?y\}/.test(u) ? { url: u } : { why: 'form' };
  }
  // Puts someone's own maps among the base maps: [{id, name, url, z}]
  const mine = l => { for (const k of Object.keys(T.LAYERS)) if (k.startsWith('my-')) delete T.LAYERS[k]; for (const q of l) T.LAYERS[q.id] = { ...layer({ ...q, kind: 'mine', by: q.url.split('/')[2] }) }; };
  return { ALL, KINDS, at, holds, name, address, mine };
});
