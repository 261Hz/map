"""More maps, things found, lists, what can be seen from a place, the search for a person, and the screen that stays on.
The answers of OpenStreetMap, Wikipedia and the tag list are made here in the form in which they come; the app itself has none.
Run after npm run build: python3 tools/ui-tests/find.py. With SHOTS=folder it leaves pictures there."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
THINGS = [{'type': 'node', 'id': 1, 'lat': 41.203, 'lon': -74.001, 'tags': {'man_made': 'water_tower', 'name': 'North tower'}}, {'type': 'node', 'id': 2, 'lat': 41.2035, 'lon': -74.002, 'tags': {'railway': 'level_crossing'}}, {'type': 'way', 'id': 3, 'center': {'lat': 41.21, 'lon': -73.99}, 'tags': {'man_made': 'water_tower'}}]
async def main():
    asked = []
    async def net(route):
        """Our own page, and the three servers that are asked"""
        u = route.request.url
        if 'interpreter' in u: asked.append(u); return await route.fulfill(json={'elements': THINGS}, headers={'Access-Control-Allow-Origin': '*'})
        if 'wikipedia.org' in u: asked.append(u); return await route.fulfill(json={'query': {'pages': {'7': {'pageid': 7, 'title': 'Old furnace', 'description': 'ironworks', 'coordinates': [{'lat': 41.201, 'lon': -74.004}]}}}}, headers={'Access-Control-Allow-Origin': '*'})
        if 'taginfo' in u: return await route.fulfill(json={'data': [{'key': 'man_made', 'value': 'adit', 'count_all': 20000}]}, headers={'Access-Control-Allow-Origin': '*'})
        return await only_ours(route)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',opt:{units:'us'},loc:{lat:41.2,lon:-74,name:'Here',tz:'America/New_York'}}));" % lang); await pg.route('**/*', net); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(800)
            async def shot(n):
                if SHOTS: await pg.wait_for_timeout(200); await pg.screenshot(path=f'{SHOTS}/{lang}-f-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def sheet(k): await pg.evaluate("k => { Object.assign(PMTravelUI.state, {mapDrawer:k, pick:null}); showTab('travel/map', true); }", k); await pg.wait_for_timeout(250)
            async def look(w): ok(not await pg.evaluate(LOOK), f'{lang}: {w} fits {await pg.evaluate(LOOK)}')
            FS = 'PMTravelUI.finder.state'; await pg.evaluate("showTab('travel/map', true); PMTravelUI.onFix({lat:41.2, lon:-74, alt:300, acc:6, speed:0, bearing:null, t:Date.now()})")
            # more maps
            await sheet('layers'); await pg.click('[data-tv-drawer=atlas]'); await pg.wait_for_timeout(300); ok(await pg.locator('[data-fd-map="at-us-oldtopo"]').count() == 1 and await pg.locator('[data-fd-map="at-il-he"]').count() == 0, f'{lang}: the maps of this place'); await look('more maps'); await shot('atlas')
            await pg.click('[data-fd-map="at-us-oldtopo"]'); await pg.wait_for_timeout(500); ok(await pg.evaluate("PMTravelUI.state.layer") == 'at-us-oldtopo', f'{lang}: one is taken'); ok(await pg.locator('.tv-late').count() >= 1, f'{lang}: and it is told that it gave no picture'); await sheet('layers'); ok(await pg.locator('[data-tv-layer="at-us-oldtopo"].sel').count() == 1, f'{lang}: it stands among the base maps')
            await sheet('atlas'); await pg.fill('#fd-mu', 'http://x.org/{z}/{x}/{y}.png'); await pg.click('#fd-madd'); await pg.wait_for_timeout(200); ok('https' in await text('.tv-map-dock'), f'{lang}: a plain address is refused'); await pg.fill('#fd-mu', 'https://x.org/{z}/{x}/{y}.png'); await pg.fill('#fd-mn', 'Club map'); await pg.click('#fd-madd'); await pg.wait_for_timeout(300); ok('Club map' in await text('.tv-map-dock') and (await pg.evaluate("PMTravelUI.state.layer")).startswith('my-'), f'{lang}: an own map'); await pg.click('[data-fd-map=""]'); ok(await pg.evaluate("PMTravelUI.state.layer") is None, f'{lang}: back')
            # things, and where they stand together
            await sheet('objects'); await pg.click('[data-fd-off=tap]'); await pg.click('[data-fd-group=see]'); await pg.click('[data-fd-on=wtower]'); await pg.click('[data-fd-on=cross]'); await look('find things'); await shot('kinds'); await pg.click('#fd-go'); await pg.wait_for_timeout(500); s = await text('.tv-map-dock'); ok('North tower' in s and await pg.locator('[data-fd-show]').count() == 3, f'{lang}: three found: {s[:300]}'); await shot('found'); await look('the answer')
            await pg.click('#fd-near'); await pg.click('#fd-go'); await pg.wait_for_timeout(500); ok('around.a1' in asked[-1] and await pg.locator('[data-fd-stand]').count() == 1, f'{lang}: one place where both stand'); await shot('together'); await pg.click('[data-fd-stand]'); await pg.wait_for_timeout(300); ok(await pg.evaluate("PMTravelUI.state.mapDrawer") == '', f'{lang}: one stands there'); await shot('map')
            await sheet('objects'); await pg.fill('#fd-word', 'adit'); await pg.click('#fd-add'); await pg.wait_for_timeout(400); await pg.click('[data-fd-tip]'); ok('man_made=adit' in await text('.fd-chips'), f'{lang}: a tag from the list'); await pg.click('[data-fd-off=own0]')
            n = len(asked); await pg.click('[data-fd-group=rare]'); await pg.click('[data-fd-on=wiki]'); await pg.select_option('#fd-where', 'me'); await pg.click('#fd-near'); await pg.click('#fd-go'); await pg.wait_for_timeout(600); ok('Old furnace' in await text('.tv-map-dock') and any('en.wikipedia' in u for u in asked[n:]), f'{lang}: from the encyclopedia'); ok(not any('41.2000' in u or '74.0000' in u for u in asked[n:] if 'wikipedia' in u), f'{lang}: a rounded place'); await pg.click('#fd-keep'); await pg.wait_for_timeout(300)
            # lists
            ok(await pg.locator('[data-fd-lon]').count() == 1, f'{lang}: kept as a list'); await pg.fill('#fd-lt', 'Camp, 41.21001, -74.01002\nMill 41.19001 -74.00502\nnothing 12'); await pg.fill('#fd-ln', 'Trip'); await pg.click('#fd-ladd'); await pg.wait_for_timeout(400); await shot('pasted'); await sheet('lists'); ok('Trip' in await text('.tv-map-dock') and 'nothing 12' in await text('.tv-map-dock'), f'{lang}: two places, and the line not understood is told'); await pg.click('[data-fd-lopen]'); await pg.wait_for_timeout(200); await look('lists'); await shot('lists'); await pg.click('[data-fd-lgo]'); await pg.wait_for_timeout(300); ok(await pg.evaluate("!!PMTravelUI.state.targetId && PMTravelUI.underway()"), f'{lang}: on the way to it')
            # what can be seen: a made ridge in the north
            await pg.evaluate("window.PMTravelHost.heights = async () => (la, lo) => la > 41.21 && la < 41.212 ? 260 : 100; PMTravelUI.finder.shedFrom({lat:41.2, lon:-74})"); await pg.wait_for_timeout(900); r = await pg.evaluate(FS + ".SH.r && " + FS + ".SH.r.part"); ok(r and .4 < r < .95, f'{lang}: a part is in sight {r}'); await pg.evaluate("PMTravelUI.state.follow = true; PMTravelUI.state.zoom = 12; PMTravelUI.render()"); await look('what can be seen'); await shot('shed'); await pg.click('#fd-soff')
            # the search for a person
            await sheet('seek'); await pg.click('#fd-qme'); await pg.wait_for_timeout(200); await pg.evaluate(FS + ".Q.t = Date.now() - 3600000; PMTravelUI.state.zoom = 15; PMTravelUI.render()"); await pg.wait_for_timeout(200); s = await text('.tv-map-dock'); ok(re.search('1\\.86 (mi|מייל)', s), f'{lang}: an hour at 3 km/h: {s[:400]}'); await look('the search'); await shot('seek')
            for k in ('square', 'sectors'): await pg.click(f'[data-fd-qkind={k}]'); await pg.wait_for_timeout(150); await shot(k)
            await pg.click('#fd-quse'); await pg.wait_for_timeout(500); ok(await pg.evaluate("document.querySelectorAll('#tv-plan-go').length") >= 1, f'{lang}: the lines are a route'); await shot('route')
            # the screen
            await pg.evaluate("showTab('settings', true)"); await pg.wait_for_timeout(300); await pg.select_option('[data-set=awake]', 'all'); ok(await pg.evaluate("__pm.S.opt.awake") == 'all', f'{lang}: the screen stays on'); await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(200); await look('More'); await shot('more')
            await pg.reload(); await pg.wait_for_timeout(900); await sheet('lists'); await pg.wait_for_timeout(300); ok(await pg.locator('[data-fd-lon]').count() == 2, f'{lang}: the lists are kept'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
