"""The crossing of the distances on the map, with the real recording of station 0759 (tests/data), moved by whole weeks to the present.
Run after npm run build: python3 tools/ui-tests/crossing.py. With SHOTS=folder it leaves pictures there."""
import os, re, gzip, time, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
S = json.load(open(HERE + '/../../tests/data/station-0759.json')); GPS = 315964800; WK = 604800
E = S['epochs'][0]; N = round((time.time() - GPS - E['t']) / WK); T = E['t'] + N * WK
def moved(text):
    head, body = text.split('END OF HEADER\n'); l = body.split('\n'); out = []
    for i in range(0, len(l) - 7, 8):
        d = datetime.datetime.strptime(l[i][4:23], '%Y %m %d %H %M %S') + datetime.timedelta(weeks=N); l[i] = l[i][:4] + d.strftime('%Y %m %d %H %M %S') + l[i][23:]
        w = float(l[i + 5][42:61].replace('D', 'E')) + N; l[i + 5] = l[i + 5][:42] + f'{w:19.12E}' + l[i + 5][61:]; out += l[i:i + 8]
    return head + 'END OF HEADER\n' + '\n'.join(out)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='Asia/Tokyo'); pg = await cx.new_page(); errs = []; asked = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + "{ const real = Date.now, by = %d - real(); Date.now = () => real() + by; }" % int((T + GPS) * 1000))
            await pg.add_init_script("delete window.Capacitor.Plugins.CapacitorHttp; window.Capacitor.Plugins.Orientation.setLocation = async p => { window.__place = p; return { declination: -8 }; }; if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{lat:35.16,lon:139.61,name:'Station'}}));" % lang); await pg.route('**/*', only_ours)
            async def bkg(r): asked.append(r.request.url); await r.fulfill(body=gzip.compress(moved(S['nav']).encode()), content_type='application/x-gzip', headers={'access-control-allow-origin': '*'})
            await pg.route('https://igs.bkg.bund.de/**', bkg); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            at = await pg.evaluate("PMFix.geo(%s)" % json.dumps(S['xyz']))
            async def feed(far=0):
                obs = [{**o, 'range': o['range'] + (far if i == 3 else 0), 'mhz': 1575.42, 'cn0': 38, 'unc': 3, 'state': 8, 'adrState': 0} for i, o in enumerate(E['obs'])]
                await pg.evaluate("([obs, t, a]) => { const now = Date.now(); PMTravelUI.onFix({lat:a.lat, lon:a.lon, alt:a.alt, acc:4, speed:0, bearing:null, t:now}); for (const [k, d, acc] of [['gps', .00002, 4], ['network', -.0002, 24], ['fused', .00004, 5]]) __tell('source', {k, lat:a.lat + d, lon:a.lon + d, acc, t:now}); __tell('meas', {meas: obs, clock: {gps: t}}); PMTravelUI.render(); }", [obs, T, at]); await pg.wait_for_timeout(500)
            await feed(); ok(not asked, f'{lang}: the orbits are not asked for before they are wanted')
            await pg.evaluate("showTab('travel/position', true)"); await pg.click('[data-ps-part=sat]'); await pg.wait_for_timeout(200); await pg.click('#ps-cross'); await pg.wait_for_timeout(700); ok(len(asked) in (1, 2) and '/BRDC00WRD_S_' in asked[0], f'{lang}: asked {asked}')
            await feed(); q = await pg.evaluate("PMTravelUI.own().r"); d = await pg.evaluate("([a, b]) => PMTravel.meters(a, b)", [q, at]) if q and 'lat' in q else 999; ok(d < 3 and q['n'] >= 7, f'{lang}: worked out {d:.1f} m from the station, of {q and q.get("n")} satellites {q if d == 999 else ""}')
            await pg.click('#tv-key'); s = await text('#tv-key'); ok(s.count('±') == 4, f'{lang}: the key names four sources: {s}'); await pg.wait_for_timeout(400); await shot('crossing')
            await pg.evaluate("([sats, obs]) => __tell('sats', {sats: sats.map((s, i) => { const o = obs.find(o => o.c === s.c && o.id === s.id); return {c:s.c, id:s.id, az:s.az, el:s.el, cn0: o && o.cn0 > 0 ? o.cn0 : 22 + s.el / 4, used: i % 5 !== 0, mhz: 1575.42}; })})", [q['sats'], E['obs']])
            for k in ('lines', 'none', 'sky'): await pg.click('[data-tv-drawer=layers]'); await pg.wait_for_timeout(250); await pg.click(f'[data-tv-satas={k}]'); await pg.wait_for_timeout(200); ok(await pg.evaluate('PMTravelUI.state.satAs') == k, f'{lang}: satellites as {k}'); await shot(f'satas-{k}-sheet'); await pg.evaluate("PMTravelUI.state.mapDrawer = ''; PMTravelUI.render()"); await pg.wait_for_timeout(300); await shot(f'satas-{k}')
            o = await pg.evaluate('PMTravelUI.own().r.oval'); ok(o and o['a'] >= o['b'] > 0 and 0 <= o['dir'] < 180, f'{lang}: the error has a shape {o}')
            # one distance errs by 200 m
            await feed(200); q = await pg.evaluate("PMTravelUI.own().r"); ok(sum(x['out'] for x in q['sats']) == 1, f'{lang}: one is left out'); d = await pg.evaluate("([a, b]) => PMTravel.meters(a, b)", [q, at]); ok(d < 5, f'{lang}: and the place holds, {d:.1f} m')
            await pg.evaluate("showTab('travel/position', true)"); await feed(); ok(not await pg.evaluate(LOOK), f'{lang}: the page fits')
            # another app puts the phone in France: GPS, Wi-Fi and the blend all say so, and the satellites do not
            await pg.evaluate("PMTravelUI.state.ov.prov = false; showTab('travel/map', true)"); fake = "([obs, t, mark]) => { const now = Date.now(); for (const k of ['gps', 'network', 'fused']) __tell('source', {k, lat:50.677067, lon:3.179886, acc:1, t:now, ...(mark ? {mock:true} : {})}); PMTravelUI.onFix({lat:50.677067, lon:3.179886, alt:20, acc:1, speed:0, bearing:0, t:now}); __tell('meas', {meas: obs, clock: {gps: t}}); PMTravelUI.render(); }"; obs = [{**o, 'mhz': 1575.42, 'cn0': 38, 'unc': 3} for o in E['obs']]
            for mark in (True, False):
                await feed(); await pg.evaluate("PMTravelUI.state.ov.prov = " + ('false' if mark else 'true')); await pg.evaluate(fake, [obs, T, mark]); await pg.evaluate(fake, [obs, T, mark]); await pg.wait_for_timeout(600); q = await pg.evaluate("PMTravelUI.baseSpot()"); d = await pg.evaluate("([a, b]) => PMTravel.meters(a, b)", [q, at]); s = await text('#tv-map-chips')
                ok(q.get('raw') and d < 5, f'{lang}: {"marked" if mark else "not marked"}: the map stays at the station, {d:.1f} m, by the raw distances: {s}')
                if mark: await shot('mock')
                # Android has turned its compass by the angle of France (+2); the plain compass says 100, and at the station the angle is -8
                m = await pg.evaluate("(() => { const a = 102 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 40; i++) __tell('orientation', {matrix: [c, s, 0, -s, c, 0, 0, 0, 1], diff: 2, declination: -8, declState: 'ambiguous'}); return [PMTravelUI.state.ori.heading, PMTravelUI.state.ori.magHeading, window.__place]; })()")
                ok(abs(m[0] - 92) < .6 and abs(m[1] - 100) < .6, f'{lang}: true and magnetic north are those of the real place {m[:2]}'); ok(m[2] and abs(m[2]['lat'] - at['lat']) < .1, f'{lang}: the compass was told of the station {m[2]}')
            ok(await pg.evaluate("Math.abs(JSON.parse(localStorage['pm-last-fix']).lat - %f) < .01" % at['lat']), f'{lang}: and France is not kept as the last good place')
            # half a screen: no button leaves the map
            await pg.set_viewport_size({'width': 360, 'height': 534}); await pg.wait_for_timeout(500); q = await pg.evaluate("[...document.querySelectorAll('.tv-map-zoom .tv-ib')].map(b => b.getBoundingClientRect().top).concat(document.querySelector('.tv-strip').getBoundingClientRect().bottom)"); ok(min(q[:-1]) >= q[-1] - 2, f'{lang}: with another app beside it the buttons stay under the heading {q}'); await shot('beside')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
