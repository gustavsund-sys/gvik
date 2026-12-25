"""Generate review-only ZoneGolf targets from the published Pay & Play markup.
Usage: python scripts/build_zone_draft.py course-config.json dist/zone-draft.json
No database access. Source is a downloaded public course config, not an invented map.
"""
import json, math, sys
from pathlib import Path
C=111195
source=json.loads(Path(sys.argv[1]).read_text())
revision=source.get('fields',{}).get('sourceRevision',{}).get('integerValue')
if 'areas' not in source: source=json.loads(source['fields']['configJson']['stringValue'])
meta=[('short','Kort zon',100,'#65a857'),('mid','Mellanzon',200,'#e5bf3c'),('long','Lång zon',300,'#ed7866'),('near','Nära green',400,'#68afdb'),('green','Green',500,'#ae8de4')]
def seg(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]
    length=math.hypot(dx,dy)
    t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(length*length or 1)))
    return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy),t*length
def edges(poly): return zip(poly,poly[1:]+poly[:1])
def inside(p,poly):
    x,y=p; n=False
    for (a,b),(c,d) in edges(poly):
        if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a: n=not n
    return n
def clearance(p,poly):
    return min(seg(p,a,b)[0] for a,b in edges(poly))
def progress(p,axis):
    opts=[]; offset=0
    for a,b in zip(axis,axis[1:]):
        d,t=seg(p,a,b);opts.append((d,offset+t));offset+=math.dist(a,b)
    return min(opts)
def point_at(axis,s):
    for a,b in zip(axis,axis[1:]):
        l=math.dist(a,b)
        if s<=l: return tuple(a[i]+(b[i]-a[i])*s/(l or 1) for i in range(2))
        s-=l
    return axis[-1]
def grid(poly):
    xs,ys=zip(*poly)
    for x in range(math.floor(min(xs)),math.ceil(max(xs))+1):
        for y in range(math.floor(min(ys)),math.ceil(max(ys))+1):
            if inside((x,y),poly): yield (x,y)
def make(h):
    areas=[a for a in source['areas'] if int(a['hole'])==h]
    axis_geo=source['defaultAxes'][str(h)]
    lon,lat=axis_geo[0]; scale=C*math.cos(math.radians(lat))
    xy=lambda p:((p[0]-lon)*scale,(p[1]-lat)*C)
    geo=lambda p:{'lat':round(lat+p[1]/C,8),'lon':round(lon+p[0]/scale,8)}
    axis=list(map(xy,axis_geo))
    length=sum(math.dist(a,b) for a,b in zip(axis,axis[1:]))
    senior=next(a for a in areas if a['type']=='tee' and a['name'].lower().startswith('senior'))
    tee_poly=list(map(xy,senior['points']))
    tee_center=tuple(sum(p[i] for p in tee_poly)/len(tee_poly) for i in range(2))
    hazards=[list(map(xy,a['points'])) for a in source['areas'] if a['type']=='bunker' or (int(a['hole'])!=h and a['type'] in ('green','tee'))]
    green=next(a for a in areas if a['type']=='green')
    green_poly=list(map(xy,green['points']))
    fairways=[list(map(xy,a['points'])) for a in areas if a['type']=='fairway']
    def hazard_free(p): return min([0 if inside(p,z) else clearance(p,z) for z in hazards]+[999])
    def candidates(poly):
        for p in grid(poly):
            r=min(clearance(p,poly),hazard_free(p))-.6
            if r>=3:
                d,s=progress(p,axis);yield (p,r,d,s)
    gc=max(candidates(green_poly),key=lambda q:q[1])
    gpoint,gr,_,gs=gc
    notes=[];out=[]
    # Fairway targets must fit wholly inside the marked surface, apart from the
    # explicit review-only fallback on the hole with no fairway polygon.
    fc=[q for poly in fairways for q in candidates(poly) if q[3]<gs-4 and q[3]>15 and math.dist(q[0],tee_center)>16]
    if fc:
        start=min(q[3] for q in fc);end=max(q[3] for q in fc)
        span=end-start; spacing=span/3.5
        targets=[start+span*t for t in (.10,.36,.63,.94)]
        previous=None
        for i,target in enumerate(targets):
            viable=[q for q in fc if previous is None or q[3]>previous[3]+max(3,spacing*.40)]
            if not viable: viable=fc
            # Keep centers aligned with the actual fairway, preferring room for
            # a larger circle and avoiding overlap at the tee/green.
            def quality(q):
                p,r,d,s=q
                return abs(s-target)+.20*d-0.60*min(r,13)
            q=min(viable,key=quality);p,r,d,s=q
            radius=max(3, min(15, r, max(5,spacing*.56), max(3,math.dist(p,gpoint)-min(gr,13)-.5)))
            if previous:
                radius=min(radius,max(3,math.dist(p,previous[0])-previous[1]+1))
            previous=(p,radius,d,s)
            out.append((p,radius,s,'fairway'))
    else:
        notes.append('Ingen fairway är markerad. De fyra förzonerna följer längdaxeln och måste kontrolleras visuellt innan publicering.')
        # Use the known axis and move each center away from existing marked bunkers,
        # tee/green polygons and the terminal zone. These are never verified fairway placements.
        for f in (.28,.45,.62,.78):
            s=length*f;p=point_at(axis,s)
            radius=min(6,hazard_free(p)-.7, math.dist(p,gpoint)-gr-.7)
            if radius<3: raise ValueError(f'Hole {h}: axis fallback cannot fit safe review zone')
            out.append((p,radius,s,'axis-review'))
    out.append((gpoint,min(gr,18),gs,'green'))
    zones=[]
    for i,((p,r,s,kind),(key,name,pts,col)) in enumerate(zip(out,meta)):
        r=math.floor(r*10)/10
        zones.append({'id':f'pp-{h}-{key}','name':name,**geo(p),'radius':r,'points':pts,'color':col,'active':True,'terminal':i==4,'type':'green' if i==4 else 'target'})
        if r<6: notes.append(f'{name}: liten radie ({r:g} m); bör granskas med hänsyn till GPS-noggrannhet.')
    return {'number':h,'tee':{**geo(tee_center),'radius':20},'zones':zones,'reviewNotes':notes,'sourceDistance':round(length),'sourceFairway':bool(fairways)}
result={'course':'pay-and-play','name':'Pay & Play','teeName':'Senior','mode':'review-only','sourceRevision':revision,'holes':[make(h) for h in range(1,10)]}
Path(sys.argv[2]).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
if len(sys.argv)>3:
    holes=[{k:h[k] for k in ('number','tee','zones')} for h in result['holes']]
    Path(sys.argv[3]).write_text('// Generated from published Pay & Play markup. Review-only; enabled=false in DEFAULT_CONFIG.\nexport const DRAFT_HOLES='+json.dumps(holes,ensure_ascii=False,separators=(',',':'))+';\n')
for h in result['holes']:
    print('Hål',h['number'],h['sourceDistance'],'m',', '.join(z['name']+' '+str(z['radius'])+' m' for z in h['zones']), ' · '.join(h['reviewNotes']))
