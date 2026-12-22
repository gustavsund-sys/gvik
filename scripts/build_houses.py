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


def mosjo_club(face):
    # Positive v faces the practice greens. The parking lot is behind the ridge.
    trim, siding, cap = 'eeefeb', '393938', '363c41'

    def panel(a,b,v,z,h,color,tone=1):
        face(color,tone,(a,v,z),(b,v,z),(b,v,h),(a,v,h))

    def box(a,b,v,t,z,h,color):
        panel(a,b,t,z,h,color)
        panel(a,b,v,z,h,color,.74)
        for u in (a,b):
            face(color,.8,(u,v,z),(u,t,z),(u,t,h),(u,v,h))
        for level,tone in [(h,1),(z,.56)]:
            face(color,tone,(a,v,level),(b,v,level),(b,t,level),(a,t,level))

    def windows(a,b,v,z,h,n,transom=True):
        panel(a,b,v+.025,z,h,trim)
        panel(a+.09,b-.09,v+.055,z+.08,h-.08,'40535b')
        if transom:
            panel(a+.09,b-.09,v+.075,z+.11,z+(h-z)*.44,'627372')
            panel(a,b,v+.095,z+(h-z)*.44,z+(h-z)*.44+.07,trim)
        for i in range(1,n):
            u = a+i*(b-a)/n
            panel(u-.042,u+.042,v+.12,z+.06,h-.06,trim)

    # White clerestory and shallow metal roof with two solar arrays.
    box(-26.8,26.8,-8.25,8.25,-1,3.54,siding)
    box(-26.8,26.8,-8.25,8.25,3.54,5.48,trim)
    box(-27,27,-8.5,8.5,5.44,5.59,cap)
    for u in (-19,-5.5,8):
        windows(u,u+5.7,8.25,4.14,4.76,5,False)
    for side in (-1,1):
        def roof(u,v,offset=0):
            return (u,v*side,5.59+.47*(1-v/8.5)+offset)
        face('56616a',1 if side>0 else .8,roof(-27,0),roof(27,0),roof(27,8.5),roof(-27,8.5))
        for u in (-27,27):
            face(cap,1,roof(u,0),roof(u,8.5),(u,0,5.59))
        for i in range(20):
            a = -25+2.5*i
            for r,t in ((.65,3.68),(3.8,6.85)):
                if side == -1 and i == 6 and r < 1:
                    continue  # Clearance around the chimney
                face('253743' if i%3 else '30424e',1,roof(a,r,.075),roof(a+2.4,r,.075),
                     roof(a+2.4,t,.075),roof(a,t,.075))
    box(-9.5,-8.85,-2.1,-1.45,5.7,8.18,'765f54')
    box(-9.57,-8.78,-2.16,-1.39,8.16,8.34,cap)

    # Projecting dining room, sheltered doorway and right window band.
    box(-33.2,1.9,7.85,13.7,-1,3.12,siding)
    box(-33.5,2.2,7.9,14.4,3.07,3.46,'424547')
    panel(-33.5,2.2,14.41,3.05,3.23,'25292b')
    for a,b,v in ((-33.2,1.9,13.7),(7.7,26.8,8.25)):
        for i in range(16):
            panel(a,b,v+.012,.21+i*.175,.24+i*.175,'292b2c')
    for u in (-32.6,-23.9,-15.2,-6.5):
        windows(u,u+7.64,13.7,1.01,2.41,6)
    box(1.95,7.7,8.1,13.46,3.06,3.38,'773d34')
    for u in (2.18,7.46):
        box(u-.11,u+.11,8.15,13.26,-1,3.11,'874339')
    panel(2.31,7.34,8.31,-.3,3.04,'232627')
    windows(3.43,6.2,8.38,.05,2.55,2,False)
    box(7.7,27,8.12,9.25,2.88,3.1,cap)
    for u in (8.3,17.45):
        windows(u,u+8.64,8.25,.84,2.36,7)

    # Low glazed end pavilion below the white hip roof.
    box(-39,-30,8.8,16.9,-1,3.14,trim)
    windows(-38.8,-33.5,16.9,.13,2.85,4,False)
    windows(-33.24,-30.25,16.9,.13,2.85,2,False)
    box(-39.25,-29.75,8.55,17.15,3.1,3.24,'adafac')
    for a,b in [((-39.25,8.55),(-29.75,8.55)),((-29.75,8.55),(-29.75,17.15)),
                ((-29.75,17.15),(-39.25,17.15)),((-39.25,17.15),(-39.25,8.55))]:
        face('f0f0ec',1 if a[1]>9 else .8,(*a,3.24),(*b,3.24),(-34.5,12.85,4.42))
    for u in (2.55,7.12):
        box(u-.055,u+.055,15.16,15.27,-.55,10.45,trim)
        box(u-.081,u+.081,15.13,15.30,.12,3.78,'a44939')
        # Narrow, folded blue and yellow pennants.
        for z,color in ((10.39,'295886'),(10.24,'deb344')):
            face(color,1,(u,15.22,z),(u+.88,15.03,z-.38),(u+1.62,15.21,9.68),
                 (u+.88,15.03,z-.5),(u,15.22,z-.15))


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
mosjo_club(local_faces(*origin,-33))
block(3124,4575,-33,49,6,3.8,.5,'797972','414b54')
block(3071,4662,-33,10,11,4,.65,cream,'535e5e')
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
