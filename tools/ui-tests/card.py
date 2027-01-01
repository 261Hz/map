"""The route card, and what the map says when the GPS falls silent, on a pretended phone.
Run after npm run build: python3 tools/ui-tests/card.py. With SHOTS=folder it leaves pictures there."""
import os, re, json
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE))
            await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def feed(): await pg.evaluate(f"() => {{ {FIX}; {ORI}; PMTravelUI.render(); }}"); await pg.wait_for_timeout(400)
            ok(await pg.locator('#tv-lost').count() == 0, f'{lang}: never a last position before the first')
            await feed(); await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(200); await pg.click('[data-tv-open=card]'); await pg.wait_for_timeout(300)
            ok(await pg.locator('.cd').count() == 0, f'{lang}: the card begins empty'); await pg.click('#cd-here'); await pg.wait_for_timeout(200)
            # refused, and said
            await pg.fill('#cd-az', '400'); await pg.fill('#cd-m', '300'); await pg.click('#cd-polar'); ok('360' in await text('#cd-bad') and await pg.input_value('#cd-m') == '300', f'{lang}: an azimuth past 360 is refused and the rest stays')
            await pg.fill('#cd-az', '84'); await pg.click('#cd-polar'); await pg.wait_for_timeout(200); s = await text('.cd-leg'); ok('84°' in s and '264°' in s, f'{lang}: azimuth and back azimuth {s}')
            ok(not re.search('paces|צעדים', s), f'{lang}: no pace count is made up'); await pg.fill('#cd-pace', '65'); await pg.press('#cd-pace', 'Tab'); await pg.wait_for_timeout(200); ok('195' in await text('.cd-leg'), f'{lang}: paces from his own count')
            await pg.click('[data-cd-mil="1"]'); await pg.wait_for_timeout(200); ok('1493' in await text('.cd-leg'), f'{lang}: mils {await text(".cd-leg")}'); await pg.fill('#cd-az', '6000'); await pg.fill('#cd-m', '450'); await pg.evaluate('PMTravelUI.render()'); ok(await pg.input_value('#cd-az') == '6000' and await pg.evaluate('document.activeElement.id') == 'cd-m', f'{lang}: what is typed outlives a drawing that nobody asked for'); await pg.click('#cd-polar'); await pg.wait_for_timeout(200)
            await pg.click('[data-cd-mil="0"]'); await pg.wait_for_timeout(200); ok(await pg.locator('.cd-leg').count() == 2 and '337°' in await text('.cd-leg >> nth=1'), f'{lang}: a leg typed in mils')
            true1 = await pg.evaluate("PMTravel.bearingTo(...JSON.parse(localStorage['pm-travel-card']).pts.slice(0, 2))"); await pg.click('[data-cd-north=true]'); await pg.wait_for_timeout(200); ok(f'{round(true1)}°' in await text('.cd-leg >> nth=0') and round(true1) in (71, 72), f'{lang}: the same leg from true north, {true1:.1f}'); await pg.click('[data-cd-north=mag]')
            await pg.click('#cd-type'); await pg.fill('#cd-grid', 'nonsense'); await pg.click('#cd-grid-ok'); ok(len(await text('#cd-bad')) > 5, f'{lang}: a bad grid is refused'); await pg.fill('#cd-grid', '18T WL 8700 0050'); await pg.click('#cd-grid-ok'); await pg.wait_for_timeout(200); ok(await pg.locator('.cd-leg').count() == 3, f'{lang}: a point by its grid')
            x = await pg.evaluate(LOOK); ok(not x, f'{lang}: the card fits {x or ""}'); await pg.evaluate("document.querySelector('.cd').scrollIntoView()"); await shot('card')
            await pg.click('#cd-show'); await pg.wait_for_timeout(600); await shot('card-map')
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'card'; PMTravelUI.render()"); await pg.click('[data-cd-go] >> nth=0'); await pg.wait_for_timeout(500); ok(await pg.evaluate("PMTravelUI.state.targetId.startsWith('c')"), f'{lang}: led to a point of the card'); await shot('card-go')
            # the GPS falls silent
            await pg.evaluate("{ const n = Date.now; Date.now = () => n() + 14 * 60000; PMTravelUI.render(); }"); await pg.wait_for_timeout(500); s = await text('#tv-lost'); ok('14' in s, f'{lang}: the last position, with its age: {s}')
            q = await pg.evaluate("PMTravelUI.baseSpot()"); ok(q['lat'] == 42.6512 and q['speed'] is None and q['saved'], f'{lang}: where it was, and no speed'); await shot('lost')
            # the app is opened again, and there is still none
            await pg.evaluate("{ const l = JSON.parse(localStorage['pm-last-fix']); l.t = Date.now() - 3.5 * 3600000; localStorage['pm-last-fix'] = JSON.stringify(l); }"); await pg.reload(); await pg.wait_for_timeout(1200)
            q = await pg.evaluate("PMTravelUI.baseSpot()"); ok(q['lat'] == 42.6512 and q.get('last') and '3' in await text('#tv-lost'), f'{lang}: opened again at the last position: {await text("#tv-lost")}'); ok(await pg.evaluate("JSON.parse(localStorage['pm-travel-card']).pts.length") == 4, f'{lang}: and the card is kept')
            await feed(); await pg.wait_for_timeout(3300); ok(await pg.locator('#tv-lost').count() == 0, f'{lang}: the GPS is back')
            ok(not errs, f'{lang}: no errors {errs}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
