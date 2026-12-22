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


def clubhouse(face):
    # Local +u points SSE, so the balcony on the viewer's right is at -u.
    # Front ground is about 1.3 m below the model origin, rear about 1 m above.
    trim, plaster, glass = 'f7f4e9', 'eadfce', '40525a'
    def panel(a,b,y,low,high,color,shade=1):
        face(color,shade,(a,y,low),(b,y,low),(b,y,high),(a,y,high))

    def box(a,b,y,t,z,h,color):
        panel(a,b,y,z,h,color)
        panel(a,b,t,z,h,color,.8)
        for u in (a,b):
            face(color,.71,(u,y,z),(u,t,z),(u,t,h),(u,y,h))
        for level,tone in [(h,1),(z,.53)]:
            face(color,tone,(a,y,level),(b,y,level),(b,t,level),(a,t,level))

    def window(u,y,w,z,h,side=-1):
        a,b = u-w/2,u+w/2
        panel(a,b,y+side*.035,z,h,trim)
        panel(a+.11,b-.11,y+side*.07,z+.1,h-.1,glass)
        panel(a+.12,b-.12,y+side*.09,h-.48,h-.11,'65747b')
        panel(u-.032,u+.032,y+side*.11,z+.085,h-.085,trim)

    for side in (-1,1):
        v = side*3.55
        panel(-12,12,v,-3,2.1,'89868a' if side<0 else 'aaa49a')
        panel(-12,12,v,2.1,5.55,plaster)
        panel(-12,12,v+side*.02,5.14,5.55,'c7ae93')
        for u in (-10.55,-8.05,-5.55,-.25,4.85,7.45,10.45):
            window(u,v,1.66,3.05,4.42,side)
        window(-2.95,v,1.85,2.13,4.44,side)
        end = side*12
        face(plaster,.81,(end,-3.55,-3),(end,3.55,-3),(end,3.55,5.55),(end,-3.55,5.55))
        face(plaster,.8,(end,-3.55,5.55),(end,3.55,5.55),(end,0,7.52))
        box(end-.075,end+.075,-3.68,-3.52,-2.5,5.5,'814d3a')
        # Baked shading on the two roof slopes and raised ridge.
        e = side*4.05
        face('ae6b48',.83 if side<0 else 1,(-12.52,e,5.42),(12.52,e,5.42),(12.52,0,7.64),(-12.52,0,7.64))
        for i in range(1,12):
            t = i/12
            edge = t+.024
            face('a76544',.83 if side<0 else 1,
                 (-12.52,t*e,7.665-2.22*t),(12.52,t*e,7.665-2.22*t),
                 (12.52,edge*e,7.665-2.22*edge),(-12.52,edge*e,7.665-2.22*edge))
        panel(-12.52,12.52,e,5.28,5.43,'704338')
        for u in (-12.52,12.52):
            face('774434',1,(u,e,5.28),(u,e,5.42),(u,0,7.64),(u,0,7.5))
    box(-12.55,12.55,-.105,.105,7.56,7.71,'bf7952')
    box(4.4,5.1,-1.7,-1,6.6,7.97,'a86449')
    box(4.31,5.19,-1.79,-.91,7.97,8.12,'504a46')
    # Small crest panel, clerestory windows and glazed entrance.
    panel(1.47,3.07,-3.6,2.92,4.5,'efeee6')
    face('737b74',1,(1.89,-3.65,4.12),(2.65,-3.65,4.12),(2.58,-3.65,3.57),
         (2.27,-3.65,3.39),(1.96,-3.65,3.57))
    for u in (10.46,7.5,4.87,2.23):
        window(u,-3.55,1.88,.46,1.43)
    for u in (-2.92,-5.54,-8.08,-10.54):
        window(u,-3.55,2.02,-1.2,1.48)
    window(-.25,-3.55,1.14,-1.15,1.3)
    box(-14.35,-1.92,-6.42,-3.45,1.94,2.17,trim)
    box(-1.92,8.96,-5.12,-3.47,1.87,2.04,'c6c6bf')
    panel(-1.92,8.96,-5.14,1.97,2.08,'963f39')
    for u in (8.81,5.29,1.8):
        box(u-.08,u+.08,-5.08,-4.92,-2.1,1.91,trim)
    box(-14.35,-11.99,-3.45,3.55,1.94,2.17,trim)
    for v in (-3.46,.0,3.46):
        box(-14.33,-14.13,v-.09,v+.09,-2.25,3.38,trim)
    for z in (2.26,3.16):
        box(-14.28,-14.18,-3.56,3.5,z,z+.08,trim)
    for i in range(5):
        u = -14.23+3.04*i
        box(u-.102,u+.102,-6.36,-6.16,-2.25,3.38,trim)
    for z in (2.26,3.16):
        box(-14.31,-1.96,-6.33,-6.2,z,z+.08,trim)
        for u in (-14.23,-2.07):
            box(u-.052,u+.052,-6.24,-3.56,z,z+.08,trim)
    for i in range(48):
        u = -14.23+(i+.5)*12.16/48
        panel(u-.024,u+.024,-6.26,2.32,3.17,trim)
    for u in (-14.23,-2.07):
        for i in range(10):
            v = -6.18+i*.27
            face(trim,.87,(u,v,2.32),(u,v+.05,2.32),(u,v+.05,3.17),(u,v,3.17))


def local_faces(x,y,angle):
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
    return face


def block(x,y,angle,length,width,h,rise,wall,roof,kind='house'):
    face = local_faces(x,y,angle)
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
clubhouse(local_faces(*origin,63))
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
