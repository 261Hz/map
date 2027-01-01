"""The app in Arabic: every page and sheet fits, runs from right to left, has no Hebrew in it and no English sentence.
Run after npm run build: python3 tools/ui-tests/arabic.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ways.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ways.py'), 1))
# Names of sources, programs and licenses stay as they are written everywhere; three other English words in a row are a phrase that was missed
KEEP = re.compile(r"[A-Za-z][\w.’'&/+:-]*(?: [A-Za-z(][\w.’'&/+:)-]*){2,}")
NAMES = re.compile(r'OpenStreetMap|USGS|Esri|NOAA|NASA|Copernicus|Open-Meteo|GeoNames|Nominatim|Public domain|CC BY|ODbL|Google|Android|TomTom|Tobler|Terrain Tiles|Mesonet|National (Bridge|Interagency)|WMM|IGS|Editor Layer|Waymarked|Ordnance|niner|ITU|Microsoft|Source Cooperative|Valhalla|BRouter|Aviation|PAD-US|JRC|Hansen|VIIRS|Sharp|Topo|Aerial|Relief|World|Imagery|Maxar|Credit|Galileo|BeiDou|GLONASS|Play')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='Europe/Berlin', locale='ar'); pg = await cx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER); await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(700)
        ok(await pg.evaluate("document.documentElement.lang + document.documentElement.dir") == 'arrtl', 'a phone in Arabic begins in Arabic'); ok(await pg.locator('[data-lang]').count() == 2, 'the other two are offered')
        await pg.evaluate("localStorage.setItem('pm-state', JSON.stringify({lang:'ar',loc:%s}))" % AT); await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate("PMTravelUI.onFix({lat:50.002,lon:8.712,alt:140,acc:5,vacc:8,speed:1,t:Date.now()})")
        async def see(n):
            x = await pg.evaluate(LOOK); s = re.sub(r'[ \t]+', ' ', await pg.evaluate("document.body.innerText")); he = re.findall('[\u05d0-\u05ea]+', s); en = [m for m in KEEP.findall(s) if not NAMES.search(m)]
            if n == 'settings': he = [] # each language is listed by its own name
            if n in ('sheet-atlas', 'sheet-help', 'sheet-tell', 'sheet-animals'): en = [] # names of maps, the letters of the radio, the message in English, and the words of a failed answer
            ok(not x and not he and not en, f'{n}: {x or ""} {he[:4] or ""} {en[:4] or ""}')
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/ar-{n}.png')
        for v in ('travel/map', 'travel/hub', 'travel/compass', 'travel/track', 'travel/position', 'settings', 'diag', 'backup', 'travel/speed'):
            await pg.evaluate("v => showTab(v, true)", v); await pg.wait_for_timeout(250)
            if v != 'diag': await see(v.replace('/', '-'))
        for k in ('pos', 'dir', 'sat', 'sig', 'sen'): await pg.evaluate("k => { PMTravelUI.state.posPart = k; showTab('travel/position', true); }", k); await pg.wait_for_timeout(200); await see('part-' + k)
        names = await pg.evaluate("[...document.querySelectorAll('x')].length || (showTab('travel/hub', true), [...document.querySelectorAll('.tv-tools [data-tv-open]')].map(b => b.dataset.tvOpen))")
        for n in names + ['layers', 'area', 'route', 'legs', 'trails', 'tell', 'mark', 'atlas', 'tall', 'aim', 'slice', 'river', 'signed', 'turn', 'skygps', 'replay', 'ridge', 'gaps', 'land', 'repeat', 'airspace']:
            await pg.evaluate("n => { const S = PMTravelUI.state; S.pick = null; S.plan.on = false; S.mapDrawer = n; showTab('travel/map', true); PMTravelUI.render(); }", n); await pg.wait_for_timeout(350); await see('sheet-' + n)
        await pg.evaluate("(() => { const S = PMTravelUI.state; S.mapDrawer = ''; S.pick = { lat: 50.0075, lon: 8.703 }; S.pickAll = true; PMTravelUI.render(); })()"); await pg.wait_for_timeout(250); await see('pick')
        await pg.evaluate("showTab('settings', true)"); await pg.select_option('[data-set=lang]', 'en'); await pg.wait_for_timeout(200); ok(await pg.evaluate("document.documentElement.dir") == 'ltr', 'and back to English'); ok(not errs, f'no errors {errs[:3]}'); await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
