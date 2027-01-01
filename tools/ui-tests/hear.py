# Speed by ear, from end to end: a road made by a computer is played into the browser's microphone, and the page has to tell how fast each car went. Then: nothing listens once the page is left.
import asyncio, math, os, random, struct, sys, tempfile, wave
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); APP = 'file://' + os.path.abspath(os.path.join(HERE, '../../www/index.html')); CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); bad = 0
def ok(c, n):
    global bad; print('ok  ' if c else 'FAIL', n); bad += not c
def road(path, cars, rate=16000, sec=8):
    random.seed(4); w = wave.open(path, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); c = 331.3*math.sqrt(1 + 15/273.15)
    for v, d, f0 in cars:
        for i in range(rate*sec):
            t = i/rate - sec/2; te = t
            for _ in range(5): te = t - math.hypot(v*te, d)/c
            s = sum(math.sin(6.283185*f0*k*te + k)/math.sqrt(k) for k in range(1, 13)) + random.gauss(0, .8); w.writeframesraw(struct.pack('<h', int(max(-32000, min(32000, 3000*(s*d/math.hypot(v*te, d) + random.gauss(0, .05)))))))
    w.close()
async def main():
    f = os.path.join(tempfile.mkdtemp(), 'road.wav'); road(f, [(17.88, 4, 92), (29, 5, 108)])
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + f, '--autoplay-policy=no-user-gesture-required'])
        for lang in ('en', 'he'):
            pg = await b.new_page(viewport={'width': 390, 'height': 844}, timezone_id='America/New_York'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script("window.__noWelcome=1;localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test place',lat:42.64,lon:-74.17,elev:20,tz:'America/New_York'}}))" % lang)
            await pg.route('http*://**', lambda r: r.abort()); await pg.goto(APP); await pg.wait_for_timeout(1500); await pg.evaluate("showTab('travel/speed', true)"); await pg.click('#hr-b'); l = []
            for _ in range(40):
                await pg.wait_for_timeout(1000); l = await pg.evaluate('PMHear.E.l.map(x => x.v*2.23694)')
                if len(l) >= 2: break
            for want in (40, 65): ok(any(abs(x - want) < 4 for x in l), f'{lang}: a car at {want} mph is heard {[round(x, 1) for x in l]}')
            await pg.evaluate("showTab('travel/hub', true)"); ok(await pg.evaluate('!PMHear.E.on && !PMHear.E.st && PMHear.E.buf.every(x => x === 0)'), f'{lang}: off when the page is left, and the sound is gone'); ok(not errs, f'{lang}: no script errors {errs[:2]}'); await pg.close()
        # the counters, with a pretended Android side and a pretended tire receiver, and the clock pushed on
        for lang in ('en', 'he'):
            pg = await b.new_page(viewport={'width': 390, 'height': 844}, timezone_id='America/New_York'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); socks = []
            await pg.clock.install(time=1798718400); await pg.clock.resume()
            await pg.add_init_script("window.__noWelcome=1;localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:{name:'Test place',lat:42.64,lon:-74.17,elev:20,tz:'America/New_York'}}))" % lang)
            await pg.route('http*://**', lambda r: r.abort()); await pg.route_web_socket('ws://127.0.0.1:8433/ws', lambda w: socks.append(w)); await pg.goto(APP); await pg.wait_for_timeout(1500); await pg.evaluate("showTab('travel/speed', true)")
            await pg.click('[data-hr=hr-wifi]'); await pg.wait_for_timeout(300); ok(('Android app only' if lang == 'en' else 'Android') in await pg.inner_text('#hr-wifi'), f'{lang}: with no Android the Wi-Fi counter says so')
            await pg.evaluate("window.__salts=new Set();let n=0;PMTravelHost.CP={Travel:{askLocation:async()=>({fine:true}),wifiLook:async({salt})=>{__salts.add(salt);n++;return {l:['shop','home','c'+n,'d'+n].map(x=>salt+x),old:0}}}}")
            await pg.click('[data-hr=hr-wifi]'); await pg.click('[data-hr=hr-tire]'); await pg.wait_for_timeout(300)
            for m in range(4):
                for k in range(8): socks[-1].send('{"model":"Schrader","type":"TPMS","id":"%d","pressure_kPa":%d}' % (m*10 + k, 150 if k == 0 else 230))
                socks[-1].send('{"model":"Acurite","id":4,"temperature_C":3}'); 
                for _ in range(12): await pg.clock.run_for(5000); await pg.wait_for_timeout(15)
            await pg.wait_for_timeout(300); W, T = await pg.inner_text('#hr-wifi'), await pg.inner_text('#hr-tire'); print('   ', W.replace('\n', ' | ')); print('   ', T.replace('\n', ' | '))
            q = await pg.evaluate('PMHear.WF.c.list()'); ok(any(x['stay'] == 2 and x['n'] == 6 for x in q), f'{lang}: two stand, four came and went {q}'); q = await pg.evaluate('PMHear.TR.c.list()'); ok(any(x['n'] == 8 for x in q), f'{lang}: eight tires, and nothing else, are heard {q}'); ok(await pg.evaluate('__salts.size>=3'), f'{lang}: a new word every minute')
            await pg.evaluate("document.querySelector('.hr-d2').open=true"); await pg.wait_for_timeout(200); await pg.screenshot(path=os.path.join(tempfile.gettempdir(), f'pass_{lang}.png'), full_page=True)
            await pg.evaluate("showTab('travel/hub', true)"); ok(await pg.evaluate('!PMHear.WF.on && !PMHear.TR.on && !PMHear.WF.c && !PMHear.TR.c'), f'{lang}: the counters stop and forget when the page is left'); ok(not errs, f'{lang}: no script errors {errs[:2]}'); await pg.close()
        await b.close()
    print(bad, 'failures'); sys.exit(bool(bad))
asyncio.run(main())
