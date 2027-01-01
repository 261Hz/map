"""The sharpest aerial photograph of each place, and those of earlier years: which servers are asked, what is said, and what is drawn.
The servers are pretended ones that answer with plain colors. Run after npm run build: python3 tools/ui-tests/aerial.py. With SHOTS=folder it leaves pictures there."""
import sys, os, asyncio, json, struct, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); SHOTS = os.environ.get('SHOTS')
exec(open(HERE + '/app.py').read().split('\nasync def main():')[0]); bad = 0
def png(c):
    raw = b''.join(b'\0' + bytes(c) * 256 for _ in range(256)); k = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d)); return b'\x89PNG\r\n\x1a\n' + k(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 2, 0, 0, 0)) + k(b'IDAT', zlib.compress(raw)) + k(b'IEND', b'')
COLOR = {'orthos.its.ny.gov': (200, 40, 40), 'data.geopf.fr': (40, 40, 200), 'server.arcgisonline.com': (40, 120, 40), 'wayback.maptiles.arcgis.com': (200, 200, 40), 'imagery.nationalmap.gov': (120, 40, 160), 'elevation.nationalmap.gov': (90, 90, 90), 'basemap.nationalmap.gov': (60, 60, 60)}
EDITIONS = {'12718': {'itemTitle': 'World Imagery (Wayback 2026-12-17)'}, '10': {'itemTitle': 'World Imagery (Wayback 2014-02-20)'}}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}); pg = await cx.new_page(); errs, asked, down = [], [], set()
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) { localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s})); localStorage.setItem('pm-travel-overlays', JSON.stringify({solar:false})); localStorage.setItem('pm-travel-layer', 'sharp'); }" % (lang, PLACE))
            async def route(r):
                u = r.request.url; h = u.split('/')[2]
                if u.startswith(HOME): return await r.continue_()
                if 'waybackconfig' in u: return await r.fulfill(json=EDITIONS, headers={'Access-Control-Allow-Origin': '*'})
                asked.append(u)
                if h in COLOR and h not in down: return await r.fulfill(body=png(COLOR[h]), content_type='image/png')
                await r.abort()
            await pg.route('**/*', route); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(700)
            async def go(la, lo, z, when=''):
                asked.clear(); await pg.evaluate("([a, o, z, w]) => { Object.assign(PMTravelUI.state, {follow:false, panLat:a, panLon:o, zoom:z, when:w, mapDrawer:''}); PMTravelUI.render(); }", [la, lo, z, when]); await pg.wait_for_timeout(900)
                from PIL import Image; import io; box = await pg.locator('#tv-map').bounding_box(); im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); px = im.getpixel((int(box['x'] + box['width'] * .3), int(box['y'] + box['height'] * .7))); return px, {u.split('/')[2] for u in asked}
            near = lambda a, h: all(abs(x - y) < 30 for x, y in zip(a, COLOR[h]))
            px, h = await go(42.6326, -74.1903, 18); ok(near(px, 'orthos.its.ny.gov') and any('/Latest/' in u for u in asked), f'{lang}: New York State: the state photograph {px}'); ok(any('World_Imagery' in u for u in asked), f'{lang}: with the world under it')
            px, h = await go(42.6326, -74.1903, 11); ok('orthos.its.ny.gov' not in h and near(px, 'server.arcgisonline.com'), f'{lang}: from afar the world picture is enough')
            px, h = await go(42.6326, -74.1903, 18, 'yr:2004'); ok(near(px, 'orthos.its.ny.gov') and all('/2004/' in u for u in asked if 'orthos' in u), f'{lang}: the flight of 2004')
            px, h = await go(48.8566, 2.3522, 18, 'yr:2004'); ok(near(px, 'data.geopf.fr'), f'{lang}: Paris: a year of New York means nothing there, so the newest of France {px}')
            px, h = await go(31.7781, 35.2354, 18); ok(near(px, 'server.arcgisonline.com') and h == {'server.arcgisonline.com'}, f'{lang}: Jerusalem: the world picture, and nobody else is asked {h}')
            px, h = await go(31.7781, 35.2354, 18, 'ed:10'); ok(near(px, 'wayback.maptiles.arcgis.com') and all('/tile/10/' in u for u in asked), f'{lang}: an edition of 2014, anywhere')
            px, h = await go(39.05, -105.5, 18); ok(near(px, 'imagery.nationalmap.gov'), f'{lang}: Colorado: the photograph of USGS and USDA {px}')
            down.add('orthos.its.ny.gov'); await pg.reload(); await pg.wait_for_timeout(700); px, h = await go(42.6326, -74.1903, 18); ok(near(px, 'server.arcgisonline.com'), f'{lang}: the state server is down: the world picture shows {px}'); down.clear()
            # the sheet
            await pg.click('[data-tv-drawer=layers]'); await pg.wait_for_timeout(700); s = await pg.inner_text('.tv-map-drawer'); ok('NYS ITS' in s, f'{lang}: whose photograph it is'); o = await pg.evaluate("[...document.querySelectorAll('#tv-when option')].map(x => x.value)"); ok('yr:2004' in o and 'ed:10' in o and o[0] == '', f'{lang}: years and editions to choose')
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-aerial.png')
            await pg.select_option('#tv-when', 'ed:10'); await pg.wait_for_timeout(300); s = await pg.inner_text('.tv-map-drawer'); ok('2014-02-20' in s, f'{lang}: the day of the edition is told'); await pg.reload(); await pg.wait_for_timeout(600); ok(await pg.evaluate("PMTravelUI.state.when") == 'ed:10', f'{lang}: the choice is kept')
            # the ground by laser
            await pg.evaluate("PMTravelUI.state.layer = 'relief'"); px, h = await go(42.6326, -74.1903, 18); ok('elevation.nationalmap.gov' in h, f'{lang}: near the ground, the relief of one meter')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
