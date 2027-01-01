"""A route by one's own rules on made-up roads: past a golf course and a mill, out of an area and a street, in the best order; three routes and the change from one to another on the way; a hard turn drawn large; and all of it from a saved area with no signal.
Run after npm run build: python3 tools/ui-tests/tour.py. With SHOTS=folder it leaves pictures there."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ahead.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ahead.py')))
VOICE = "window.__voice = []; Capacitor.Plugins.Speech = { say: async q => { __voice.push(...q.list); }, stop: async () => {}, addListener: async () => {} };"
G = lambda *l: [{'lat': a, 'lon': b} for a, b in (DM.P(*q) for q in l)]
GOLF = {'type': 'way', 'id': 901, 'tags': {'leisure': 'golf_course', 'name': 'Hill <b>Golf</b>'}, 'geometry': G((5000, 2040), (5400, 2040), (5400, 2400), (5000, 2400), (5000, 2040))}
FAR = {'type': 'way', 'id': 902, 'tags': {'leisure': 'golf_course', 'name': 'Far Golf'}, 'geometry': G((5000, 1000), (5100, 1000), (5100, 1100), (5000, 1100), (5000, 1000))}
MILL = {'type': 'way', 'id': 903, 'tags': {'building': 'yes', 'name': 'Old Mill'}, 'geometry': G((7000, -60), (7030, -60), (7030, -40), (7000, -40), (7000, -60))}
def roads():
    o = DM.osm(12); w = next(e for e in o['elements'] if e['id'] == 12); o['elements'].append({'type': 'way', 'id': 99, 'tags': {'highway': 'primary', 'maxspeed': '80', 'name': 'Fork Road'}, 'nodes': [w['nodes'][0], 9999], 'geometry': G((2000, 0), (2500, 900))}); return o
QS = []
async def net(r):
    u = r.request.url; C = {'Access-Control-Allow-Origin': '*'}
    if 'interpreter' in u:
        import urllib.parse; q = urllib.parse.unquote_plus(u + (r.request.post_data or '')); QS.append(q)
        if 'building"]["name' in q: return await r.fulfill(json={'elements': [GOLF, FAR, MILL]}, headers=C)
        if 'golf_course' in q: return await r.fulfill(json={'elements': [GOLF, FAR]}, headers=C)
        if '"name"~' in q: return await r.fulfill(json={'elements': [MILL]}, headers=C)
        return await r.fulfill(json=roads() if 'highway' in q and 'fire_station' not in q else {'elements': []}, headers=C)
    return await route(r)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he', 'ar'):
            errs = []; QS.clear(); cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/Chicago'); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:400])); A, B = DM.P(300, 0), DM.P(9700, 0)
            await pg.add_init_script(MOCK + VOICE); await pg.add_init_script("window.__noWelcome = 1; const _n = Date.now.bind(Date); window.__off = 0; Date.now = () => _n() + window.__off; if (!localStorage.getItem('pm-state')) { localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Plain',lat:40,lon:-90,elev:20,tz:'America/Chicago'},opt:{bld:'0'}})); localStorage.setItem('pm-travel-plan', JSON.stringify({pts:[{lat:%f,lon:%f},{lat:%f,lon:%f}],mode:'car',snap:true})); }" % (lang, *A, *B))
            shot = lambda n: pg.screenshot(path=f'{OUT}/tour_{n}_{lang}.png') if OUT else asyncio.sleep(0)
            txt = lambda s: pg.evaluate("s => [...document.querySelectorAll(s)].map(x => x.innerText).join(' | ')", s)
            plan = lambda: pg.evaluate("(() => { const P = PMTravelUI.state.plan; return { n: P.pts.filter(p => !p.auto).length, pass: P.pts.filter(p => p.pass).map(p => p.pass.name), m: P.pts.slice(1).reduce((s, p) => s + (p.m || 0), 0), names: P.pts.slice(1).flatMap(p => (p.steps || []).map(s => s.name)) }; })()")
            async def ready():
                await pg.wait_for_timeout(150); await pg.wait_for_function("() => { const P = PMTravelUI.state.plan; return !P.busy && !P.trBusy && P.pts.slice(1).every(p => p.via !== undefined) && !document.querySelector('#tr-find[disabled]'); }", timeout=30000); await pg.wait_for_timeout(250)
            async def fit(n): ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.tv-map-dock button, .tv-map-dock select, .tv-map-dock input')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.left >= -1 && r.right <= innerWidth + 1; })"), f'{lang}: {n}: everything fits')
            async def fix(x, y=0, v=20, brg=90): await pg.evaluate("([la,lo,v,b]) => PMTravelUI.onFix({lat:la, lon:lo, acc:5, speed:v, bearing:b, t:Date.now()})", [*DM.P(x, y), v, brg]); await pg.wait_for_timeout(120)
            await cx.route('**/*', net); await pg.goto('file://' + os.path.abspath(HERE + '/../../www/index.html')); await pg.wait_for_timeout(1000)
            await pg.evaluate("showTab('travel/map', true); PMTravelUI.planRun()"); await ready(); q = await plan(); ok(abs(q['m'] - 9400) < 30, f'{lang}: the plain way {q}')
            # past a golf course: both are found, one of them has no road so near
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'tour'; PMTravelUI.render()"); await pg.wait_for_timeout(200); ok(await pg.locator('#tr-kind').count() == 0, f'{lang}: a search, not a list'); await pg.fill('#tr-word', {'en': 'golf', 'he': 'גולף'}.get(lang, 'golf')); await pg.click('[data-tr-k=golf]'); await ready(); s = await txt('#tv-map-drawer'); ok('Hill <b>Golf</b>' in s and 'Far Golf' in s, f'{lang}: both courses are named'); ok(await pg.locator('[data-tr-pass]').count() == 1, f'{lang}: only one has a road near'); ok(re.search(r'\+(2\.4|2\.5|4\.0)', s) is not None, f'{lang}: what it adds: {re.findall(r"[+][^ ]+ [^ ]+", s)}'); await fit('the finds'); await shot('found')
            await pg.click('[data-tr-pass]'); await ready(); q = await plan(); ok(q['pass'] == ['Hill <b>Golf</b>'] and 'Road B' in q['names'] and abs(q['m'] - 13400) < 60, f'{lang}: the way goes by it {q}')
            # then a building by its name; the order is found
            await pg.fill('#tr-word', 'mill'); await pg.press('#tr-word', 'Enter'); await ready(); await pg.click('[data-tr-pass]'); await ready(); q = await plan(); ok(sorted(q['pass']) == ['Hill <b>Golf</b>', 'Old Mill'] and q['pass'][1] == 'Old Mill', f'{lang}: both, the mill after the course {q["pass"]}'); ok(abs(q['m'] - 13400) < 60, f'{lang}: and no detour for it {q["m"]:.0f}'); await shot('two'); await fit('two places')
            await pg.click('[data-tr-down="0"]'); await ready(); w = await plan(); ok(w['pass'][0] == 'Old Mill' and w['m'] > q['m'] + 1000, f'{lang}: in my own order it is longer {w["m"]:.0f}'); await pg.click('[data-tr-order=best]'); await ready(); w = await plan(); ok(w['pass'] == q['pass'], f'{lang}: and the shortest order comes back')
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'three'; PMTravelUI.render()"); await pg.wait_for_timeout(200); await pg.click('[data-tr-keep=a]'); await pg.wait_for_timeout(200); await pg.evaluate("PMTravelUI.state.mapDrawer = 'tour'; PMTravelUI.render()"); await pg.wait_for_timeout(200)
            for _ in range(2): await pg.click('[data-tr-off="0"]'); await ready()
            # an area to avoid, drawn by finger on Road A
            await pg.evaluate("PMTravelUI.state.follow = false; Object.assign(PMTravelUI.state, {panLat:%f, panLon:%f, zoom:14}); PMTravelUI.render()" % DM.P(4900, 100)); await pg.click('[data-tr-area]'); await pg.wait_for_timeout(200)
            for x, y in ((4600, -250), (5200, -250), (5200, 250), (4600, 250)):
                h = await pg.evaluate("([a, b]) => { const r = document.getElementById('tv-map').getBoundingClientRect(), q = PMTravelUI.state.toPx(a, b); return [r.left + q[0], r.top + q[1]]; }", list(DM.P(x, y))); await pg.mouse.click(*h); await pg.wait_for_timeout(420)
            ok('4' in await txt('.tv-map-dock'), f'{lang}: four corners'); await shot('draw'); await pg.click('[data-tr-done]'); await ready(); q = await plan(); ok('Road B' in q['names'] and abs(q['m'] - 13400) < 60, f'{lang}: round the area {q}'); ok(await pg.locator('.tv-map-drawer .tv-late').count() == 0, f'{lang}: and no warning')
            # a street to avoid: Link 4, so that it goes by another
            use = next(n for n in q['names'] if n.startswith('Link')); k = int(use.split()[1]); await pg.evaluate("Object.assign(PMTravelUI.state, {panLat:%f, panLon:%f, zoom:15}); PMTravelUI.render()" % DM.P(k * 1000, 1000)); await pg.click('[data-tr-street]'); await pg.wait_for_timeout(200); h = await pg.evaluate("([a, b]) => { const r = document.getElementById('tv-map').getBoundingClientRect(), q = PMTravelUI.state.toPx(a, b); return [r.left + q[0], r.top + q[1]]; }", list(DM.P(k * 1000, 1000))); await pg.mouse.click(*h); await pg.wait_for_timeout(500); await ready(); q = await plan(); ok(use not in q['names'] and 'Road B' in q['names'], f'{lang}: not by {use} {q["names"]}'); await shot('avoid'); await fit('what is avoided')
            # kept as the primary one, and followed; in the middle one goes over to the alternate
            await pg.evaluate("PMTravelUI.state.mapDrawer = 'three'; PMTravelUI.render()"); await pg.wait_for_timeout(200); await pg.click('[data-tr-keep=p]'); await pg.wait_for_timeout(300); s = await txt('#tv-map-drawer'); ok('Old Mill' in s, f'{lang}: the sheet tells what the other passes'); await shot('three'); await fit('three routes')
            # the plain way with a hard turn: Link 2 and Fork Road both go off to the left
            await pg.evaluate("([a,b]) => { const P = PMTravelUI.state.plan; P.avoid = []; P.G = null; P.pts = [{lat:a[0],lon:a[1]},{lat:b[0],lon:b[1]}]; PMTravelUI.state.mapDrawer = ''; PMTravelUI.planRun(); PMTravelUI.render(); }", [list(A), list(DM.P(2500, 2000))]); await pg.wait_for_timeout(600); await ready(); q = await plan(); print('   ', q['names']); await fix(310); await pg.click('#tv-plan-go'); await pg.wait_for_timeout(400)
            x = 400; seen = []
            while x < 1990: await pg.evaluate('window.__off += 1000'); await fix(x); seen.append((2000 - x, not await pg.evaluate("document.getElementById('tv-bend').hidden"))); x += 20; await pg.wait_for_timeout(0)
            first = next((d for d, v in seen if v), None); ok(first is not None and 500 <= first <= 620 and all(v for d, v in seen if d < 480), f'{lang}: the turn is drawn large from {first} m on'); await shot('bend'); ok(await pg.evaluate("(() => { const c = document.getElementById('tv-bend'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 140 && d[i + 1] < 60 && d[i + 2] > 80) n++; return n; })()") > 500, f'{lang}: with the way on it')
            await pg.evaluate('window.__off += 1000'); await fix(2000, 60, 15, 0); await pg.wait_for_timeout(200); ok(await pg.evaluate("document.getElementById('tv-bend').hidden"), f'{lang}: and gone after it')
            # over to the alternate
            await pg.click('#tv-nav-open'); await pg.wait_for_timeout(200); await pg.evaluate('__voice.splice(0)'); ok(await pg.locator('[data-tr-use=a]').count() == 1, f'{lang}: the others stand among the details'); await shot('switch'); await pg.click('[data-tr-use=a]'); await ready(); q = await plan(); ok(q['pass'] == ['Hill <b>Golf</b>', 'Old Mill'], f'{lang}: now on the other {q}'); ok(await pg.evaluate('PMTravelUI.state.plan.go != null'), f'{lang}: still followed'); ok('Now on the alternate route.' in await pg.evaluate('__voice'), f'{lang}: and said'); ok(await pg.evaluate("(() => { const p = PMTravelUI.state.plan.pts[0]; return [p.lat, p.lon]; })()") is not None, '')
            await pg.click('#tv-nav-x'); await pg.wait_for_timeout(300)
            # all of it with no signal, from a saved area
            await pg.evaluate("([s,w,n,e]) => PMTravelHost.areaSave('Here', [s,w,n,e], {}, () => {})", [39.97, -90.02, 40.05, -89.86]); a = await pg.evaluate("PMTravelHost.areas().then(l => [Object.keys(l[0].has), l[0].miss])"); ok('places' in a[0] and 'roads' in a[0], f'{lang}: the area holds landmarks and roads {a}')
            await cx.set_offline(True); await pg.evaluate("([a,b]) => { const P = PMTravelUI.state.plan; P.D = null; P.G = null; P.pts = [{lat:a[0],lon:a[1]},{lat:b[0],lon:b[1]}]; PMTravelUI.state.mapDrawer = 'tour'; PMTravelUI.planRun(); PMTravelUI.render(); }", [list(A), list(B)]); await pg.wait_for_timeout(300); await ready(); QS.clear(); ok(await pg.locator('#tr-kind').count() == 0, f'{lang}: a search, not a list'); await pg.fill('#tr-word', {'en': 'golf', 'he': 'גולף'}.get(lang, 'golf')); await pg.click('[data-tr-k=golf]'); await ready(); ok(await pg.locator('[data-tr-pass]').count() == 1 and not QS, f'{lang}: found with no signal, and nothing asked'); await pg.click('[data-tr-pass]'); await ready(); q = await plan(); ok(q['pass'] == ['Hill <b>Golf</b>'] and abs(q['m'] - 13400) < 60, f'{lang}: and the way made {q}')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close(); print('failures:', bad); sys.exit(bad > 0)
if __name__ == '__main__': asyncio.run(main())
