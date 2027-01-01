"""Photos from the street, air and pollen, the flood layers, a siren by the microphone, and the finer heights, with a pretended network.
Run after npm run build: python3 tools/ui-tests/spot.py. With SHOTS=folder it leaves pictures there."""
import io, math, os, re, struct, tempfile, wave
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
import json
T = 'PMTravelUI.state'; WAV = tempfile.mkdtemp() + '/siren.wav'
def siren():
    w = wave.open(WAV, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); p = 0; b = bytearray()
    for i in range(48000 * 18): t = i / 48000; p += 2 * math.pi * (1000 + 450 * math.sin(2 * math.pi * t / 4.5)) / 48000; b += struct.pack('<h', int(9000 * math.sin(p)))
    w.writeframes(bytes(b)); w.close()
def photo(c): f = io.BytesIO(); Image.new('RGB', (320, 200), c).save(f, 'JPEG'); return f.getvalue()
def heights(h): f = io.BytesIO(); v = h + 32768; Image.new('RGB', (512, 512), (int(v) >> 8, int(v) & 255, int(v * 256) & 255)).save(f, 'WEBP', lossless=True); return f.getvalue()
async def main():
    siren()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={WAV}', '--autoplay-policy=no-user-gesture-required'])
        for lang in ('en', 'he', 'ar'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; asked = []; mode = {'fine': True}
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE)); await pg.route('**/*', only_ours); CO = {'Access-Control-Allow-Origin': '*'}
            async def pano(r): asked.append(r.request.url); m = re.search(r'bbox=([-\d.,%C]+)', r.request.url).group(1).replace('%2C', ',').split(','); lon = (float(m[0]) + float(m[2])) / 2; lat = (float(m[1]) + float(m[3])) / 2; await r.fulfill(content_type='application/json', headers=CO, body=json.dumps({'features': [{'id': f'x{i}', 'geometry': {'type': 'Point', 'coordinates': [lon + i * .0002, lat]}, 'properties': {'datetime': f'202{i+2}-05-05T10:00:00Z', 'view:azimuth': 90 * i, 'license': 'CC-BY-SA-4.0', 'geovisio:producer': 'Ann'}, 'assets': {'sd': {'href': f'https://pics.test/{i}.jpg'}, 'thumb': {'href': f'https://pics.test/{i}t.jpg'}}} for i in range(3)]}))
            async def mapi(r): asked.append(r.request.url); await r.fulfill(status=200, content_type='application/json', headers=CO, body=json.dumps({'data': [{'id': 9, 'thumb_1024_url': 'https://pics.test/m.jpg', 'geometry': {'coordinates': [-74.178, 42.651]}, 'compass_angle': 10, 'captured_at': 1700000000000, 'creator': {'username': 'bob'}}]}))
            async def pics(r): await r.fulfill(content_type='image/jpeg', headers=CO, body=photo((90, 120, 90) if 't.' in r.request.url else (60, 90, 150)))
            async def air(r): now = int(__import__('time').time()) // 3600 * 3600; H = {'time': [now + 3600 * i for i in range(24)], 'us_aqi': [60 + 5 * i for i in range(24)], 'pm2_5': [12] * 24, 'pm10': [20] * 24, 'ozone': [80] * 24, 'nitrogen_dioxide': [9] * 24, 'uv_index': [3] * 24, 'grass_pollen': [5 + i for i in range(24)] if lang == 'he' else [None] * 24}; asked.append(r.request.url); await r.fulfill(content_type='application/json', headers=CO, body=json.dumps({'hourly': H}))
            async def fine(r): asked.append(r.request.url); await (r.fulfill(content_type='image/webp', headers=CO, body=heights(731.5)) if mode['fine'] else r.fulfill(status=404, headers=CO))
            async def flood(r): asked.append(r.request.url); await r.fulfill(content_type='image/png', headers=CO, body=b'\x89PNG\r\n')
            for u, f in (('panoramax.xyz', pano), ('graph.mapillary', mapi), ('pics.test', pics), ('air-quality-api', air), ('mapterhorn', fine), ('unosatgis|FIMMapper', flood)): await pg.route(re.compile(u), f)
            await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-s-{n}.png')
            txt = lambda: pg.inner_text('#tv-map-drawer')
            await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(300); await pg.click('[data-tv-open=street]'); await pg.wait_for_timeout(900); ok(await pg.locator('.sp-pic').count() == 3, f'{lang}: three photos'); await pg.click('.sp-pic >> nth=1'); await pg.wait_for_timeout(500); ok(await pg.evaluate("document.querySelector('.sp-big img')?.naturalWidth") == 320 and 'Ann' in await txt(), f'{lang}: one large, with whose it is'); await shot('street')
            await pg.fill('#sp-key', 'MLY|1|abc'); await pg.click('[data-sp-key]'); await pg.wait_for_timeout(900); ok(await pg.locator('.sp-pic').count() == 4 or any('mapillary' in u for u in asked), f'{lang}: Mapillary by his key'); ok(await pg.locator('#sp-key').count() == 0, f'{lang}: the key is not shown again')
            await pg.click('#tv-drawer-x'); await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(300); await pg.click('[data-tv-open=breath]'); await pg.wait_for_timeout(700); s = await txt(); ok('60' in s and 'PM2.5' in s, f'{lang}: the air {s[:200]!r}'); ok(('28' in s) == (lang == 'he'), f'{lang}: pollen where the model has it'); ok(all(re.search(r'latitude=-?\d+\.\d&longitude=-?\d+\.\d&', u) for u in asked if 'air-quality' in u), f'{lang}: the place is told rounded'); await shot('air')
            # the finer heights, and the old ones where there are none
            h = await pg.evaluate("(async () => { const f = await PMTravelHost.heights([{lat: 46.5, lon: 8}], 50); return [f(46.5, 8), f.by, f.step]; })()"); ok(abs(h[0] - 731.5) < .01 and h[1] == 'Mapterhorn' and h[2] < 3, f'{lang}: fine heights {h}'); mode['fine'] = False
            h = await pg.evaluate("PMTravelHost.heights([{lat: 10.5, lon: 8}], 50).then(f => f.by || 'old', e => 'none')"); ok(h in ('old', 'none'), f'{lang}: without a survey the old ones {h}')
            # the flood layers are asked for
            await pg.evaluate(f"{T}.ov.flood = true; {T}.mapDrawer = 'layers'; {T}.zoom = 9; PMTravelUI.render()"); await pg.wait_for_timeout(900); ok(await pg.locator('[data-tv-ov=flood]').get_attribute('aria-pressed') == 'true' and any('unosatgis' in u for u in asked), f'{lang}: the flood layer'); await pg.evaluate(f"{T}.ov.flood = false")
            # a siren
            await pg.evaluate(f"{T}.mapDrawer = 'coming'; PMTravelUI.render()"); await pg.wait_for_timeout(200); await pg.click('[data-nr-ear]')
            for k in range(40):
                await pg.wait_for_timeout(400)
                if await pg.locator('#tv-map-drawer .nr-hot').count(): break
            ok({'en': 'Siren heard', 'he': 'נשמעת סירנה', 'ar': 'سُمعت صفارة'}[lang] in await txt(), f'{lang}: the siren is heard'); await shot('siren'); await pg.click('#tv-drawer-x'); await pg.evaluate("showTab('travel/map', true)"); await pg.wait_for_timeout(500); ok(await pg.locator('#tv-coming .nr-hot').count() == 1, f'{lang}: and told over the map'); await pg.evaluate(f"{T}.mapDrawer = 'coming'; PMTravelUI.render()"); await pg.click('[data-nr-ear]'); await pg.wait_for_timeout(200); ok(await pg.locator('.nr-hot').count() == 0, f'{lang}: off')
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f'{lang}: nothing runs out'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
