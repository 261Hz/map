// Network boundary: requests must be bounded, caller-cancellable, privacy-aware, and preserve byte-range headers.
const a = require('node:assert/strict');
const PMNet = require('../src/net-core.js');
const originalFetch = global.fetch;
const response = (body = 'ok', status = 200, headers = {}) => ({
  ok: status >= 200 && status < 300, status,
  text: async () => body,
  json: async () => JSON.parse(body),
  arrayBuffer: async () => Uint8Array.from(Buffer.from(body)).buffer,
  headers: { get: k => headers[k.toLowerCase()] ?? null }
});
(async () => {
  let weather = true, seen;
  const net = PMNet.make({ NATIVE: false, CP: {}, netWx: () => weather, kmBetween: () => 0, dlog: () => {}, limitOver: () => {} });

  // Browser byte downloads must not silently drop caller-supplied headers.
  global.fetch = async (url, options) => { seen = { url, options }; return response('abc'); };
  const bytes = await net.getBytes('https://example.org/data', { 'X-Trace': 'range-test' });
  a.deepEqual([...bytes], [97, 98, 99]);
  a.equal(seen.options.headers['X-Trace'], 'range-test');

  // Every browser request has a finite timeout, and a caller's AbortSignal is retained.
  global.fetch = (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  await a.rejects(net.request('https://example.org/hang', { timeoutMs: 8 }), /request timed out/);
  const ac = new AbortController();
  const pending = net.request('https://example.org/cancel', { signal: ac.signal, timeoutMs: 1000 });
  ac.abort(); await a.rejects(pending, /aborted/);

  // A server that stops in the middle of its answer is given up too, a slow one that goes on is not, and the caller can still end it
  const live = (init, feed) => new Response(new ReadableStream({ start(c) { init.signal.addEventListener('abort', () => { try { c.error(init.signal.reason); } catch (e) {} }); feed(c); } }));
  global.fetch = async (_u, init) => live(init, c => c.enqueue(Uint8Array.of(1)));
  await a.rejects(async () => (await net.request('https://example.org/stalls', { timeoutMs: 20 })).arrayBuffer(), /request timed out/);
  global.fetch = async (_u, init) => live(init, c => { let n = 0; const t = setInterval(() => { c.enqueue(Uint8Array.of(n)); if (++n === 8) { clearInterval(t); c.close(); } }, 15); });
  a.equal((await (await net.request('https://example.org/slow', { timeoutMs: 60 })).arrayBuffer()).byteLength, 8);
  global.fetch = async (_u, init) => live(init, c => c.enqueue(Uint8Array.of(1)));
  { const end = new AbortController(), r = await net.request('https://example.org/x', { signal: end.signal, timeoutMs: 5000 }), p = r.text(); end.abort(); await a.rejects(p, /abort/i); }

  // The weather/privacy gate applies to every byte/text/JSON path, not just range requests.
  weather = false;
  for (const f of [
    () => net.getJSON('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2'),
    () => net.getTxt('https://api.weather.gov/alerts'),
    () => net.getBytes('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2'),
    () => net.getSize('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2'),
    () => net.getRange('https://api.open-meteo.com/v1/forecast?latitude=1&longitude=2', 0, 10)
  ]) await a.rejects(f, /weather is switched off/);

  // Non-weather data remains available when weather is disabled.
  global.fetch = async () => response('{"ok":true}');
  a.deepEqual(await net.getJSON('https://example.org/places'), { ok: true });

  // Native HTTP gets explicit connect/read bounds and the same weather gate.
  let nativeArgs;
  const native = PMNet.make({ NATIVE: true, CP: { CapacitorHttp: { request: async q => { nativeArgs = q; return { status: 200, data: 'hello' }; } } }, netWx: () => true, kmBetween: () => 0, dlog: () => {}, limitOver: () => {} });
  a.equal(await native.getTxt('https://example.org/file'), 'hello');
  a.equal(nativeArgs.connectTimeout, 30000); a.equal(nativeArgs.readTimeout, 30000);
  console.log('net: all checks passed');
})().finally(() => { global.fetch = originalFetch; }).catch(e => { console.error(e); process.exitCode = 1; });
