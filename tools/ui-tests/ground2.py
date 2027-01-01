"""Ways over open ground, blocked places, flat ground, where to leave a car, and how far someone can have gone over the ground.
The ground and the lines are made here: a lake across the way, and a street behind a wall. The app itself has none of it.
Run after npm run build: python3 tools/ui-tests/ground2.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
LAND = """(() => { const W = (id, t, ...g) => ({id, t, g: g.map(([lat, lon]) => ({lat, lon})), n: g.map(q => q.join())});
  window.PMTravelHost.heights = async () => (la, lo) => 100 + 120 * Math.exp(-((la - 41.212) ** 2 + ((lo + 74.006) * .75) ** 2) / 2 / .002 ** 2);
  window.PMTravelHost.osm = async () => [W(1, {natural:'water', name:'Pond'}, [41.208, -74.004], [41.208, -73.997], [41.210, -73.997], [41.210, -74.004], [41.208, -74.004]), W(2, {highway:'footway', width:'1.2'}, [41.2205, -74], [41.220, -74], [41.220, -73.998]), W(3, {highway:'steps'}, [41.220, -73.998], [41.2195, -73.998]), W(4, {highway:'residential', name:'Gate Street'}, [41.2195, -73.998], [41.2195, -73.99]), W(5, {highway:'residential', name:'Near Street'}, [41.221, -74.01], [41.221, -73.99])];
  window.PMTravelHost.roads = async () => { throw new Error('net'); }; })()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',opt:{units:'us'},loc:{lat:41.2,lon:-74,name:'Here',tz:'America/New_York'}}));" % lang); await pg.add_init_script("try { localStorage.setItem('pm-pick-all', 'true'); } catch (e) {}"); await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(800)
            async def shot(n):
                if SHOTS: await pg.wait_for_timeout(200); await pg.screenshot(path=f'{SHOTS}/{lang}-g-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def look(w): ok(not await pg.evaluate(LOOK), f'{lang}: {w} fits {await pg.evaluate(LOOK)}')
            async def pick(la, lo): await pg.evaluate("([a, o]) => { Object.assign(PMTravelUI.state, {mapDrawer:'', pick:{lat:a, lon:o}}); PMTravelUI.render(); }", [la, lo]); await pg.wait_for_timeout(200)
            V = 'PMTravelUI.over.state'; await pg.evaluate("showTab('travel/map', true); PMTravelUI.onFix({lat:41.2, lon:-74, alt:300, acc:6, speed:0, bearing:null, t:Date.now()})"); await pg.wait_for_timeout(300); await pg.evaluate(LAND)
            await pick(41.2203, -74.001); await shot('card'); await look('the card of a point'); await pg.click('#tv-pick-over'); await pg.wait_for_timeout(2500); await pg.evaluate("PMTravelUI.state.zoom = 13; PMTravelUI.render()"); q = await pg.evaluate(V + ".G.l.map(w => [w.k, w.also, w.m, w.up])"); s = await text('.tv-map-dock'); ok(len(q) >= 2 and all(w[2] > 2250 for w in q), f'{lang}: round the pond {q}'); ok(await pg.locator('[data-gu-flat]').count() > 0, f'{lang}: flat ground'); await look('the ways'); await shot('ways')
            m = q[0][2]; await pick(41.211, -73.9965); await pg.click('#tv-pick-shut'); await pg.wait_for_timeout(2000); ok(await pg.evaluate(V + ".SHUT.length") == 1 and await pg.evaluate("PMTravelUI.state.mapDrawer") == 'ground', f'{lang}: a blocked place, and it is worked out again')
            await pick(41.2, -74.01); await pg.click('#tv-pick-hide'); await pg.wait_for_timeout(2500); ok('hidden' in str(await pg.evaluate(V + ".G.l.map(w => [w.k, w.also])")), f'{lang}: a way out of sight'); await shot('hidden'); await pg.click('#gu-eye'); await pg.wait_for_timeout(1500); await pg.click('[data-gu-take]'); await pg.wait_for_timeout(500); ok(await pg.locator('#tv-plan-go').count() == 1, f'{lang}: taken as the route'); await shot('taken')
            await pick(41.2205, -74); await pg.click('#tv-pick-leave'); await pg.wait_for_timeout(800); s = await text('.tv-map-dock'); ok('Gate Street' in s and 'Near Street' not in s and '1.2 m' in s, f'{lang}: the street that a path reaches: {s[:400]}'); await look('leave the car'); await pg.evaluate("PMTravelUI.state.panLat = 41.22; PMTravelUI.state.panLon = -73.999; PMTravelUI.state.follow = false; PMTravelUI.state.zoom = 16; PMTravelUI.render()"); await shot('leave')
            await pg.evaluate("PMTravelUI.finder.seekFrom({lat:41.205, lon:-74}); PMTravelUI.finder.state.Q.t = Date.now() - 3600000; PMTravelUI.state.zoom = 13; PMTravelUI.state.follow = true; PMTravelUI.render()"); await pg.click('#fd-qspread'); await pg.wait_for_timeout(2500); ok(await pg.evaluate("!!PMTravelUI.finder.state.SP.t"), f'{lang}: how far over this ground'); await shot('spread'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
