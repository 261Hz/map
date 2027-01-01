"""A phone where the GPS is false or drowned: what the map goes by, and what it says.
Run after npm run build: python3 tools/ui-tests/trust.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
# A position from every source: where the phone's own is, where GPS is, where Wi-Fi is (or none)
SAY = """([fix, net, late]) => { const now = Date.now(); if (net) __tell('source', {k:'network', lat:net[0], lon:net[1], acc:35, t:now});
  if (fix) { __tell('source', {k:'gps', lat:fix[0], lon:fix[1], acc:5, t:now + (late || 0) * 1000}); PMTravelUI.onFix({lat:fix[0], lon:fix[1], alt:10, acc:5, speed:1, bearing:71, t:now}); } PMTravelUI.render(); }"""
HOME_AT, WIFI, FALSE = [42.6512, -74.1785], [42.6514, -74.1787], [40.0, -75.2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            # the permission was given before, and the phone's watch is counted
            await pg.add_init_script("Capacitor.Plugins.Geolocation = {checkPermissions: async () => ({location:'granted'})}; window.__watch = 0; navigator.geolocation.watchPosition = () => { __watch++; return 7; };")
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE))
            await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(1000)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def tell(*a): await pg.evaluate(SAY, list(a)); await pg.wait_for_timeout(500)
            spot = lambda: pg.evaluate("PMTravelUI.baseSpot()")
            ok(await pg.evaluate('__watch') == 1, f'{lang}: the live position begins with the map, once, and no button is pressed')
            await tell(HOME_AT, WIFI); ok(await pg.locator('#tv-trust').count() == 0 and not (await spot()).get('saved'), f'{lang}: all agree and nothing is said')
            # false: 130 km away
            await tell(FALSE, WIFI); q = await spot(); ok(q.get('net') and abs(q['lat'] - WIFI[0]) < 1e-6, f'{lang}: the map stays, by Wi-Fi'); ok(await pg.locator('#tv-trust').count() == 1, f'{lang}: said: {await text("#tv-map-chips")}'); await shot('false')
            ok(await pg.evaluate("Math.abs(JSON.parse(localStorage['pm-last-fix']).lat - 42.6512) < 1e-6"), f'{lang}: the false place is not kept as the last good one')
            await pg.click('#tv-trust'); await pg.wait_for_timeout(700); s = await text('#ps-rows'); ok(re.search('Differences found|נמצאו הפרשים', s) is not None, f'{lang}: the page says why: {s[:160]}'); ok(not await pg.evaluate(LOOK), f'{lang}: it fits {await pg.evaluate(LOOK)}'); await shot('false-page')
            await pg.click('#ps-believe'); await pg.wait_for_timeout(500); q = await spot(); ok(abs(q['lat'] - FALSE[0]) < 1e-6, f'{lang}: overruled by the user'); await pg.click('#ps-believe'); await pg.wait_for_timeout(300); ok((await spot()).get('net'), f'{lang}: and back')
            await pg.evaluate("showTab('travel/map', true)"); await tell(HOME_AT, WIFI); ok(await pg.locator('#tv-trust').count() == 0 and not (await spot()).get('saved'), f'{lang}: the GPS is true again')
            # the same with no Wi-Fi: the last place is held
            await pg.evaluate("delete PMTravelUI.state.sources.network"); await tell(FALSE, None); q = await spot(); ok(q.get('last') and abs(q['lat'] - HOME_AT[0]) < 1e-6, f'{lang}: with no Wi-Fi the last good place is held'); await shot('false-last')
            await tell(HOME_AT, None); ok(not (await spot()).get('saved'), f'{lang}: back')
            # drowned: the gain and the strength fall together, then nothing comes
            await pg.evaluate("for (let i = 0; i < 70; i++) { const j = i >= 60, meas = [2, 5, 12, 25].map(id => ({c:1, id, mhz:1575.42, cn0:(j ? 22 : 36) + i % 3 * .3, agc:(j ? 27 : 40) + i % 2 * .2, state:8, adrState:0})); __tell('meas', {meas, clock:{}}); }"); await pg.evaluate("PMTravelUI.render()"); await pg.wait_for_timeout(300)
            ok(re.search('interference|הפרעה', await text('#tv-map-chips')) is not None, f'{lang}: interference: {await text("#tv-map-chips")}')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
