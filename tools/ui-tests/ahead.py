# The traffic ahead, on a pretended drive: a jam comes up on the road one follows, another way is offered in time, and it is taken.
import asyncio,sys,json,re,os
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.environ.get('SHOTS')
exec(open(HERE+'/mocks_basic.py').read().split('async def main():')[0]);sys.path.insert(0,HERE);import drive_mock as DM
_r=route;JAM=[None];asked=[];DOWN=[False];OFF=[0];HELI=[False]
async def route(r):
    u=r.request.url;C={'Access-Control-Allow-Origin':'*'}
    m=re.search(r'/tile/flow/(absolute|relative)/(\d+)/(\d+)/(\d+)\.pbf',u)
    if m:
        asked.append(u);return await (r.abort() if DOWN[0] else r.fulfill(body=DM.tile(int(m[2]),int(m[3]),int(m[4]),m[1],JAM[0]),headers=C,content_type='application/x-protobuf'))
    N=lambda h=0:__import__('time').strftime('%Y-%m-%dT%H:%M:%SZ',__import__('time').gmtime(OFF[0]+__import__('time').time()+h*3600))
    if 'mesonet' in u and '_RWIS' in u:
        la,lo=DM.P(22000,1500);return await r.fulfill(json={'data':[{'station':'IL1','name':'US 24 @ Bridge','county':'Adams','lat':la,'lon':lo,'utc_valid':N(-.1),'tsf0':29.8,'scond0':'Ice Warning','tsf1':33,'scond1':'Wet'}] if 'IL_RWIS' in u else []},headers=C)
    if 'NTAD_National_Bridge_Inventory' in u: la,lo=DM.P(15000,20);return await r.fulfill(json={'features':[{'attributes':{'FACILITY_CARRIED_007':'US 24','FEATURES_DESC_006A':'TEST RIVER','NAV_VERT_CLR_MT_039':8.5,'NAVIGATION_038':'1'},'geometry':{'x':lo,'y':la}}]+[{'attributes':{'NAVIGATION_038':'1'},'geometry':{'x':-80,'y':30}}]*120},headers=C)
    if '69qe-yiui' in u: return await r.fulfill(json=[{'state':'illinois','issuingorganization':'T','url':{'url':'https://works.test/il'},'needapikey':False,'active':True}],headers=C)
    if 'works.test' in u: return await r.fulfill(json={'features':[{'id':'w','geometry':{'type':'LineString','coordinates':[[DM.P(x,3)[1],DM.P(x,3)[0]] for x in(8000,8500,9000)]},'properties':{'vehicle_impact':'some-lanes-closed','start_date':N(-24),'end_date':N(48),'core_details':{'road_names':['Road A'],'direction':'eastbound','description':'Bridge joint'}}}]},headers=C)
    if 'elevation-tiles' in u or 'terrarium' in u:
        import io;from PIL import Image;im=io.BytesIO();Image.new('RGB',(256,256),(128,200,0)).save(im,'PNG');return await r.fulfill(body=im.getvalue(),headers=C,content_type='image/png')
    if 'opendata.adsb.fi' in u:
        la,lo=DM.P(25000,30);return await r.fulfill(json={'ac':[{'hex':'a1','flight':'LIFE1','lat':la,'lon':lo,'gs':3,'track':0,'alt_geom':300,'alt_baro':350,'seen_pos':1,'category':'A7'}] if HELI[0] else []},headers=C)
    if 'interpreter' in u:
        q=(r.request.post_data or '')+u;return await r.fulfill(json=DM.osm() if 'motorway' in q else {'elements':[]},headers=C)
    return await _r(r)
bad=0
def ok(c,n):
    global bad;bad+=not c;print(('ok   ' if c else 'FAIL ')+n,flush=True)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    for lang in('en','he'):
        JAM[0]=None;DOWN[0]=False;OFF[0]=0;HELI[0]=False;asked.clear();errs=[];pg=await b.new_page(viewport={'width':390,'height':844},timezone_id='America/Chicago');pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.add_init_script(MOCK);A,B=DM.P(300,0),DM.P(27500,0)
        await pg.add_init_script("window.__noWelcome=1;const _n=Date.now.bind(Date);window.__off=0;Date.now=()=>_n()+window.__off;localStorage.setItem('pm-state',JSON.stringify({lang:'%s',loc:{name:'Plain',lat:40,lon:-90,elev:20,tz:'America/Chicago'},opt:{bld:'0'}}));localStorage.setItem('pm-tomtom','k');localStorage.setItem('pm-travel-plan',JSON.stringify({pts:[{lat:%f,lon:%f},{lat:%f,lon:%f}],mode:'car',snap:true}))"%(lang,*A,*B))
        shot=lambda n:pg.screenshot(path=f'{OUT}/ahead_{n}_{lang}.png') if OUT else asyncio.sleep(0)
        txt=lambda s:pg.evaluate("s=>[...document.querySelectorAll(s)].map(x=>x.innerText).join(' | ')",s)
        fix=lambda x,y=0,v=22:pg.evaluate("([la,lo,v])=>PMTravelUI.onFix({lat:la,lon:lo,acc:5,speed:v,bearing:90,t:Date.now()})",[*DM.P(x,y),v])
        async def until(js,ms=20000):
            try:await pg.wait_for_function(js,timeout=ms)
            except Exception:pass
            await pg.wait_for_timeout(300)
        done="()=>{const P=PMTravelUI.state.plan;return !P.busy&&!P.trBusy&&!!P.pts[1]?.traf}";seen=lambda w:"()=>(document.getElementById('tv-ahead')?.innerText||'').match(/"+w+"/)"
        JAM[0]=(10,18,8);await pg.route('**/*',route);await pg.goto('file://'+os.path.abspath(HERE+'/../../www/index.html'));await pg.wait_for_timeout(1500)
        await pg.evaluate("showTab('travel/map',true)");await pg.wait_for_timeout(800);await pg.evaluate("PMTravelUI.planRun?.()");await pg.click('#tv-plan-btn');await until(done)
        say=await txt('.tv-planline');print('   ',say);v=await pg.evaluate("PMTravelUI.state.plan.pts[1].steps.map(s=>s.name)");ok('Road B' in v,f'{lang}: before leaving, the way goes round the jam {v}');ok(('traffic of' if lang=='en' else 'לפי התנועה') in say,f'{lang}: the hour of the traffic is told');await shot('plan')
        # the road is clear; the plain way is found and followed
        JAM[0]=None;await pg.evaluate("window.__off+=200000;PMTravelUI.state.plan.pts=PMTravelUI.state.plan.pts.map(p=>({lat:p.lat,lon:p.lon}));PMTravelUI.planRun()");await until(done)
        v=await pg.evaluate("PMTravelUI.state.plan.pts[1].steps.map(s=>s.name)");ok(v==['Road A'],f'{lang}: clear again, straight on {v}')
        await fix(600);await pg.click('#tv-plan-go');await pg.click('#tv-nav-open');await fix(700);await until(seen('No slowdown|אין האטה'));await until(seen('Ice Warning|אזהרת קרח'));await fix(750);await pg.wait_for_timeout(400);s=await txt('#tv-ahead');print('   ',s);ok(('No slowdown' if lang=='en' else 'אין האטה') in s,f'{lang}: nothing ahead')
        ok(('Bridge joint' in await pg.evaluate("PMTravelUI.roadHtml()")),f'{lang}: road works told');s=await txt('#tv-ahead');ok(('Ice Warning' if lang=='en' else 'אזהרת קרח') in s,f'{lang}: ice told 13 miles before');print('   ',s)
        JAM[0]=(14,20,8);n=len(asked);await pg.evaluate("window.__off+=160000");await fix(4000);await until(seen('Slow|איטי'));await fix(4050);await pg.wait_for_timeout(400);s=await txt('#tv-ahead');print('   ',s);ok(bool(await pg.query_selector('#tv-ahead-take')),f'{lang}: another way is offered');ok('6.1' in s or '6.2' in s,f'{lang}: the jam is told 10 km before');await shot('offer');print('    squares asked in one look:',len(asked)-n)
        JAM[0]=(11,20,8);HELI[0]=True;await pg.evaluate("window.__off+=160000");await fix(7000);await until(seen('worse|מחמיר'));await until(seen('helicopter|מסוק'));await fix(7050);await pg.wait_for_timeout(400);s=await txt('#tv-ahead');print('   ',s);ok(('getting worse' if lang=='en' else 'מחמיר') in s,f'{lang}: it grows')
        ok(('helicopter' if lang=='en' else 'מסוק') in s,f'{lang}: a helicopter 100 m over the road is told')
        take=await pg.query_selector('#tv-ahead-take');ok(bool(take),f'{lang}: still offered')
        if take:
            await take.click();await pg.wait_for_timeout(1500);await fix(7100);await pg.wait_for_timeout(500);v=await pg.evaluate("PMTravelUI.state.plan.pts[1].steps.map(s=>s.name)");ok('Road B' in v and v[0]=='Road A',f'{lang}: taken {v}');ok(await pg.evaluate("PMTravelUI.state.plan.go!=null"),f'{lang}: still followed');await shot('taken')
            print('   ',await txt('.tv-nav'))
        DOWN[0]=True;await pg.evaluate("window.__off+=320000");await fix(8000,0);await until(seen('not known|אינה ידועה'));await fix(8050);await pg.wait_for_timeout(400);s=await txt('#tv-ahead');print('   ',s);ok(('not known' if lang=='en' else 'אינה ידועה') in s,f'{lang}: no answer is told as such')
        JAM[0]=None;DOWN[0]=False;await pg.evaluate("a=>{window.__off+=106*864e5;const P=PMTravelUI.state.plan;P.go=null;P.leave='06:50';P.pts=[{lat:a[0],lon:a[1]},{lat:a[2],lon:a[3]}];PMTravelUI.planRun()}",[*A,*B]);await pg.wait_for_timeout(2500);await pg.evaluate("PMTravelUI.state.plan.on=true;PMTravelUI.render()");await pg.wait_for_timeout(500);await pg.click('#tv-plan-det');await pg.wait_for_timeout(500);s=await txt('#tv-map-drawer');i=s.find('The sun in your eyes' if lang=='en' else 'השמש מול');ok(i>=0,f'{lang}: April at 6:50, driving east: the sun is told');print('   ',s[i:i+200].replace(chr(10),' / '))
        ok(not any(f'{A[0]:.3f}' in u for u in asked),f'{lang}: no place in what is asked');ok(not errs,f'{lang}: no script errors {errs[:2]}');await pg.close()
    await b.close();print('failures:',bad);sys.exit(bad>0)
if __name__=='__main__':asyncio.run(main())
