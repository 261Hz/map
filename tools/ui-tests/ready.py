"""The sheets for before going and for when one is lost (src/ready-ui.js), on a pretended phone with a pretended map: a ridge, a trail over it, two roads, a river, a mast and a fuel station.
Run after npm run build: python3 tools/ui-tests/ready.py. With SHOTS=folder it leaves pictures there."""
import os, re, json, math, io
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ways.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ways.py'), 1))
import numpy as np
from PIL import Image
from urllib.parse import unquote_plus
LA, LO = 42.05, -74.25; KY = 111194.93; KX = KY * math.cos(math.radians(LA)); CORS = {'Access-Control-Allow-Origin': '*'}
at = lambda x, y: (round(LA + y / KY, 7), round(LO + x / KX, 7)); IDS = {}
def way(i, tags, *l): return {'type': 'way', 'id': i, 'tags': tags, 'nodes': [IDS.setdefault(q, len(IDS) + 1) for q in l], 'geometry': [dict(zip(('lat', 'lon'), at(*q))) for q in l]}
ROADS = [way(1, {'highway': 'path', 'name': 'Ridge Trail'}, (60, -1500), (60, 0), (60, 700), (60, 2200)), way(2, {'highway': 'path'}, (60, 700), (1500, 700)), way(3, {'highway': 'tertiary', 'name': 'Mill Road'}, (-2500, 2200), (60, 2200), (2500, 2200)),
         way(4, {'highway': 'residential', 'name': 'East Street'}, (1500, -2500), (1500, 700), (1500, 2200)), way(5, {'highway': 'unclassified', 'name': 'West Road'}, (-1200, -2500), (-1200, 1500)), way(6, {'waterway': 'river', 'name': 'Long River'}, (-600, -2600), (-600, 2600))]
MAST = [{'type': 'node', 'id': 9, 'lat': at(4000, 0)[0], 'lon': at(4000, 0)[1], 'tags': {'man_made': 'mast', 'tower:type': 'communication', 'communication:mobile_phone': 'yes', 'height': '30', 'operator': 'Net One'}}]
FUEL = [{'type': 'node', 'id': 11, 'lat': at(200, 2250)[0], 'lon': at(200, 2250)[1], 'tags': {'amenity': 'fuel', 'brand': 'Oil & Co', 'opening_hours': '24/7'}}, {'type': 'node', 'id': 12, 'lat': at(1450, 300)[0], 'lon': at(1450, 300)[1], 'tags': {'amenity': 'charging_station', 'socket:type2_combo': '2', 'maxpower': '150000'}}]
TALL = [{'type': 'node', 'id': 21, 'lat': at(-900, 900)[0], 'lon': at(-900, 900)[1], 'tags': {'man_made': 'water_tower', 'height': '40', 'name': 'Old Tank'}}, {'type': 'node', 'id': 22, 'lat': at(4200, 300)[0], 'lon': at(4200, 300)[1], 'tags': {'natural': 'peak', 'name': 'Far Top'}}]
# The ground: 300 m, rising a meter in twenty to the north, and a ridge of 120 m two kilometers to the east
def tile(z, x, y):
    n = 2 ** z * 256; px = (np.arange(256) + .5 + x * 256) / n * 360 - 180; py = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (np.arange(256) + .5 + y * 256) / n)))); X = (px - LO) * KX; Y = (py - LA) * KY
    h = 300 + Y[:, None] / 20 + 120 * np.clip(1 - np.abs(X[None, :] - 2000) / 500, 0, 1); v = h + 32768; a = np.zeros((256, 256, 3), np.uint8); a[..., 0] = v // 256; a[..., 1] = v % 256; a[..., 2] = (v % 1) * 256; b = io.BytesIO(); Image.fromarray(a).save(b, 'PNG'); return b.getvalue()
PIC = io.BytesIO(); Image.new('RGB', (256, 256), (222, 232, 210)).save(PIC, 'PNG'); PIC = PIC.getvalue()
PLUG = """window.__printed = []; window.__tiles = []; Capacitor.Plugins.Apps.print = async q => { __printed.push([q.name, !!document.querySelector('#rd-paper canvas')]); }; Object.assign(Capacitor.Plugins, { Travel: { ...(Capacitor.Plugins.Travel || {}), storage: async () => ({}), downloadTiles: async q => { __tiles.push(q.tiles.length); return { queued: q.tiles.length }; } } });"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; asked = []; S = 'PMTravelUI.state'
            await pg.clock.install(time=1782921600); pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER + PLUG) # July 1, 2026, noon in New York
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test',lat:%s,lon:%s,elev:300,tz:'America/New_York'}}));" % (lang, LA, LO))
            async def net(r):
                u = r.request.url
                if u.startswith(HOME): return await r.continue_()
                m = re.search(r'terrarium/(\d+)/(\d+)/(\d+)\.png', u)
                if m: return await r.fulfill(body=tile(*map(int, m.groups())), content_type='image/png', headers=CORS)
                if 'marine-api' in u: t0 = 1782864000; return await r.fulfill(json={'hourly': {'time': [t0 + k * 3600 for k in range(72)], 'sea_level_height_msl': [round(1.5 * math.cos(2 * math.pi * k / 12.42), 2) for k in range(72)]}}, headers=CORS)
                if 'tidepredictions' in u: return await r.fulfill(json={'stations': [{'id': '1', 'name': 'Old Pier', 'lat': 42.1, 'lng': -74.2}]}, headers=CORS)
                if 'datagetter' in u: return await r.fulfill(json={'predictions': [{'t': '2026-07-01 18:10', 'v': '1.4', 'type': 'H'}, {'t': '2026-07-02 00:20', 'v': '-0.1', 'type': 'L'}]}, headers=CORS)
                if 'flood-api' in u: d = lambda k: f'2026-{6 + (k > 0)}-{k if k > 0 else 30 + k:02d}'.replace('2026-6', '2026-06').replace('2026-7', '2026-07'); return await r.fulfill(json={'daily': {'time': [d(k) for k in range(-2, 8)], 'river_discharge': [4, 4, 4, 5, 9, 22, 14, 8, 6, 5], 'river_discharge_max': [5] * 10}}, headers=CORS)
                if 'interpreter' in u:
                    q = unquote_plus(u); asked.append(q); e = TALL if 'water_tower' in q else MAST if 'mobile_phone' in q else FUEL if 'charging_station' in q else ROADS if 'waterway' in q else []; return await r.fulfill(json={'elements': e}, headers=CORS)
                if re.search(r'/tile/|MapServer|tile', u): return await r.fulfill(body=PIC, content_type='image/png', headers=CORS)
                await r.abort()
            await pg.route('**/*', net); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            fix = lambda: pg.evaluate("([a, o]) => PMTravelUI.onFix({lat:a, lon:o, alt:300, acc:6, vacc:8, speed:0, t:Date.now()})", [LA, LO])
            async def text(q='#tv-map-drawer'): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def sheet(n, held=None):
                await fix(); await pg.evaluate("([n, h]) => { const S = PMTravelUI.state; S.pick = null; S.mapDrawer = ''; showTab('travel/map', true); if (h) { S.pick = { lat: h[0], lon: h[1] }; PMTravelUI.render(); if (!document.querySelector('[data-rd-point]')) document.querySelector('#tv-pick-all').click(); document.querySelector('[data-rd-point]').click(); document.querySelector(`[data-rd-go=${n}]`).click(); } else { showTab('travel/hub', true); document.querySelector(`.tv-tools [data-tv-open=${n}]`).click(); } }", [n, held]); await pg.wait_for_timeout(350)
            async def idle(s): await pg.wait_for_function("t => !new RegExp(t).test(document.getElementById('tv-map-drawer')?.innerText || '')", arg=s, timeout=20000); await pg.wait_for_timeout(250)
            async def fine(n):
                x = await pg.evaluate(LOOK); ok(not x, f'{lang}: {n}: it fits {x or ""}')
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-r-{n}.png')
            BUSY = 'Looking…|מחפש…|Reading|קורא'
            await pg.evaluate("Object.assign(%s, {zoom: 13})" % S); await fix(); await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(200)
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-r-more.png', full_page=True)
            # ways out: along the trail first, and the river is told on the straight way
            await sheet('outs'); await idle(BUSY); s = await text(); ok(s.index('East Street') < s.index('Mill Road') and 'West Road' in s and 'Long River' in s, f'{lang}: ways out {s[:300]}'); ok('7.10' in s or re.search(r'1\.3\d? (mi|מייל)', s) is not None, f'{lang}: with their length {s[:160]}'); await fine('outs')
            await pg.click('[data-rd-out="0"]'); await pg.wait_for_timeout(300); q = await pg.evaluate("PMTravelUI.state.plan.pts.map(p => [p.lat, p.lon])"); ok(len(q) == 2 and abs(q[1][1] - at(1500, 700)[1]) < 1e-4, f'{lang}: a press makes it the route {q}')
            # the signal: nothing is claimed before it was measured
            await sheet('cover'); s = await text(); ok(re.search('Nothing was measured|עדיין לא נמדד', s) is not None and not any('mobile_phone' in a for a in asked), f'{lang}: nothing measured, nothing asked'); await pg.click('[data-rd-masts]'); await pg.wait_for_function("document.querySelector('[data-rd-mast]') && document.querySelector('[data-rd-spot]')", timeout=30000); s = await text()
            ok('Net One' in s and re.search('The ground is in between|הקרקע מפרידה', s) is not None and re.search('hides all|מסתירה את כולם', s) is not None, f'{lang}: the ridge hides the mast, and a place that sees it {s[:420]}'); await fine('cover')
            # what was measured
            await pg.evaluate("([a, o]) => { localStorage.setItem('pm-cover', JSON.stringify([['1,1', a, o, 'lte', 'Net One', -101, Date.now() - 36e5], ['1,2', a, o + .02, '', '', null, Date.now()]])); localStorage.setItem('pm-travel-overlays', JSON.stringify({ ...JSON.parse(localStorage.getItem('pm-travel-overlays') || '{}'), cover: true })); }", list(at(900, 300)))
            await pg.reload(); await pg.wait_for_timeout(900); await sheet('cover'); s = await text(); ok(re.search('3 (of|מתוך) 4', s) is not None and '-101' in s, f'{lang}: a place that had a signal {s[:200]}'); await fine('cover-had')
            # the route for no signal
            await pg.evaluate("([a, c]) => { const P = PMTravelUI.state.plan; P.pts = [{lat: a[0], lon: a[1]}, {lat: c[0], lon: c[1]}]; }", [list(at(60, -1400)), list(at(60, 2000))]); await sheet('pack'); await pg.wait_for_timeout(500); s = await text(); ok('E5_' not in s and 'W75_N40' in s and len(re.findall('not on the phone|לא בטלפון', s)) >= 4, f'{lang}: what is missing {s[:300]}'); await fine('pack')
            await pg.click('[data-rd-pack]'); await pg.wait_for_function("/Done|הסתיים|Did not|לא הגיעו/.test(document.getElementById('tv-map-drawer').innerText) && !document.querySelector('[data-rd-pack]').disabled", timeout=60000); s = await text(); ok(s.count('✓') >= 4 and await pg.evaluate("__tiles.length") == 1, f'{lang}: all of it in one press {s[:420]}'); await fine('packed')
            await pg.evaluate("__has = ['W75_N40']"); await sheet('ages'); await pg.wait_for_timeout(600); s = await text(); ok(re.search('Area|אזור', s) is not None and re.search('just now|ממש עכשיו', s) is not None and 'W75_N40' in s, f'{lang}: how old it is {s[:400]}'); await fine('ages')
            await sheet('slice', list(at(3000, 100))); await idle(BUSY); s = await text(); ok(re.search('hides it|מסתירה אותה', s) is not None and await pg.locator('.tv-prof svg').count() == 1, f'{lang}: the ridge between {s[:200]}'); await fine('slice')
            await sheet('aim', list(at(1500, 0))); await pg.fill('#rd-err', '5'); await pg.dispatch_event('#rd-err', 'change'); await pg.click('[data-rd-aim]'); await idle(BUSY); s = await text(); ok('East Street' in s and re.search('turn left|פנה שמאלה', s) is not None, f'{lang}: aiming off at the street {s[:400]}'); await fine('aim')
            # fuel along the route, and the longest stretch with none
            await sheet('fuel'); await pg.click('[data-rd-fuel]'); await idle(BUSY); s = await text(); ok('Oil & Co' in s and '24/7' in s and 'CCS2' not in s, f'{lang}: fuel {s[:300]}'); await pg.click('[data-rd-fk=ev]'); s = await text(); ok('CCS2' in s and '150 kW' in s, f'{lang}: charging {s[:300]}'); await fine('fuel')
            # on a trail: one landmark, and the height
            brg = math.degrees(math.atan2(-1000 - 60, 900 - 300)) % 360; await pg.evaluate("([a, d]) => { PMTravelUI.state.marks = [{ lat: a[0], lon: a[1], brg: d }]; }", [list(at(-1000, 900)), brg]); await sheet('trailfix'); await pg.click('[data-rd-brg]'); await idle(BUSY); s = await text(); ok('Ridge Trail' in s, f'{lang}: one bearing crosses the trail {s[:400]}')
            await pg.click('[data-rd-zero]'); await pg.wait_for_timeout(900); s = await text(); ok(re.search('Set:|נקבע', s) is not None, f'{lang}: the barometer is set'); await pg.click('[data-rd-high]'); await idle(BUSY); s = await text(); ok(await pg.locator('[data-rd-fhere^=h]').count() >= 1, f'{lang}: a stretch at that height {s[-500:]}'); await fine('trailfix')
            # the sun at noon in July stands in the south; its shadow points north
            await pg.evaluate("PMTravelUI.state.marks = []"); await sheet('sun'); s = await text(); d = int(re.search(r'(\d+)°', s)[1]); ok(d < 30 or d > 290, f'{lang}: the shadow points to {d}'); await fine('sun')
            # the GPS against the ground, and a failure put in on purpose: it is noticed, and nothing of it is kept
            await sheet('check'); await pg.click('[data-rd-chk]'); await idle(BUSY); s = await text(); ok(re.search('fits|מתאים|under the ground|מתחת לקרקע', s) is not None, f'{lang}: the height is compared {s[:260]}'); await fine('check'); was = await pg.evaluate("localStorage['pm-last-fix']"); await pg.click('[data-rd-pr=leap]'); await pg.wait_for_timeout(100)
            for i in range(24): await pg.clock.fast_forward(1000); await fix()
            await pg.wait_for_timeout(300); await pg.clock.fast_forward(1000); s = await text(); ok(re.search('Noticed after|הובחן אחרי', s) is not None, f'{lang}: the jump is noticed {s[:200]}'); await fine('practice'); ok(re.search('PRACTICE|תרגול', await text('#tv-map-chips')) is not None, f'{lang}: the map says that it is a practice'); ok(json.loads(await pg.evaluate("localStorage['pm-last-fix']"))['lon'] == json.loads(was)['lon'], f'{lang}: the wrong place is not kept')
            await pg.click('[data-rd-prx]'); await fix(); await pg.wait_for_timeout(200); ok(await pg.evaluate("Math.abs(PMTravelUI.baseSpot().lon - %s) < 1e-6 && !document.querySelector('#tv-trust')" % LO), f'{lang}: after it all is as before')
            # tides: the station where there is one, and a model elsewhere
            await sheet('tide'); await pg.wait_for_timeout(700); s = await text(); ok('Old Pier' in s and re.search('is rising|עולים', s) is not None and '2:10' in s or '14:10' in s, f'{lang}: the tide {s[:260]}'); await fine('tide'); await sheet('tide', [48.65, -2.03]); await pg.wait_for_timeout(700); s = await text(); ok('Old Pier' not in s and 'Open-Meteo' in s and len(re.findall('High water|גאות', s)) >= 3, f'{lang}: abroad, the model {s[:260]}')
            # the river, landmarks, and the layers of the world
            await sheet('river', list(at(-600, 0))); await pg.wait_for_timeout(900); s = await text(); ok(re.search('will rise|צפוי לעלות', s) is not None and await pg.locator('.rd-river>div').count() == 10, f'{lang}: the river {s[:300]}'); await fine('river')
            await pg.evaluate("Object.assign(%s, {marks: [], follow: true, pick: null, mapDrawer: 'tall'}); PMTravelUI.render()" % S); await pg.click('[data-rd-tall]'); await idle(BUSY); s = await text(); ok(s.index('Old Tank') < s.index('Far Top'), f'{lang}: what can be seen comes first {s[:400]}'); await pg.click('[data-rd-see1="0"]'); ok(await pg.evaluate("%s.marks.length" % S) == 1, f'{lang}: taken as a landmark'); await fine('tall'); await pg.evaluate("%s.marks = []" % S)
            await pg.evaluate("Object.assign(%s.ov, {months: true, heat: true, trees: true}); %s.mapDrawer = 'layers'; PMTravelUI.render()" % (S, S)); await pg.wait_for_timeout(500); ok('2026-06-30' in await text('[data-tv-say=heat]') and 'JRC' in await text('[data-tv-say=months]'), f'{lang}: the day and the source of each'); await fine('layers'); await pg.evaluate("Object.assign(%s.ov, {months: false, heat: false, trees: false})" % S)
            # a mark with a photo, a note and an end
            await pg.evaluate("([a, o]) => { PMTravelUI.state.waypoints = [{ id: 'w1', name: 'Spring', sym: 'water', lat: a, lon: o, t: Date.now() - 864e5 }]; PMTravelUI.state.pick = null; PMTravelUI.state.mapDrawer = 'waypoints'; showTab('travel/map', true); PMTravelUI.render(); }", list(at(100, 200))); await pg.click('[data-rd-mark=w1]'); await pg.wait_for_timeout(200); await pg.set_input_files('#rd-pic', {'name': 'a.png', 'mimeType': 'image/png', 'buffer': PIC}); await pg.wait_for_timeout(600); await pg.fill('#rd-note', 'Dry in August'); await pg.dispatch_event('#rd-note', 'change'); await pg.click('[data-rd-until="6"]'); await pg.wait_for_timeout(200); await fine('mark')
            q = await pg.evaluate("(() => { const w = PMTravelUI.state.waypoints[0]; return [w.pic, w.note, w.until - Date.now()]; })()"); ok(q[0] and q[1] == 'Dry in August' and abs(q[2] - 216e5) < 5000, f'{lang}: kept with the mark {q}'); await pg.evaluate("PMTravelUI.state.waypoints[0].until = Date.now() - 1000; PMTravelUI.render()"); ok(re.search('run out|פג', await text()) is not None, f'{lang}: it ran out, and says so')
            # paper
            await pg.evaluate("PMTravelUI.state.waypoints[0].until = 0"); await sheet('print'); await fine('print'); await pg.click('[data-rd-print]'); await pg.wait_for_function("__printed.length || document.querySelector('#tv-map-drawer .tv-late')", timeout=40000); q = await pg.evaluate("__printed"); ok(q and q[0][1], f'{lang}: it goes to the printer {q} {(await text())[-200:]}')
            await pg.emulate_media(media='print'); q = await pg.evaluate("(() => { const m = document.querySelector('#rd-paper .rd-map').getBoundingClientRect(), i = document.querySelector('#rd-paper i').getBoundingClientRect(); return [m.width / 96 * 25.4, i.width / 96 * 25.4, document.querySelector('#rd-paper .rd-foot').innerText]; })()"); ok(abs(q[0] - 190) < .5 and 10 < q[1] < 64 and not re.search('undefined|NaN', q[2]), f'{lang}: its size on paper {q}')
            if SHOTS: await pg.pdf(path=f'{SHOTS}/{lang}-paper.pdf', prefer_css_page_size=True, print_background=True)
            await pg.emulate_media(media='screen'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
