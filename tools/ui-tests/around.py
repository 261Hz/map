"""The sheets "Around you now", "Speed with two phones" and "Try it by a road", on a pretended phone.
Run after npm run build: python3 tools/ui-tests/around.py. With SHOTS=folder it leaves pictures there."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(HERE + '/tools.py').read().split('\nasync def main():')[0].replace('os.path.abspath(__file__)', repr(HERE + '/tools.py'), 1))
# Six senders about: a tag that stands to the east, one that walks up, a car's Wi-Fi, a silent one. The clock runs by hand, so that forty seconds take one
RADIO = """{ const L = {}, T = {}; window.__sig = (n, list) => (L[n] || []).slice().forEach(f => f({ list })); window.__quick = []; window.__packs = []; window.__in = d => (T.packet || []).forEach(f => f({ data: d }));
  const P = Capacitor.Plugins; P.Signals = { start: async () => ({ location: true, nearby: true, wifi: true, bt: true }), stop: async () => {}, quick: async q => { __quick.push(q.on); }, addListener: async (n, f) => { (L[n] ||= []).push(f); return { remove: async () => {} }; } };
  P.Team = { start: async () => {}, stop: async () => {}, send: async q => { __packs.push(q.data); return { to: 1 }; }, addListener: async (n, f) => { (T[n] ||= []).push(f); return { remove: async () => {} }; } };
  const real = Date.now.bind(Date); let add = 0; Date.now = () => real() + add; window.__step = ms => { add += ms; }; }"""
STATE = 'PMTravelUI.state'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he', 'ar'):
            cx = await b.new_context(viewport={'width': 360, 'height': 700}, device_scale_factor=2, timezone_id='America/New_York', has_touch=True); pg = await cx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK + SKY + ROUTER + PHONE + RADIO); await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test',lat:41.2,lon:-74.0,elev:20,tz:'America/New_York'}}));" % lang)
            await cx.route('**/*', route); await pg.goto('file://' + os.path.abspath(HERE + '/../../www/index.html')); await pg.wait_for_timeout(900)
            async def shot(n):
                if SHOTS: await pg.screenshot(path=f'{SHOTS}/{lang}-a-{n}.png')
            txt = lambda: pg.inner_text('#tv-map-drawer')
            await pg.evaluate("showTab('travel/hub', true)"); await pg.wait_for_timeout(300); await pg.click('[data-tv-open=around]'); await pg.wait_for_timeout(300); ok(await pg.locator('[data-ar-on]').count() == 1, f'{lang}: asks before it listens'); await shot('ask')
            await pg.click('[data-ar-on]'); await pg.wait_for_timeout(1300); ok(await pg.evaluate('__quick.at(-1)') is True, f'{lang}: listens every second')
            # thirty seconds, one a beat
            BEAT = """async ([from, n, turn]) => { const S = %s, near = i => Math.max(2, 28 - 1.5 * i); for (let i = from; i < from + n; i++) { __step(1000); const t = Date.now(); S.fix = { lat: 41.2, lon: -74, acc: 5, t, speed: 0 }; if (turn) Object.assign(S.ori, { on: true, heading: (i - from) * 9 %% 360 });
              const h = turn ? (i - from) * 9 : 0, w = Math.sin(i * 2.1); __sig('bt', [{ id: 'tag', name: 'Door beacon', one: -59, dbm: -70, mean: -70 + 5 * Math.cos((h - 90) * Math.PI / 180) + w, t }, { id: 'walk', look: 0x40, co: 76, dbm: -70, mean: -59 - 24 * Math.log10(near(i)) + .6 * w, t }, { id: 'none', dbm: -80, mean: -80 + w, t }]);
              if (i %% 10 === 0) __sig('wifi', [{ id: '00:1a:2b:00:00:01', name: 'Car hotspot', dbm: -62, mhz: 2437, busy: 4, t }]); await new Promise(r => setTimeout(r, 12)); } }""" % STATE
            await pg.evaluate(BEAT, [0, 17, False]); await pg.wait_for_timeout(1200); s = await txt(); want = {'en': 'coming closer', 'he': 'מתקרב', 'ar': 'يقترب'}[lang]; ok(want in s and 'Car hotspot' in s and {'en': 'connected to it: 4', 'he': 'מחוברים אליו: 4', 'ar': 'متصلون بها: 4'}[lang] in s and 'Door beacon' in s, f'{lang}: who is here and who comes: {s[:400]!r}'); ok('≈' in s, f'{lang}: distances'); ok(await pg.locator('.ar-come').count() == 1, f'{lang}: a thick ring for what comes'); await shot('around')
            await pg.click('[data-ar-turn]'); await pg.evaluate(BEAT, [17, 44, True]); await pg.evaluate(f"Object.assign({STATE}.ori, {{on:true, heading:0}})"); await pg.wait_for_timeout(1300); s = await txt(); ok({'en': 'on the right', 'he': 'מימין', 'ar': 'إلى اليمين'}[lang] in s and await pg.locator('.ar-dot').count() >= 1, f'{lang}: the tag stands on the right: {s[:500]!r}'); await shot('turned')
            # by a road: a mark, and a result
            await pg.click('[data-ar-go=roadtest]'); await pg.wait_for_timeout(200); await pg.click('[data-ar-rec]'); await pg.wait_for_timeout(200); ok((await pg.locator('[data-ar-mark=car]').bounding_box())['height'] >= 80, f'{lang}: a large button'); await pg.evaluate("__sig('bt', [])"); await pg.evaluate(BEAT, [0, 21, False]); await pg.click('[data-ar-mark=walk]'); await pg.evaluate(BEAT, [21, 3, False]); await pg.wait_for_timeout(1200); await shot('rec'); await pg.click('[data-ar-stop]'); await pg.wait_for_timeout(300); r = await pg.evaluate("document.querySelector('[data-ar-csv]') && 1"); s = await txt(); ok(r == 1 and '1' in s, f'{lang}: a result {s[:300]!r}'); await shot('result')
            # two phones: first a group, then another phone 60 m to the north that heard the same one ten seconds later, by a clock that is 5 s ahead
            await pg.evaluate(f"{STATE}.mapDrawer = 'twophones'; PMTravelUI.render()"); await pg.wait_for_timeout(200); ok(await pg.locator('[data-ar-go=team]').count() == 1, f'{lang}: needs a group'); await pg.click('[data-ar-go=team]'); await pg.wait_for_timeout(200); await pg.fill('#tl-tname', 'A'); await pg.fill('#tl-tword', 'kestrel nine'); await pg.click('[data-tl-tgo]'); await pg.wait_for_timeout(900)
            await pg.evaluate(f"{STATE}.mapDrawer = 'twophones'; PMTravelUI.render()"); await pg.wait_for_timeout(1300)
            r = await pg.evaluate("""async () => { const S = %s, k = await PMTeam.key('kestrel nine'), OFF = 5000, d = []; for (const x of __packs) { const m = await PMTeam.open(k, x); if (m) d.push(m.id); } const me = d[0]; let n = 0, top = 0; const say = async m => __in(await PMTeam.seal(k, { id: 'bb', name: 'Dana', t: Date.now() + OFF, ...m }));
              for (let i = 0; i < 34; i++) { __step(1000); const t = Date.now(); S.fix = { lat: 41.2, lon: -74, acc: 3, t, speed: 0 }; const r = Math.hypot((i - 12) * 6, 4); if (i === 12) top = t; if (r < 32) __sig('bt', [{ id: 'bike', name: 'Bike', dbm: -60, mean: -55 - 24 * Math.log10(r), t }]); if (i %% 3 === 0) await say({ k: 'at', lat: 41.2 + 60 / 111194.93, lon: -74, acc: 3 }); if (i %% 3 === 0) await say({ k: 'pk', pk: i > 24 ? [[PMAround.short('bike'), top + 10000 + OFF, 700]] : [], lag: { [me]: OFF + 20 } }); await new Promise(r => setTimeout(r, 60)); } return me; }""" % STATE)
            await pg.wait_for_timeout(2500); s = await txt(); ok('Dana' in s and 'Bike' in s, f'{lang}: the other phone, and what passed both: {s[:700]!r}'); v = await pg.evaluate("document.querySelector('#ar-two .nr-m b')?.textContent"); ok(v and re.search(r'1[2-5]|2[0-4]', v), f'{lang}: 6 m/s is 13 mph or 22 km/h: {v}'); await shot('two')
            # closed: the phone listens as before after twenty seconds
            await pg.evaluate("document.getElementById('tv-drawer-x').click(); __step(25000)"); await pg.wait_for_timeout(2300); ok(await pg.evaluate('__quick.at(-1)') is False, f'{lang}: and rests afterwards')
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f'{lang}: nothing runs out'); ok(not errs, f'{lang}: no errors {errs[:3]}'); await cx.close()
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
