"""Nothing that can be read or tapped may stand under the phone's own bars. Pretended bars (42 above, 48 below) are laid over every page, at its top and scrolled.
Run after npm run build: python3 tools/ui-tests/bars.py"""
import sys, os, asyncio
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
exec(open(HERE + '/mocks_basic.py').read().split('async def main():')[0]); T, B = 42, 48; bad = []
# Every button and word that stays in its place while the page scrolls, and lies even partly under a bar
LOOK = """([T, B]) => { const H = innerHeight, out = [];
const fixed = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return x; } return null; };
for (const e of document.querySelectorAll('button,a,input,select,b,h2,h3')) { if (!fixed(e) || !e.checkVisibility() || e.closest('[hidden]')) continue;
  const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.top >= H) continue;
  let s = e.parentElement; while (s && s !== document.body && !/auto|scroll/.test(getComputedStyle(s).overflowY)) s = s.parentElement; if (s && s !== document.body) continue; // scrolls inside a sheet
  if (r.top < T - 1 && r.bottom > 2 || r.bottom > H - B + 1 && r.top < H - 2) out.push(`${e.id || e.className || e.tagName} "${(e.innerText || e.getAttribute('aria-label') || '').slice(0, 24)}" ${Math.round(r.top)}-${Math.round(r.bottom)}`); }
return out.slice(0, 6); }"""
PAGES = ['travel/map', 'travel/compass', 'travel/position', 'travel/track', 'travel/speed', 'travel/hub', 'settings', 'backup', 'diag']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for lang in ('en', 'he'):
            for loc in ('null', "{name:'New York',lat:40.76,lon:-74.12,elev:20,tz:'America/New_York'}"):
                pg = await b.new_page(viewport={'width': 390, 'height': 844}, timezone_id='America/New_York'); await pg.add_init_script(MOCK)
                await pg.add_init_script("localStorage.setItem('pm-state', JSON.stringify({lang:'%s',loc:%s}))" % (lang, loc))
                await pg.route('**/*', route); await pg.goto('file://' + ROOT + '/www/index.html'); await pg.wait_for_timeout(1000)
                cd = await pg.context.new_cdp_session(pg); await cd.send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': T, 'bottom': B}})
                for q in PAGES if loc != 'null' else ['welcome']:
                    await pg.evaluate("p => showTab(p, true)", q); await pg.wait_for_timeout(300)
                    for y in (0, 260):
                        await pg.evaluate("y => scrollTo(0, y)", y); await pg.wait_for_timeout(80); x = await pg.evaluate(LOOK, [T, B])
                        if x: bad.append(f'{lang} {q} at {y}: {x}'); print('FAIL', bad[-1])
                await pg.close()
        await b.close()
    print(f'{len(bad)} failures'); sys.exit(1 if bad else 0)
asyncio.run(main())
