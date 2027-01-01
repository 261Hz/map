"""What the map draws (a saved map must not lie over the one that was chosen), the newest satellite picture, the map drawn on the phone, and the sheets of src/deep-ui.js, on a pretended phone.
Run after npm run build: python3 tools/ui-tests/deep.py. With SHOTS=folder it leaves pictures there."""
import os, re, subprocess, base64
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/ready.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/ready.py'), 1))
SQ = json.loads(subprocess.run(['node', HERE + '/../../tests/mvt-make.js', str(LA), str(LO)], capture_output=True, text=True, check=True).stdout); B = {k: base64.b64decode(SQ[k]) for k in ('square', 'transportation', 'addresses', 'buildings')}
def color(*c): b = io.BytesIO(); Image.new('RGB', (256, 256), c).save(b, 'PNG'); return b.getvalue()
RED, GREEN, BLUE = color(220, 30, 30), color(30, 180, 60), color(40, 60, 220)
SAVED = "PMTravelUI.state.storageInfo = { root: '/saved' }; Capacitor.convertFileSrc = u => 'https://saved.test' + u.slice(7); 0"
# the color in the middle third of one of two maps, or of the whole
async def look(pg):
    """The map as it is seen, as numbers"""
    return np.asarray(Image.open(io.BytesIO(await pg.locator('#tv-map').screenshot())).convert('RGB')).astype(int)
def dot(a, i, n): h = a.shape[0] / n; w = a.shape[1]; return [int(v) for v in a[int(h * (i + .3)):int(h * (i + .5)), int(w * .1):int(w * .6)].reshape(-1, 3).mean(0)]
is_ = lambda c, k: max(range(3), key=lambda i: c[i]) == 'rgb'.index(k) and c['rgb'.index(k)] > 110
def near(st): return [{'id': 'S2B_MSIL2A_%s_R054_T18TWM_%s' % (q, q), 'geometry': {'type': 'Polygon', 'coordinates': [[[LO - 1, LA - 1], [LO + 1, LA - 1], [LO + 1, LA + 1], [LO - 1, LA + 1], [LO - 1, LA - 1]]]}, 'properties': {'datetime': t, 'eo:cloud_cover': c}} for q, t, c in st]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
        for lang in ('en', 'he'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York'); pg = await cx.new_page(); errs = []; asked = []; S = 'PMTravelUI.state'; down = {'x': False}
            await pg.clock.install(time=1782921600); pg.on('pageerror', lambda e: errs.append(str(e)[:400])); await pg.add_init_script(MOCK + SKY + ROUTER + PLUG)
            await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test',lat:%s,lon:%s,elev:300,tz:'America/New_York'}}));" % (lang, LA, LO))
            async def net(r):
                u = r.request.url; pic = lambda c: r.fulfill(body=c, content_type='image/png', headers=CORS)
                if u.startswith(HOME): return await r.continue_()
                asked.append(u); m = re.search(r'terrarium/(\d+)/(\d+)/(\d+)\.png', u)
                if u.startswith('https://saved.test'): return await (pic(RED) if re.search(r'/topo/1[0-3]/', u) else r.abort())
                if down['x']: return await r.abort()
                if m: return await pic(tile(*map(int, m.groups())))
                if 'stac/v1/search' in u: return await r.fulfill(json={'features': near([('20260630T155659', '2026-06-30T15:56:59Z', 90), ('20260628T155659', '2026-06-28T15:56:59Z', 4)])}, headers=CORS)
                if 'planetarycomputer' in u: return await pic(BLUE)
                if u.endswith('openfreemap.org/planet'): return await r.fulfill(json={'tiles': ['https://tiles.openfreemap.org/planet/1_pt/{z}/{x}/{y}.pbf']}, headers=CORS)
                if '.pbf' in u: return await r.fulfill(body=B['square'] if f"/14/{SQ['X']}/{SQ['Y']}.pbf" in u else b'', content_type='application/x-protobuf', headers=CORS)
                if 'list-type=2' in u: return await r.fulfill(body='<x><Prefix>tiles/2026-06-17.0/</Prefix></x>', headers=CORS)
                m = re.search(r'/(\w+)\.pmtiles', u)
                if m: a, z = map(int, re.search(r'(\d+)-(\d+)', r.request.headers['range']).groups()); return await r.fulfill(status=206, body=B[m[1]][a:z + 1], headers={**CORS, 'Content-Range': f'bytes {a}-{z}/{len(B[m[1]])}'})
                if 'hearham' in u: return await r.fulfill(json=[{'callsign': f'W2X{i}', 'latitude': LA + i * .1, 'longitude': LO, 'city': 'Hill', 'mode': 'FM', 'encode': '100.0', 'decode': '', 'frequency': 146640000 + i * 15000, 'offset': -600000, 'operational': 1} for i in range(120)], headers=CORS)
                if 'Special_Use' in u: return await r.fulfill(json={'features': [{'geometry': {'type': 'Polygon', 'coordinates': [[[LO - .1, LA - .1], [LO + .1, LA - .1], [LO + .1, LA + .1], [LO - .1, LA + .1], [LO - .1, LA - .1]]]}, 'properties': {'NAME': 'R-5206', 'TYPE_CODE': 'R', 'LOWER_VAL': '0', 'LOWER_UOM': 'FT', 'LOWER_CODE': 'SFC', 'UPPER_VAL': '5000', 'UPPER_UOM': 'FT', 'UPPER_CODE': 'MSL', 'TIMESOFUSE': '0800 - 1700'}}]}, headers=CORS)
                if 'Class_Airspace' in u: return await r.fulfill(json={'features': []}, headers=CORS)
                if re.search('adsb', u): return await r.fulfill(json={'ac': [{'hex': f'a{i}', 'flight': f'TST{i}', 'lat': LA + i * .02, 'lon': LO, 'alt_baro': 30000, 'alt_geom': 30500, 'gs': 400, 'track': 90, 'tas': 420, 'true_heading': 95, 'mach': .78, 'oat': -40, 'nic': 0 if i < 12 else 8, 'nac_p': 0 if i < 12 else 10, 'seen_pos': 1, 'type': 'adsb_icao'} for i in range(40)], 'now': 1782921600, 'msg': 'No error'}, headers=CORS)
                if 'interpreter' in u: q = unquote_plus(u); return await r.fulfill(json={'elements': [] if 'power' in q else ROADS if 'waterway' in q else []}, headers=CORS)
                if 'gibs' in u: return await pic(BLUE)
                if re.search(r'USGSTopo|World_Topo', u): return await pic(RED)
                if re.search(r'Imagery|NAIP|wayback|orthos|/tile/|MapServer|ImageServer', u, re.I): return await pic(GREEN)
                await r.abort()
            await pg.route('**/*', net); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(900); await pg.evaluate(SAVED)
            fix = lambda: pg.evaluate("([a, o]) => PMTravelUI.onFix({lat:a, lon:o, alt:300, acc:6, vacc:8, speed:0, t:Date.now()})", [LA, LO])
            async def text(q='#tv-map-drawer'): return re.sub(r'\s+', ' ', await pg.inner_text(q))
            async def view(**k): await fix(); await pg.evaluate("k => { const S = PMTravelUI.state; S.mapDrawer = ''; S.pick = null; const ov = k.ov || {}; delete k.ov; for (const i of Object.keys(S.ov)) S.ov[i] = false; Object.assign(S.ov, ov); Object.assign(S, k); showTab('travel/map', true); PMTravelUI.render(); }", k); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-d-{n}.png')
            async def sheet(n): await view(zoom=15, layer='topo'); await pg.evaluate("n => { PMTravelUI.state.mapDrawer = n; PMTravelUI.render(); }", n); await pg.wait_for_timeout(250)
            async def done(): await pg.wait_for_function("() => !/Looking…|מחפש…|Reading…|קורא…/.test(document.getElementById('tv-map-drawer')?.innerText || '')", timeout=20000); await pg.wait_for_timeout(300)
            async def fine(n): x = await pg.evaluate(LOOK); ok(not x, f'{lang}: {n}: it fits {x or ""}'); await shot(n)
            # the report of Jan 1: a saved topo map lay over both of two maps
            for z in (11, 12, 14): await view(zoom=z, layer='sharp', ov={}); c = dot(await look(pg), 0, 1); ok(is_(c, 'g'), f'{lang}: the photograph at zoom {z} is not hidden by the saved map {c}')
            await view(zoom=12, layer='sharp', layer2='at-today', ov={'split': True}); a, c = dot(await look(pg), 0, 2), dot(await look(pg), 1, 2); ok(is_(a, 'g') and not is_(c, 'r'), f'{lang}: nor in two maps {a} {c}'); await shot('two')
            # no answer from the servers: then the saved one shows
            down['x'] = True; await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate(SAVED); await view(zoom=12, layer='sharp', ov={}); await pg.wait_for_timeout(500); c = dot(await look(pg), 0, 1); ok(is_(c, 'r'), f'{lang}: with no answer the saved map stands in {c}')
            # and the pictures are asked for again once there is an answer
            down['x'] = False; await pg.clock.run_for(17000); await fix(); await pg.wait_for_timeout(700); c = dot(await look(pg), 0, 1); ok(is_(c, 'g'), f'{lang}: a picture that failed is asked for again {c}')
            # the newest clear picture from space
            await view(zoom=13, layer='fresh', ov={}); await pg.wait_for_timeout(500); c = dot(await look(pg), 0, 1); ok(is_(c, 'b'), f'{lang}: the newest satellite picture {c}'); ok(any('item=S2B_MSIL2A_20260628' in u for u in asked), f'{lang}: the newest clear one, not the cloudy one')
            await pg.evaluate("() => { PMTravelUI.state.mapDrawer = 'layers'; PMTravelUI.render(); }"); await pg.wait_for_timeout(250); ok(await pg.locator('#tv-fresh option').count() == 2, f'{lang}: both days are offered'); await fine('fresh'); await pg.select_option('#tv-freshv', 'plants'); await pg.wait_for_timeout(500); ok(any('assets=B08' in u for u in asked), f'{lang}: plants')
            # the map drawn on the phone, its names, and what Overture adds; then with no signal
            await view(zoom=16, layer='vector', ov={'overture': True}); await pg.wait_for_timeout(1200); await shot('drawn'); c = dot(await look(pg), 0, 1); ok(min(c) > 190, f'{lang}: it is drawn {c}'); ok(any('transportation.pmtiles' in u for u in asked), f'{lang}: Overture is read in parts')
            v = await look(pg); q = [int((np.abs(v - np.array(k)).max(2) < 14).sum()) for k in ((194, 24, 122), (245, 208, 137))]; ok(q[0] > 200 and q[1] > 200, f'{lang}: the road, and in magenta the one that is missing {q}')
            await cx.set_offline(True); await view(zoom=17, layer='vector', ov={}); await pg.wait_for_timeout(700); c = dot(await look(pg), 0, 1); ok(min(c) > 190, f'{lang}: with no signal too {c}'); await shot('offline'); await cx.set_offline(False)
            # the sheets
            await sheet('gaps'); await pg.click('[data-dp-gaps]'); await done(); s = await text(); ok(await pg.locator('[data-dp-gap]').count() == 2, f'{lang}: two ways between three houses {s[:500]}'); await fine('gaps'); await pg.click('[data-dp-gap="0"]'); await pg.wait_for_timeout(500); await shot('gaps-map')
            await sheet('land'); await pg.click('[data-dp-land]'); await done(); s = await text(); ok(await pg.locator('[data-dp-flat]').count() >= 1, f'{lang}: flat ground {s[:400]}'); await fine('land')
            await sheet('repeat'); await pg.click('[data-dp-rep]'); await done(); s = await text(); ok('W2X0' in s and '146.04 MHz' in s.replace('146.040', '146.04') and 'W2X99' not in s, f'{lang}: repeaters {s[:500]}'); await fine('repeat')
            await sheet('airspace'); await pg.click('[data-dp-air]'); await done(); s = await text(); ok('R-5206' in s and '5,000 ft' in s, f'{lang}: airspace {s[:400]}'); await fine('airspace')
            await sheet('skygps'); await pg.click('[data-dp-gps]'); await done(); s = await text(); ok(re.search('Many have trouble|לרבים יש בעיה', s) and '12' in s and re.search('wind up there|הרוח שם', s), f'{lang}: GPS in the sky {s[:500]}'); await fine('skygps')
            await sheet('signed'); await pg.evaluate("PMTravelUI.deep && 0"); s = await text(); ok(re.search('No page of Galileo|עדיין לא הגיע', s), f'{lang}: signature, nothing heard'); await fine('signed')
            # the recording: a jump of five kilometers in a file of GnssLogger
            f = '# Fix,Provider,LatitudeDegrees,LongitudeDegrees,AltitudeMeters,SpeedMps,AccuracyMeters,BearingDegrees,UnixTimeMillis\n' + ''.join(f'Fix,GPS,{69.27 + (.05 if i > 40 else 0) + i * 1e-5:.6f},15.97,10,1.1,4,0,{1725958800000 + i * 1000}\n' for i in range(80))
            await sheet('replay'); await pg.set_input_files('#dp-file', {'name': 'walk.txt', 'mimeType': 'text/plain', 'buffer': f.encode()}); await done(); s = await text(); ok('0:41' in s and re.search('farther than anyone|רחוקה מכפי', s), f'{lang}: the recording {s[:600]}'); await fine('replay')
            # the camera: opens, closes, and a picture of nothing gives no direction
            await sheet('ridge'); await pg.click('[data-dp-ridge]'); await pg.wait_for_selector('.dp-cam video', timeout=15000); await pg.wait_for_timeout(900); await shot('camera'); await pg.click('.dp-cam .pri'); await pg.wait_for_timeout(700); s = await text(); ok(re.search('Not sure|לא ודאי', s) and await pg.locator('.dp-cam').count() == 0, f'{lang}: no hills, no direction {s[-500:]}'); await fine('ridge')
            # turning round: true satellites fade one after another; false ones together
            for false in (False, True):
                await sheet('turn'); await pg.click('[data-dp-turn]')
                for i in range(80):
                    await pg.evaluate("""([h, f]) => { const S = PMTravelUI.state; Object.assign(S.ori, { on: true, heading: h }); S.sats = [[10, 30], [60, 45], [100, 20], [150, 60], [200, 35], [240, 15], [290, 50], [330, 25]].map(([az, el], i) => ({ c: 1, id: i + 1, az, el, mhz: 1575.42, used: true, cn0: 36 + 4 * Math.cos((h - (f ? 215 : az)) * Math.PI / 180) + Math.sin(h * 7 + i * 3) })); }""", [i * 360 / 72 % 360, false]); await pg.clock.run_for(500)
                s = await text(); ok(re.search('come from one place|באים ממקום אחד' if false else 'stand where they should|נמצאים במקומם', s), f'{lang}: turning round, {"false" if false else "true"} signals {s[:600]}'); await fine('turn-' + ('false' if false else 'true'))
            await sheet('check'); ok(await pg.locator('[data-dp-go]').count() == 4, f'{lang}: the ways to check are on the sheet'); await pg.click('[data-dp-go=signed]'); await pg.wait_for_timeout(200); ok(await pg.evaluate("PMTravelUI.state.mapDrawer") == 'signed', f'{lang}: and lead there')
            ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
