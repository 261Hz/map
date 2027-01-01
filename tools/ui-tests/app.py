"""The app round the map, in both languages: the first start, every page, the settings, and a copy of the data taken out and brought in.
Run after npm run build: python3 tools/ui-tests/app.py. With SHOTS=folder it leaves pictures there."""
import sys, os, asyncio, json, tempfile, threading, functools, http.server
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); SHOTS = os.environ.get('SHOTS')
exec(open(HERE + '/mocks_basic.py').read().split('async def main():')[0]); bad = 0
def ok(c, n):
    global bad; bad += not c; print(('ok   ' if c else 'FAIL ') + n, flush=True)
PAGES = ['travel/map', 'travel/compass', 'travel/position', 'travel/track', 'travel/speed', 'travel/hub', 'settings', 'backup', 'diag']
PLACE = "{name:'Test place',lat:42.6300,lon:-74.1900,elev:12,tz:'America/New_York'}"
# On a page: words in no language (undefined, NaN), anything wider than the screen, buttons too small for a finger or without a name
LOOK = """() => { const out = [], w = document.documentElement.clientWidth, seen = e => e.checkVisibility() && !e.closest('[hidden]');
  const m = document.body.innerText.match(/\\b(undefined|NaN|\\[object Object\\]|Invalid Date)\\b/); if (m) out.push('says ' + m[0]);
  if (document.documentElement.scrollWidth > w + 1) out.push('wider than the screen by ' + (document.documentElement.scrollWidth - w));
  for (const b of document.querySelectorAll('button,summary')) { if (!seen(b)) continue; const r = b.getBoundingClientRect(); if (!r.width) continue; if (!(b.innerText.trim() || b.getAttribute('aria-label') || b.title)) out.push('no name: ' + (b.id || b.className)); if (r.height < 28 || r.width < 28) out.push(`small: ${b.id || b.className || b.innerText.slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
  return out.slice(0, 6); }"""
# The page is served as on the phone, from an address, and not opened as a file: from a file, Chrome may forget what was saved when the page starts again
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WEB = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT + '/www')); threading.Thread(target=WEB.serve_forever, daemon=True).start(); HOME = f'http://localhost:{WEB.server_port}/'
async def only_ours(r): return await (r.continue_() if r.request.url.startswith(HOME) else r.abort())
async def fresh(b, lang, state=None, w=390):
    cx = await b.new_context(viewport={'width': w, 'height': 844}, timezone_id='America/New_York', locale='he-IL' if lang == 'he' else 'en-US'); pg = await cx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.add_init_script(MOCK)
    if state: await pg.add_init_script("if (!localStorage.getItem('pm-state')) localStorage.setItem('pm-state', JSON.stringify(%s))" % state)
    await pg.route('**/*', only_ours); await pg.goto(HOME + 'index.html'); await pg.wait_for_timeout(700); return cx, pg, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            # the first start: no place is guessed, and nothing but this page can be opened
            cx, pg, errs = await fresh(b, lang)
            ok(await pg.evaluate("__pm.page") == 'welcome' and await pg.evaluate("__pm.S.loc") is None, f'{lang}: a new phone is asked where to begin')
            ok(await pg.evaluate("document.documentElement.dir") == ('rtl' if lang == 'he' else 'ltr'), f'{lang}: the language of the phone is taken')
            await pg.evaluate("showTab('travel/map')"); ok(await pg.evaluate("__pm.page") == 'welcome', f'{lang}: the map waits for a place')
            await pg.fill('#find', '31.7780, 35.2354'); await pg.click('#find-go'); await pg.wait_for_function("__pm.page === 'travel/map'", timeout=8000)
            ok(await pg.evaluate("__pm.S.loc.tz") == 'Asia/Jerusalem', f'{lang}: typed coordinates open the map, in the zone of the place'); await cx.close()
            cx, pg, e2 = await fresh(b, lang); await pg.click('#me'); await pg.wait_for_function("__pm.page === 'travel/map'", timeout=8000)
            ok(abs(await pg.evaluate("__pm.S.loc.lat") - 39.3643) < 1e-6, f'{lang}: the position of the phone opens the map'); await cx.close()
            # every page
            for w in (390, 320):
                cx, pg, e3 = await fresh(b, lang, "{lang:'%s',loc:%s}" % (lang, PLACE), w)
                for q in PAGES:
                    await pg.evaluate("p => showTab(p, true)", q); await pg.wait_for_timeout(350); x = await pg.evaluate(LOOK); ok(not x, f'{lang} {w}: {q} {x or ""}')
                    if SHOTS and w == 390: await pg.screenshot(path=f'{SHOTS}/{lang}-{q.replace("/", "-")}.png')
                errs += e3
                if w == 320: await cx.close()
                else: keep = (cx, pg)
            cx, pg = keep
            await pg.go_back(); await pg.wait_for_timeout(200); ok(await pg.evaluate("__pm.page") == 'backup', f'{lang}: back returns to the page before')
            # settings
            await pg.evaluate("showTab('settings', true)"); await pg.select_option('[data-set=units]', 'si'); ok(await pg.evaluate("PMTravelHost.us") is False, f'{lang}: kilometers when chosen'); await pg.select_option('[data-set=units]', 'auto'); ok(await pg.evaluate("PMTravelHost.us") is True, f'{lang}: miles in New York by itself')
            await pg.uncheck('#wx'); ok(await pg.evaluate("!PMTravelHost.radar && !PMTravelHost.warnings && !PMTravelHost.wind && !PMTravelHost.stormPaths"), f'{lang}: weather switched off is not asked for'); await pg.check('#wx')
            # a copy out of this phone and into another
            await pg.evaluate("""() => { localStorage.setItem('pm-travel-wpts', JSON.stringify([{id:'w1', name:'Spring', sym:'water', lat:41.2, lon:-74.1, t:1}])); localStorage.setItem('pm-tomtom', 'SECRET'); }""")
            await pg.evaluate("showTab('backup', true)"); await pg.click('#copy-out'); await pg.wait_for_timeout(200); f = await pg.evaluate("__said.filter(x => x[0] === 'file').pop()[1]"); s = await pg.evaluate("__said.filter(x => x[0] === 'share').pop()[1]")
            ok(s['files'] == ['file:///cache/shared/' + f['name']] and 'text' not in s, f'{lang}: the copy is shared as a file'); ok('Spring' in f['text'] and 'SECRET' not in f['text'], f'{lang}: the marks are in it, the TomTom key is not')
            errs += e2; await cx.close()
            fn = os.path.join(tempfile.mkdtemp(), 'copy.json'); open(fn, 'w').write(f['text']); wrong = fn + '.txt'; open(wrong, 'w').write('{"a":1}')
            cx, pg, e4 = await fresh(b, lang, "{lang:'%s',loc:%s}" % (lang, PLACE)); await pg.evaluate("showTab('backup', true)")
            await pg.set_input_files('#copy-file', wrong); await pg.wait_for_timeout(200); ok(await pg.locator('#copy-yes').count() == 0 and len(await pg.inner_text('#copy-say')) > 10, f'{lang}: another file is refused, with a reason')
            await pg.set_input_files('#copy-file', fn); await pg.wait_for_timeout(200); ok(await pg.evaluate("localStorage.getItem('pm-travel-wpts')") is None, f'{lang}: nothing is changed before the yes')
            await pg.click('#copy-yes'); await pg.wait_for_timeout(900); ok(await pg.evaluate("PMTravelUI.state.waypoints[0]?.name") == 'Spring', f'{lang}: the marks are on the new phone'); errs += e4; await cx.close()
            ok(not errs, f'{lang}: no errors {errs[:3]}')
        await b.close()
    print(f'{bad} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
