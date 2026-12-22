"""Generate Y-up GLBs from roof measurements in the original Lantmäteriet orthophotos."""
import json, math, struct
from pathlib import Path

dist = Path(__file__).resolve().parents[1] / 'dist'
catalog = []
slate = '3b454e'
red = '904638'
cream = 'ded4bd'


def start(course, key, title, x, y):
    global origin, dx, dy, vertices, catalog, indices
    vertices, indices = [], []
    origin = x, y
    if course == 'mosjobanan':
        west, north, sx, sy = 15.131139163328385, 59.20152792577875, .043942270176673/8192, .0449533339194/16384
    else:
        west, north, sx, sy = 15.194, 59.2545, .046/16384, .013/8192
    lat = north-y*sy
    dx, dy = sx*111600*math.cos(math.radians(lat)), sy*111400
    catalog.append(dict(course=course, id=key, title=title, lon=round(west+x*sx,9), lat=round(lat,9)))


def block(x,y,angle,length,width,h,rise,wall,roof,kind='house'):
    # Clockwise from east along roof ridge. All dimensions in metres.
    a = math.radians(angle)
    c,s = math.cos(a),math.sin(a)
    def face(color, shade, *pts):
        rgb = [round(255*(v/255)**2.2*shade) for v in bytes.fromhex(color)]
        i = len(vertices)
        for u,v,z in pts:
            vertices.append(((x-origin[0])*dx+u*c-v*s, z, (y-origin[1])*dy+u*s+v*c, *rgb,255))
        for j in range(2,len(pts)):
            indices.extend((i,i+j-1,i+j))
    L,W = length/2,width/2
    l,w = L-.25,W-.25
    hip = min(W,L-.05) if kind=='hip' else 0
    for side in (-1,1):
        v = side*w
        def facade(left,right,bottom,top,offset,color,tone=1):
            t = v+side*offset
            face(color,tone,(left,t,bottom),(right,t,bottom),(right,t,top),(left,t,top))
        facade(-l,l,-2,h+.12,0,wall,.72 if side<0 else .96)
        facade(-l,l,-1,.32,.025,'6c6d68')
        facade(-l,l,h-.25,h,.04,'303539')
        bays = max(1,round(length/(5 if kind=='barn' else 3.3)))
        for i in range(bays):
            mid = (i+.5)*2*l/bays-l
            door = i==bays//2
            garage = kind=='barn' and i%2==0
            b = min(l/bays-.16,1.8 if garage else .64)
            low,high = (0,h-.45) if garage else (0 if door else 1,min(2.35,h-.4))
            facade(mid-b,mid+b,low,high,.055,'c6c6bb')
            facade(mid-b+.09,mid+b-.09,low+.09,high-.09,.09,'545e65' if garage else '233642')
            if not door or garage:
                facade(mid-b+.1,mid+b-.1,high-.52,high-.12,.13,'66818b')
        u = side*l
        face(wall,.81,(u,-w,-2),(u,w,-2),(u,w,h),(u,-w,h))
        if not hip:
            face(wall,.81,(u,-w,h),(u,w,h),(u,0,h+rise))
        V = side*W
        face(roof,.7 if side<0 else 1,(-L,V,h),(L,V,h),(L-hip,0,h+rise),(-L+hip,0,h+rise))
        if hip:
            face(roof,.83,(side*L,-W,h),(side*L,W,h),(side*(L-hip),0,h+rise))
        else:
            face('879096',1,(-L,0,h+rise+.04),(L,0,h+rise+.04),(L,side*.13,h+rise+.04-.13*rise/W),(-L,side*.13,h+rise+.04-.13*rise/W))
        if kind=='solar':
            def panel(u,v):
                return (u,side*v,h+rise*(1-v/W)+.08)
            for i in range(20):
                p = (L-1)*(i/10-1)
                q = p+(L-1)/10-.08
                for r,t in [(.6,W*.47),(W*.47+.08,W-.65)]:
                    face('263644' if i%3 else '30404c',1,panel(p,r),panel(q,r),panel(q,t),panel(p,t))


def save():
    pos = b''.join(struct.pack('<3f',*p[:3]) for p in vertices)
    colors = b''.join(bytes(p[3:]) for p in vertices)
    elements = struct.pack('<%dH'%len(indices),*indices)
    data = pos+colors+elements
    bounds = list(zip(*vertices))[:3]
    meta = dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],
        meshes=[dict(primitives=[dict(attributes=dict(POSITION=0,COLOR_0=1),indices=2,material=0)])],
        extensionsUsed=['KHR_materials_unlit'],
        materials=[dict(doubleSided=True,extensions={'KHR_materials_unlit':{}})],
        buffers=[dict(byteLength=len(data))],
        bufferViews=[dict(buffer=0,byteOffset=o,byteLength=len(buf),target=target) for o,buf,target in
                     [(0,pos,34962),(len(pos),colors,34962),(len(pos)+len(colors),elements,34963)]],
        accessors=[dict(bufferView=0,componentType=5126,count=len(vertices),type='VEC3',min=list(map(min,bounds)),max=list(map(max,bounds))),
                   dict(bufferView=1,componentType=5121,count=len(vertices),normalized=True,type='VEC4'),
                   dict(bufferView=2,componentType=5123,count=len(indices),type='SCALAR')])
    def chunk(tag,buf,pad):
        buf += pad*(-len(buf)%4)
        return struct.pack('<I4s',len(buf),tag)+buf
    body = chunk(b'JSON',json.dumps(meta).encode(),b' ')+chunk(b'BIN\0',data,b'\0')
    (dist/'models'/(catalog[-1]['id']+'.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,len(body)+12)+body)


start('mosjobanan','mosjo-club','Klubbhus med solpaneler',3157,4604)
block(3157,4604,-33,54,17,5,1.25,'998e79','57626a','solar')
block(3124,4575,-33,49,6,3.8,.5,'797972','414b54')
block(3156,4658,-33,22,6,3.2,.45,cream,'818689')
block(3071,4662,-33,10,11,4,.65,cream,'535e5e')
block(3088,4696,-33,9,9,3,2,cream,'f4f3ea','hip')
save()
start('mosjobanan','mosjo-wing','Längan vid parkeringen',3333,4558)
block(3333,4558,-33,33,10,3.7,1.4,'756954',slate)
save()
start('gustavsvik','gvik-club','Klubbhus',6524,3289)
block(6524,3289,63,24.5,7.6,4.4,1.5,cream,'564e4b')
block(6439,3289,-26,13,10,3.1,2.1,cream,'b96556','hip')
block(6488,3294,63,24,6.6,2.9,.45,cream,'aa806c')
save()
start('gustavsvik','gvik-wing','Längan vid klubbhuset',6783,3377)
block(6783,3377,81,34.5,6.4,3.25,.84,'837664',slate)
save()
start('gustavsvik','gvik-yard','Maskinhall',3410,4576)
block(3412,4579,10,25,11,4.7,1.6,red,slate,'barn')
block(3389,4631,10,21,5.6,3.45,.75,red,'424b52','barn')
block(3376,4519,10,12,5,3.3,.8,red,slate,'barn')
block(3530,4566,10,13,11.8,4,1.45,red,'414b56','barn')
save()
start('pay-and-play','pay-hut','Huset vid gångvägen',3587,2630)
block(3587,2630,105,14.2,10.1,3.05,1.85,'847367','4b515a')
save()
(dist/'building-sites.js').write_text('// Generated by scripts/build_houses.py\nwindow.GvikSites = '+json.dumps(catalog,ensure_ascii=False,indent=2)+';\n')
