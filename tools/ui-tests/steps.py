"""The position by steps on a pretended phone: allowed by a button, followed without GPS, and begun again at a place that the user sets.
Run after npm run build: python3 tools/ui-tests/steps.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
STEPS = """{ let yes = false; const L = {}; window.__steps = (n, d) => (L[n] || []).forEach(f => f(d)); const say = async () => ({available:true, allowed:yes});
  Capacitor.Plugins.Steps = { status: say, ask: async () => { yes = true; return say(); }, start: async () => { window.__started = (window.__started || 0) + 1; }, addListener: async (n, f) => { (L[n] ||= []).push(f); return {remove: async () => {}}; } };
  // walks: the clock goes on half a second with each step, and the phone's own compass tells the direction
  const real = Date.now; let add = 0; Date.now = () => real() + add; window.__later = ms => { add += ms; };
  window.__walk = (n, h) => { for (let i = 0; i < n; i++) { add += 500; window.__tell('orientation', { heading: h, declination: -12.6, declState: 'applied', headingError: 6 }); window.__steps('step', { t: Date.now() }); } PMTravelUI.render(); }; }"""
FIXED = "PMTravelUI.onFix({lat:42.6512,lon:-74.1785,alt:10,acc:4,speed:1.2,bearing:71,t:Date.now()}); PMTravelUI.render()"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + STEPS)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE))
            await pg.add_init_script("try { localStorage.setItem('pm-pick-all', 'true'); } catch (e) {}"); await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(1000)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            spot = lambda: pg.evaluate("PMTravelUI.baseSpot()"); away = lambda: pg.evaluate("(() => { const a = {lat:42.6512,lon:-74.1785}, b = PMTravelUI.baseSpot(); return [PMTravel.meters(a, b), PMTravel.bearingTo(a, b)]; })()")
            ok(not await pg.evaluate('window.__started'), f'{lang}: no steps before they are allowed')
            await pg.evaluate(FIXED); await pg.evaluate("showTab('travel/position', true)"); await pg.wait_for_timeout(300); await pg.click('#ps-steps'); await pg.wait_for_timeout(300); ok(await pg.evaluate('window.__started') == 1 and await pg.locator('#ps-steps').count() == 0, f'{lang}: allowed by the button')
            await pg.evaluate("showTab('travel/map', true)"); await pg.wait_for_timeout(200)
            # no step length: the last position stays
            await pg.evaluate(FIXED); await pg.evaluate("__walk(100, 90)"); await pg.wait_for_timeout(400); q = await spot(); ok(q.get('last') and 'steps' not in q, f'{lang}: with no step length nothing is made up')
            # his own pace count, 62.5 paces to 100 m would be 80 cm; 50 is one meter
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'card'; PMTravelUI.render()"); await pg.fill('#cd-pace', '50'); await pg.press('#cd-pace', 'Tab'); await pg.wait_for_timeout(300); await pg.click('#tv-drawer-x')
            m, a = await away(); ok(abs(m - 100) < 1 and abs(a - 90) < 1, f'{lang}: 100 steps of a meter, east: {m:.1f} m, {a:.0f}'); await pg.evaluate("__walk(100, 0)"); await pg.wait_for_timeout(500); m, a = await away(); ok(abs(m - 141.4) < 1.5 and abs(a - 45) < 1, f'{lang}: then 100 north: {m:.1f} m, {a:.0f}')
            q = await spot(); s = await text('#tv-bysteps'); ok(q['steps'] == 200 and '±' in s and q['acc'] > 20 and q['speed'] is None, f'{lang}: said, with its error: {s}'); await shot('steps')
            before = q['acc']; await pg.evaluate("__steps('missed', {n: 40}); PMTravelUI.render()"); q = await spot(); ok(abs(q['acc'] - before - 40.8) < .5 and q['blind'] == 40, f'{lang}: 40 steps with the screen off widen it by 40 m')
            await pg.evaluate("showTab('travel/position', true)"); await pg.wait_for_timeout(700); s = await text('#ps-rows'); ok('240' in s and '40' in s, f'{lang}: the page tells'); ok(not await pg.evaluate(LOOK), f'{lang}: it fits {await pg.evaluate(LOOK)}')
            await pg.evaluate("[...document.querySelectorAll('#ps-rows h3')][1].scrollIntoView()"); await shot('steps-page')
            # he knows where he stands
            await pg.evaluate("showTab('travel/map', true)"); await pg.evaluate("PMTravelUI.state.pick = {lat:42.6550, lon:-74.1750}; PMTravelUI.render()"); await pg.wait_for_timeout(200); ok(not await pg.evaluate(LOOK), f'{lang}: the sheet fits'); await shot('stand'); await pg.click('#tv-pick-stand'); await pg.wait_for_timeout(300)
            q = await spot(); ok(q['lat'] == 42.655 and q['steps'] == 0, f'{lang}: begun again where he says: {await text("#tv-bysteps")}'); await pg.evaluate("__walk(50, 180)"); await pg.wait_for_timeout(300); q = await spot(); ok(abs((42.655 - q['lat']) * 111195 - 50) < 1, f'{lang}: and on from there')
            # and the GPS is back
            await pg.evaluate(FIXED); await pg.wait_for_timeout(500); ok(not (await spot()).get('saved') and await pg.locator('#tv-bysteps').count() == 0, f'{lang}: the GPS is back')
            # a car: steps are not used after it
            await pg.evaluate("PMTravelUI.onFix({lat:42.6512,lon:-74.1785,alt:10,acc:4,speed:14,bearing:71,t:Date.now()+1000}); __later(1000); __walk(80, 90)"); await pg.wait_for_timeout(300); q = await spot(); ok(q.get('last') and 'steps' not in q, f'{lang}: nothing by steps after a ride')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
