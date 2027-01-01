"""Two maps at once, and the Wi-Fi and cell transmitters around, on a pretended phone.
Run after npm run build: python3 tools/ui-tests/signals.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
SIG = """{ const L = {}; window.__sig = (n, list) => (L[n] || []).slice().forEach(f => f({ list })); window.__runs = 0;
  Capacitor.Plugins.Signals = { start: async () => { __runs++; return { location: true, nearby: true, wifi: true, rtt: true, cell: true }; }, stop: async () => { __runs--; }, addListener: async (n, f) => { (L[n] ||= []).push(f); return { remove: async () => { L[n].splice(L[n].indexOf(f), 1); } }; } };
  const real = Date.now; let add = 0; Date.now = () => real() + add;
  // A walk: from each place the access point at 42.65150, -74.17810 is measured, and one that only has a strength
  const AP = { lat: 42.6515, lon: -74.1781 }, SITE = { lat: 42.6600, lon: -74.1700 };
  window.__walk = l => { for (const [la, lo] of l) { add += 6000; const p = { lat: la, lon: lo }, t = Date.now(); PMTravelUI.onFix({ ...p, alt: 10, acc: 4, speed: 1.2, bearing: 71, t }); const d = PMTravel.meters(p, AP), D = PMTravel.meters(p, SITE);
    __sig('wifi', [{ id: '00:1a:2b:00:00:01', name: 'Library', dbm: -40 - Math.round(d / 3), mhz: 5180, can: true, t }, { id: 'da:a1:19:00:00:01', name: 'A phone', dbm: -50, mhz: 2412, t }, { id: '00:1a:2b:00:00:09', name: '<b>x</b>_nomap', dbm: -70, mhz: 5955, t }]);
    __sig('ranges', [{ id: '00:1a:2b:00:00:01', m: d, sd: .4, t }]); __sig('cells', [{ k: 'lte', name: 'Net', cell: 1280001, ta: Math.round(D / PMSignals.TA.lte), dbm: -92, used: true, t }, { k: 'nr', pci: 7, ch: 500, dbm: -101, t }]); } PMTravelUI.render(); }; }"""
WALK = "[[42.6512,-74.1785],[42.6513,-74.1785],[42.6514,-74.1785],[42.6512,-74.1783],[42.6512,-74.1781],[42.6512,-74.1779]]"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + SIG)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE)); await pg.route('**/*', only_ours)
            # drawn maps are green squares and photographs brown ones, so that a picture tells which map stands where
            async def tile(route):
                u = route.request.url; c = '#8a5a2b' if re.search('mag|World_Imagery|orto|NAIP', u, re.I) else '#2b8a3e'
                await route.fulfill(content_type='image/svg+xml', headers={'access-control-allow-origin': '*'}, body=f'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="{c}"/></svg>')
            await pg.route(re.compile(r'https?://.*(tile|MapServer|ImageServer|/\d+/\d+/\d+).*'), tile)
            await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(1000)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-{n}.png')
            async def text(q): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def colour(fx, fy):
                import io; from PIL import Image
                r = await pg.evaluate("(() => { const r = document.getElementById('tv-map').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()"); im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); return im.getpixel((int((r[0] + r[2] * fx) * 2), int((r[1] + r[3] * fy) * 2)))
            brown = lambda c: c[0] > c[1] + 20; green = lambda c: c[1] > c[0] + 40
            await pg.evaluate(f"__walk({WALK})"); await pg.evaluate("localStorage.setItem('pm-travel-layer', 'topo'); PMTravelUI.state.layer = 'topo'; PMTravelUI.state.zoom = 15")
            # two maps
            await pg.evaluate("showTab('travel/hub', true)"); await pg.click('[data-tv-split]'); await pg.wait_for_timeout(1200); a, z = await colour(.12, .42), await colour(.12, .7); ok(green(a) and brown(z), f'{lang}: a drawn map above and a photograph below {a} {z}'); await shot('two')
            q = await pg.evaluate("(() => { const S = PMTravelUI.state, r = document.getElementById('tv-map').getBoundingClientRect(), w = r.width, h = Math.round(r.height), ph = Math.floor(h / 2) - 1; return [S.fromPx(w / 2, ph / 2), S.fromPx(w / 2, ph + 2 + ph / 2), S.fromPx(40, 60), S.fromPx(40, ph + 62)]; })()")
            ok(all(abs(q[0][i] - q[1][i]) < 1e-9 and abs(q[2][i] - q[3][i]) < 1e-9 for i in (0, 1)), f'{lang}: the same place in both, and a finger is read by the map it touches')
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'layers'; PMTravelUI.render()"); await pg.wait_for_timeout(300); await pg.select_option('#tv-layer2', 'relief'); await pg.wait_for_timeout(200); ok(await pg.evaluate("PMTravelUI.state.layer2") == 'relief', f'{lang}: the second map is chosen'); ok(not await pg.evaluate(LOOK), f'{lang}: the sheet fits')
            await pg.evaluate("document.getElementById('tv-layer2').value = 'sharp'; document.getElementById('tv-layer2').onchange()"); await pg.click('#tv-drawer-x'); await pg.set_viewport_size({'width': 780, 'height': 360}); await pg.wait_for_timeout(900); a, z = await colour(.1, .6), await colour(.6, .6); ok(green(a) and brown(z), f'{lang}: on its side they stand side by side {a} {z}'); await shot('two-wide'); await pg.set_viewport_size({'width': 360, 'height': 700})
            # transmitters: nothing is heard before the button
            await pg.evaluate("showTab('travel/hub', true)"); await pg.click('[data-ps-open=sig]'); await pg.wait_for_timeout(400); ok(await pg.evaluate('__runs') == 0 and await pg.locator('.ps-sig').count() == 0, f'{lang}: nothing before the button'); await pg.click('#ps-listen'); await pg.wait_for_timeout(300); ok(await pg.evaluate('__runs') == 1, f'{lang}: begun')
            await pg.evaluate("__walk([[42.6512,-74.1785]])"); await pg.wait_for_timeout(300); s = await text('#ps-sigs'); lib = await text('.ps-sig:has-text("Library")'); ok('±' in lib and re.search('measured|נמדד', lib) is not None, f'{lang}: a measured distance: {lib}')
            ph = await text('.ps-sig:has-text("A phone")'); ok('±' not in ph and '≈' in ph and '–' in ph and re.search('changing|משתנה', ph) is not None, f'{lang}: a phone: a rough distance with its bounds, and no place: {ph}'); ok(await pg.locator('#ps-sigs b b').count() == 0, f'{lang}: a name is words, never code'); ok('4G' in s and '5000' in s and '5G' in s, f'{lang}: the cells')
            await pg.evaluate(f"__walk({WALK})"); await pg.wait_for_timeout(300); s = await text('.ps-sig:has-text("Library")'); ok(re.search(r'\d+° ?\S', s) is not None, f'{lang}: after a walk, its direction: {s}'); ok(not await pg.evaluate(LOOK), f'{lang}: the page fits {await pg.evaluate(LOOK)}'); await shot('signals')
            await pg.evaluate("PMTravelUI.state.ov.split = false"); await pg.click('.ps-sig:has-text("Library")'); await pg.wait_for_timeout(800); q = await pg.evaluate("(() => { const S = PMTravelUI.state; return PMTravel.meters({lat: S.panLat, lon: S.panLon}, {lat: 42.6515, lon: -74.1781}); })()"); ok(q < 5, f'{lang}: on the map, {q:.1f} m from where it stands'); await shot('signal-map')
            # where the signals put the phone: four that are known, one of them Bluetooth
            await pg.evaluate("showTab('travel/position', true)"); await pg.wait_for_timeout(200)
            await pg.evaluate('''() => { const c = {lat: 42.6512, lon: -74.1779}, l = [[-30, -20], [35, -15], [5, 40]].map(([x, y], i) => ({id: '00:1a:2b:00:01:0' + i, kind: 'wifi', name: 'Known ' + i, lat: c.lat + y / 111195, lon: c.lon + x / 81800, err: 6, how: 'level', p1: -35, rate: 2.8, t: 1})); PMTravelUI.signals().load(l);
              window.__hear = () => { const t = Date.now(); __sig('wifi', l.map(s => ({id: s.id, name: s.name, mhz: 2412, t, dbm: Math.round(-35 - 28 * Math.log10(PMTravel.meters(c, s)))}))); __sig('bt', [{id: 'ib:77', name: '', beacon: 'iBeacon', one: -59, dbm: -70, fixed: true, t}, {id: '5a:00:00:00:00:01', name: 'Watch', dbm: -66, t}]); }; __hear(); PMTravelUI.render(); }'''); await pg.wait_for_timeout(2700); await pg.evaluate('PMTravelUI.render()')
            s = await text('#ps-sigat'); q = await pg.evaluate("(() => { const p = PMTravelUI.state.sources.radio; return p ? [PMTravel.meters(p, {lat: 42.6512, lon: -74.1779}), p.acc, p.n] : null; })()"); ok(q and q[0] < 25 and q[0] < q[1] * 1.62 and q[2] >= 3 and '±' in s, f'{lang}: a position by signals {q} {s}'); w = await text('.ps-sig:has-text("Watch")'); ok('≈' in w and '–' in w, f'{lang}: Bluetooth that does not tell its power has a rough distance with its bounds: {w}'); ok('≈' in await text('.ps-sig:has-text("iBeacon")'), f'{lang}: a beacon has one'); ok(not await pg.evaluate(LOOK), f'{lang}: the page still fits {await pg.evaluate(LOOK)}'); await shot('signals-at')
            web = []
            async def bdb(r): web.append(r.request.post_data); await r.fulfill(json={'location': {'lat': 42.6513, 'lng': -74.1784}, 'accuracy': 40}, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
            await pg.route('https://api.beacondb.net/**', bdb); await pg.evaluate("delete window.Capacitor.Plugins.CapacitorHttp"); ok(not web, f'{lang}: beaconDB is not asked by itself'); await pg.click('#ps-web'); await pg.wait_for_timeout(500); sent = [x for x in web if x]; ok(len(sent) == 1 and 'nomap' not in sent[0] and 'da:a1' not in sent[0] and '00:1a:2b:00:00:09' not in sent[0], f'{lang}: only fixed addresses whose owners did not ask to be left out {sent}'); ok('beaconDB' in await text('#ps-sigat'), f'{lang}: its answer')
            await pg.click('#ps-cross'); await pg.evaluate("__hear(); PMTravelUI.render()"); await pg.wait_for_timeout(700); await pg.click('#tv-key'); s = await text('#tv-key'); ok(re.search('Signals|אותות', s) is not None and 'beaconDB' in s, f'{lang}: on the map: {s}'); await shot('signals-rings')
            ok(await pg.evaluate("JSON.parse(localStorage['pm-signal-sites'] || '[]').length") >= 3 or await pg.evaluate("PMTravelUI.signals().save().length") >= 3, f'{lang}: the places are kept'); await pg.evaluate("PMTravelUI.state.ov.prov = false")
            await pg.evaluate("showTab('travel/position', true)"); await pg.wait_for_timeout(300); await pg.click('#ps-listen'); await pg.wait_for_timeout(300); ok(await pg.evaluate('__runs') == 0, f'{lang}: ended')
            # half a screen
            await pg.set_viewport_size({'width': 360, 'height': 376}); await pg.evaluate("PMTravelUI.state.cmpFace = 'two'; showTab('travel/compass', true)"); await pg.evaluate("window.__tell('orientation', {heading: 52, declination: -12.5, declState: 'applied', headingError: 5, field: 52, expField: 50})"); await pg.wait_for_timeout(700); await shot('half')
            q = await pg.evaluate("(() => { const e = document.getElementById('tv-cmp-turn').getBoundingClientRect(); return [e.top, e.bottom, innerHeight]; })()"); ok(q[1] <= q[2] and q[0] > 0, f'{lang}: on half a screen the words are whole {q}')
            q = await pg.evaluate("(() => { const c = document.getElementById('tv-cmp'), r = c.getBoundingClientRect(); return (c.width / r.width) / (c.height / r.height); })()"); ok(abs(q - 1) < .03, f'{lang}: and the dial is round {q:.2f}')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
