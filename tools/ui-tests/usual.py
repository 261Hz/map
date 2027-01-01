# The Travel map with no key, in two countries: what is measured on a road, held against what is usual there and against its limit; whether the buses tell the same; the sign of the limit while driving.
import asyncio,sys,json,re,os,time,datetime,urllib.parse
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.environ.get('SHOTS')
exec(open(HERE+'/mocks_basic.py').read().split('async def main():')[0])
_r=route;asked=[];bad=0
def ok(c,n):
    global bad;bad+=not c;print(('ok   ' if c else 'FAIL ')+n,flush=True)
def osm(b,mph): # three roads going north through the square, one with no limit written
    la,lo=(b[0]+b[2])/2,(b[1]+b[3])/2;w=lambda i,x,t:{'type':'way','id':int(abs(b[0]*1e4))*10+i,'tags':{'highway':'primary','name':f'Road {i}',**t},'geometry':[{'lat':b[0]+k*.004,'lon':lo+x} for k in range(11)]}
    return {'elements':[w(1,0,{'maxspeed':'30 mph' if mph else '80'}),w(2,.006,{'maxspeed':'25 mph' if mph else '50'}),w(3,-.006,{})]}
async def route(r):
    u=r.request.url;C={'Access-Control-Allow-Origin':'*'};q=urllib.parse.unquote((r.request.post_data or '')+u)
    if 'interpreter' in u and 'out tags geom' in q:
        if 'traffic_calming' in q:return await r.fulfill(json={'elements':[]},headers=C) # the card "What is coming" asks for itself; near.py looks at that
        b=[float(x) for x in re.search(r'\(([-\d.,]+)\);out',q)[1].split(',')];asked.append(b);return await r.fulfill(json=osm(b,b[1]<0),headers=C)
    if 'linkdata.nyctmc.org' in u:
        t=time.strftime('%m/%d/%Y %H:%M:%S',time.gmtime(time.time()-5*3600-60));L=lambda i,v,x:'\t'.join(f'"{z}"' for z in(i,v,100,0,t,i,' '.join(f'{40.752+k*.004:.4f},{x:.4f}' for k in range(8)),'','','Test place',f'LINK {i}'))
        return await r.fulfill(body='\n'.join(['\t'.join(f'"{z}"' for z in('Id','Speed','TravelTime','Status','DataAsOf','linkId','linkPoints','EncodedPolyLine','EncodedPolyLineLvls','Borough','linkName')),L(1,12,-73.98),L(2,28,-73.974),L(3,9,-73.968)]),headers=C,content_type='text/plain')
    if 'digitraffic' in u:
        now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        return await r.fulfill(json={'stations':[{'id':1,'sensorValues':[{'name':'KESKINOPEUS_5MIN_LIUKUVA_SUUNTA1','value':41,'measuredTime':now},{'name':'KESKINOPEUS_5MIN_LIUKUVA_SUUNTA2','value':79,'measuredTime':now}]}]} if u.endswith('data') else {'features':[{'id':1,'geometry':{'coordinates':[24.94,60.17,0]},'properties':{'id':1,'name':'vt1_Test','collectionStatus':'GATHERING'}}]},headers=C)
    return await _r(r)
PL=[('en','us',40.77,-73.98,'America/New_York','ny:1',15),('he','il',40.77,-73.98,'America/New_York','ny:1',15),('en','fi',60.17,24.94,'Europe/Helsinki','fi1:1',22)]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    for lang,cc,la,lo,tz,key,usual in PL:
        asked.clear();errs=[];pg=await b.new_page(viewport={'width':390,'height':844},timezone_id=tz);pg.on('pageerror',lambda e:errs.append(str(e)[:300]));n=f'{lang} {cc}'
        await pg.add_init_script(MOCK);await pg.add_init_script("window.__noWelcome=1;localStorage.setItem('pm-state',JSON.stringify({lang:'%s',loc:{name:'X',lat:%f,lon:%f,elev:20,tz:'%s'},opt:{bld:'0'}}));localStorage.setItem('pm-travel-ov',JSON.stringify({}))"%(lang,la,lo,tz))
        await pg.route('**/*',route);await pg.goto('file://'+os.path.abspath(HERE+'/../../www/index.html'));await pg.wait_for_timeout(1500)
        await pg.evaluate("showTab('travel/map',true)");await pg.wait_for_timeout(500);fix=lambda v,acc=5:pg.evaluate("([la,lo,v,a])=>PMTravelUI.onFix({lat:la,lon:lo,acc:a,speed:v,bearing:1,t:Date.now()})",[la,lo,v,acc])
        reg=key.split(':')[0][:2] if cc=='fi' else 'ny';mem=('fi:'+key) if cc=='fi' else key
        # four days of this hour, as the phone would have learned them
        await pg.evaluate("async([k,v])=>{const m={};for(let d=30;d>0;d--)PMUsual.learn(m,k,v,Date.now()-d*864e5);await PMTravelHost.mem.set('usual',m)}",[mem,usual])
        await pg.evaluate("()=>{const S=PMTravelUI.state;S.ov.traf=true;S.ov.lim=true;S.zoom=15;PMTravelUI.render()}");await fix(17);await pg.wait_for_timeout(3500);await fix(17);await pg.wait_for_timeout(600)
        c=await pg.evaluate("document.querySelector('.tv-lim')?.innerText.replace(/\\s+/g,' ')||''");want='30 38' if cc!='fi' else '80 61';ok(want in c,f'{n}: the limit and one\'s speed: {c!r}');ok(('over' in (await pg.evaluate("document.querySelector('.tv-lim')?.className||''")))==(cc!='fi'),f'{n}: too fast is shown as such')
        if OUT: await pg.screenshot(path=f'{OUT}/usual_{cc}_{lang}.png')
        await pg.evaluate("([la,lo])=>{PMTravelUI.state.pick={lat:la+.0001,lon:lo};PMTravelUI.render()}",[la,lo]);await pg.wait_for_timeout(300);s=await pg.evaluate("[...document.querySelectorAll('.tv-planline')].map(x=>x.innerText).join(' | ')");print('   ',s)
        ok(any(x in s for x in('Usual at this hour','הרגיל בשעה זו')),f'{n}: held against what is usual');ok(any(x in s for x in('One source only','מקור אחד בלבד')),f'{n}: how sure it is')
        ok(any(x in s for x in('Limit: 30 mph','מהירות מותרת: 30 mph','Limit: 80 km/h')),f'{n}: the limit of the tapped road')
        if OUT: await pg.screenshot(path=f'{OUT}/usualp_{cc}_{lang}.png')
        await pg.evaluate("([la,lo])=>{PMTravelUI.state.pick={lat:la+.0001,lon:lo-.006};PMTravelUI.render()}",[la,lo]);await pg.wait_for_timeout(300);s=await pg.evaluate("[...document.querySelectorAll('.tv-planline')].map(x=>x.innerText).join(' | ')");ok(any(x in s for x in('none written','לא נרשמה')),f'{n}: a road with no limit written is told as such: {s[:80]}')
        await fix(1);await pg.wait_for_timeout(500);ok(not await pg.query_selector('.tv-lim'),f'{n}: standing, there is no sign')
        ok(asked and all(abs(x*25-round(x*25))<1e-3 for q in asked for x in q),f'{n}: whole squares are asked for, {len(asked)} of them');ok(not errs,f'{n}: no script errors {errs[:2]}');await pg.close()
    await b.close();print('failures:',bad);sys.exit(bad>0)
if __name__=='__main__':asyncio.run(main())
