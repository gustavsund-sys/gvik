"""Turn the original circle draft into contiguous fairway polygons.
Usage: python scripts/build_zone_polygon_draft.py firestore-course.json circle-draft.json dist/zone-draft.json functions/zone-draft.js
Requires shapely. Distances use a local metre projection; only source
polygon edges and straight cross-fairway dividing lines are used.
"""
import json, math, sys
from pathlib import Path
from shapely import make_valid
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union

raw=json.loads(Path(sys.argv[1]).read_text())
source=json.loads(raw['fields']['configJson']['stringValue']) if 'fields' in raw else raw
draft=json.loads(Path(sys.argv[2]).read_text())
C=111195
FOREGREEN_MARGIN=4
previous_foregreens=[]
def polygon_parts(g):
    if g.is_empty:return []
    if g.geom_type=='Polygon':return [g]
    return [p for child in getattr(g,'geoms',[]) for p in polygon_parts(child)]
for h in draft['holes']:
    n=h['number'];t=h['tee'];scale=C*math.cos(math.radians(t['lat'])); lat=t['lat'];lon=t['lon']
    xy=lambda p:((p[0]-lon)*scale,(p[1]-lat)*C)
    geo=lambda p:{'lon':lon+p[0]/scale,'lat':lat+p[1]/C}
    areas=[a for a in source['areas'] if int(a['hole'])==n]
    def area(kind):
        return unary_union([p for a in areas if a['type']==kind for p in polygon_parts(make_valid(Polygon(list(map(xy,a['points'])))))])
    green=area('green');fairway=area('fairway');bunkers=area('bunker')
    exclusions=unary_union([p for a in source['areas'] if a['type'] in ('bunker','tee') or (int(a['hole'])!=n and a['type'] in ('fairway','green')) for p in polygon_parts(make_valid(Polygon(list(map(xy,a['points'])))))])
    older=unary_union([Polygon([xy([p['lon'],p['lat']]) for p in part['points']],[[xy([p['lon'],p['lat']]) for p in ring['points']] for ring in part['holes']]) for part in previous_foregreens])
    foregreen=green.buffer(FOREGREEN_MARGIN,quad_segs=4).difference(green.union(exclusions).union(older))
    boundary=source.get('boundary') or []
    if len(boundary)>=3:foregreen=foregreen.intersection(make_valid(Polygon(list(map(xy,boundary)))))
    assert not foregreen.is_empty,(n,'missing foregreen')
    assert not green.is_empty,(n,'missing green')
    # Preserve the source fairway outline, but never award fairway points inside
    # a marked bunker or on the green (green always has its own 500-point field).
    playable=fairway.difference(green.union(bunkers).union(foregreen))
    axis=source['defaultAxes'][str(n)]
    gx,gy=xy(axis[-1]);length=math.hypot(gx,gy);ux,uy=gx/length,gy/length
    proj=lambda p:p[0]*ux+p[1]*uy
    unproj=lambda s,v:(s*ux-v*uy,s*uy+v*ux)
    def set_poly(z,g):
        parts=polygon_parts(g);assert parts,(n,z['name'])
        g=unary_union(parts);rep=g.representative_point()
        def ring(r):return [geo(p) for p in list(r.coords)[:-1]]
        z.update(geo((rep.x,rep.y)),shape='polygon',parts=[{'points':ring(p.exterior),'holes':[{'points':ring(q)} for q in p.interiors]} for p in parts],areaM2=round(g.area))
        z.pop('radius',None)
    set_poly(h['zones'][-1],green)
    fg={'id':f'pp-{n}-foregreen','name':'Foregreen','points':450,'color':'#f29a4a','active':True,'terminal':False,'type':'target'}
    set_poly(fg,foregreen)
    previous_foregreens.extend(fg['parts'])
    h['zones'].insert(4,fg)
    h['reviewNotes']=[]
    assert foregreen.intersection(green).area<1e-6
    if playable.is_empty:
        h['reviewNotes'].append('Ingen fairway är markerad. Fyra preliminära fält längs längdaxeln måste granskas innan publicering. Green och foregreen följer greenmarkeringen.')
        zones=h['zones'][:4]
        centers=[proj(xy([z['lon'],z['lat']])) for z in zones]
        cuts=[centers[0]-6]+[(a+b)/2 for a,b in zip(centers,centers[1:])]+[centers[-1]+6]
        for z,a,b in zip(zones,cuts,cuts[1:]):
            # Only a provisional corridor, not represented as a marked fairway.
            p=xy([z['lon'],z['lat']]);v=-p[0]*uy+p[1]*ux
            field=Polygon([unproj(a,v-6),unproj(b,v-6),unproj(b,v+6),unproj(a,v+6)]).difference(green.union(foregreen).union(exclusions))
            set_poly(z,field)
        continue
    zones=h['zones'][:4]
    centers=[proj(xy([z['lon'],z['lat']])) for z in zones]
    assert centers==sorted(centers),(n,centers)
    cuts=[-10000]+[(a+b)/2 for a,b in zip(centers,centers[1:])]+[10000]
    fields=[]
    for z,a,b in zip(zones,cuts,cuts[1:]):
        clip=Polygon([unproj(a,-10000),unproj(b,-10000),unproj(b,10000),unproj(a,10000)])
        field=playable.intersection(clip);set_poly(z,field);fields.append(field)
    missing=playable.symmetric_difference(unary_union(fields)).area
    overlap=sum(g.area for g in fields)-unary_union(fields).area
    assert missing<1e-5 and abs(overlap)<1e-5,(n,missing,overlap)
    print(f'Hole {n}: {playable.area:.1f} m² fully partitioned, {len(polygon_parts(playable))} part(s), excluded {fairway.area-playable.area:.2f} m² green/bunker')
draft['mode']='review-only-polygon';draft['geometryVersion']=3;draft['foregreenMargin']=FOREGREEN_MARGIN
Path(sys.argv[3]).write_text(json.dumps(draft,ensure_ascii=False,indent=2)+'\n')
holes=[{k:h[k] for k in ('number','tee','zones')} for h in draft['holes']]
for h in holes:
    for z in h['zones']:z.pop('areaM2',None)
Path(sys.argv[4]).write_text('// Generated from published Pay & Play fairway/green polygons. Review-only; enabled=false in DEFAULT_CONFIG.\nexport const DRAFT_HOLES='+json.dumps(holes,ensure_ascii=False,separators=(',',':'))+';\n')
