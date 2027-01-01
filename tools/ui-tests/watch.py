"""Radar in blocks, the way of a storm, clouds, alerts, sightings and the way back by counting, in a real browser.
The sweep is a real one (Kansas City, August 2020); its clock is set to now, and the older one is the same sweep turned by some degrees, so that the rain has a known way. The alerts and sightings are made up for the test.
Run after npm run build: python3 tools/ui-tests/watch.py. With SHOTS=folder it leaves pictures there."""
import os, re, bz2, struct, time
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
RAW = open(HERE + '/../../tests/data/radar/KEAX_N0Q_20200817_0405.nids', 'rb').read(); O = next(i for i in range(90) if struct.unpack('>h', RAW[i:i + 2])[0] == 94 and struct.unpack('>h', RAW[i + 18:i + 20])[0] == -1)
def sweep(t, turn):
    b = bytearray(RAW); d = O + 18; struct.pack_into('>Hi', b, d + 22, int(t // 86400) + 1, int(t % 86400)); sym = struct.unpack('>i', RAW[d + 90:d + 94])[0] * 2; body = bytearray(bz2.decompress(RAW[O + sym:])); p = 30
    for _ in range(struct.unpack('>H', body[28:30])[0]): n, a = struct.unpack('>Hh', body[p:p + 4]); struct.pack_into('>h', body, p + 2, (a + round(turn * 10)) % 3600); p += 6 + n
    return bytes(b[:O + sym]) + bz2.compress(bytes(body))
STEPS = """{ let yes = false; const L = {}; window.__steps = (n, d) => (L[n] || []).forEach(f => f(d)); const say = async () => ({available:true, allowed:yes});
  Capacitor.Plugins.Steps = { status: say, ask: async () => { yes = true; return say(); }, start: async () => { window.__started = (window.__started || 0) + 1; }, addListener: async (n, f) => { (L[n] ||= []).push(f); return {remove: async () => {}}; } };
  // walks: the clock goes on half a second with each step, and the phone's own compass tells the direction
  const real = Date.now; let add = 0; Date.now = () => real() + add; window.__later = ms => { add += ms; };
  window.__walk = (n, h) => { for (let i = 0; i < n; i++) { add += 500; window.__tell('orientation', { heading: h, declination: -12.6, declState: 'applied', headingError: 6 }); window.__steps('step', { t: Date.now() }); } PMTravelUI.render(); }; }"""
NOW = time.time(); iso = lambda h: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(NOW + h * 3600))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2); pg = await cx.new_page(); errs = []; asked = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + STEPS); pg.on('request', lambda r: asked.append(r.url))
            await pg.add_init_script("delete window.Capacitor.Plugins.CapacitorHttp; if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{lat:38.8,lon:-95.0,name:'Here'}}));" % lang); await pg.route('**/*', only_ours)
            J = {'access-control-allow-origin': '*'}; key = lambda t: time.strftime('EAX_N0B_%Y_%m_%d_%H_%M_%S', time.gmtime(t)); T1, T0 = NOW - 120, NOW - 720
            async def s3(r):
                u = r.request.url
                if 'list-type' in u: k = [q for q in (key(T0), key(T1)) if re.search(r'prefix=([^&]+)', u).group(1) in q]; return await r.fulfill(body='<x>' + ''.join(f'<Key>{q}</Key>' for q in k) + '</x>', headers=J)
                await r.fulfill(body=sweep(T1, 0) if u.endswith(key(T1)) else sweep(T0, -8), headers=J)
            await pg.route('https://unidata-nexrad-level3.s3.amazonaws.com/**', s3)
            async def js(r, d): await r.fulfill(body=json.dumps(d), content_type='application/json', headers=J)
            box = lambda a, o, d: {'type': 'Polygon', 'coordinates': [[[o - d, a - d], [o + d, a - d], [o + d, a + d], [o - d, a + d], [o - d, a - d]]]}
            await pg.route('https://earthquake.usgs.gov/**', lambda r: js(r, {'features': [{'id': 'a', 'properties': {'mag': 4.8, 'time': (NOW - 600) * 1000, 'title': 'M 4.8 - 30 km N of Here', 'place': '30 km N', 'url': 'x', 'alert': None}, 'geometry': {'type': 'Point', 'coordinates': [-95.0, 39.1, 5]}}]}))
            await pg.route('https://www.gdacs.org/**', lambda r: js(r, {'features': [{'properties': {'eventtype': 'TC', 'eventid': 3, 'name': 'Cyclone Test', 'alertlevel': 'Red', 'fromdate': iso(-20)[:19], 'todate': iso(5)[:19], 'country': 'Sea', 'url': {}}, 'geometry': {'type': 'Point', 'coordinates': [130, 15]}}]}))
            await pg.route('https://eonet.gsfc.nasa.gov/**', lambda r: r.fulfill(status=503, body='no', headers=J))
            await pg.route('https://api.weather.gov/alerts/**', lambda r: js(r, {'features': [{'id': 'n', 'properties': {'status': 'Actual', 'messageType': 'Alert', 'event': 'Hazardous Materials Warning', 'severity': 'Severe', 'onset': iso(-1), 'ends': iso(2), 'senderName': 'NWS Topeka', 'instruction': 'Stay indoors and close the windows.'}}]}))
            await pg.route('https://api.inaturalist.org/**', lambda r: js(r, {'total_results': 3, 'results': [{'id': i, 'location': f'{38.8 + .01 * i},{-95.0 + .012 * i}', 'observed_on': iso(-30)[:10], 'time_observed_at': iso(-5 * i), 'obscured': i == 3, 'taxon': {'name': n, 'preferred_common_name': c}} for i, n, c in ((1, 'Ursus americanus', 'American Black Bear'), (2, 'Ursus americanus', 'American Black Bear'), (3, 'Lynx rufus', 'Bobcat'))]}))
            await pg.route('https://aviationweather.gov/**', lambda r: js(r, [{'icaoId': 'KLWC', 'name': 'Lawrence Muni, KS, US', 'lat': 39.01, 'lon': -95.21, 'obsTime': NOW - 900, 'visib': .5, 'wxString': 'FU'}, {'icaoId': 'KOJC', 'name': 'Olathe, KS, US', 'lat': 38.85, 'lon': -94.74, 'obsTime': NOW - 900, 'visib': '10+'}, {'icaoId': 'KTOP', 'name': 'Topeka, KS, US', 'lat': 39.07, 'lon': -95.62, 'obsTime': NOW - 900, 'visib': 2, 'wxString': 'BLDU'}]))
            H24 = [int(NOW // 3600 * 3600) + 3600 * i for i in range(24)]; await pg.route('https://api.open-meteo.com/**', lambda r: js(r, {'hourly': {'time': H24, 'visibility': [800 + 900 * i for i in range(24)]}})); await pg.route('https://air-quality-api.open-meteo.com/**', lambda r: js(r, {'hourly': {'time': H24, 'dust': [20 * i for i in range(24)], 'pm2_5': [90 - 3 * i for i in range(24)], 'aerosol_optical_depth': [1] * 24}}))
            await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.wait_for_timeout(250); await pg.screenshot(path=f'{SHOTS}/{lang}-w-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def sheet(n): await pg.evaluate("n => { PMTravelUI.state.mapDrawer = n; PMTravelUI.render(); }", n); await pg.wait_for_timeout(250); ok(not await pg.evaluate(LOOK), f'{lang}: {n} fits'); await shot(n)
            fix = "(async () => { const now = Date.now(); PMTravelUI.onFix({lat:38.8, lon:-95.0, alt:1600, acc:6, speed:0, bearing:null, t:now}); })()"
            await pg.evaluate("showTab('travel/map', true)"); await pg.evaluate(fix); await pg.wait_for_timeout(1500)
            # alerts: on from the start, and the one that one stands in is over the map
            s = await text('#tv-map-chips'); ok('Hazardous Materials' in s, f'{lang}: the alert here is over the map: {s}'); await pg.click('#wt-chip'); await pg.wait_for_timeout(300); s = await text('#tv-map-drawer'); ok(all(w in s for w in ('Stay indoors', 'M 4.8', 'Cyclone Test', 'USGS')), f'{lang}: {s[:500]}'); ok(re.search('no answer|אין מענה', s) is not None, f'{lang}: a source that did not answer is told'); ok(not await pg.evaluate(LOOK), f'{lang}: alerts fit'); await shot('alerts')
            ok(not any(re.search(r'38\.8[0-9]*\d\d\d', u) for u in asked), f'{lang}: no exact place is sent')
            # the radar: its blocks, the way, and a storm under a finger
            await pg.evaluate("Object.assign(PMTravelUI.state, {mapDrawer:'', zoom:8}); PMTravelUI.state.ov.rain = true; PMTravelUI.render()"); await pg.wait_for_timeout(3500); await shot('radar'); n = await pg.evaluate("performance.now()"); ok(any('EAX_N0B' in u for u in asked), f'{lang}: the sweep of Kansas City was asked for')
            px = await pg.evaluate("(() => { const c = document.querySelector('#tv-topo') || [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 60 && d[i + 1] > d[i] * 1.6 && d[i + 1] > d[i + 2] * 1.2) n++; return n; })()"); ok(px > 300, f'{lang}: green of rain on the map {px}')
            await pg.evaluate("PMTravelUI.state.zoom = 12; PMTravelUI.render()"); await pg.wait_for_timeout(1500); await shot('blocks'); await sheet('layers'); s = await text('#tv-map-drawer'); ok('KEAX' in s, f'{lang}: the radar is named'); ok(re.search('hour|בשעה|reaches|יגיע|over you|מעליך', s) is not None, f'{lang}: and what it brings is told')
            await pg.evaluate("document.querySelector('.rs-scale').scrollIntoView({block:'center'})"); await shot('layers-radar')
            await pg.evaluate("Object.assign(PMTravelUI.state, {mapDrawer:'', zoom:9, pick:{lat:38.85, lon:-95.25}}); PMTravelUI.render()"); await pg.wait_for_timeout(400); ok(await pg.locator('#tv-pick-storm').count() == 1, f'{lang}: a storm can be asked'); await pg.click('#tv-pick-storm'); await pg.wait_for_function("() => document.querySelector('#tv-hit b')", timeout=15000); s = await text('#tv-hit'); ok(re.search('It goes|הוא הולך', s) is not None, f'{lang}: which way it goes: {s}'); await pg.wait_for_timeout(700); await shot('path')
            # the same from far out, where no sweep is loaded, as a phone had it: it is asked for, and the map comes near enough to read the hours
            await pg.evaluate("Object.assign(PMTravelUI.state, {zoom:4, pick:{lat:38.86, lon:-95.26}}); PMTravelUI.render()"); await pg.wait_for_timeout(400); await pg.click('#tv-pick-storm'); await pg.wait_for_function("() => document.querySelector('#tv-hit b')", timeout=15000); s = await text('#tv-hit'); z = await pg.evaluate("PMTravelUI.state.zoom"); ok(re.search('It goes|הוא הולך', s) is not None and z > 6, f'{lang}: from far out too: {s} (zoom {z})')
            await pg.evaluate("Object.assign(PMTravelUI.state, {pick:null}); PMTravelUI.render()")
            # how far one sees, and why
            await sheet('sight'); s = await text('#tv-map-drawer'); ok(re.search('smoke|עשן', s) and 'Lawrence Muni' in s and '460 µg/m³' in s, f'{lang}: {s[:400]}'); await pg.click('[data-wt-field=KLWC]'); await pg.wait_for_timeout(400); await pg.evaluate("PMTravelUI.state.zoom = 9; PMTravelUI.state.ov.rain = false; PMTravelUI.render()"); await pg.wait_for_timeout(300); await shot('sight-map'); await pg.evaluate("PMTravelUI.state.ov.rain = true")
            # the sun and the moon on the dial
            await pg.evaluate("showTab('travel/compass', true)"); await pg.wait_for_timeout(400)
            for f in ('to', 'two', 'sat'): await pg.click(f'[data-tv-face={f}]'); await pg.wait_for_timeout(300); ok(not await pg.evaluate(LOOK), f'{lang}: compass {f} fits'); await shot(f'dial-{f}')
            # on a morning when both are up
            await pg.evaluate("window.__now = Date.now; Date.now = () => Date.UTC(2027, 0, 1, 16, 0); 0")
            for f in ('two', 'sat', 'to'): await pg.click(f'[data-tv-face={f}]'); await pg.evaluate("window.dispatchEvent(new Event('resize')); PMTravelUI.state.ori.heading = 30; PMTravelUI.render()"); await pg.wait_for_timeout(300); await shot(f'morning-{f}')
            sm = await text('#tv-cmp-sm'); ok(len(re.findall('up|מעל', sm)) == 2, f'{lang}: both are up: {sm}'); print(sm); await pg.evaluate("Date.now = window.__now; PMTravelUI.state.ori.heading = null; 0")
            await pg.click('[data-tv-face=to]'); ok(re.search('Sun|שמש', await text('#tv-cmp-sm')) is not None, f'{lang}: sun and moon are told'); await pg.evaluate("showTab('travel/map', true)")
            # sightings
            await sheet('animals'); await pg.wait_for_timeout(500); s = await text('#tv-map-drawer'); ok('American Black Bear' in s and '2×' in s and re.search('blurred|מטושטש', s) is not None, f'{lang}: {s[:400]}'); await pg.click('[data-wt-wild="1"]'); await pg.wait_for_timeout(500); await shot('animals-map'); ok(await pg.evaluate("PMTravelUI.state.ov.animals"), f'{lang}: on the map')
            # counting, and back
            await sheet('count'); await pg.click('[data-wt-start]'); await pg.wait_for_timeout(300)
            walk = "([n, h]) => { const a = h * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); PMTravelUI.state.ori.on = true; for (let i = 0; i < n; i++) { PMTravelUI.state.ori.heading = h; __steps('step', {t: Date.now()}); } }"
            await pg.evaluate(walk, [40, 20]); await pg.click('[data-wt-count=stream]'); await pg.evaluate(walk, [25, 110]); await pg.wait_for_timeout(200); s = await text('#tv-map-drawer'); ok('65' in s and '40' in s, f'{lang}: counted {s[:300]}'); ok(not await pg.evaluate(LOOK), f'{lang}: counting fits'); await shot('count-on'); await pg.click('[data-wt-back]'); await pg.evaluate(walk, [10, 290]); await pg.wait_for_timeout(200); s = await text('.wt-big'); ok('15' in s and '290' in s, f'{lang}: the way back counts down {s}'); await shot('count-back'); await pg.evaluate(walk, [15, 290]); await pg.evaluate(walk, [40, 200]); await pg.wait_for_timeout(200); s = await text('#tv-map-drawer'); ok(re.search('at the start|להתחלה', s) is not None, f'{lang}: and ends at the start')
            await pg.reload(); await pg.wait_for_timeout(800); ok(await pg.evaluate("JSON.parse(localStorage['pm-retrace']).s.steps") == 65, f'{lang}: kept when the app is closed')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
