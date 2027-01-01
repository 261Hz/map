/*
 * Roads that Microsoft traced from aerial photographs by machine, for places where OpenStreetMap is thin. No one has looked whether they are there or can be driven.
 * One file for each country, GeoParquet, at https://source.coop/nlebovits/microsoft-ml-road-detections; only the part over the map is fetched. esbuild joins this file with hyparquet (MIT) and fzstd (MIT) into one script: scripts/build.mjs.
 * Tested in tests/airroads.test.js.
 */
import { parquetMetadataAsync, parquetReadObjects } from 'hyparquet';
import { decompress } from 'fzstd';

// Where the file of a country lies. iso: three letters (MAR)
export const urlOf = iso => `https://data.source.coop/nlebovits/microsoft-ml-road-detections/road-detections/by_country/country=${iso}/${iso}.parquet`;
// Reads the packed columns; the file is packed with Zstandard
const compressors = { ZSTD: (input, size) => decompress(input, new Uint8Array(size)) };

/** The end of the file, where it says what lies where. file: {byteLength, slice(a, b)}. */
export const head = file => parquetMetadataAsync(file, { initialFetchSize: 1 << 19 });

/** The pieces of the file that touch a box [south, west, north, east]: [{from, to, bytes}]. bytes is what must be fetched for it. */
export function pieces(meta, b) {
  const out = []; let row = 0;
  for (const g of meta.row_groups) {
    const n = Number(g.num_rows), st = k => g.columns.find(c => c.meta_data.path_in_schema.join('.') === `bbox.${k}`)?.meta_data.statistics, lo = k => Number(st(k)?.min_value ?? st(k)?.min ?? -Infinity), hi = k => Number(st(k)?.max_value ?? st(k)?.max ?? Infinity);
    if (lo('xmin') <= b[3] && hi('xmax') >= b[1] && lo('ymin') <= b[2] && hi('ymax') >= b[0]) out.push({ from: row, to: row + n, bytes: g.columns.filter(c => /^(geometry|width_meters)$/.test(c.meta_data.path_in_schema.join('.'))).reduce((s, c) => s + Number(c.meta_data.total_compressed_size), 0) }); row += n;
  }
  return out;
}
/** The roads of some pieces inside a box: [{g: [{lat, lon}], w: meters wide}]. */
export async function roads(file, meta, list, b) {
  const out = [];
  for (const p of list) for (const q of await parquetReadObjects({ file, metadata: meta, columns: ['geometry', 'width_meters'], rowStart: p.from, rowEnd: p.to, compressors })) {
    const G = q.geometry; for (const c of G?.type === 'LineString' ? [G.coordinates] : G?.type === 'MultiLineString' ? G.coordinates : []) if (c.length > 1 && c.some(([x, y]) => x >= b[1] && x <= b[3] && y >= b[0] && y <= b[2])) out.push({ g: c.map(([x, y]) => ({ lat: y, lon: x })), w: q.width_meters ?? null });
  }
  return out;
}
/** Those that OpenStreetMap does not have: of which at least half lies more than 20 m from every road of `ways`. */
export function missing(list, ways) {
  const S = .002, grid = new Map(), cell = (a, o) => `${Math.floor(a / S)},${Math.floor(o / S)}`, put = (k, v) => { const l = grid.get(k); if (l) l.push(v); else grid.set(k, [v]); };
  for (const w of ways) if (w.t?.highway) for (let i = 1; i < w.g.length; i++) { const p = w.g[i - 1], q = w.g[i], n = Math.ceil(Math.max(Math.abs(p.lat - q.lat), Math.abs(p.lon - q.lon)) / S) + 1, seen = new Set(); for (let j = 0; j <= n; j++) { const k = cell(p.lat + (q.lat - p.lat) * j / n, p.lon + (q.lon - p.lon) * j / n); if (!seen.has(k)) { seen.add(k); put(k, [p, q]); } } }
  const off = (p, a, b) => { const kx = 111195 * Math.cos(p.lat * Math.PI / 180), ky = 111195, ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky, x = (b.lon - a.lon) * kx, y = (b.lat - a.lat) * ky, l = x * x + y * y, u = l ? Math.max(0, Math.min(1, -(ax * x + ay * y) / l)) : 0; return Math.hypot(ax + x * u, ay + y * u); };
  const near = p => { const a = Math.floor(p.lat / S), o = Math.floor(p.lon / S); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [q, r] of grid.get(`${a + i},${o + j}`) || []) if (off(p, q, r) < 20) return true; return false; };
  return list.filter(r => { let n = 0, far = 0; for (let i = 1; i < r.g.length; i++) for (const u of [.25, .75]) { const p = r.g[i - 1], q = r.g[i]; n++; if (!near({ lat: p.lat + (q.lat - p.lat) * u, lon: p.lon + (q.lon - p.lon) * u })) far++; } return far >= n / 2; });
}
