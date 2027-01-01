"""Ways to choose from, on a pretended phone: the areas, what the real engine gave for a real place (tests/data/ways.json), taking a way and changing it by hand.
Run after npm run build: python3 tools/ui-tests/ways.py. With SHOTS=folder it leaves pictures there."""
import os, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
GAVE = open(HERE + '/../../tests/data/ways.json').read()
ROUTER = """{ const J = %s, L = []; window.__asked = []; window.__has = []; window.__area = d => L.slice().forEach(f => f(d));
  Capacitor.Plugins.Router = { areas: async () => ({ list: __has.map(n => ({ name: n, bytes: 183e6, t: Date.now() - 864e5 })), getting: '', room: 9e9 }), size: async () => ({ bytes: 183e6 }), get: async q => { __asked.push('get ' + q.name); }, halt: async () => { __asked.push('halt'); }, drop: async q => { __has = __has.filter(n => n !== q.name); }, stop: async () => {},
    route: async q => { const k = q.profile + ':' + Object.keys(q.set).join('+'); __asked.push(k + '/' + q.other + '/' + q.pts.length); if (window.__bad === k) throw new Error('to-position not mapped in existing datafile'); const j = J[k] || J[q.profile + ':']; if (q.pts.length === 2 && Math.abs(q.pts[0][0] - 50.0075) < 1e-4 && Math.abs(q.pts[1][0] - 49.996) < 1e-4) return { json: JSON.stringify(j) };
      // a piece between other points: a straight way of one path, made for this test
      const [a, b] = [q.pts[0], q.pts[q.pts.length - 1]], m = PMRoute.dist({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }); return { json: JSON.stringify({ features: [{ properties: { 'track-length': String(m), 'total-time': '60', messages: [['Longitude', 'Latitude', 'WayTags', 'NodeTags', 'Time'], [String(Math.round(b[1] * 1e6)), String(Math.round(b[0] * 1e6)), 'highway=path', '', '60']] }, geometry: { coordinates: [[a[1], a[0]], [b[1], b[0]]] } }] }) }; }, addListener: async (n, f) => { L.push(f); return { remove: async () => {} }; } }; }""" % GAVE
AT = "{name:'Test place',lat:50.0020,lon:8.7120,elev:140,tz:'Europe/Berlin'}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='Europe/Berlin'); pg = await cx.new_page(); errs = []; net = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, AT)); await pg.route('**/*', only_ours)
            pg.on('request', lambda r: net.append(r.url)); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            asked = lambda: pg.evaluate('__asked.splice(0)')
            await pg.evaluate("(() => { const S = PMTravelUI.state; S.plan.pts = [{lat: 50.0075, lon: 8.703}, {lat: 49.996, lon: 8.723}]; S.plan.on = true; S.follow = false; S.panLat = 50.0017; S.panLon = 8.713; S.zoom = 14; showTab('travel/map', true); PMTravelUI.render(); })()"); await pg.wait_for_timeout(500); await shot('ways-dock')
            await pg.click('.tv-wide[data-tv-open=ways]'); await pg.wait_for_timeout(400); s = await text('#tv-map-drawer'); ok('E5_N45' in s and 'E5_N50' in s and '183 MB' in s, f'{lang}: the areas it needs, with their size: {s[:260]}'); ok(await pg.locator('#wy-run').count() == 0 and not [q for q in await asked() if ':' in q], f'{lang}: nothing is searched without them'); await shot('ways-area')
            await pg.click('[data-wy-get=E5_N45]'); await pg.wait_for_timeout(100); ok(await asked() == ['get E5_N45'], f'{lang}: fetched only by the button'); await pg.evaluate("__area({name: 'E5_N45', done: 50e6, total: 183e6})"); await pg.wait_for_timeout(100); ok('27%' in await pg.evaluate("document.getElementById('wy-bar-E5_N45').style.width"), f'{lang}: its progress')
            await pg.evaluate("__has = ['E5_N45', 'E5_N50']; __area({name: 'E5_N45', ok: true})"); await pg.wait_for_timeout(1500); q = await asked(); ok(q[:5] == ['foot:trails/0/2', 'foot:quiet/0/2', 'foot:gentle/0/2', 'foot:firm/0/2', 'foot:marked/0/2'], f'{lang}: all five, once the areas are there {q}')
            ok(await pg.locator('.wy').count() == 5, f'{lang}: five ways'); s = await text('.wy >> nth=0'); ok(re.search(r'(trail|שביל) \d+%', s) is not None and re.search('not recorded|לא נרשם', s) is not None, f'{lang}: what it is made of: {s}'); al = await text('#tv-map-drawer'); ok(not re.search(r'\b(best|fastest|shortest|recommended)\b|המהירה|הקצרה|מומלצת', al.replace('no way is called the best', '')), f'{lang}: none is called the best')
            ok(not await pg.evaluate(LOOK), f'{lang}: the sheet fits {await pg.evaluate(LOOK)}'); await pg.evaluate("document.querySelector('.wy').scrollIntoView()"); await shot('ways-list')
            await pg.click('[data-wy-show=firm]'); await pg.wait_for_timeout(300); ok(await pg.get_attribute('[data-wy-show=firm]', 'aria-pressed') == 'true', f'{lang}: one is marked'); await shot('ways-one')
            # taken: it is the route now, and can be changed by hand
            y = await pg.evaluate("document.getElementById('tv-map-drawer').scrollTop"); ok(y > 100, f'{lang}: the list stays where it was ({y})'); await pg.click('[data-wy-take=trails]'); await pg.wait_for_function('!PMTravelUI.state.plan.busy', timeout=20000); await pg.wait_for_timeout(300); q = await pg.evaluate("(() => { const P = PMTravelUI.state.plan, m = P.pts.slice(1).reduce((s, p) => s + p.m, 0); return [P.pts.length, P.pts.filter(p => p.auto).length, m, P.like.k, P.r && P.r.m]; })()"); ok(q[0] == 6 and q[1] == 4 and abs(q[2] - 2921) < 12 and q[3] == 'trails' and q[4] and abs(q[4] - 2921) < 80, f'{lang}: the way with four points on it {q}'); await shot('ways-taken'); await asked()
            xy = await pg.evaluate("(() => { const S = PMTravelUI.state, p = S.plan.pts[2], r = document.getElementById('tv-map').getBoundingClientRect(), q = S.toPx(p.lat, p.lon); return q[0] > 0 && q[0] < r.width && q[1] > 60 && q[1] < r.height ? [r.left + q[0], r.top + q[1]] : null; })()"); ok(xy is not None, f'{lang}: its point is on the map')
            if xy:
                was = await pg.evaluate("PMTravelUI.state.plan.pts.map(p => [p.lat, p.lon])"); await pg.mouse.move(*xy); await pg.mouse.down(); await pg.mouse.move(xy[0] + 20, xy[1] + 20, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(1200); now = await pg.evaluate("PMTravelUI.state.plan.pts.map(p => [p.lat, p.lon])"); q = [x for x in await asked() if x.startswith('foot')]
                ok(sum(x != y for x, y in zip(was, now)) == 1 and len(q) == 2 and all(x.startswith('foot:trails/0/2') for x in q), f'{lang}: one point moved, and only the two pieces beside it are worked out anew, by the same character {q}'); ok(await pg.evaluate("PMTravelUI.state.plan.pts.slice(1).every(p => p.via && p.via.length > 1)") and not await pg.evaluate("PMTravelUI.state.plan.pts[2].auto"), f'{lang}: and the point is his now')
            # one that finds no road says so; the rest are there
            await pg.evaluate("window.__bad = 'foot:firm'; const P = PMTravelUI.state.plan; P.pts = [{lat: 50.0075, lon: 8.703}, {lat: 49.996, lon: 8.723}]; P.like = null; PMTravelUI.state.mapDrawer = 'ways'; PMTravelUI.render()"); await pg.click('#wy-run'); await pg.wait_for_timeout(900); ok(re.search('No road or trail near|אין דרך או שביל', await text('.wy >> nth=3')) is not None and await pg.locator('[data-wy-take]').count() >= 3, f'{lang}: a failure is told')
            ok(not [u for u in net if 'valhalla' in u or 'brouter' in u], f'{lang}: no server heard of the points')
            # the server, by choice
            got = []
            async def val(r): got.append(r.request.url); await r.fulfill(json={'trip': {'status': 0, 'summary': {'has_toll': False}, 'legs': [{'shape': SHAPE, 'maneuvers': [{'begin_shape_index': 0, 'end_shape_index': 1, 'time': 900, 'street_names': ['Mill Road']}]}]}}, headers={'access-control-allow-origin': '*'})
            SHAPE = await pg.evaluate("(() => { let s = '', y = 0, x = 0; const put = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } s += String.fromCharCode(v + 63); }; for (const [a, b] of [[50.0075, 8.703], [49.996, 8.723]]) { put(Math.round(a * 1e6) - y); put(Math.round(b * 1e6) - x); y = Math.round(a * 1e6); x = Math.round(b * 1e6); } return s; })()")
            await pg.route('https://valhalla1.openstreetmap.de/**', val); await pg.evaluate("delete window.Capacitor.Plugins.CapacitorHttp"); await pg.click('[data-wy-eng=net]'); await pg.wait_for_timeout(200); ok('Valhalla' in await text('#tv-map-drawer') and not got, f'{lang}: the server is named, and not asked yet'); await pg.click('#wy-run'); await pg.wait_for_timeout(8000); ok(len(got) == 6 and await pg.locator('.wy').count() == 6, f'{lang}: six characters that it knows, {len(got)} questions'); s = await text('.wy >> nth=0'); ok('%' not in s, f'{lang}: what it does not say is not made up: {s[:160]}')
            # OSRM: one question, and the ways that differ
            osrm = []
            async def osr(r):
                osrm.append(r.request.url); way = lambda n, *c: {'duration': 1900, 'legs': [{'summary': n, 'steps': [{'name': n, 'mode': 'walking', 'duration': 1900, 'maneuver': {'type': 'depart'}, 'geometry': {'coordinates': list(c)}}]}]}
                await r.fulfill(json={'code': 'Ok', 'routes': [way('Mill Road', [8.703, 50.0075], [8.723, 49.996]), way('Hill Street', [8.703, 50.0075], [8.703, 49.996], [8.723, 49.996])]}, headers={'access-control-allow-origin': '*'})
            await pg.route('https://routing.openstreetmap.de/**', osr); await pg.click('[data-wy-eng=osrm]'); await pg.wait_for_timeout(200); ok(not osrm, f'{lang}: OSRM is not asked before the button'); await pg.click('#wy-run'); await pg.wait_for_timeout(1500); s = await text('#tv-map-drawer'); ok(len(osrm) == 1 and await pg.locator('.wy').count() == 2 and 'Hill Street' in s, f'{lang}: two ways from one question {osrm}')
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-osrm.png')
            await pg.click('[data-wy-take=osrm2]'); await pg.wait_for_timeout(600); ok(await pg.evaluate("PMTravelUI.state.plan.pts.slice(1).every(p => p.via && p.via.length > 1)"), f'{lang}: one of them becomes the route')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
