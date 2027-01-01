# Two roads, made up, for the traffic ahead: OpenStreetMap's answer and TomTom's squares. Road A runs straight east, road B 2 km north of it; they join every 2 km.
import math,struct
LA0,LO0=40.0,-90.0;KX=111195*math.cos(math.radians(LA0));KY=111195
def P(x,y): return (round(LA0+y/KY,6),round(LO0+x/KX,6))
def osm(n=30):
    ids={};els=[]
    def nid(p): return ids.setdefault(p,len(ids)+1)
    def way(i,tags,pts): els.append({'type':'way','id':i,'tags':{'highway':'primary','maxspeed':'80',**tags},'nodes':[nid(p) for p in pts],'geometry':[{'lat':a,'lon':b} for a,b in pts]})
    way(1,{'name':'Road A'},[P(k*1000,0) for k in range(n+1)]);way(2,{'name':'Road B'},[P(k*1000,2000) for k in range(n+1)])
    for k in range(0,n+1,2): way(10+k,{'name':f'Link {k}'},[P(k*1000,0),P(k*1000,2000)])
    return {'elements':els}
def vi(n):
    o=b''
    while True:
        o+=bytes([n%128+(128 if n>127 else 0)]);n//=128
        if not n:return o
def ld(f,b): return vi(f*8+2)+vi(len(b))+b
zz=lambda v:-2*v-1 if v<0 else 2*v
def tile(z,x,y,kind,jam,n=30):
    """jam: [from km, to km, km/h] on road A eastward; all else runs at 72"""
    N=2**z;fs=b'';keys=['traffic_level','road_type','traffic_road_coverage'];vals=[]
    def px(p): r=math.radians(p[0]);return round(((p[1]+180)/360*N-x)*4096),round(((1-math.asinh(math.tan(r))/math.pi)/2*N-y)*4096)
    for Y,east in((0,1),(0,0),(2000,1),(2000,0)):
        for k in range(n):
            a,b=px(P(k*1000,Y)),px(P((k+1)*1000,Y))
            if not(-50<a[0]<4150 or -50<b[0]<4150 or a[0]<0<b[0]) or not -50<a[1]<4150: continue
            slow=jam and Y==0 and east and jam[0]<=k<jam[1];v=jam[2] if slow else 72.;q=v if kind=='absolute' else v/72
            if not east:a,b=b,a
            i=len(vals);vals+=[vi(3<<3|1)+struct.pack('<d',q),ld(1,b'Major road'),ld(1,b'one_side')]
            g=[9,zz(a[0]),zz(a[1]),10,zz(b[0]-a[0]),zz(b[1]-a[1])];tags=[0,i,1,i+1,2,i+2]
            fs+=ld(2,ld(2,b''.join(map(vi,tags)))+b'\x18\x02'+ld(4,b''.join(map(vi,g))))
    return ld(3,b'\x78\x02'+ld(1,b'Traffic flow')+fs+b''.join(ld(3,k.encode()) for k in keys)+b''.join(ld(4,v) for v in vals)+b'\x28'+vi(4096))
