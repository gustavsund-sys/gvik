"""Turn the original circle draft into unified fairway and approach polygons.
Usage: python scripts/build_zone_polygon_draft.py firestore-course.json circle-draft.json dist/zone-draft.json functions/zone-draft.js
Requires shapely. Distances use a local metre projection; only source
polygon edges are used.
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
    def set_poly(z,g):
        parts=polygon_parts(g);assert parts,(n,z['name'])
        g=unary_union(parts);rep=g.representative_point()
        def ring(r):return [geo(p) for p in list(r.coords)[:-1]]
        z.update(geo((rep.x,rep.y)),shape='polygon',parts=[{'points':ring(p.exterior),'holes':[{'points':ring(q)} for q in p.interiors]} for p in parts],areaM2=round(g.area))
        z.pop('radius',None)
    set_poly(h['zones'][-1],green)
    fg={'id':f'pp-{n}-foregreen','name':'Foregreen','points':450,'color':'#f29a4a','active':True,'terminal':False,'type':'foregreen'}
    set_poly(fg,foregreen)
    previous_foregreens.extend(fg['parts'])
    h['reviewNotes']=[]
    h['par']=[3,3,3,3,3,3,4,4,3][n-1]
    h['zones']=[fg,h['zones'][-1]]
    assert foregreen.intersection(green).area<1e-6
    if h['par']>=4:
        if playable.is_empty:
            h['reviewNotes'].append('Ingen markerad fairway finns. Markera fairway före publicering.')
        else:
            z={'id':f'pp-{n}-fairway','name':'Fairway','points':200,'color':'#65a857','active':True,'terminal':False,'type':'fairway'}
            set_poly(z,playable);h['zones'].insert(0,z)
            print(f'Hole {n}: {playable.area:.1f} m² unified fairway, excluded {fairway.area-playable.area:.2f} m²')
draft['mode']='review-only-unified-fairway';draft['geometryVersion']=4;draft['foregreenMargin']=FOREGREEN_MARGIN
Path(sys.argv[3]).write_text(json.dumps(draft,ensure_ascii=False,indent=2)+'\n')
holes=[{k:h[k] for k in ('number','tee','par','zones')} for h in draft['holes']]
for h in holes:
    for z in h['zones']:z.pop('areaM2',None)
Path(sys.argv[4]).write_text('// Generated from published Pay & Play fairway/green polygons. Review-only; enabled=false in DEFAULT_CONFIG.\nexport const DRAFT_HOLES='+json.dumps(holes,ensure_ascii=False,separators=(',',':'))+';\n')
