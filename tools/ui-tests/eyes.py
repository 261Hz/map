"""The sheet "What the camera sees": the real detector, in the app's own worker, on a photograph of a highway that is given to Chrome as its camera.
tests/data/road.jpg is from github.com/udacity/CarND-Vehicle-Detection (MIT license). Run after npm run build: python3 tools/ui-tests/eyes.py. With SHOTS=folder it leaves pictures there; FILM=file.mjpeg takes a film instead."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/position.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/position.py')))
import shutil, tempfile
FILM = os.environ.get('FILM') or shutil.copy(HERE + '/../../tests/data/road.jpg', tempfile.mkdtemp() + '/road.mjpeg')
T = 'PMTravelUI.state'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={FILM}'])
        for lang in ('en', 'he', 'ar'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; out = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('request', lambda r: out.append(r.url) if not r.url.startswith((HOME, 'data:', 'blob:')) else None); await pg.add_init_script(MOCK + SKY + "Capacitor.Plugins.Sensors = { ...(Capacitor.Plugins.Sensors || {}), lens: async () => ({ f: 8.81, w: 9.8, h: 7.3 }) };")
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}));" % (lang, PLACE)); await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-e-{n}.png')
            await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(300); await pg.click('[data-tv-open=eyes]'); await pg.wait_for_timeout(300); await shot('ask'); await pg.click('[data-ey-go]')
            for k in range(80):
                await pg.wait_for_timeout(250); await pg.evaluate(f"{T}.fix = {{ lat: 41.2, lon: -74, acc: 5, t: Date.now(), speed: 29 }}")
                if await pg.locator('.ey-pic .ey-it').count() >= 2: break
            await pg.wait_for_timeout(1500); await pg.evaluate(f"{T}.fix = {{ lat: 41.2, lon: -74, acc: 5, t: Date.now(), speed: 29 }}"); await pg.wait_for_timeout(400); s = await pg.inner_text('#tv-map-drawer'); n = await pg.locator('#ey-live .ey-it').count(); ok(n >= 2 and {'en': 'Car', 'he': 'מכונית', 'ar': 'سيارة'}[lang] in s, f'{lang}: two cars ahead: {n} {s[:300]!r}'); await shot('sheet')
            # by hand: the car on the right is 103 pixels high and the lens 1150 pixels, so some 18 m away, 21 degrees to the right
            q = await pg.evaluate("(() => { const q = [...document.querySelectorAll('#ey-live .ar-l')].length; return [q, document.querySelector('#ey-live .ar-l .nr-m small').textContent]; })()"); ok(q[0] >= 2 and re.search(r'\d', q[1]), f'{lang}: with bounds {q}')
            if not os.environ.get('FILM'): d = await pg.evaluate("document.querySelector('#ey-live .ar-l .nr-m b').textContent"); ok(re.search(r'(5[0-9]|6[0-5]) ', d), f'{lang}: the nearer one some 57 ft away: {d}'); ok({'en': 'same distance', 'he': 'באותו מרחק', 'ar': 'المسافة نفسها'}[lang] in s, f'{lang}: a still photograph keeps its distance {s[:300]!r}')
            await pg.click('[data-ey-show]'); await pg.wait_for_timeout(600); ok(await pg.evaluate("document.getElementById('ey-cam').width") == 1280, f'{lang}: the camera itself'); await pg.evaluate("document.getElementById('ey-cam').scrollIntoView({block: 'end'})"); await shot('camera')
            await pg.click('#tv-drawer-x'); await pg.evaluate("showTab('travel/map', true)"); await pg.wait_for_timeout(900); ok(await pg.locator('.ey-card .ey-it').count() >= 2, f'{lang}: the small picture over the map'); h = await pg.evaluate("document.querySelector('.ey-card').getBoundingClientRect().height"); ok(h < 190, f'{lang}: small {h}'); await shot('card')
            # the camera stops and says nothing: it is opened again
            await pg.evaluate("PMTravelUI.eyes.state.v.pause()"); await pg.wait_for_timeout(5500); ok(await pg.evaluate('PMTravelUI.eyes.state.again') == 1 and await pg.locator('.ey-card .ey-it').count() >= 2, f'{lang}: a camera that froze is opened again')
            await pg.click('.ey-card'); await pg.wait_for_timeout(300); await pg.click('[data-ey-stop]'); await pg.wait_for_timeout(300); ok(await pg.locator('[data-ey-go]').count() == 1, f'{lang}: stopped'); ok(not [u for u in out if 'eyes' in u or 'onnx' in u or 'jsdelivr' in u], f'{lang}: nothing for it was asked of the web')
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f'{lang}: nothing runs out'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
