"""Two maps moved each by itself, the units, what stands under the map, and the compass over it.
Run after npm run build: python3 tools/ui-tests/view.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',opt:{units:'us'},loc:{lat:41.2,lon:-74,name:'Here',tz:'America/New_York'}}));" % lang); await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(800)
            async def shot(n):
                if SHOTS: await pg.wait_for_timeout(200); await pg.screenshot(path=f'{SHOTS}/{lang}-v-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            S = 'PMTravelUI.state'; fix = "PMTravelUI.onFix({lat:41.2, lon:-74, alt:300, acc:6, speed:10, bearing:90, t:Date.now()}); PMTravelUI.state.ori.on = true; PMTravelUI.state.ori.heading = 120; PMTravelUI.render()"
            await pg.evaluate("showTab('travel/map', true); " + fix); await pg.wait_for_timeout(300)
            # the place stands on one line, also in degrees, minutes and seconds
            for f in ('dec', 'dms', 'grid', 'utm'): await pg.evaluate("f => { PMTravelUI.prefs.set({pos:f}); PMTravelUI.render(); }", f); r = await pg.evaluate("(() => { const b = document.querySelector('#ps-head b'); return [b.scrollWidth, b.clientWidth, b.getBoundingClientRect().height]; })()"); ok(r[0] <= r[1] + 1 and r[2] < 34, f'{lang}: {f} on one line {r}')
            await pg.evaluate("PMTravelUI.prefs.set({pos:'dec'})")
            # two maps
            await pg.evaluate(S + ".ov.split = true; PMTravelUI.render()"); await pg.wait_for_timeout(300); box = await pg.locator('#tv-map').bounding_box(); X = box['x'] + 120; up = box['y'] + box['height'] * .33; low = box['y'] + box['height'] * .75
            async def drag(y): await pg.mouse.move(X, y); await pg.mouse.down(); await pg.mouse.move(X + 30, y + 10, steps=3); await pg.mouse.move(X + 90, y + 30, steps=3); await pg.mouse.up(); await pg.wait_for_timeout(150)
            st = lambda: pg.evaluate("(() => { const s = PMTravelUI.state; return { act: s.two.act, here: [s.panLat, s.panLon, s.zoom, s.follow], other: s.two.other && [s.two.other.panLat, s.two.other.panLon, s.two.other.zoom, s.two.other.follow] }; })()")
            await pg.click('#tv-two'); await pg.wait_for_timeout(200); q = await st(); ok(q['other'] and q['other'][3] is True, f'{lang}: free {q}')
            await drag(low); q = await st(); ok(q['act'] == 1 and q['here'][3] is False and q['other'][3] is True, f'{lang}: only the lower one moved {q}'); one = q['here']
            await pg.mouse.move(X, up); await pg.mouse.wheel(0, -100); await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(200); q = await st(); ok(q['act'] == 0 and q['other'] == one and q['here'][2] == one[2] + 2, f'{lang}: only the upper one came nearer {q}'); await shot('two')
            await pg.click('#tv-two'); await pg.wait_for_timeout(200); q = await st(); ok(q['other'] is None, f'{lang}: together again'); await drag(low); q = await st(); ok(q['act'] == 0 and q['other'] is None and q['here'][3] is False, f'{lang}: and both move'); await pg.evaluate(S + ".ov.split = false; " + S + ".follow = true; PMTravelUI.render()")
            # under the map
            await pg.click('#ps-more'); await pg.wait_for_timeout(200); await shot('open'); await pg.click('#ps-btns'); await pg.wait_for_timeout(200); ok(await pg.locator('#tv-map-drop').count() == 0 and await pg.locator('.ps-tiles button').count() == 6, f'{lang}: no buttons, and the numbers stay'); await shot('nobtns'); await pg.click('#ps-btns'); await pg.wait_for_timeout(200); ok(await pg.locator('#tv-map-drop').count() == 1, f'{lang}: the buttons are back')
            # the settings
            await pg.click('#ps-choose'); await pg.wait_for_timeout(300); ok(await pg.evaluate("__pm.page") == 'settings', f'{lang}: the numbers are chosen in Settings'); await pg.check('[data-tile=moon]'); await pg.check('[data-tile=clock]'); await pg.check('[data-tile=baro]'); await pg.select_option('[data-set=top]', 'dial'); await pg.select_option('[data-set=place]', 'one'); await pg.select_option('[data-set=units]', 'own'); await pg.wait_for_timeout(200); await pg.select_option('[data-set=u_dist]', 'nmi'); await pg.select_option('[data-set=u_speed]', 'kn'); await pg.select_option('[data-set=u_height]', 'm'); await pg.select_option('[data-set=u_press]', 'mmHg'); ok(not await pg.evaluate(LOOK), f'{lang}: settings fit'); await shot('settings')
            await pg.evaluate("showTab('travel/map', true); " + fix); await pg.wait_for_timeout(400); s = await text('.tv-map-dock'); ok(re.search('19\\.4 (kn|קשר)', s) and re.search('\\d+ (m|מ׳)', s), f'{lang}: knots and meters: {s}'); ok(await pg.locator('.ps-tiles button').count() == 9, f'{lang}: nine numbers'); ok(not await pg.evaluate(LOOK), f'{lang}: the map fits'); await shot('dial'); r = await pg.locator('#tv-strip').bounding_box(); ok(r['height'] > 140, f'{lang}: a round compass {r}')
            await pg.evaluate("PMTravelUI.prefs.set({top:'none', place:'none'}); PMTravelUI.render()"); await pg.wait_for_timeout(200); ok(await pg.locator('#tv-strip').count() == 0 and await pg.locator('#ps-head').count() == 0, f'{lang}: both hidden'); ok(not await pg.evaluate(LOOK), f'{lang}: and it fits'); await shot('bare')
            await pg.reload(); await pg.wait_for_timeout(600); ok(await pg.evaluate("PMTravelUI.prefs.get().top") == 'none', f'{lang}: kept'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
