'use strict';
const assert = require('node:assert/strict'), T = require('../src/topo-core.js');
assert.equal(T.LAYERS.topo.license.includes('Public domain'), true);
const p = T.plan({ west: -73.96, south: 40.66, east: -73.93, north: 40.69 }, 12, 13, 'topo');
assert.ok(p.count > 0 && p.count < 200, 'count ' + p.count);
assert.match(T.urlOf('topo', 12, 1207, 1539), /USGSTopo\/MapServer\/tile\/12\/1539\/1207/);
const [lat, lon] = T.latLon(...T.tileXY(40.68, -73.94, 14), 14);
assert.ok(Math.abs(lat - 40.68) < 0.05 && Math.abs(lon + 73.94) < 0.05);
const s = T.scaleBar(40.68, 14, 100);
assert.ok(s.m >= 50 && s.px > 20);
assert.equal(T.formatBytes(28000), '27 KB');

// New tactical / backcountry layers and overlays
assert.ok(T.LAYERS.relief && T.LAYERS.worldTopo && T.LAYERS.worldSat && T.LAYERS.opentopo);
assert.match(T.urlOf('relief', 12, 1207, 1539), /USGSShadedReliefOnly\/MapServer\/tile\/12\/1539\/1207/);
assert.match(T.urlOf('worldTopo', 10, 500, 380), /World_Topo_Map\/MapServer\/tile\/10\/380\/500/);
assert.match(T.overlayUrl('hydro', 12, 1207, 1539), /USGSHydroCached\/MapServer\/tile\/12\/1539\/1207/);
assert.match(T.overlayUrl('roads', 12, 1207, 1539), /World_Transportation\/MapServer\/tile\/12\/1539\/1207/);
assert.equal(T.overlayUrl('unknown', 10, 1, 1), null);
console.log('all topo-core checks passed');
