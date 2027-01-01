"""Whom to call in each country and how to tell the place, a route by bicycle, its legs read aloud, and the marked trails. On a pretended phone.
Run after npm run build: python3 tools/ui-tests/guide.py. With SHOTS=folder it leaves pictures there."""
import os, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ways.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ways.py'), 1))
VOICE = """{ window.__voice = []; const L = []; window.__at = i => L.forEach(f => f({ i })); Capacitor.Plugins.Speech = { say: async q => { if (window.__mute) throw new Error('no voice'); __voice.push(...q.list); }, stop: async () => { __voice.push('stop'); }, addListener: async (n, f) => { L.push(f); } };
  const A = Capacitor.Plugins.Apps || (Capacitor.Plugins.Apps = {}); A.phone = async () => ({ net: window.__net || '' }); }"""
PLACES = [('Fez', 34.0620, -4.9760, 'Africa/Casablanca', ['190', '150', '112'], ''), ('Kunming', 25.0406, 102.7122, 'Asia/Shanghai', ['110', '120', '119', '112'], 'GCJ-02'), ('Keswick', 54.6000, -3.1340, 'Europe/London', ['999', '112'], 'Ordnance Survey'), ('Hills', 41.2000, -74.0000, 'America/New_York', ['911'], 'US National Grid'), ('Safed', 32.9650, 35.4980, 'Asia/Jerusalem', ['100', '101', '102', '112'], 'ITM')]
# A stream beside the way, a road across it behind its end, and a numbered rescue sign
OSM = {'elements': [{'type': 'way', 'id': 1, 'tags': {'waterway': 'stream', 'name': 'Test Brook'}, 'nodes': [1, 2], 'geometry': [{'lat': 50.0079, 'lon': 8.7040}, {'lat': 49.9964, 'lon': 8.7240}]}, {'type': 'way', 'id': 2, 'tags': {'highway': 'tertiary', 'ref': 'K 9'}, 'nodes': [3, 4], 'geometry': [{'lat': 49.9930, 'lon': 8.7200}, {'lat': 49.9970, 'lon': 8.7270}]}]}
SIGN = {'elements': [{'type': 'node', 'id': 9, 'lat': 50.003, 'lon': 8.713, 'tags': {'highway': 'emergency_access_point', 'ref': 'HP 108'}}]}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            async def start(name, la, lo, tz, net=''):
                cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id=tz); pg = await cx.new_page(); pg.errs = []
                pg.on('pageerror', lambda e: pg.errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER + VOICE + f"window.__net = '{net}';")
                await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'%s',lat:%s,lon:%s,elev:20,tz:'%s'}}));" % (lang, name, la, lo, tz)); await pg.route('**/*', only_ours)
                async def osm(r):
                    u = r.request.url; await r.fulfill(json=SIGN if 'fire_station' in u else OSM if 'waterway' in u else {'elements': []}, headers={'access-control-allow-origin': '*'})
                await pg.route(re.compile(r'interpreter'), osm)
                async def trails(r): pg.asked.append(r.request.url); await r.fulfill(json={'results': [{'type': 'relation', 'id': 7, 'name': 'Ridge <b>Path</b>', 'group': 'NAT', 'ref': 'GR 1', 'symbol_description': 'white bar'}]}, headers={'access-control-allow-origin': '*'})
                pg.asked = []; await pg.route('**/*.waymarkedtrails.org/api/**', trails); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(800); return cx, pg
            async def text(pg, q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def shot(pg, n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            for name, la, lo, tz, nums, grid in PLACES:
                cx, pg = await start(name, la, lo, tz); await pg.evaluate("PMTravelUI.state.fix = {lat:%s, lon:%s, acc:6, t:Date.now(), alt:20}; PMTravelUI.state.mapDrawer = 'help'; showTab('travel/map', true); PMTravelUI.render()" % (la, lo)); await pg.wait_for_timeout(400)
                got = await pg.evaluate("[...document.querySelectorAll('[data-tv-dial]')].map(b => b.dataset.tvDial)"); s = await text(pg, '#tv-map-drawer'); ok(got == nums, f'{lang}: {name}: whom to call {got}'); ok(grid in s and f'{la:.5f}, {lo:.5f}' in s and 'Plus Code' in s, f'{lang}: {name}: the place in the ways used there {s[:500]}')
                ok(not await pg.evaluate(LOOK), f'{lang}: {name}: the sheet fits {await pg.evaluate(LOOK)}'); await shot(pg, f'call-{name}'); ok(not pg.errs, f'{lang}: {name}: no errors {pg.errs[:3]}'); await cx.close()
            # the network is in another country than the last known place: both are shown
            cx, pg = await start('Hills', 41.2, -74.0, 'America/New_York', 'fr'); await pg.evaluate("PMTravelUI.state.mapDrawer = 'help'; showTab('travel/map', true); PMTravelUI.render()"); await pg.wait_for_timeout(500); got = await pg.evaluate("[...document.querySelectorAll('[data-tv-dial]')].map(b => b.dataset.tvDial)"); ok('911' in got and '112' in got and len(got) > 1, f'{lang}: both countries {got}')
            await pg.click('[data-gd-place]'); await pg.wait_for_timeout(200); v = await pg.evaluate('__voice'); ok(any('degrees north' in x and 'degrees west' in x for x in v), f'{lang}: the place is read aloud {v}'); await cx.close()
            # a route by bicycle
            cx, pg = await start('Test place', 50.002, 8.712, 'Europe/Berlin'); await pg.evaluate("__has = ['E5_N45', 'E5_N50']; (() => { const S = PMTravelUI.state; S.plan.pts = [{lat: 50.0075, lon: 8.703}, {lat: 49.996, lon: 8.723}]; S.plan.on = true; S.follow = false; S.panLat = 50.0017; S.panLon = 8.713; S.zoom = 14; showTab('travel/map', true); PMTravelUI.render(); })()"); await pg.wait_for_timeout(400)
            await pg.click('[data-tv-pm=bike]'); await pg.wait_for_function('!PMTravelUI.state.plan.busy && PMTravelUI.state.plan.r', timeout=20000); await pg.wait_for_timeout(300); q = await pg.evaluate("[__asked.splice(0), PMTravelUI.state.plan.r.m, PMTravelUI.state.plan.r.sec]"); ok('trekking:/0/2' in q[0] and 2500 < q[1] < 3200 and 400 < q[2] < 560, f'{lang}: by bicycle, in the time of a bicycle {q}'); await shot(pg, 'bike')
            await pg.click('.tv-wide[data-tv-open=ways]'); await pg.wait_for_timeout(300); await pg.click('#wy-run'); await pg.wait_for_timeout(1500); q = [x for x in await pg.evaluate('__asked.splice(0)') if ':' in x]; ok([x.split('/')[0] for x in q] == ['trekking:', 'trekking:avoid_unsafe', 'trekking:stick_to_cycleroutes', 'fastbike-verylowtraffic:', 'gravel:', 'mtb:'], f'{lang}: six kinds of riding {q}'); ok(not await pg.evaluate(LOOK), f'{lang}: they fit {await pg.evaluate(LOOK)}')
            # its legs
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'route'; PMTravelUI.render()"); await pg.wait_for_timeout(300); await pg.click('[data-tv-open=legs]'); await pg.wait_for_timeout(400); ok(not pg.errs, f'{lang}: the legs open {pg.errs[:2]}'); n = await pg.locator('.gd-legs li').count(); s = await text(pg, '#tv-map-drawer'); ok(n > 3 and ('Test Brook' in s or 'K 9' in s), f'{lang}: {n} legs with what is on the map {s[:400]}'); ok(not await pg.evaluate(LOOK), f'{lang}: the legs fit {await pg.evaluate(LOOK)}'); await shot(pg, 'legs')
            await pg.click('[data-gd-say=all]'); await pg.wait_for_timeout(200); v = await pg.evaluate('__voice.splice(0)'); ok(len([x for x in v if x.startswith('Leg ')]) == n and 'Azimuth' in v[1], f'{lang}: all are read {v[:3]}'); await pg.evaluate('__at(1)'); await pg.wait_for_timeout(200); ok(await pg.evaluate("[...document.querySelectorAll('.gd-legs li')].findIndex(l => l.classList.contains('on'))") == 1, f'{lang}: the one that is read is marked')
            await pg.click('[data-gd-say=all]'); await pg.wait_for_timeout(150); ok(await pg.evaluate("__voice.splice(0).includes('stop')") and await pg.locator('.gd-legs li.on').count() == 0, f'{lang}: stopped'); await pg.click('[data-gd-radio]'); await pg.evaluate('window.__mute = true'); await pg.click('[data-gd-say="0"]'); await pg.wait_for_timeout(200); ok(re.search('no English voice|אין בטלפון קול', await text(pg, '#tv-map-drawer')) is not None, f'{lang}: a phone with no voice says so')
            # the marked trails
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'trails'; PMTravelUI.render()"); await pg.wait_for_timeout(600); s = await text(pg, '#tv-map-drawer'); ok('Ridge <b>Path</b>' in s and 'GR 1' in s and 'white bar' in s, f'{lang}: the trails here {s}'); ok(len(pg.asked) == 1 and re.search(r'bbox=9\d{5},64\d{5},9\d{5},64\d{5}&', pg.asked[0]) is not None, f'{lang}: asked once, in the meters of the web map {pg.asked}'); await shot(pg, 'trails')
            await pg.click('[data-gd-trails]'); ok(await pg.evaluate('PMTravelUI.state.ov.trails') is True, f'{lang}: on the map'); await pg.click('[data-gd-kind=mtb]'); await pg.wait_for_timeout(300); ok('//mtb.' in pg.asked[-1], f'{lang}: another kind is asked for {pg.asked}')
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'help'; PMTravelUI.state.fix = {lat: 50.002, lon: 8.712, acc: 6, t: Date.now(), alt: 100}; PMTravelUI.render()"); await pg.wait_for_timeout(600); ok('HP 108' in await text(pg, '#tv-map-drawer'), f'{lang}: the number on a rescue sign near by'); ok(not pg.errs, f'{lang}: no errors {pg.errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
