"""The voice on the way, the one row it leaves under the map, and the compass that points at nothing until it is asked to. A pretended drive on made-up roads.
Run after npm run build: python3 tools/ui-tests/voice.py. With SHOTS=folder it leaves pictures there."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ahead.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ahead.py')))
VOICE = "window.__voice = []; Capacitor.Plugins.Speech = { say: async q => { if (window.__mute) throw new Error('no voice'); __voice.push(...q.list); }, stop: async () => { __voice.push('stop'); }, addListener: async () => {} };"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he', 'ar'):
            errs = []; pg = await b.new_page(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/Chicago'); pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            A, B = DM.P(300, 0), DM.P(9500, 2000)
            await pg.add_init_script(MOCK + VOICE); await pg.add_init_script("window.__noWelcome = 1; const _n = Date.now.bind(Date); window.__off = 0; Date.now = () => _n() + window.__off; localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Plain',lat:40,lon:-90,elev:20,tz:'America/Chicago'},opt:{bld:'0'}})); localStorage.setItem('pm-travel-overlays', JSON.stringify({prov:true,sun:true})); localStorage.setItem('pm-travel-plan', JSON.stringify({pts:[{lat:%f,lon:%f},{lat:%f,lon:%f}],mode:'car',snap:true}))" % (lang, *A, *B))
            shot = lambda n: pg.screenshot(path=f'{OUT}/voice_{n}_{lang}.png') if OUT else asyncio.sleep(0)
            async def fix(x, y=0, v=20, brg=90):
                await pg.evaluate("([la,lo,v,b]) => PMTravelUI.onFix({lat:la, lon:lo, acc:5, speed:v, bearing:b, t:Date.now()})", [*DM.P(x, y), v, brg]); await pg.wait_for_timeout(60)
            async def said(): return [x for x in await pg.evaluate('__voice.splice(0)') if x != 'stop']
            await pg.route('**/*', route); await pg.goto('file://' + os.path.abspath(HERE + '/../../www/index.html')); await pg.wait_for_timeout(1200)
            # the compass, with no goal: no arrow, until the sun is chosen, and none again after a second tap
            await pg.evaluate("window.__sun = (t => { const d = new Date(t); d.setUTCHours(18, 0, 0, 0); return d - t; })(Date.now()); window.__off = window.__sun; showTab('travel/compass', true)"); await pg.wait_for_timeout(500); await pg.evaluate("Object.assign(PMTravelUI.state.ori, {on:true, heading:42}); PMTravelUI.render()"); await pg.wait_for_timeout(300)
            # the route of the test is not followed yet, so it is no goal
            ok(await pg.locator('[data-tv-to=sun]').count() == 1 and await pg.locator('[data-tv-to][aria-pressed=true]').count() == 0 and not (await pg.inner_text('#tv-cmp-turn')).strip(), f'{lang}: the compass points at nothing by itself'); await shot('compass')
            await pg.click('[data-tv-to=sun]'); await pg.wait_for_timeout(300); ok(await pg.locator('[data-tv-to=sun][aria-pressed=true]').count() == 1 and (await pg.inner_text('#tv-cmp-turn')).strip() != '', f'{lang}: the sun when it is chosen'); await pg.click('[data-tv-to=sun]'); await pg.wait_for_timeout(200); ok(await pg.locator('[data-tv-to][aria-pressed=true]').count() == 0, f'{lang}: and not after a second tap')
            # the drive: Road A east, a link north, Road B east
            await pg.evaluate("showTab('travel/map', true); PMTravelUI.planRun()"); await pg.wait_for_function("() => { const P = PMTravelUI.state.plan; return !P.busy && !!P.pts[1]?.steps?.length; }", timeout=20000); await fix(310); await pg.wait_for_timeout(300)
            st = await pg.evaluate("PMTravelUI.state.plan.pts[1].steps.map(s => [s.name, Math.round(s.m), s.turn])"); print('   ', st); turn = 300 + st[0][1]
            await pg.evaluate("PMTravelUI.state.zoom = 19"); await said(); await pg.click('#tv-plan-go'); await pg.wait_for_timeout(1200); await fix(330); v = await said(); ok(v == ['Head east on Road A.'], f'{lang}: how it begins {v}')
            z = await pg.evaluate("[PMTravelUI.state.zoom, document.getElementById('tv-map').getBoundingClientRect().height / innerHeight]"); ok(z[0] < 19, f'{lang}: the map goes out from 19 to {z[0]}'); ok(z[1] > .8, f'{lang}: the map has {z[1]:.0%} of the screen'); ok(await pg.locator('#tv-key').count() == 0, f'{lang}: the circles are away')
            await shot('drive'); ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.tv-nav button')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width >= 40 && r.height >= 40; })"), f'{lang}: the row fits')
            x = 400; log = []
            while x < turn - 10:
                await fix(x); log += [(turn - x, q) for q in await said()]; x += 20; await pg.evaluate('window.__off += 1000')
            side = 'left'; ok(len(log) == 2 and re.match(r'In [\d.]+ (feet|miles?|meters), turn left onto Link', log[0][1]) is not None and 500 < log[0][0] <= 600 and re.match(r'Turn left onto Link', log[1][1]) is not None and 100 < log[1][0] <= 160, f'{lang}: the turn, early and just before {log}')
            # at a stop the way driven is kept, though the compass says 42
            await pg.evaluate("PMTravelUI.onFix({lat:PMTravelUI.state.fix.lat, lon:PMTravelUI.state.fix.lon, acc:5, speed:0, t:Date.now()}); Object.assign(PMTravelUI.state.ori, {on:true, heading:42}); PMTravelUI.state.posPart = 'dir'; showTab('travel/position', true)"); await pg.wait_for_timeout(400); q = await pg.inner_text('#travelbox')
            ok(re.search(r'\b90°', q) is not None and re.search('kept by the gyroscope|נשמר בג׳ירוסקופ|يحفظه الجيروسكوب', q) is not None, f'{lang}: standing, the direction stays {q[:160]!r}'); await pg.evaluate("showTab('travel/map', true)"); await pg.wait_for_timeout(300); await said()
            # the details are behind the row, and the layers come back with them
            await pg.click('#tv-nav-open'); await pg.wait_for_timeout(200); ok(await pg.locator('#tv-map-stats').count() == 1 and await pg.locator('#tv-map-more').count() == 1, f'{lang}: the details open'); await shot('open'); await pg.click('#tv-nav-open'); await pg.wait_for_timeout(200)
            # switched off it is silent, and switched on it says what comes
            await pg.click('#tv-nav-voice'); await said(); ok(await pg.evaluate("localStorage.getItem('pm-travel-voice')") == 'false', f'{lang}: silence is remembered'); await pg.click('#tv-nav-voice'); await pg.wait_for_timeout(200); v = await said(); ok(len(v) == 1 and 'turn left onto Link' in v[0], f'{lang}: on again {v}')
            # no position for half a minute, and then one
            await pg.evaluate('window.__off += 31000'); await pg.wait_for_timeout(1500); await pg.evaluate('window.__off += 3000'); await pg.wait_for_timeout(1500); v = await said(); ok(v == ['No GPS. Turn directions are paused.'], f'{lang}: no GPS {v}')
            await fix(turn, 30, 10, 0); await pg.wait_for_timeout(4500); v = await said(); ok('The GPS is back.' in v, f'{lang}: and back {v}')
            # a missed turn by car
            await said()
            for i in range(5): await pg.evaluate('window.__off += 3000'); await fix(turn + 100 + i * 60)
            await pg.wait_for_timeout(300); v = await said(); ok(v[:1] == ['Finding the way again.'] and not any('straight line' in q for q in v), f'{lang}: off the way by car {v}')
            await pg.evaluate('window.__mute = true'); await pg.click('#tv-nav-voice'); await pg.click('#tv-nav-voice'); await pg.wait_for_timeout(500); ok(not errs, f'{lang}: a phone with no voice makes no error {errs[:2]}')
            await pg.click('#tv-nav-x'); await pg.wait_for_timeout(1300); await said(); await pg.wait_for_timeout(1200); ok(await said() == [] and not errs, f'{lang}: stopped, it is silent {errs[:2]}'); await pg.close()
        await b.close(); print('failures:', bad); sys.exit(bad > 0)
if __name__ == '__main__': asyncio.run(main())
