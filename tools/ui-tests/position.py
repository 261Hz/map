"""The numbers under the map, the page Position, the satellites and Settings, on a pretended phone with a GPS, a compass and satellites.
Run after npm run build: python3 tools/ui-tests/position.py. With SHOTS=folder it leaves pictures there."""
import sys, os, asyncio, json, re
HERE = os.path.dirname(os.path.abspath(__file__)); SHOTS = os.environ.get('SHOTS')
exec(open(HERE + '/app.py').read().split('\nasync def main():')[0])
# Satellites as Android lists them: some on two frequencies, some heard and not used; and what was measured of each
SKY = """
{ const L = {}, put = (n, f) => { (L[n] ||= []).push(f); return { remove: async () => { L[n] = L[n].filter(x => x !== f); } }; }; window.__tell = (n, d) => (L[n] || []).forEach(f => f(d));
  const list = [[1,2,40,62,41],[1,5,310,48,38],[1,12,95,33,35],[1,15,150,20,30],[1,25,220,71,43],[1,29,265,15,24],[3,3,20,25,27],[3,10,330,60,36],[3,18,190,42,33],[6,4,75,55,40],[6,9,130,38,37],[6,24,285,30,34],[6,31,5,12,21],[5,19,250,58,39],[5,22,110,66,41],[5,35,340,22,26],[5,40,200,10,18]];
  const km = { 1: 26560, 3: 25510, 6: 29600, 5: 27906 }; window.__sky = () => {
    const sats = [], meas = []; for (const [c, id, az, el, cn0] of list) { const used = cn0 > 25, e = el * Math.PI / 180, d = Math.sqrt(km[c] ** 2 - (6371 * Math.cos(e)) ** 2) - 6371 * Math.sin(e);
      for (const mhz of c !== 3 && id % 2 ? [1575.42, 1176.45] : [c === 3 ? 1602 : 1575.42]) { sats.push({ c, id, az, el, cn0, used, mhz }); meas.push({ c, id, mhz, cn0, state: 8, adrState: 1, adr: 12.3, adrUnc: .01, rate: 210.2, rateUnc: .1, code: 'C', ...(c === 3 ? {} : { range: d * 1000, rangeUnc: mhz < 1200 ? 2.2 : 1 + 60 / cn0 }) }); } }
    window.__tell('sats', { sats }); window.__tell('meas', { meas, clock: { driftNsS: 12.4 } });
    for (const [k, lat, lon, acc] of [['gps', 42.6512, -74.1785, 4.1], ['network', 42.65105, -74.17865, 14.3], ['fused', 42.65118, -74.17853, 5.2]]) window.__tell('source', { k, lat, lon, acc, t: Date.now() }); };
  const P = window.Capacitor.Plugins; P.TravelGnss = { addListener: async (n, f) => put(n, f), start: async () => ({ ok: true }), stop: async () => {} };
  P.Orientation = { isAvailable: async () => ({ available: true }), addListener: async (n, f) => put(n, f), start: async () => {}, stop: async () => {} }; }
"""
FIX = "PMTravelUI.state.sources.gps, PMTravelUI.onFix({lat:42.6512,lon:-74.1785,alt:-18,acc:4.1,vacc:6,speed:1.3,sacc:.3,bearing:71,bacc:12,t:Date.now()})"
ORI = "PMTravelUI.state.ori = {...PMTravelUI.state.ori, on:true, heading:64, magHeading:null, err:9, declination:-12.6, field:50.9, expField:51.4, dip:66, expDip:66.2, accuracy:3, roll:2, pitch:-4, tilt:5, at:Date.now()}"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            # as on the phone it was reported from: everything is on
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) { localStorage.setItem('pm-travel-tiles', 'true'); localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s})); localStorage.setItem('pm-travel-overlays', JSON.stringify({rain:true,traf:true,air:true,help:true,spots:true,lim:true,mgrs:true})); }" % (lang, PLACE))
            await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def feed(): await pg.evaluate(f"() => {{ {FIX}; {ORI}; __sky(); PMTravelUI.render(); }}"); await pg.wait_for_timeout(700)
            ok('40.' not in await text('.ps-tiles') and '0 / 0' not in await text('.ps-tiles'), f'{lang}: before the GPS answers nothing is made up')
            await feed(); s = await text('.tv-map-dock'); ok('64°' in s and '14 / 17' in s and '42.65' in s, f'{lang}: heading, satellites and position under the map: {s[:150]}')
            top = await text('#tv-map-chips'); ok(top == '', f'{lang}: no labels over the map in good order {top!r}')
            ok(await pg.evaluate("PMTravelUI.state.ov.air === false && PMTravelUI.state.ov.traf === false && PMTravelUI.state.ov.help === true"), f'{lang}: aircraft and traffic are put away, the rest is kept')
            ok(await pg.evaluate("document.querySelector('.tv-map-box').getBoundingClientRect().height / innerHeight") > .5, f'{lang}: the map keeps more than half of the screen ' + str(await pg.evaluate("document.querySelector('.tv-map-box').getBoundingClientRect().height / innerHeight"))); await shot('map')
            # the layers say how they are
            await pg.click('[data-tv-drawer=layers]'); await pg.wait_for_timeout(200); ok(len(await pg.query_selector_all('.tv-map-drawer h4')) == 6, f'{lang}: layers in six groups'); await shot('layers')
            await pg.click('[data-tv-ov=traf]'); await pg.wait_for_timeout(200); ok(len(await text('[data-tv-say=traf]')) > 3, f'{lang}: traffic says how it is under its own name'); ok(await text('#tv-map-chips') == '', f'{lang}: and not over the map'); await pg.click('[data-tv-ov=traf]'); await pg.click('#tv-drawer-x')
            # the sources beside one another, to scale
            await pg.evaluate("Object.assign(PMTravelUI.state.ov, {prov: true, help: false, spots: false}); PMTravelUI.state.zoom = 19"); await feed(); await shot('sources')
            await pg.evaluate("Object.assign(PMTravelUI.state.ov, {prov: false}); PMTravelUI.state.zoom = 14")
            # a number opens its own part
            await pg.click('[data-ps-tile=sats]'); await pg.wait_for_timeout(300); await feed(); ok(await pg.evaluate("__pm.page") == 'travel/position' and '14' in await text('#ps-big'), f'{lang}: the satellites open from their number')
            ok(await pg.locator('.ps-bar').count() == 17 and '43 / 43' in await text('#ps-bars'), f'{lang}: the strength of every satellite, on both frequencies')
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-sat-full.png', full_page=True)
            await shot('sat'); ok(await pg.evaluate("(() => { const c = document.getElementById('tv-skyplot'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 200) n++; return n; })()") > 900, f'{lang}: the sky is drawn')
            s = await text('#ps-rows'); ok('HDOP' in s and re.search(r'2\d,\d{3} km', s) is not None, f'{lang}: spread and distances'); await pg.click('#ps-raw summary'); await pg.wait_for_timeout(700); ok(await pg.locator('#ps-rawbox tbody tr').count() > 40, f'{lang}: every signal in the tables')
            for k in ('pos', 'dir', 'sig', 'sen'):
                await pg.click(f'[data-ps-part={k}]'); await feed(); x = await pg.evaluate(LOOK); ok(not x, f'{lang}: part {k} {x or ""}'); ok(k != 'pos' or 'SW' in await text('#ps-rows') or 'ד־מע' in await text('#ps-rows'), f'{lang}: how far the network is from the GPS'); await shot('part-' + k)
                if SHOTS and k == 'dir': await pg.screenshot(path=f'{SHOTS}/{lang}-dir-full.png', full_page=True)
            # the screen was dark: what was heard before is not shown as if it were now, and the satellites are asked for again
            await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(300); ok(await pg.evaluate("PMTravelUI.state.sats.length") == 0, f'{lang}: old satellites are let go'); await feed(); ok(await pg.evaluate("PMTravelUI.state.sats.length") > 17, f'{lang}: and heard again')
            # the compass
            await pg.evaluate("showTab('travel/compass', true)"); await pg.wait_for_timeout(200); await pg.click('[data-tv-face=sat]')
            await feed(); await shot('compass-sat')
            ok('64°' in await text('#tv-cmp-true') and '14' in await text('#ps-face'), f'{lang}: the compass shows satellites with the heading'); ok(not await pg.evaluate(LOOK), f'{lang}: the compass fits'); await pg.click('[data-tv-face=to]'); await feed(); await shot('compass-to')
            await pg.evaluate("showTab('travel/track', true)"); await feed(); await shot('track')
            # Settings
            await pg.evaluate("showTab('settings', true)"); await shot('settings'); [await pg.check(f'[data-tile={k}]') for k in ('moon', 'clock', 'decl')]; ok(await pg.is_disabled('[data-tile=sun]'), f'{lang}: nine numbers at most'); [await pg.uncheck(f'[data-tile={k}]') for k in ('moon', 'clock', 'decl')]
            await pg.uncheck('[data-tile=light]'); await pg.check('[data-tile=sun]'); await pg.select_option('[data-set=pos]', 'grid'); await pg.select_option('[data-set=acc]', '10')
            await pg.reload(); await pg.wait_for_timeout(800); await feed(); s = await text('.tv-map-dock'); ok('18T' in await text('#ps-head b') and await pg.locator('[data-ps-tile=sun]').count() == 1 and await pg.locator('[data-ps-tile=light]').count() == 0, f'{lang}: what was chosen is kept: {s[:60]}'); ok(await pg.evaluate("PMTravelUI.state.maxAccM") == 10, f'{lang}: so is the limit of a doubtful point')
            await pg.evaluate("showTab('settings', true)"); await pg.click('[data-open=layers]'); await pg.wait_for_timeout(300); ok(await pg.is_visible('.tv-bases'), f'{lang}: Settings leads to the layers')
            await pg.set_viewport_size({'width': 700, 'height': 360}); await pg.click('#tv-drawer-x'); await feed(); await shot('wide'); ok(await pg.evaluate("document.querySelector('.tv-map-box').getBoundingClientRect().width") > 330, f'{lang}: on its side the map still has room')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
