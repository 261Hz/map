"""Inside a building: the plan of a floor, a room by its number, and the floor by the barometer.
Run after npm run build: python3 tools/ui-tests/indoor.py. With SHOTS=folder it leaves pictures there."""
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
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-i-{n}.png')
            def sq(i, x, y, w, h, tags): return {'type': 'way', 'id': i, 'tags': tags, 'geometry': [{'lat': 41.2 + (y + b) / 111195, 'lon': -74 + (x + a) / 83670} for a, b in ((0, 0), (w, 0), (w, h), (0, h), (0, 0))]}
            PLAN = [sq(1, -30, -20, 60, 40, {'building': 'yes', 'building:levels': '3', 'height': '12'}), sq(2, -30, -3, 60, 6, {'indoor': 'corridor', 'level': '0;1;2'}), sq(3, -30, 3, 20, 17, {'indoor': 'room', 'level': '0', 'name': 'Lobby'}), sq(4, 0, 3, 20, 17, {'indoor': 'room', 'level': '2', 'ref': '2.14'}), sq(5, -30, -20, 20, 17, {'indoor': 'room', 'level': '2', 'ref': '2.20'}), {'type': 'node', 'id': 6, 'lat': 41.2, 'lon': -74.0002, 'tags': {'highway': 'elevator', 'level': '0-2'}}]
            async def osm(r): await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'elements': PLAN if 'indoor' in unquote(r.request.url) else []}))
            await cx.route('**/api/interpreter*', osm); await pg.evaluate("() => { window.__p = 1013.25; Capacitor.Plugins.Barometer.read = async () => ({hPa: __p, time: Date.now()}); Object.assign(PMTravelUI.state, {mapDrawer:'inside', zoom:19, follow:false, byHand:true, panLat:41.2, panLon:-74}); showTab('travel/map', true); PMTravelUI.render(); }")
            await pg.wait_for_timeout(1500); ok(await pg.locator('[data-in-f]').count() == 3, f'{lang}: three floors'); await shot('ground'); await pg.click('#in-set'); await pg.wait_for_timeout(200)
            # eight meters up: the third floor of a building of 12 m and three floors
            await pg.evaluate("__p = 1013.25 * (1 - .0065 * 8 / 288.15) ** 5.2559"); await pg.wait_for_timeout(21000); s = await pg.inner_text('#in-now'); ok(re.search(r'\b2\b', s) is not None and await pg.get_attribute('[data-in-f="2"]', 'aria-pressed') == 'true', f'{lang}: the floor follows: {s!r}')
            await pg.fill('#in-word', '2.1'); ok(await pg.locator('[data-in-show]').count() == 1, f'{lang}: one room'); await pg.click('[data-in-show]'); await pg.wait_for_timeout(500); await shot('room')
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f'{lang}: nothing runs out'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
