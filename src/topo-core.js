/* Offline topographic tiles: USGS The National Map, public domain.
 * Tile URL form: https://basemap.nationalmap.gov/arcgis/rest/services/{layer}/MapServer/tile/{z}/{y}/{x}
 * USGS FAQ: map services and data from The National Map are free and in the public domain.
 * Web Mercator tile math is the OSM/EPSG:3857 scheme used by that cache (256 px tiles).
 * Tested in tests/topo-core.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PMTopo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // The maps that can lie at the bottom, each with its source, its closest zoom, and about how many bytes a tile takes
  const LAYERS = {
    // the sharpest that is published for a place (src/aerial-core.js), over Esri's world picture
    sharp: {
      id: 'sharp',
      name: 'Sharpest Aerial',
      he: 'התצלום החד ביותר',
      scope: 'world',
      kind: 'imagery',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 21,
      license: 'Esri World Imagery (Maxar, Earthstar Geographics, USDA, USGS).',
      bytesGuess: 24000
    },
    topo: {
      id: 'topo',
      name: 'USGS Topo',
      he: 'טופו USGS (ארה״ב)',
      scope: 'us',
      kind: 'topo',
      url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 16,
      license: 'Public domain. USGS The National Map. Credit: Map services and data available from U.S. Geological Survey, National Geospatial Program.',
      bytesGuess: 28000 // typical PNG of a USGS topo tile; the download page measures a few tiles before quoting a size
    },
    imagery: {
      id: 'imagery',
      name: 'USGS Aerial',
      he: 'תצלום אוויר USGS (ארה״ב)',
      scope: 'us',
      kind: 'imagery',
      url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 16,
      license: 'Public domain. USDA, USGS The National Map orthoimagery.',
      bytesGuess: 22000
    },
    relief: {
      id: 'relief',
      name: '3DEP Shaded Relief',
      he: 'תבליט הצללה 3DEP (ארה״ב)',
      scope: 'us',
      kind: 'relief',
      url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 16,
      license: 'Public domain. USGS 3D Elevation Program (3DEP) shaded relief.',
      bytesGuess: 16000
    },
    worldTopo: {
      id: 'worldTopo',
      name: 'World Topo / Hike',
      he: 'טופוגרפית עולמית',
      scope: 'world',
      kind: 'topo',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 19,
      license: 'Esri World Topographic Map (USGS, NOAA, OpenStreetMap contributors).',
      bytesGuess: 26000
    },
    worldSat: {
      id: 'worldSat',
      name: 'World Aerial',
      he: 'לוויין ותצלום אוויר עולמי',
      scope: 'world',
      kind: 'imagery',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false', // where there is no picture so sharp the answer is 404, and the map shows the next one down
      maxZoom: 21,
      license: 'Esri World Imagery (Maxar, Earthstar Geographics, USDA, USGS).',
      bytesGuess: 24000
    },
    worldRelief: {
      id: 'worldRelief',
      name: 'World Relief',
      he: 'תבליט עולמי',
      scope: 'abroad', // in the United States the relief of USGS is finer
      kind: 'relief',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 16,
      license: 'Esri World Hillshade (USGS, NASA, NGA and national surveys).',
      bytesGuess: 14000
    },
    opentopo: {
      id: 'opentopo',
      name: 'OpenTopoMap Contours',
      he: 'מפת שבילים וגובה OpenTopo',
      scope: 'world',
      kind: 'topo',
      url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
      maxZoom: 15,
      license: 'OpenTopoMap (CC-BY-SA, OpenStreetMap + SRTM contours).',
      bytesGuess: 30000
    }
  };

  // What can be laid over a map: rivers, roads, names and the like
  const OVERLAYS = {
    hydro: {
      id: 'hydro',
      name: 'USGS Streams & Water',
      he: 'נחלים ומקורות מים USGS',
      scope: 'us',
      url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSHydroCached/MapServer/tile/{z}/{y}/{x}',
      maxZoom: 16
    },
    roads: {
      id: 'roads',
      name: 'Roads & Trails',
      he: 'דרכים ושבילים',
      scope: 'world',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 19
    },
    // The marked trails, each kind a layer of its own (Waymarked Trails, CC BY-SA, after OpenStreetMap)
    ...Object.fromEntries([['hiking', 'Marked Walking Trails', 'שבילי הליכה מסומנים'], ['cycling', 'Marked Cycle Routes', 'מסלולי אופניים מסומנים'], ['mtb', 'Marked Mountain Bike Trails', 'שבילי אופני הרים מסומנים']].map(([id, name, he]) => [id, { id, name, he, scope: 'world', url: `https://tile.waymarkedtrails.org/${id}/{z}/{x}/{y}.png`, maxZoom: 18 }])),
    horse: { id: 'horse', name: 'Marked Riding Trails', he: 'שבילי רכיבה על סוסים', scope: 'world', url: 'https://tile.waymarkedtrails.org/riding/{z}/{x}/{y}.png', maxZoom: 17 },
    snow: { id: 'snow', name: 'Ski Slopes and Tracks', he: 'מסלולי סקי', scope: 'world', url: 'https://tile.waymarkedtrails.org/slopes/{z}/{x}/{y}.png', maxZoom: 17 },
    sea: { id: 'sea', name: 'Sea Marks', he: 'סימוני ים', scope: 'world', url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', maxZoom: 18 },
    wild: { id: 'wild', name: 'Protected Areas', he: 'שטחים מוגנים', scope: 'world', url: 'https://data-gis.unep-wcmc.org/server/rest/services/ProtectedSites/The_World_Database_of_Protected_Areas/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image', maxZoom: 17 }, // UNEP-WCMC and IUCN, Protected Planet
    // Where rivers flood: the world by a model of the European Commission (once in fifty years, squares of 1 km), and what the Geological Survey has worked out river by river in the United States, its highest stage
    flood: { id: 'flood', name: 'Where rivers flood', he: 'היכן נהרות עולים על גדותיהם', scope: 'world', url: 'https://unosatgis.cern.ch/rapidmapping/rest/services/AncillaryData/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:11&f=image', maxZoom: 14 },
    floodus: { id: 'floodus', name: 'Floods, by the USGS', he: 'שיטפונות, לפי ה־USGS', scope: 'us', url: 'https://gis1.wim.usgs.gov/server/rest/services/FIMMapper/floodExtents/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image', maxZoom: 18 },
    // The agencies' own trails, drawn by their servers for each tile. They show nothing when the map is far out
    forest: { id: 'forest', name: 'Forest Service Trails', he: 'שבילי שירות היערות', scope: 'us', url: 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image', maxZoom: 18 },
    parks: { id: 'parks', name: 'National Park Trails', he: 'שבילי הפארקים הלאומיים', scope: 'us', url: 'https://mapservices.nps.gov/arcgis/rest/services/NationalDatasets/NPS_Public_Trails/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image', maxZoom: 18 },
    labels: {
      id: 'labels',
      name: 'Place Labels & Borders',
      he: 'שמות מקומות וגבולות',
      scope: 'world',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}?blankTile=false',
      maxZoom: 19
    }
  };

  // The tile over a point, with the place inside it as a fraction
  const tileXY = (lat, lon, z) => {
    const n = 2 ** z, s = lat * Math.PI / 180;
    return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(s)) / Math.PI) / 2 * n];
  };
  // The corner of a tile, as latitude and longitude
  const latLon = (x, y, z) => {
    const n = 2 ** z;
    return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180];
  };

  // All the tiles of a box at one zoom, also over the line where the longitudes begin anew
  function tilesIn(bbox, z) {
    const z0 = Math.max(0, Math.min(16, z | 0));
    const a = tileXY(bbox.north, bbox.west, z0), b = tileXY(bbox.south, bbox.east, z0);
    const x0 = Math.floor(Math.min(a[0], b[0])), x1 = Math.floor(Math.max(a[0], b[0]));
    const y0 = Math.floor(Math.min(a[1], b[1])), y1 = Math.floor(Math.max(a[1], b[1]));
    const n = 2 ** z0, out = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      if (y < 0 || y >= n) continue;
      out.push({ z: z0, x: ((x % n) + n) % n, y });
    }
    return out;
  }

  // The tiles to save for a box over several zooms, and a guess of how much room they need
  function plan(bbox, zMin, zMax, layerId) {
    const layer = LAYERS[layerId] || LAYERS.topo;
    const z0 = Math.max(0, zMin | 0), z1 = Math.min(layer.maxZoom, zMax | 0);
    const tiles = [];
    for (let z = z0; z <= z1; z++) tiles.push(...tilesIn(bbox, z));
    return { layer, tiles, count: tiles.length, bytesGuess: tiles.length * layer.bytesGuess };
  }

  // Closer than the stored tiles of USGS Aerial go: the same survey's photographs, cut out for the tile. The Bureau's sharpest are 15 to 60 cm a dot, so 19 is as far as asking helps.
  const LIDAR = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage';
  const NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage';
  // How close a map can be looked at
  const deepZoom = layerId => layerId === 'imagery' ? 19 : layerId === 'relief' ? 18 : LAYERS[layerId]?.maxZoom || 16;
  // The address of a tile that is drawn now; closer than the aerial tiles go, the photographs themselves are asked for
  function drawUrl(layerId, z, x, y) {
    if (!['imagery', 'relief'].includes(layerId) || z <= LAYERS[layerId].maxZoom) return urlOf(layerId, z, x, y);
    const W = 40075016.685578488, s = W / 2 ** z, x0 = x * s - W / 2, y1 = W / 2 - y * s, f = v => v.toFixed(3);
    // Bare ground, one meter by laser, lit from several sides so that no slope is hidden
    if (layerId === 'relief') return `${LIDAR}?bbox=${f(x0)},${f(y1 - s)},${f(x0 + s)},${f(y1)}&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&renderingRule=${encodeURIComponent('{"rasterFunction":"Hillshade Multidirectional"}')}&f=image`;
    return `${NAIP}?bbox=${f(x0)},${f(y1 - s)},${f(x0 + s)},${f(y1)}&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&f=image`;
  }

  // Puts a tile into an address: by its number, by rows counted from the south, or as a box in the map's own meters. {day} is yesterday, for pictures that are taken each day
  function fill(url, z, x, y) {
    const W = 40075016.685578488, n = 2 ** z, w = W / n, put = { z, x, y, '-y': n - 1 - y, width: 256, height: 256, proj: 'EPSG:3857', wkid: 3857, day: new Date(Date.now() - 864e5).toISOString().slice(0, 10), bbox: [x * w - W / 2, W / 2 - (y + 1) * w, (x + 1) * w - W / 2, W / 2 - y * w].map(v => v.toFixed(3)).join(',') };
    return url.replace(/\{(-?\w+)\}/g, (m, k) => put[k] ?? m);
  }
  // The base maps of the short list, as they fit the place: in the United States or outside it
  const bases = us => Object.values(LAYERS).filter(L => !L.more && (us ? L.scope !== 'abroad' : L.scope !== 'us'));
  // The address of a stored tile
  function urlOf(layerId, z, x, y) {
    const layer = LAYERS[layerId] || LAYERS.topo;
    return z < (layer.minZoom || 0) ? null : fill(layer.url, z, x, y);
  }

  // A size in words: B, KB or MB
  function formatBytes(n) {
    if (!(n >= 0)) return '';
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  }

  // Scale bar length in metres that fits about 80–120 px at this zoom and latitude.
  function scaleBar(lat, z, px) {
    const mPerPx = 156543.03392804097 * Math.cos(lat * Math.PI / 180) / 2 ** z; // EPSG:3857 metres per pixel at the equator, 256 px tiles
    const target = mPerPx * (px || 100);
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
    let m = steps[0];
    for (const s of steps) if (s <= target) m = s;
    return { m, px: m / mPerPx, mPerPx };
  }

  // The address of a tile of one of the overlays
  function overlayUrl(overlayId, z, x, y) {
    const ov = OVERLAYS[overlayId];
    return ov ? fill(ov.url, z, x, y) : null;
  }

  return { LAYERS, OVERLAYS, tileXY, latLon, tilesIn, plan, bases, urlOf, drawUrl, deepZoom, overlayUrl, formatBytes, scaleBar };
});
