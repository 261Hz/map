/*
 * Everything the app fetches, and the store in which it is kept on the phone. Shared by the pages; it knows of no page.
 * make(env): env.NATIVE and env.CP (Capacitor), env.dlog (the log in Diagnostics), env.netWx() (may weather be asked for?), env.kmBetween,
 * env.limitOver() (Open-Meteo may be asked again). They are read when needed and not before, so that the page may set them later.
 */
// The wrapper: in Node (the tests) this file is a module; in the app it hangs its functions on the page as PMNet.
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.PMNet = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const H = 3600e3, D = 864e5;
  // the servers of the weather: not asked when weather is switched off in Privacy
  const WEATHER = /^https:\/\/([a-z-]+\.)*(open-meteo\.com\/(?!v1\/(search|elevation))|weather\.gov|aviationweather\.gov|mesonet\.agron|api\.tidesandcurrents\.noaa\.gov|mrms\.ncep\.noaa\.gov|mapservices\.weather\.noaa\.gov|noaa-goes1[89]\.s3|noaa-mrms-pds\.s3|unidata-nexrad-level[23]\.s3|noaa-gfs-bdp-pds\.s3|psl\.noaa\.gov|nomads\.ncep\.noaa\.gov|power\.larc\.nasa|aeronet\.gsfc|rainviewer\.com|www\.ncei\.noaa\.gov)/;
  function make(env){
    // a tiny IndexedDB key-value store for the offline area (too big for localStorage)
    const IDB = (() => { let db = null; const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('pm', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
      const tx = (mode, f) => open().then(d => new Promise((res, rej) => { const t = d.transaction('kv', mode), st = t.objectStore('kv'), q = f(st); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }));
      return {get:k => tx('readonly', st => st.get(k)), set:(k, v) => tx('readwrite', st => st.put(v, k)), del:k => tx('readwrite', st => st.delete(k)), keys:() => tx('readonly', st => st.getAllKeys())}; })();
    // A JSON file. Open-Meteo has a limit, so its forecasts go through omJSON; a question about a place's time zone does not count much and goes straight.
    async function getJSON(u, o){ if (!o && OM_URL.test(u) && !/timezone=auto/.test(u)) return omJSON(u); const r = await fetch(u, o); if (!r.ok) throw new Error(r.status); return r.json(); }
    // Open-Meteo is free up to a number of calls a minute, an hour and a day. A forecast fetched within half an hour for a place within
    // 3 km is used again; when a limit is reached nothing more is asked until it ends, and a copy up to 12 hours old stands in.
    const OM_URL = /^https:\/\/(?:ensemble-|air-quality-)?api\.open-meteo\.com\/v1\/(?:forecast|ensemble|air-quality)\?/, OM = {stop:{}, why:'', oldest:0, missed:false, timer:0};
    // A forecast from Open-Meteo, or the copy kept from before when it may not be asked just now
    async function omJSON(u){
      const host = new URL(u).host, [la, lo] = ['latitude', 'longitude'].map(k => +(new RegExp(`${k}=(-?[\\d.]+)`).exec(u) || [])[1]), key = 'om:' + u.replace(/l(at|ong)itude=[^&]*/g, ''), old = await IDB.get(key).catch(() => null);
      const near = old && old.at < Date.now() + 6e4 && env.kmBetween(old.lat, old.lon, la, lo) < 3, age = near ? Date.now() - old.at : Infinity, use = () => { OM.oldest = Math.min(OM.oldest || Infinity, old.at); return old.j; };
      if (age < 30*6e4) return use();
      const fall = e => { if (age < (/^429/.test(e.message) ? 12*H : 3*D)) return use(); OM.missed = true; throw e; };
      if (OM.stop[host] > Date.now()) return fall(new Error(OM.why));
      let r; try { r = await fetch(u); } catch(e) { return fall(e); }
      if (r.status === 429) { const why = (await r.json().catch(() => ({}))).reason || ''; const now = new Date(), day_ = /dai/i.test(why), hour = /hour/i.test(why); OM.stop[host] = day_ ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 1) : hour ? Math.ceil((+now + 1)/H)*H + 3e4 : +now + 65e3; OM.why = `429 ${day_ ? 'daily' : hour ? 'hourly' : 'minute'} limit`; env.dlog('net-fail', `${host}: ${why || '429'}; asking again at ${OM.stop[host] ? new Date(OM.stop[host]).toISOString().slice(11, 16) : '?'}Z`); omLater(OM.stop[host]); return fall(new Error(OM.why)); }
      if (!r.ok) return fall(new Error(r.status));
      const j = await r.json(); IDB.set(key, {lat:la, lon:lo, at:Date.now(), j}).catch(() => {}); return j;
    }
    // Tells the page once the limit is over. What is then asked for again is the page's own affair.
    function omLater(t){ clearTimeout(OM.timer); OM.timer = setTimeout(() => env.limitOver?.(), Math.min(2**31 - 1, Math.max(1000, t - Date.now()))); }
    // A text file. On the phone it goes through Android, which is not bound by the browser's rules about other sites.
    async function getTxt(u){ const X = env.CP.CapacitorHttp; if (env.NATIVE && X) { const r = await X.request({url:u, method:'GET', responseType:'text'}); if (r.status !== 200) throw new Error(`HTTP ${r.status}`); return String(r.data); } const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); }
    // How large a file is, by asking for its first sixteen bytes only
    async function getSize(url){ const H_ = env.CP.CapacitorHttp, headers = {Range:'bytes=0-15'}; if (!env.netWx() && WEATHER.test(url)) throw new Error('weather is switched off in Privacy'); let c; if (env.NATIVE && H_) { const r = await H_.request({url, method:'GET', headers, responseType:'arraybuffer'}); if (r.status !== 206) throw new Error(`HTTP ${r.status}`); c = Object.entries(r.headers || {}).find(q => q[0].toLowerCase() === 'content-range')?.[1]; } else { const r = await fetch(url, {headers}); if (r.status !== 206) throw new Error(`HTTP ${r.status}`); c = r.headers.get('content-range'); } const n = +(/\/(\d+)$/.exec(c || '') || [])[1]; if (!n) throw new Error('no size told'); return n; }
    // A part of a file, from byte a to byte b. When b is left out, all from a on.
    async function getRange(url, a, b){ if (!env.netWx() && WEATHER.test(url)) throw new Error('weather is switched off in Privacy'); const H_ = env.CP.CapacitorHttp, headers = {Range:`bytes=${a}-${b ?? ''}`}; if (env.NATIVE && H_) { const r = await H_.request({url, method:'GET', headers, responseType:'arraybuffer'}); if (r.status !== 206 || typeof r.data !== 'string') throw new Error(`HTTP ${r.status}`); return Uint8Array.from(atob(r.data), c => c.charCodeAt(0)); }
      const r = await fetch(url, {headers}); if (r.status !== 206) throw new Error(`HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
    // A whole file as bytes
    async function getBytes(url, headers){ const H_ = env.CP.CapacitorHttp; if (env.NATIVE && H_) { const r = await H_.request({url, method:'GET', ...(headers ? {headers} : {}), responseType:'arraybuffer'}); if (r.status !== 200) throw new Error(`HTTP ${r.status}`); if (typeof r.data !== 'string') throw new Error('the server sent something else'); return Uint8Array.from(atob(r.data), c => c.charCodeAt(0)); }
      const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
    // A JSON file whatever type the server gives it. Android's HTTP layer hands application/json over already parsed and other types as
    // text or base64, so binary reading (getBytes) must not be used for these.
    async function getDoc(url){ const H_ = env.CP.CapacitorHttp; if (!(env.NATIVE && H_)) return getJSON(url); const t0 = performance.now(), u = String(url), m_ = u.match(/^https?:\/\/([^/]+)(.*)$/), tag = m_ ? `${m_[1]}${m_[2].split('?')[0].slice(0, 80)}` : u.slice(0, 80); try { const r = await H_.request({url:u, method:'GET', responseType:'text'}), ok = r.status >= 200 && r.status < 300; env.dlog(ok ? 'net' : 'net-fail', `${r.status} ${tag} ${Math.round(performance.now() - t0)} ms`); if (r.status !== 200) throw new Error(`HTTP ${r.status}`); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; } catch(e) { if (!/^HTTP \d+/.test(e?.message || '')) env.dlog('net-fail', `failed ${tag} after ${Math.round(performance.now() - t0)} ms: ${e.message || e}`); throw e; } }
    const again = async (u, n = 3) => { for (let i = 1; ; i++) try { return await getJSON(u); } catch(e) { if (i >= n) throw e; await new Promise(q => setTimeout(q, 700*i)); } }; // the radar's server now and then drops a request; the next one usually passes
    // Heights of the ground, in tiles
    async function demBytes(k, keep = false){ const c = await IDB.get('dem:' + k).catch(() => null); if (c) return c; const u8 = await getBytes(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`); if (keep) await IDB.set('dem:' + k, u8); return u8; }
    // The heights out of a height tile. The colors must come through untouched, since they are the numbers.
    async function demPng(u8){ const im = await createImageBitmap(new Blob([u8], {type:'image/png'}), {colorSpaceConversion:'none', premultiplyAlpha:'none'}), c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(im, 0, 0); return PMDem.decode(g.getImageData(0, 0, 256, 256).data); }
    return {IDB, OM, OM_URL, WEATHER, getJSON, omJSON, getTxt, getSize, getRange, getBytes, getDoc, again, demBytes, demPng};
  }
  return {make};
});
