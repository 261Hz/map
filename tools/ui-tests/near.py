"""The card "What is coming", the sheets and their three heights, and the page More looked through by name.
Run after npm run build: python3 tools/ui-tests/near.py. With SHOTS=folder it leaves pictures there."""
import json, os, re
from urllib.parse import unquote
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/tools.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/tools.py'), 1))
S = 'PMTravelUI.state'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he', 'ar'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York', has_touch=True); pg = await cx.new_page(); errs = []; asked = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER + PHONE); await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test',lat:41.2,lon:-74.0,elev:20,tz:'America/New_York'}}));" % lang)
            await cx.route('**/*', route); await pg.goto('file://' + os.path.abspath(HERE + '/../../www/index.html')); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-n-{n}.png')
            # going north at 50 km/h: a light 100 m on, a bump after it, a railway; one light on the next street is not told
            at = lambda i, x, y, tags: {'type': 'node', 'id': i, 'lat': 41.2 + y / 111195, 'lon': -74 + x / 83670, 'tags': tags}
            NODES = [at(1, 2, 100, {'highway': 'traffic_signals'}), at(2, 60, 90, {'highway': 'traffic_signals'}), at(3, -3, 140, {'traffic_calming': 'hump'}), at(4, 0, 160, {'railway': 'level_crossing'})]
            async def osm(r):
                u = unquote(r.request.url)
                if 'traffic_calming' in u: asked.append(u)
                await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'elements': NODES + [{'type': 'way', 'id': 77, 'tags': {'highway': 'construction', 'name': 'New Ring'}, 'geometry': [{'lat': 41.205, 'lon': -74.01}, {'lat': 41.21, 'lon': -74.01}]}] if 'traffic_calming' in u else []}))
            await cx.route('**/api/interpreter*', osm)
            async def tom(r): await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'incidents': [{'type': 'Feature', 'geometry': {'type': 'LineString', 'coordinates': [[-74, 41.203], [-74, 41.206]]}, 'properties': {'id': 'a', 'iconCategory': 8, 'startTime': '2026-12-31T10:00:00Z', 'endTime': None, 'from': 'X', 'to': 'Y', 'roadNumbers': [], 'events': [{'description': 'Burst pipe'}]}}]}))
            await cx.route('**/incidentDetails*', tom)
            await pg.evaluate("() => { window.__go = () => PMTravelUI.onFix({lat:41.2, lon:-74, acc:5, t:Date.now(), speed:14, bearing:0, alt:30}); showTab('travel/map', true); __go(); }")
            await pg.wait_for_timeout(600); await pg.evaluate('__go()'); await pg.wait_for_timeout(600); await pg.evaluate("__go(); PMTravelUI.render()"); await pg.wait_for_timeout(300)
            n = await pg.locator('#tv-coming .nr').count(); s = await pg.inner_text('#tv-coming'); ok(n >= 2 and re.search(r'7', s) is not None, f'{lang}: two lines, the light in 7 s: {s!r}'); await shot('card')
            ok(len(asked) == 1 and '(41.18,-74.02,41.22,-73.98)' in asked[0], f'{lang}: asked once, for a rounded box {len(asked)}'); h = (await pg.locator('#tv-map').bounding_box())['height']; ok(h > 380, f'{lang}: the map has most of the screen ({h})')
            # the card of a point: more than half of the screen stays map, the handle makes it low and high
            await pg.evaluate("Object.assign(%s, {pick:{lat:41.19, lon:-74.001}}); PMTravelUI.render()" % S); await pg.wait_for_timeout(500); box = lambda q: pg.locator(q).bounding_box(); h = (await box('#tv-map'))['height']; ok(h >= 700 * .5, f'{lang}: map over the card of a point {h}'); xy = await pg.evaluate("PMTravelUI.state.toPx(41.19, -74.001)"); ok(20 < xy[1] < h - 20, f'{lang}: and the point is seen {xy}'); await shot('pick')
            g = await box('#tv-grab'); ok(g['height'] >= 44, f'{lang}: a handle for a finger'); await pg.click('#tv-grab'); await pg.wait_for_timeout(200); ok((await box('#tv-map'))['height'] < 200, f'{lang}: high'); await pg.click('#tv-grab'); await pg.wait_for_timeout(200)
            g = await box('#tv-grab'); await pg.mouse.move(g['x'] + 50, g['y'] + 12); await pg.mouse.down(); await pg.mouse.move(g['x'] + 50, g['y'] + 120, steps=4); await pg.mouse.move(g['x'] + 50, g['y'] + 200, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(200); ok((await box('#tv-map'))['height'] > 480 and await pg.locator('#tv-pick-go').is_visible(), f'{lang}: pulled down, the map is large and Go is still there {(await box("#tv-map"))["height"]}'); await shot('low')
            await pg.click('#tv-pick-x'); await pg.wait_for_timeout(200)
            # the sheet says what it cannot do
            await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(300); await shot('more'); await pg.fill('#tv-hubq', {'en': 'storm', 'he': 'zzz', 'ar': 'zzz'}[lang]); ok(await pg.locator('#tv-hubnone').is_visible(), f'{lang}: no such tool'); await pg.fill('#tv-hubq', {'en': 'coming', 'he': 'מתקרב', 'ar': 'يقترب'}[lang]); ok(await pg.locator('[data-hub] button:visible').count() == 1, f'{lang}: found by name'); await pg.click('[data-tv-open=coming]'); await pg.wait_for_timeout(400); await shot('sheet')
            s = await pg.inner_text('#tv-map-drawer'); ok('New Ring' in s and 'TomTom' in s, f'{lang}: a road being built, and what live closures need: {s[:300]!r}')
            await pg.add_init_script("localStorage.setItem('pm-tomtom', 'k')"); await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate("window.__go = () => PMTravelUI.onFix({lat:41.2, lon:-74, acc:5, t:Date.now(), speed:14, bearing:0, alt:30}); showTab('travel/map', true); __go()"); 
            for k in range(12):
                await pg.wait_for_timeout(700); await pg.evaluate("__go()"); s = await pg.inner_text('#tv-coming')
                if {'en': 'Road closed', 'he': 'דרך סגורה', 'ar': 'طريق مغلق'}[lang] in s: break
            print(f'{lang}: told after {k + 1} looks'); ok({'en': 'Road closed', 'he': 'דרך סגורה', 'ar': 'طريق مغلق'}[lang] in s, f'{lang}: a closed road ahead is told: {s!r}'); await shot('closed')
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'coming'; PMTravelUI.render()"); await pg.wait_for_timeout(400); ok('Burst pipe' in await pg.inner_text('#tv-map-drawer'), f'{lang}: with its reason'); await shot('blocked')
            await pg.click('[data-nr-on]'); await pg.click('#tv-drawer-x'); await pg.evaluate("showTab('travel/map', true); __go()"); await pg.wait_for_timeout(400); ok(await pg.locator('#tv-coming .nr').count() == 0, f'{lang}: switched off')
            # searching for someone, from far out: the sheet stays and the lines are on the screen
            await pg.evaluate("Object.assign(%s, {zoom:5, mapDrawer:'seek'}); PMTravelUI.render()" % S); await pg.wait_for_timeout(200); await pg.click('#fd-qmid'); await pg.wait_for_timeout(500); await pg.click('[data-fd-qago="60"]'); await pg.wait_for_timeout(500); z = await pg.evaluate(S + '.zoom'); ok(z > 11 and await pg.locator('#fd-quse').count() == 1, f'{lang}: the search is on the screen, zoom {z}'); await shot('seek')
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f'{lang}: nothing runs out'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
