/*
 * The radar as the radar saw it: its own blocks, not a smoothed picture. And from two sweeps, which way the rain goes and whether it comes to you.
 * United States: NOAA's Level III super-resolution reflectivity (product 153, N0B), half a degree by 250 m, from Unidata's public bucket. Format: NOAA document 2620001, the ICD for the RPG.
 * Elsewhere: RainViewer's squares, whose colors are turned back into dBZ by its published table.
 * Reading and arithmetic only; the page does the asking. Tested with real sweeps in tests/scope.test.js.
 */
(function (root, make) {
  // In Node, where the tests run, this file is a module; in the app it puts PMScope on the page
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.PMScope = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = Math.PI / 180, R = 6371.0088, KM = 111.195;
  // The radars of the network: name, latitude, longitude
  const SITES = 'KABR,45.4558,-98.4131 KABX,35.1497,-106.8233 KAKQ,36.9839,-77.0075 KAMA,35.2333,-101.7089 KAMX,25.6106,-80.4131 KAPX,44.9072,-84.7197 KARX,43.8228,-91.1911 KATX,48.1947,-122.4944 KBBX,39.4961,-121.6317 KBGM,42.1997,-75.9850 KBHX,40.4983,-124.2919 KBIS,46.7708,-100.7603 KBLX,45.8539,-108.6061 KBMX,33.1719,-86.7697 KBOX,41.9558,-71.1375 KBRO,25.9156,-97.4186 KBUF,42.9486,-78.7369 KBYX,24.5969,-81.7033 KCAE,33.9486,-81.1186 KCBW,46.0392,-67.8069 KCBX,43.4908,-116.2344 KCCX,40.9231,-78.0039 KCLE,41.4131,-81.8600 KCLX,32.6556,-81.0422 KCRI,35.2383,-97.4602 KCRP,27.7839,-97.5108 KCXX,44.5111,-73.1664 KCYS,41.1519,-104.8061 KDAX,38.5011,-121.6767 KDDC,37.7608,-99.9683 KDFX,29.2725,-100.2803 KDGX,32.2800,-89.9844 KDIX,39.9469,-74.4111 KDLH,46.8369,-92.2097 KDMX,41.7311,-93.7228 KDOX,38.8256,-75.4400 KDTX,42.6997,-83.4717 KDVN,41.6117,-90.5808 KDYX,32.5383,-99.2542 KEAX,38.8103,-94.2642 KEMX,31.8936,-110.6303 KENX,42.5864,-74.0644 KEOX,31.4603,-85.4594 KEPZ,31.8731,-106.6975 KESX,35.7011,-114.8914 KEVX,30.5642,-85.9214 KEWX,29.7036,-98.0281 KEYX,35.0978,-117.5600 KFCX,37.0242,-80.2742 KFDR,34.3622,-98.9761 KFDX,34.6353,-103.6294 KFFC,33.3633,-84.5658 KFSD,43.5878,-96.7289 KFSX,34.5744,-111.1983 KFTG,39.7867,-104.5453 KFWS,32.5728,-97.3028 KGGW,48.2064,-106.6242 KGJX,39.0622,-108.2131 KGLD,39.3669,-101.7000 KGRB,44.4983,-88.1111 KGRK,30.7217,-97.3828 KGRR,42.8939,-85.5447 KGSP,34.8831,-82.2203 KGWX,33.8967,-88.3289 KGYX,43.8914,-70.2569 KHDC,30.5190,-90.4070 KHDX,33.0764,-106.1222 KHGX,29.4719,-95.0789 KHNX,36.3142,-119.6311 KHPX,36.7367,-87.2850 KHTX,34.9306,-86.0836 KICT,37.6544,-97.4425 KICX,37.5908,-112.8622 KILN,39.4203,-83.8217 KILX,40.1506,-89.3367 KIND,39.7075,-86.2803 KINX,36.1750,-95.5644 KIWA,33.2892,-111.6692 KIWX,41.4086,-85.7000 KJAX,30.4844,-81.7019 KJGX,32.6750,-83.3511 KJKL,37.5908,-83.3131 KLBB,33.6542,-101.8136 KLCH,30.1250,-93.2158 KLGX,47.1158,-124.1069 KLIX,30.3367,-89.8253 KLNX,41.9578,-100.5758 KLOT,41.6044,-88.0847 KLRX,40.7397,-116.8028 KLSX,38.6989,-90.6828 KLTX,33.9892,-78.4292 KLVX,37.9753,-85.9439 KLWX,38.9763,-77.4875 KLZK,34.8364,-92.2619 KMAF,31.9433,-102.1889 KMAX,42.0811,-122.7161 KMBX,48.3925,-100.8644 KMHX,34.7758,-76.8764 KMKX,42.9678,-88.5506 KMLB,28.1131,-80.6544 KMOB,30.6794,-88.2397 KMPX,44.8489,-93.5653 KMQT,46.5311,-87.5483 KMRX,36.1683,-83.4019 KMSX,47.0411,-113.9861 KMTX,41.2628,-112.4469 KMUX,37.1553,-121.8975 KMVX,47.5281,-97.3250 KMXX,32.5367,-85.7897 KNKX,32.9189,-117.0419 KNQA,35.3447,-89.8733 KOAX,41.3203,-96.3664 KOHX,36.2472,-86.5625 KOKX,40.8656,-72.8644 KOTX,47.6806,-117.6258 KPAH,37.0683,-88.7719 KPBZ,40.5317,-80.2183 KPDT,45.6906,-118.8528 KPOE,31.1553,-92.9758 KPUX,38.4594,-104.1814 KRAX,35.6653,-78.4900 KRGX,39.7542,-119.4611 KRIW,43.0661,-108.4767 KRLX,38.3119,-81.7239 KRTX,45.7150,-122.9642 KSFX,43.1058,-112.6853 KSGF,37.2353,-93.4003 KSHV,32.4506,-93.8411 KSJT,31.3711,-100.4922 KSOX,33.8178,-117.6350 KSRX,35.2906,-94.3617 KTBW,27.7053,-82.4019 KTFX,47.4597,-111.3844 KTLH,30.3975,-84.3289 KTLX,35.3331,-97.2775 KTWX,38.9969,-96.2325 KTYX,43.7558,-75.6800 KUDX,44.1250,-102.8294 KUEX,40.3208,-98.4417 KVAX,30.8900,-83.0019 KVBX,34.8381,-120.3958 KVNX,36.7408,-98.1275 KVTX,34.4117,-119.1786 KVWX,38.2600,-87.7247 KYUX,32.4953,-114.6558 LPLA,38.7303,-27.3217 PABC,60.7928,-161.8742 PACG,56.8528,-135.5292 PAEC,64.5114,-165.2950 PAHG,60.7259,-151.3515 PAIH,59.4619,-146.3011 PAKC,58.6794,-156.6294 PAPD,65.0356,-147.4992 PGUA,13.4544,144.8083 PHKI,21.8942,-159.5522 PHKM,20.1256,-155.7778 PHMO,21.1328,-157.1800 PHWA,19.0950,-155.5689 RKJK,35.9242,126.6222 RKSG,36.9597,127.0183 RODN,26.3019,127.9097 TJUA,18.1175,-66.0786'.split(' ').map(s => { const [id, lat, lon] = s.split(','); return { id, lat: +lat, lon: +lon }; });
  /** From a to b in kilometers */
  const dist = (a, b) => { const s = Math.sin((b.lat - a.lat) * D / 2) ** 2 + Math.cos(a.lat * D) * Math.cos(b.lat * D) * Math.sin((b.lon - a.lon) * D / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
  /** The radars whose sweep reaches a place, the nearest first. Beyond 230 km the beam is more than 4 km above the ground. */
  const near = (p, max = 230) => SITES.map(s => ({ ...s, km: dist(p, s) })).filter(s => s.km <= max).sort((a, b) => a.km - b.km);

  // ---------- bzip2, in which the sweeps are packed ----------
  /** Unpacks one bzip2 stream: bytes in, bytes out. By the description of Julian Seward's format. */
  function bunzip(u8) {
    let pos = 0, buf = 0, have = 0; const out = []; let total = 0;
    // The next n bits
    const bits = n => { let v = 0; while (n) { if (!have) { if (pos >= u8.length) throw new Error('bz2 end'); buf = u8[pos++]; have = 8; } const k = Math.min(n, have); v = v * 2 ** k + ((buf >> (have - k)) & ((1 << k) - 1)); have -= k; n -= k; } return v; };
    if (bits(24) !== 0x425a68) throw new Error('bz2 head'); const size = (bits(8) - 48) * 100000; if (!(size >= 1e5 && size <= 9e5)) throw new Error('bz2 size');
    for (;;) {
      const a = bits(24), b = bits(24); bits(32); if (a === 0x177245 && b === 0x385090) break; if (a !== 0x314159 || b !== 0x265359) throw new Error('bz2 block');
      bits(1); const start = bits(24), map = [], big = bits(16); for (let i = 0; i < 16; i++) if (big >> (15 - i) & 1) { const q = bits(16); for (let j = 0; j < 16; j++) if (q >> (15 - j) & 1) map.push(i * 16 + j); }
      const groups = bits(3), count = bits(15), order = Array.from({ length: groups }, (_, i) => i), sel = new Uint8Array(count);
      for (let i = 0; i < count; i++) { let j = 0; while (bits(1)) j++; const v = order.splice(j, 1)[0]; order.unshift(v); sel[i] = v; }
      const n = map.length + 2, tables = []; for (let g = 0; g < groups; g++) { const len = []; let l = bits(5); for (let i = 0; i < n; i++) { while (bits(1)) l += bits(1) ? -1 : 1; len.push(l); } tables.push(table(len)); }
      const block = new Uint32Array(size), freq = new Int32Array(256), mtf = map.slice(); let len = 0, g = -1, left = 0, run = 0, step = 1, t = null;
      for (;;) {
        if (!left) { left = 50; t = tables[sel[++g]]; } left--; let l = t.min, code = bits(l); while (l <= 20 && (code > t.max[l] || t.max[l] < 0)) { code = code * 2 + bits(1); l++; } if (l > 20) throw new Error('bz2 code'); const s = t.sym[t.base[l] + code];
        if (s < 2) { run += step << s; step <<= 1; continue; } if (run) { const c = mtf[0]; freq[c] += run; while (run--) block[len++] = c; run = 0; step = 1; } if (s === n - 1) break;
        const c = mtf.splice(s - 1, 1)[0]; mtf.unshift(c); freq[c]++; block[len++] = c;
      }
      // The Burrows-Wheeler order is turned back, and then the runs of four
      const sum = new Int32Array(256); let acc = 0; for (let i = 0; i < 256; i++) { sum[i] = acc; acc += freq[i]; } for (let i = 0; i < len; i++) block[sum[block[i] & 255]++] |= i << 8;
      let p = block[start] >>> 8, same = 0, last = -1; const part = new Uint8Array(len * 52 > 3e7 ? 3e7 : Math.max(len * 52, 1024)); let m = 0;
      for (let i = 0; i < len; i++) { const q = block[p], c = q & 255; p = q >>> 8; if (same === 4) { for (let k = 0; k < c; k++) part[m++] = last; same = 0; last = -1; continue; } same = c === last ? same + 1 : 1; last = c; part[m++] = c; }
      out.push(part.slice(0, m)); total += m;
    }
    const all = new Uint8Array(total); let at = 0; for (const p of out) { all.set(p, at); at += p.length; } return all;
  }
  /** The codes of one Huffman table, from the lengths of its symbols */
  function table(len) { const max = new Int32Array(22).fill(-1), base = new Int32Array(22), sym = []; let code = 0, min = 32; for (let l = 1; l <= 20; l++) { const s = len.map((q, i) => q === l ? i : -1).filter(i => i >= 0); base[l] = sym.length - code; if (s.length) { min = Math.min(min, l); code += s.length; max[l] = code - 1; sym.push(...s); } code *= 2; } return { max, base, sym, min }; }

  // ---------- the sweep ----------
  /**
   * Reads a Level III file of digital reflectivity. Returns {id, lat, lon, t, el, gate: km, gates, first, rays: [{az, w, v: bytes}], db: [dBZ of each byte, or null]}.
   */
  function read(u8) {
    // Before the message there may be the headers of the line, in letters
    let o = 0; const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), i16 = p => v.getInt16(p), u16 = p => v.getUint16(p), i32 = p => v.getInt32(p);
    for (; o < 90; o++) { const code = i16(o); if ((code === 94 || code === 153) && i32(o + 8) > 0 && i16(o + 18) === -1 && i16(o + 30) === code) break; } if (o >= 90) throw new Error('not a sweep');
    const d = o + 18, th = d + 42, t = (u16(d + 22) - 1) * 864e5 + i32(d + 24) * 1e3, el = i16(d + 40) / 10, sym = i32(d + 90) * 2, packed = i16(d + 82); let body = u8.subarray(o + sym); if (packed) body = bunzip(body);
    const b = new DataView(body.buffer, body.byteOffset, body.byteLength); if (b.getInt16(0) !== -1 || b.getInt16(2) !== 1) throw new Error('no picture in it'); let p = 16; if (b.getInt16(p) !== 16) throw new Error('not in rays');
    const first = b.getUint16(p + 2), gates = b.getUint16(p + 4), many = b.getUint16(p + 12), rays = []; p += 14;
    for (let i = 0; i < many; i++) { const n = b.getUint16(p); rays.push({ az: b.getInt16(p + 2) / 10, w: b.getInt16(p + 4) / 10, v: body.subarray(p + 6, p + 6 + n) }); p += 6 + n; }
    const low = i16(th) / 10, step = u16(th + 2) / 10, db = Array.from({ length: 256 }, (_, i) => i < 2 ? null : low + (i - 2) * step);
    // which ray lies in which tenth of a degree
    const dir = new Int16Array(3600).fill(-1); rays.forEach((r, i) => { const a = Math.round(r.az * 10), z = Math.max(1, Math.round(r.w * 10)); for (let k = 0; k < z; k++) dir[((a + k) % 3600 + 3600) % 3600] = i; });
    return { lat: i32(d + 2) / 1000, lon: i32(d + 6) / 1000, t, el, first, gates, gate: i16(o) === 153 ? .25 : 1, rays, db, dir };
  }
  /** The reading at a place: dBZ, or null where nothing came back. Undefined beyond the radar's reach. */
  function at(s, lat, lon) {
    if (s.grid) return s.grid(lat, lon); const f = lat * D, f0 = s.lat * D, l = (lon - s.lon) * D, x = Math.cos(f) * Math.sin(l), y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l), h = Math.hypot(x, y); if (h > .08) return undefined;
    const i = Math.floor(R * Math.asin(h) / s.gate) - s.first; if (i < 0 || i >= s.gates) return undefined; const k = s.dir[Math.floor((Math.atan2(x, y) / D + 360) * 10) % 3600]; if (k < 0) return null; return s.db[s.rays[k].v[i]] ?? null;
  }

  // ---------- colors ----------
  // A color at each of these strengths, and between them a mixture. The steps at 20, 35, 50 and 60 are sharp, so that a core is seen at once
  const SCALE = [[5, 46, 58, 84], [20, 92, 148, 170], [20, 52, 170, 92], [35, 18, 96, 40], [35, 250, 232, 40], [45, 214, 148, 20], [45, 250, 120, 30], [50, 200, 70, 20], [50, 240, 40, 40], [60, 140, 20, 30], [60, 240, 130, 220], [70, 130, 40, 170], [75, 240, 240, 240]];
  /** The color of a strength as [r, g, b, alpha], or null for too weak to show */
  function color(z) { if (z == null || !(z >= 5)) return null; let i = SCALE.length - 1; while (i > 0 && z < SCALE[i][0]) i--; const a = SCALE[i], b = SCALE[i + 1]; if (!b || b[0] === a[0]) return [a[1], a[2], a[3], 255]; const k = Math.min(1, (z - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * k)).concat(z < 15 ? 150 : 235); }
  // The colors of all strengths worked out once, by half dBZ
  const INK = Array.from({ length: 220 }, (_, i) => color(i / 2 - 20)), ink = z => z == null || z === undefined ? null : INK[Math.max(0, Math.min(219, Math.round((z + 20) * 2)))];
  /** Paints one square of the map, n points wide, into data (RGBA). Each point takes the block it lies in, so that the blocks have their own edges at every size. True when anything was painted. */
  function paint(s, z, tx, ty, n, data) {
    const world = 2 ** z, sl = new Float64Array(n), cl = new Float64Array(n), f0 = s.lat * D, s0 = Math.sin(f0), c0 = Math.cos(f0), ray = s.gates * s.gate; let any = false;
    const lonOf = i => (tx + (i + .5) / n) / world * 360 - 180, latOf = j => Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + (j + .5) / n) / world))) / D;
    if (s.grid) { for (let j = 0, k = 0; j < n; j++) { const la = latOf(j); for (let i = 0; i < n; i++, k += 4) { const c = ink(s.grid(la, lonOf(i))); if (c) { any = true; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = c[3]; } } } return any; }
    for (let i = 0; i < n; i++) { const l = (lonOf(i) - s.lon) * D; sl[i] = Math.sin(l); cl[i] = Math.cos(l); } const ink8 = s.ink || (s.ink = s.db.map(ink));
    for (let j = 0, k = 0; j < n; j++) { const f = latOf(j) * D, sf = Math.sin(f), cf = Math.cos(f); for (let i = 0; i < n; i++, k += 4) {
      const x = cf * sl[i], y = c0 * sf - s0 * cf * cl[i], h = Math.sqrt(x * x + y * y); if (h > .08) continue; const r = R * Math.asin(h); if (r >= ray) continue; const d = s.dir[Math.floor((Math.atan2(x, y) / D + 360) * 10) % 3600]; if (d < 0) continue;
      const c = ink8[s.rays[d].v[Math.floor(r / s.gate) - s.first]]; if (c) { any = true; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = c[3]; } } }
    return any;
  }

  // ---------- RainViewer's squares, for the rest of the world ----------
  // dBZ by color, rain: the corners of its published table "Universal Blue"; between two corners the nearest mixture is taken. Snow has a table of its own, from light to dark blue.
  const RAIN = [[10, 206, 192, 135], [14, 222, 208, 151], [15, 136, 221, 238], [20, 0, 163, 224], [25, 0, 119, 170], [30, 0, 85, 136], [34, 0, 71, 104], [35, 255, 238, 0], [40, 255, 170, 0], [44, 255, 129, 0], [45, 255, 68, 0], [50, 193, 0, 0], [54, 93, 0, 0], [55, 255, 170, 255], [64, 255, 78, 255], [65, 255, 255, 255]], SNOW = [[10, 191, 255, 255], [20, 127, 191, 255], [30, 79, 143, 255], [40, 47, 111, 255], [50, 15, 79, 255], [55, 0, 63, 255]];
  /** The strength that a color of theirs stands for, or null for an empty point */
  function ofColor(r, g, b, a) { if (a < 100) return null; let best = null; for (const T of [RAIN, SNOW]) for (let i = 1; i < T.length; i++) { const p = T[i - 1], q = T[i], d = [q[1] - p[1], q[2] - p[2], q[3] - p[3]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = q[0] - p[0] < 2 ? 0 : Math.max(0, Math.min(1, ((r - p[1]) * d[0] + (g - p[2]) * d[1] + (b - p[3]) * d[2]) / l)), e = (r - p[1] - k * d[0]) ** 2 + (g - p[2] - k * d[1]) ** 2 + (b - p[3] - k * d[2]) ** 2; if (!best || e < best.e) best = { e, z: p[0] + k * (q[0] - p[0]) }; } return best.z; }
  /** A reading made of map squares: tiles is a Map of 'x/y' to {w, data: RGBA}. */
  function squares(z, tiles, t) {
    const n = 2 ** z, kept = new Map();
    return { t, grid: (lat, lon) => { const x = ((lon + 180) / 360 % 1 + 1) % 1 * n, y = (1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2 * n, q = tiles.get(`${Math.floor(x)}/${Math.floor(y)}`); if (!q) return undefined; const i = (Math.floor((y - Math.floor(y)) * q.w) * q.w + Math.floor((x - Math.floor(x)) * q.w)) * 4, c = q.data, k = c[i] << 24 | c[i + 1] << 16 | c[i + 2] << 8 | c[i + 3]; if (!kept.has(k)) kept.set(k, ofColor(c[i], c[i + 1], c[i + 2], c[i + 3])); return kept.get(k); } };
  }

  // ---------- which way it goes ----------
  const move = (p, e, n) => { const lat = p.lat + n / KM; return { lat, lon: p.lon + e / (KM * Math.cos((p.lat + lat) / 2 * D)) }; };
  /** The nearest place within so many km where the sweep has rain of 20 dBZ or more, looked for ring after ring: {lat, lon}, or null */
  function wet(s, p, far, from = 20) { for (let r = 0; r <= far; r += 1) { const n = r ? Math.max(8, Math.ceil(2 * Math.PI * r)) : 1; let best = null; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, q = move(p, r * Math.sin(a), r * Math.cos(a)), z = at(s, q.lat, q.lon); if (z >= from && (!best || z > best.z)) best = { ...q, z }; } if (best) return { lat: best.lat, lon: best.lon }; } return null; }
  /**
   * How the rain round a place went between two sweeps: {e, n: km an hour to the east and north, fit: 0 to 1}, or null when it cannot be told.
   * The older picture is laid on the newer one at every shift up to 120 km an hour, and the shift where the two are most alike is taken. Cells of 2 km.
   */
  function motion(old, now, p, half = 60) {
    const h = (now.t - old.t) / 36e5; if (!(h > .04 && h < .6)) return null; const C = 2, m = Math.ceil(120 * h / C), n = Math.round(half / C), W = 2 * (n + m) + 1, A = new Float32Array(W * W), B = new Float32Array(W * W); let wet = 0;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const q = move(p, (i - n - m) * C, (j - n - m) * C), a = at(old, q.lat, q.lon), b = at(now, q.lat, q.lon); A[j * W + i] = a > 15 ? a - 10 : 0; B[j * W + i] = b > 15 ? b - 10 : 0; if (B[j * W + i]) wet++; }
    if (wet < 25) return null; const fit = new Map(); let best = null;
    // How alike the two are when the older one is moved by so many cells
    const like = (dx, dy) => { const key = dx * 1000 + dy; if (fit.has(key)) return fit.get(key); let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0, k = 0; for (let j = m; j < W - m; j++) for (let i = m; i < W - m; i++) { const a = A[(j - dy) * W + i - dx], b = B[j * W + i]; sa += a; sb += b; aa += a * a; bb += b * b; ab += a * b; k++; } const va = aa - sa * sa / k, vb = bb - sb * sb / k, r = va > 0 && vb > 0 ? (ab - sa * sb / k) / Math.sqrt(va * vb) : -1; fit.set(key, r); return r; };
    for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) { if (dx * dx + dy * dy > m * m) continue; const r = like(dx, dy); if (!best || r > best.r) best = { r, dx, dy }; }
    if (best.r < .5) return null;
    // Between the cells, by a parabola through the neighbors
    const sub = (a, b, c) => { const d = a - 2 * b + c; return d < 0 ? Math.max(-.5, Math.min(.5, (a - c) / (2 * d))) : 0; }, inn = Math.max(Math.abs(best.dx), Math.abs(best.dy)) < m, fx = inn ? sub(like(best.dx - 1, best.dy), best.r, like(best.dx + 1, best.dy)) : 0, fy = inn ? sub(like(best.dx, best.dy - 1), best.r, like(best.dx, best.dy + 1)) : 0;
    if (!inn) return null; return { e: (best.dx + fx) * C / h, n: (best.dy + fy) * C / h, fit: best.r };
  }
  /**
   * What comes over a place in the next hour, if the rain goes on as it goes: each minute the sweep is read where that rain is now. {now: dBZ, on: ms or null, off: ms or null, top: dBZ, topAt: ms, side} .
   * It counts as rain from 20 dBZ, when two of three blocks side by side have it.
   */
  function comes(s, v, p, mins = 60, from = 20) {
    const l = []; for (let m = 0; m <= mins; m++) { const h = (Date.now() - s.t) / 36e5 + m / 60, c = [-1, 0, 1].map(k => { const sp = Math.hypot(v.e, v.n) || 1, q = move(p, -v.e * h + k * v.n / sp, -v.n * h - k * v.e / sp); return at(s, q.lat, q.lon); }).sort((a, b) => (b ?? -99) - (a ?? -99)); l.push(c[1] ?? null); }
    const on = l.findIndex(z => z >= from), t = m => Date.now() + m * 6e4; if (on < 0) return { now: l[0], on: null, off: null, top: null, topAt: null }; let off = -1; for (let m = on + 1; m <= mins; m++) if (!l.slice(m, m + 5).some(z => z >= from)) { off = m; break; }
    const end = off < 0 ? mins + 1 : off; let top = on; for (let m = on; m < end; m++) if (l[m] > l[top]) top = m; return { now: l[0], on: t(on), off: off < 0 ? null : t(off), top: l[top], topAt: t(top) };
  }
  /** In words how strong: 'light' under 30, 'rain' under 40, 'heavy' under 50, 'core' from there: hail may be in it */
  const force = z => z >= 50 ? 'core' : z >= 40 ? 'heavy' : z >= 30 ? 'rain' : 'light';
  /** The cells that the radars follow, from Iowa State's list: [{id, lat, lon, e, n, t, top, hail: inches, tvs, meso}]. Its direction is the one a storm comes from, as in the radar's own table. */
  const cells = j => (j.features || []).map(f => { const p = f.properties || {}, c = f.geometry?.coordinates || [], v = (p.sknt || 0) * 1.852, a = (p.drct || 0) * D; return { id: `${p.nexrad}${p.storm_id}`, lat: c[1], lon: c[0], e: -Math.sin(a) * v, n: -Math.cos(a) * v, t: Date.parse(p.valid), dbz: p.max_dbz, hail: p.max_size || 0, tvs: !!p.tvs && p.tvs !== 'NONE', meso: !!p.meso && p.meso !== 'NONE' }; }).filter(q => Number.isFinite(q.lat) && Number.isFinite(q.t));
  return { SITES, near, dist, bunzip, read, at, color, SCALE, paint, ofColor, squares, motion, wet, comes, force, cells, move };
});
