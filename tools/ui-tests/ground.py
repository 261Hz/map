# The Travel map's tools of the field: finding a place, a point by bearing, measuring, steepness, what stands on the ground, kinds of marks.
import asyncio,sys,json,re,os,io,math
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.environ.get('SHOTS')
exec(open(HERE+'/mocks_basic.py').read().split('async def main():')[0])
from PIL import Image
_r=route
def png(z,x,y): # a hill of 1 in 1.6 (32 degrees) in the east, flat in the west
    im=Image.new('RGB',(256,256));px=im.load();n=2**z
    for i in range(256):
        lon=(x+i/256)/n*360-180;h=max(0,(lon+74.0)*111195*math.cos(math.radians(41.2))*.625);v=h+32768;c=(int(v//256)%256,int(v)%256,int(v*256)%256)
        for j in range(256): px[i,j]=c
    b=io.BytesIO();im.save(b,'PNG');return b.getvalue()
asked=[]
async def route(r):
    u=r.request.url;C={'Access-Control-Allow-Origin':'*'};m=re.search(r'(?:terrarium|elevation-tiles[^/]*)/(?:terrarium/)?(\d+)/(\d+)/(\d+)\.png',u)
    if m: return await r.fulfill(body=png(*map(int,m.groups())),content_type='image/png',headers=C)
    if 'nominatim' in u and '/search' in u: asked.append(u);return await r.fulfill(json=[{'name':'Bear Hill','display_name':'Bear Hill, Rockland County, New York','type':'peak','lat':'41.21','lon':'-74.005','address':{}}],headers=C)
    if 'geocoding-api' in u: return await r.fulfill(json={'results':[]},headers=C)
    if 'interpreter' in u:
        q=__import__('urllib.parse').parse.unquote((r.request.post_data or '')+u);E=[{'type':'node','id':1,'lat':41.202,'lon':-74.004,'tags':{'natural':'spring','name':'Cold Spring'}},{'type':'node','id':2,'lat':41.198,'lon':-73.997,'tags':{'amenity':'hunting_stand'}},{'type':'node','id':3,'lat':41.205,'lon':-73.996,'tags':{'natural':'peak','name':'Bald Top','ele':'310'}},{'type':'node','id':4,'lat':41.196,'lon':-74.003,'tags':{'amenity':'shelter','shelter_type':'lean_to'}}]
        return await r.fulfill(json={'elements':E if 'hunting_stand' in q else []},headers=C)
    return await _r(r)
bad=0
def ok(c,n):
    global bad;bad+=not c;print(('ok   ' if c else 'FAIL ')+n,flush=True)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    for lang in('en','he'):
        errs=[];pg=await b.new_page(viewport={'width':390,'height':844},timezone_id='America/New_York');pg.on('pageerror',lambda e:errs.append(str(e)[:300]));await pg.add_init_script(MOCK)
        await pg.add_init_script("window.__noWelcome=1;localStorage.setItem('pm-travel-tiles','true');localStorage.setItem('pm-state',JSON.stringify({lang:'%s',loc:{name:'Hills',lat:41.2,lon:-74.0,elev:20,tz:'America/New_York'},opt:{bld:'0'}}));localStorage.setItem('pm-travel-overlays',JSON.stringify({steep:true,spots:true}))"%lang)
        shot=lambda n:pg.screenshot(path=f'{OUT}/ground_{n}_{lang}.png') if OUT else asyncio.sleep(0);txt=lambda s:pg.evaluate("s=>[...document.querySelectorAll(s)].map(x=>x.innerText).join(' | ')",s)
        async def until(js,ms=15000):
            try:await pg.wait_for_function(js,timeout=ms);return True
            except Exception:return False
        await pg.add_init_script("try { localStorage.setItem('pm-pick-all', 'true'); } catch (e) {}"); await pg.route('**/*',route);await pg.goto('file://'+os.path.abspath(HERE+'/../../www/index.html'));await pg.wait_for_timeout(1200);await pg.evaluate("showTab('travel/map',true)");await pg.wait_for_timeout(800)
        s=await txt('#tv-map-stats');ok(re.search(r'\d+ (min|דק)',s) is not None,f"{lang}: light left: {re.sub(chr(10),' ',s)[:70]}")
        L=await pg.evaluate("()=>{const D=x=>Date.parse(x),f=x=>{const q=PMTravelUI.lightLeft({lat:41.2,lon:-74},D(x));return q&&[q.k,Math.round(q.left/60000)]};return [f('2026-12-30T17:00:00Z'),f('2026-12-30T21:45:00Z'),f('2026-12-31T03:00:00Z'),f('2026-12-31T12:00:00Z')]}");print('   ',L);ok([x[0] for x in L]==['day','dusk','night','dawn'] and 270<L[0][1]<285 and 0<L[1][1]<30 and 500<L[2][1]<560,f'{lang}: day, dusk, dark and dawn')
        await pg.click('[data-tv-drawer=find]');await pg.fill('#tv-find-q','bear hill');await pg.click('#tv-find-go');ok(await until("()=>document.querySelector('[data-tv-find]')"),f'{lang}: a place is found by its name');await shot('find');ok(bool(asked) and all(re.search(r'viewbox=(-?\d+\.\d(,|%2C|&|$)){4}',u) for u in asked),f'{lang}: the place looked at is sent rounded')
        await pg.click('[data-tv-find]');await pg.wait_for_timeout(500);ok('Bear Hill' in await txt('.tv-sheet-head'),f'{lang}: it opens under its name');await pg.wait_for_timeout(2500);await shot('found')
        await pg.click('#tv-me-add');await pg.evaluate("()=>{const S=PMTravelUI.state;S.pick={lat:41.21,lon:-73.995};PMTravelUI.render()}");await pg.click('#tv-me-add');await pg.evaluate("()=>{PMTravelUI.state.pick={lat:41.2175,lon:-73.995};PMTravelUI.render()}");s=await txt('.tv-map-dock');print('   ',re.sub(r'\s+',' ',s)[:330]);ok(re.search(r'acres|אקר',s) is not None,f'{lang}: length and area');await pg.click('#tv-me-add');await pg.wait_for_timeout(400);await shot('measure')
        await pg.click('#tv-me-off');await pg.evaluate("()=>{PMTravelUI.state.pick=null;PMTravelUI.render()}")
        await pg.click('[data-tv-drawer=find]');await pg.fill('#tv-find-q','18T WL 8380 6150');await pg.click('#tv-find-go');await pg.wait_for_timeout(300);s=await txt('.tv-pick');ok('18T WL 838' in s,f'{lang}: a grid is read {s[:40]}');await pg.click('#tv-pick-x')
        await pg.click('[data-tv-drawer=find]');await pg.fill('#tv-pol-b','90');await pg.fill('#tv-pol-m','1000');await pg.click('#tv-pol-go');await pg.wait_for_timeout(300);s=await txt('.tv-pickway');ok('90°' in s,f'{lang}: a point by bearing and distance {s[:50]}');await pg.click('#tv-pick-save');await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const S=PMTravelUI.state;S.pick=null;S.panLat=41.2;S.panLon=-73.999;S.zoom=15;S.follow=false;S.byHand=true;PMTravelUI.render()}");await pg.wait_for_timeout(3500);await shot('map')
        await pg.click('[data-tv-drawer=layers]');await pg.wait_for_timeout(500);s=await txt('.tv-map-drawer');ok('27°' in s,f'{lang}: steepness is explained');ok(re.search('treat it|לטהר',s) is not None,f'{lang}: water that may not be safe is told');await pg.click('#tv-drawer-x')
        await pg.evaluate("()=>{PMTravelUI.state.mapDrawer='waypoints';PMTravelUI.render()}");await pg.wait_for_timeout(300);await pg.select_option('[data-tv-wpt-sym]','stand');ok(await pg.evaluate("PMTravelUI.state.waypoints[0].sym")=='stand',f'{lang}: a mark has a kind');await shot('marks')
        ok(not errs,f'{lang}: no script errors {errs[:2]}');await pg.close()
    await b.close();print('failures:',bad);sys.exit(bad>0)
asyncio.run(main())
