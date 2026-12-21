"""Rebuild the three campus characters from the bundled Rocketbox derivatives.

blender --background --factory-startup --python tools/blender-people.py
Append -- --blend path/to/new-file.blend to save the editable rigged cast.
Blender 5.2 includes everything used here. No third-party add-ons or downloads.
Models and clips adapted under the notices in src/guides/LICENSE.txt.

Construction coordinates are millimetres, +Y up, +Z forward. Mesh parts are
built in the rig's rest pose. Preserve the existing compressed facial targets,
animations and binary bind matrices by appending to the original glTF buffers
instead of resampling the motion through another coordinate system.
"""
from collections import defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory
from math import cos, sin, pi, tau
import json
import struct
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

if not bpy.app.background:
    raise RuntimeError("Use a separate background Blender process.")
GUIDES = Path(__file__).resolve().parents[1] / 'src' / 'guides'
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend')+1]).resolve() if '--blend' in args else None
if blend and blend.exists():
    raise FileExistsError(blend)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
types = {5121:'u1', 5123:'<u2', 5125:'<u4', 5126:'<f4'}


def linear(hexcode):
    return [((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4]] + [1.]


def components(triangles):
    """Separate the original neck, garment, lining, shoes and trouser islands."""
    parent = list(range(int(triangles.max())+1))

    def root(i):
        while i != parent[i]:
            i = parent[i]
        return i

    for a,b,c in triangles:
        parent[root(a)] = root(b)
        parent[root(b)] = root(c)
    islands = defaultdict(list)
    for tri in triangles:
        islands[root(tri[0])].append(tri)
    return islands.values()


class Actor:
    def __init__(self, name, base):
        self.name = name
        data = (GUIDES / (base+'.glb')).read_bytes()
        size = struct.unpack_from('<I',data,12)[0]
        self.d = json.loads(data[20:20+size])
        self.bin = bytearray(data[28+size:])
        self.d['asset']['generator'] = 'UTSC Digital Twin / Blender ' + bpy.app.version_string
        self.d['scenes'][0]['extras']['campusCharacter'] = name
        self.batches = defaultdict(list)

    def read(self, idx):
        a = self.d['accessors'][idx]
        view = self.d['bufferViews'][a['bufferView']]
        dt = np.dtype(types[a['componentType']])
        count = {'VEC2':2,'VEC3':3,'VEC4':4,'SCALAR':1}[a['type']]
        return np.ndarray((a['count'],count),dt,self.bin,
                          view.get('byteOffset',0)+a.get('byteOffset',0),
                          strides=(view.get('byteStride',dt.itemsize*count),dt.itemsize)).copy()

    def append(self, block, record):
        self.d[block].append(record)
        return len(self.d[block])-1

    def view(self, payload, target=None):
        r = {'buffer':0,'byteOffset':len(self.bin),'byteLength':len(payload)}
        if target:
            r['target'] = target
        self.bin.extend(payload)
        self.bin.extend(b'\0'*(-len(payload)%4))
        return self.append('bufferViews', r)

    def accessor(self, values, fmt='VEC3', typ=5126, norm=False, bounds=False):
        array = np.asarray(values, dtype=types[typ])
        idx = fmt == 'SCALAR'
        if idx:
            array = array.reshape(-1)
        r = {'componentType':typ, 'type':fmt, 'count':len(array),
             'bufferView':self.view(array.tobytes(),34963 if idx else 34962)}
        if norm:
            r['normalized'] = True
        if bounds:
            r.update(min=array.min(axis=0).tolist(),max=array.max(axis=0).tolist())
        return self.append('accessors',r)

    def node(self, label):
        return next(n for n in self.d['nodes'] if n['name'] == label)

    def primitive(self, label):
        return self.d['meshes'][self.node(label)['mesh']]['primitives'][0]

    def geometry(self, label, attributes, triangles, tint, tex=None):
        pbr = {'baseColorFactor':linear(tint),'roughnessFactor':.77,'metallicFactor':0}
        if tex is not None:
            pbr['baseColorTexture'] = {'index':tex}
        material = self.append('materials',{'name':label,'pbrMetallicRoughness':pbr,'doubleSided':True})
        p = {'indices':self.accessor(triangles,'SCALAR',5123),
             'attributes':attributes,'material':material}
        mesh = self.append('meshes',{'name':label,'primitives':[p]})
        ref = self.append('nodes',{'name':label,'skin':0,'mesh':mesh})
        self.node('Rig')['children'].append(ref)

    def neutral_fabric(self, mat, middle):
        """Recover the fabric shading as a dyeable, neutral weave in Blender."""
        tex = self.d['materials'][mat]['pbrMetallicRoughness']['baseColorTexture']['index']
        src = self.d['textures'][tex]['extensions']['EXT_texture_webp']['source']
        info = self.d['bufferViews'][self.d['images'][src]['bufferView']]
        ofs = info['byteOffset']
        with TemporaryDirectory() as folder:
            path = Path(folder)/'weave.webp'
            path.write_bytes(self.bin[ofs:ofs+info['byteLength']])
            img = bpy.data.images.load(str(path))
            pix = np.empty(len(img.pixels),np.float32)
            img.pixels.foreach_get(pix)
            rgb = pix.reshape((-1,4))[:,:3]
            grey = np.clip((rgb.mean(axis=1)/middle)**.42, .19, 1.)
            rgb[:] = grey[:,None]
            img.pixels.foreach_set(pix)
            img.file_format = 'WEBP'
            img.save()
            payload = path.read_bytes()
            bpy.data.images.remove(img)
        assert payload[:4] == b'RIFF'
        channel = self.append('images',{'mimeType':'image/webp',
            'name':self.name+' cloth','bufferView':self.view(payload)})
        return self.append('textures',{'sampler':0,'extensions':{'EXT_texture_webp':{'source':channel}}})

    def dress(self, tint):
        """Re-cut the jacket into separate dyeable pieces, keeping skin and boots intact."""
        p = self.primitive('Outfit_original')
        vertices = self.read(p['attributes']['POSITION'])*1000
        faces = self.read(p['indices']).reshape((-1,3))
        eli = self.name == 'eli'
        tex = self.neutral_fabric(p['material'], .027 if eli else .17)
        keep, main, contrast = [],[],[]
        for island in components(faces):
            a = np.unique(island)
            x,y,z = vertices[a].T
            if eli:
                if y.min() > 1440 and z.min() < -60:
                    contrast.extend(island)  # two halves of the shirt collar
                elif y.min() > 1160 and max(abs(x)) < 25 and len(a) != 18:
                    continue  # remove tie, knot and backing
                elif y.min() > 960 and min(abs(x)) > 178 and y.max() > 1250:
                    contrast.extend(island)  # varsity sleeves
                elif y.max() > 975:
                    main.extend(island)
                else:
                    keep.extend(island)
            elif len(a)>700:
                main.extend(island)
            else:
                keep.extend(island)
        p['indices'] = self.accessor(keep,'SCALAR',5123)
        self.geometry('CampusTop',p['attributes'],main,tint,tex)
        if contrast:
            self.geometry('VarsitySleeves',p['attributes'],contrast,'F9E5BB',tex)

    def face(self, cheeks, chin, nose, hair=None):
        # Adjust the rest surface only. Deltas, eyelids, teeth and eyeballs
        # retain their original indices, bone associations and motion tracks.
        p = self.primitive('Body')
        verts = self.read(p['attributes']['POSITION'])
        x,y,z = verts.T*1000
        if self.name == 'eli':
            y -= 70
            z -= 71
        def patch(h,w,d=18):
            return np.exp(-((y-h)/w)**2)*np.clip((z+20)/55,0,1)*np.exp(-((abs(x)-d)/38)**2)
        verts[:,0] += x*.001*(cheeks*patch(1583,35,55) + chin*patch(1538,28,41))
        verts[:,2] += .001*nose*patch(1577,15,0)*np.exp(-(x/12)**2)
        p['attributes']['POSITION'] = self.accessor(verts,bounds=True)
        if hair:
            mat = self.d['materials'][self.primitive('Hair')['material']]
            mat['pbrMetallicRoughness']['baseColorFactor'] = linear(hair)

    def save(self, accent, top=None):
        for batch, shapes in self.batches.items():
            pts, normals, tris, col, joints, weights = [],[],[],[],[],[]
            for mesh, joint, shade in shapes:
                offset = len(pts)
                for v in mesh.vertices:
                    xyz = v.co.copy()
                    pts.append(tuple(xyz*.001))
                    normals.append(tuple(v.normal))
                    palette = joint(xyz) if callable(joint) else {joint:1.}
                    ids = [k for k,v in palette.items() if v>0]
                    assert len(ids)<=4
                    joints.append(ids+[0]*(4-len(ids)))
                    weights.append([palette[k] for k in ids]+[0]*(4-len(ids)))
                    col.append(linear(shade))
                mesh.calc_loop_triangles()
                tris.extend([[offset+i for i in f.vertices] for f in mesh.loop_triangles])
            attributes = {'POSITION':self.accessor(pts,bounds=True),
                          'NORMAL':self.accessor(normals),
                          'JOINTS_0':self.accessor(joints,'VEC4',5121),
                          'WEIGHTS_0':self.accessor(weights,'VEC4'),
                          'COLOR_0':self.accessor(np.rint(np.array(col)*255),'VEC4',5121,True)}
            tint = {'CampusTop':top,'CampusAccent':accent,'CampusDetails':'FFFFFF'}[batch]
            self.geometry(batch,attributes,tris,tint)
            print(self.name,batch,len(pts),'vertices',len(tris),'triangles')
        for label in ('CampusTop','CampusAccent','CampusDetails'):
            assert self.node(label)['skin']==0
            p=self.primitive(label)
            pos=self.read(p['attributes']['POSITION'])
            idx=self.read(p['indices']).reshape((-1,3))
            tri=pos[idx]
            assert np.isfinite(tri).all() and np.all(np.linalg.norm(
                np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)>1e-11)
            assert np.allclose(self.read(p['attributes']['WEIGHTS_0']).sum(axis=1),1.)
            assert self.read(p['attributes']['JOINTS_0']).max()<len(self.d['skins'][0]['joints'])
        assert sorted(a['name'] for a in self.d['animations']) == ['Idle','Talk','Think','Walk','Wave']
        self.d['buffers'][0]['byteLength'] = len(self.bin)
        data = json.dumps(self.d,separators=(',',':')).encode()
        data += b' '*(-len(data)%4)
        path = GUIDES/(self.name+'.glb')
        total = 28+len(data)+len(self.bin)
        path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,total,len(data),b'JSON')
                         + data + struct.pack('<I4s',len(self.bin),b'BIN\0') + self.bin)
        print(path,total,'bytes')
        return path


# Geometry helpers. Closed profiles have continuous smooth vertex normals.
HEAD, CHEST, HIP = 13, 11, 0
ACCENT, TOP = 'CampusAccent','CampusTop'
INK, GOLD, BONE, LEATHER = '212637','DEAA52','FFEECF','803E28'
WHITE = 'FFFFFF'


def spine(v):
    h = v.y
    levels = [945,1070,1215,1345]
    ids = [HIP,1,10,CHEST]
    for i,hi in enumerate(levels[1:]):
        if h<hi:
            t = max(0.,(h-levels[i])/(hi-levels[i]))
            return {ids[i]:1-t,ids[i+1]:t}
    return {CHEST:1.}


def profile(rows, shade, joint=HEAD, batch='CampusDetails', loop=False):
    rows = [list(layer) for layer in rows]
    n = len(rows[0])
    points = [tuple(v) for ring in rows for v in ring]
    faces = []
    for j in range(len(rows) if loop else len(rows)-1):
        a,b = j*n, ((j+1)%len(rows))*n
        for i in range(n):
            k = (i+1)%n
            faces.append((a+i,a+k,b+k,b+i))
    if not loop:
        faces.extend([tuple(reversed(range(n))),tuple(range(len(points)-n,len(points)))])
    mesh = bpy.data.meshes.new('Studio part')
    mesh.from_pydata(points,[],faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    cast.batches[batch].append((mesh,joint,shade))


def angles(n):
    return [i*tau/n for i in range(n)]


def powers(u,exp):
    return abs(u)**exp if u>=0 else -abs(u)**exp


def oval(cx,y,cz,w,d,n=32,tilt=0,lean=0,exp=1):
    return [(cx+w*powers(sin(a),exp),y+tilt*sin(a)+lean*cos(a),cz+d*powers(cos(a),exp))
            for a in angles(n)]


def cord(path, r, shade, joint=HEAD, batch='CampusDetails', n=8, loop=False, ref=None):
    p = [Vector(v) for v in path]
    rows = []
    for i,pt in enumerate(p):
        a,b = p[i-1] if i or loop else pt, p[(i+1)%len(p)] if loop or i<len(p)-1 else pt
        tangent = (b-a).normalized()
        if ref is None:
            ref = tangent.orthogonal()
        axis = tangent.cross(Vector(ref)).normalized()
        ref = axis.cross(tangent).normalized()
        radius = r[i] if isinstance(r,list) else r
        w,d = radius if isinstance(radius,tuple) else (radius,radius)
        rows.append([pt + ref*(cos(t)*w) + axis*(sin(t)*d) for t in angles(n)])
    profile(rows,shade,joint,batch,loop)


def shape(center, size, shade, joint=HEAD, batch='CampusDetails', exp=.25, n=16, angle=0):
    # Rounded padded rectangles or pebbles, with a local tilt around the depth axis.
    c = Vector(center)
    x,y,z = size
    rot = Matrix.Rotation(angle,3,'Z')
    rows = []
    for i in range(-4,5):
        a = i*pi/8.1
        k = cos(a)**exp
        row = oval(0,y*powers(sin(a),exp),0,x*k,z*k,n,exp=exp)
        rows.append([rot@Vector(pt)+c for pt in row])
    profile(rows,shade,joint,batch)


def loopline(x,y,z,rx,ry,thick,shade,joint=HEAD,n=20):
    cord([(x+rx*sin(a),y+ry*cos(a),z) for a in angles(n)],thick,shade,joint,n=6,loop=True,ref=(0,0,1))


def glasses():
    for s in (-1,1):
        loopline(32*s,1610,60,26.5,22.6,2.6,'4A2F26',n=32)
        cord([(56*s,1618,60),(64*s,1617,55),(76*s,1614,8),(80*s,1613,-40)],2.1,GOLD)
        shape((58*s,1616,62),(3,2,2),BONE,n=8)
    cord([(-7,1614,60),(-3,1616,62),(3,1616,62),(7,1614,60)],2.2,GOLD)


def field_cap():
    # Ribbed watch cap with doubled cuff, offset embroidered mountain patch and pom.
    cap = [(1624,97,115),(1655,103,121),(1690,105,123),(1717,92,110),
           (1740,71,97),(1759,51,73),(1769,29,43),(1773,9,13)]
    profile([oval(0,h,-59-(h-1624)*.14,w,d,40,lean=(1773-h)*.15)
             for h,w,d in cap], 'F6DFCB',HEAD,ACCENT)
    for i in range(32):
        t = i*tau/32
        path = [(w*sin(t),h+(1773-h)*.15*cos(t),-59-(h-1624)*.14+d*cos(t))
                for h,w,d in cap[2:-1]]
        cord(path,1.8,WHITE,HEAD,ACCENT,n=5)
    profile([oval(0,h,-62,w,d,48,lean=20) for h,w,d in
             [(1625,96,114),(1623,103,121),(1629,107,126),(1664,110,128),
              (1670,108,126),(1672,102,119)]],WHITE,HEAD,ACCENT)
    for h in [1632,1662]:
        cord(oval(0,h,-62,108 if h==1632 else 110,127,48,lean=20),
             1.7,'E8BE97',HEAD,ACCENT,n=5,loop=True,ref=(0,1,0))
    shape((0,1782,-81),(33,32,34),BONE,exp=1)
    shape((0,1666,65),(21,14,3),LEATHER)
    cord([(-14,1661,69),(-4,1673,69),(5,1661,69)],1.6,BONE)
    cord([(0,1666,69),(6,1672,69),(14,1661,69)],1.6,BONE)


def trek():
    cast.face(.075,.06,-2,'A2806B')
    cast.node('Top_tee')['name']='Undershirt'
    tee = cast.primitive('Undershirt')
    vi = cast.read(tee['indices']).reshape((-1,3))
    v = cast.read(tee['attributes']['POSITION'])[vi]
    keep = np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)>1e-11
    tee['indices'] = cast.accessor(vi[keep],'SCALAR',5123)
    cast.d['materials'][tee['material']]['pbrMetallicRoughness']['baseColorFactor']=linear('F9D9A5')
    cast.node('Trousers')['name']='HikingPants'
    pants = cast.d['materials'][cast.primitive('HikingPants')['material']]
    pants['pbrMetallicRoughness']['baseColorFactor']=linear('404C53')
    field_cap()
    glasses()
    # Baffled down vest. Shape each course separately so the seams gather inward.
    levels = [(906,192,-23,158),(1012,181,-15,146),(1110,148,-11,120),
              (1194,144,-15,118),(1278,153,-20,132),(1356,157,-44,129),
              (1406,147,-66,109),(1443,113,-74,87),(1458,83,-70,79)]
    for i,(a,b) in enumerate(zip(levels,levels[1:])):
        rows = []
        for f,k in [(0,0),(.115,6),(.48,11),(.88,6),(1,0)]:
            y,w,z,d = [u*(1-f)+v*f for u,v in zip(a,b)]
            rows.append(oval(0,y,z,w+k,d+k,n=32,exp=.84))
        profile(rows,WHITE,spine,TOP)
    profile([oval(0,y,-69,w,d) for y,w,d in
            [(1432,93,90),(1458,93,92),(1488,88,93),(1490,75,88)]],WHITE,CHEST,TOP)
    for h,w,z,d in levels[1:6]:
        cord(oval(0,h,z,w,d),1.6,'C7DECE',spine,TOP,n=5,loop=True,ref=(0,1,0))
    zipline=[(0,y,z+d+5) for y,w,z,d in levels]+[(0,1485,28)]
    zipline = [v for a,b in zip(zipline,zipline[1:]) for v in
               (a,(0,(a[1]+b[1])/2,(a[2]+b[2])/2+10))]+[zipline[-1]]
    cord(zipline,(6,4),INK,spine,ref=(1,0,0))
    cord([(0,y,z+4) for _,y,z in zipline],1.4,'B9BBAC',spine)
    shape((0,1468,33),(4,10,4),GOLD,CHEST,n=8)
    # Waxed canvas daypack, lash tab, deep pocket and rolled trail blanket.
    moss='38514D'
    shape((0,1219,-214),(153,220,100),moss,10,exp=.42,n=20)
    shape((0,1152,-300),(121,107,43),'B96736',10,exp=.45)
    shape((0,1310,-317),(42,38,6),LEATHER,10,exp=.45,angle=.7854)
    for s in [-1,1]:
        shape((12*s,1310,-325),(4,17,3),INK,10,n=8)
        path=[(141*s,1083,-209),(161*s,1109,-107),(167*s,1122,-22),(155*s,1132,55),(122*s,1144,97),
              (91*s,1192,106),(84*s,1276,113),(95*s,1356,85),(110*s,1411,38),
              (111*s,1458,-25),(110*s,1468,-86),(108*s,1430,-167),(105*s,1380,-219)]
        cord(path,(23,10),moss,spine,ref=(0,1,0))
        shape((86*s,1253,120),(20,20,5),INK,spine,n=8)
        shape((86*s,1254,125),(11,11,2),GOLD,spine,n=8)
    cord([(-167,1423,-249),(-159,1423,-249),(159,1423,-249),(167,1423,-249)],
         [38,45,45,38],'EAB66F',10,n=20)
    cord([(-99,1228,-318),(-83,1228,-342),(0,1228,-346),(83,1228,-342),(99,1228,-318)],3,LEATHER,10)
    shape((-68,1218,-347),(5,14,3),GOLD,10,n=8)
    for x in (-107,107):
        cord([(x-11,1423,-249),(x+11,1423,-249)],47,LEATHER,10,n=16)


def radio():
    cast.face(-.08,-.095,3)
    cast.dress('235E91')
    # Close cropped curls. Place locks in overlapping tiers around the crown.
    rng=np.random.default_rng(4027)
    for j,(y,w,d,n) in enumerate([(1737,73,89,23),(1750,72,87,20),
                                  (1764,68,84,19),(1779,57,70,17),(1794,39,49,13),
                                  (1803,15,21,5)]):
        for i,a in enumerate(angles(n)):
            t = a+.47*j+rng.uniform(-.04,.04)
            px,pz = w*sin(t),23+d*cos(t)
            py = y+cos(t)*9+rng.uniform(-6,6)
            p = Vector((px,py,pz))
            scale = rng.uniform(.82,1.15)
            loops=[]
            for layer,size in [(-16,6),(-7,15),(5,16),(12,12),(15,6)]:
                ring = oval(0,layer,0,size,size,n=7)
                loops.append([p+Vector((x+layer*.3,h+rng.uniform(-2,2),z))*scale for x,h,z in ring])
            profile(loops,rng.choice(['201A1B','29201D','302624','1A1415']))
    # Studio headphones, padded yoke, telescoping hinge and equalizer emblems.
    for h,r,color,batch in [(0,(21,7),INK,'CampusDetails'),(9,(20,4),WHITE,ACCENT)]:
        cord([((105+h)*sin(t),1672+(154+h)*cos(t),20) for t in np.linspace(-1.53,1.53,23)],
             r,color,HEAD,batch,ref=(0,0,1))
    for s in [-1,1]:
        def disc(a,b,r,shade,batch='CampusDetails'):
            cord([(a*s,1660,21),(b*s,1660,21)],(r*1.12,r),shade,HEAD,batch,n=24,ref=(0,1,0))
        shape((88*s,1660,21),(25,58,51),'191C27',exp=.72)
        disc(103,121,50,WHITE,ACCENT)
        disc(120,124,41,'D8D8CC')
        disc(123,130,38,INK)
        for i,size in enumerate([8,16,23,13,18]):
            z = 4+9*i
            cord([(131*s,1660-size,z),(131*s,1660+size,z)],2.2,'7FF5E1',n=5)
        cord([(115*s,1700,4),(114*s,1728,8),(109*s,1745,21)],(7,4),'C6C9C0',ref=(0,0,1))
    # Contrast rib-knit hem, snap placket and chenille varsity patch.
    profile([oval(0,y,12,w,d,36,exp=.85) for y,w,d in
             [(790,200,156),(797,205,161),(841,205,162),(849,200,157)]],INK,HIP)
    for h in (805,828):
        cord(oval(0,h,12,205,162,36,exp=.85),3,BONE,HIP,n=6,loop=True,ref=(0,1,0))
    for s,wrist in [(-1,63),(1,44)]:
        axis=Vector((.59*s,-.74,.33)).normalized()
        centre=Vector((581*s,1041,79))
        cord([centre+axis*t for t in (-38,-30,15,22)],[59,61,55,53],INK,wrist,n=16)
        cord([centre+axis*t for t in (-15,-8)],60,BONE,wrist,n=16)
    path = [(0,y,z) for y,z in [(835,176),(960,168),(1080,164),(1185,155),(1285,150),
                                 (1360,145),(1420,114),(1490,81)]]
    cord(path,(15,9),'142D47',spine,ref=(1,0,0))
    for x,y,z in path[1:]:
        shape((x,y,z+8),(5,5,3),'DAD7C7',spine,exp=1,n=8)
    mark = [(57,1388,125),(57,1344,129),(67,1332,128),(90,1332,119),
            (100,1344,115),(100,1388,115)]
    cord(mark,10,INK,CHEST)
    cord([(x,y,z+5) for x,y,z in mark],7,'FFDF96',CHEST)
    belt = [(-107,1415,-156),(-127,1485,-117),(-127,1523,-53),(-127,1516,6),
            (-119,1476,71),(-92,1429,117),(-59,1359,144),(-20,1293,158),
            (18,1222,165),(68,1146,151),(125,1078,120),(167,1054,61),
            (177,1056,2),(175,1060,-59),(140,1098,-134),(30,1240,-165),(-47,1340,-164),(-107,1415,-156)]
    cord(belt[:12],(25,8),INK,spine,ref=(1,0,0))
    cord(belt[11:],(25,10),INK,spine,ref=(0,1,0))
    cord([(x,y,z+6) for x,y,z in belt[4:11]],3,'F49653',spine)
    shape((-65,1369,150),(24,17,6),'DAD7C7',CHEST,n=10,angle=.51)
    shape((72,1176,-165),(133,103,59),INK,10,exp=.49,angle=.51)
    shape((72,1176,-211),(115,83,30),'AF5237',10,exp=.38,angle=.51)
    cord([(-22,1171,-241),(88,1232,-241),(122,1249,-225)],3,BONE,10)


def arts():
    cast.face(-.067,.085,-3,'865556')
    cast.dress('508787')
    # Sculpted wool beret. Offset the soft crown relative to the grosgrain band.
    r = [(0,1628,96,119,3),(0,1646,102,120,4),(-7,1656,120,129,10),
         (-16,1678,125,133,16),(-18,1708,112,125,19),(-18,1732,89,101,18),
         (-16,1745,61,78,12),(-15,1754,19,23,5)]
    profile([oval(x,y,-60,w,d,48,tilt,lean=22-(y-1628)*.13) for x,y,w,d,tilt in r],
            WHITE,HEAD,ACCENT)
    profile([oval(0,h,-59,w,d,48,4,22) for h,w,d in
            [(1625,97,121),(1636,103,123),(1641,102,121)]], '412131')
    cord([(-15,1751,-60),(-14,1764,-60),(-9,1769,-57)],6,'542237')
    shape((58,1691,54),(18,16,4),GOLD,exp=.52,angle=.6)
    shape((58,1691,58),(10,10,4),'0B5061',exp=1,n=12)
    # Silk scarf with alternating rolled folds, bias edges and brooch.
    for i,(y,depth,fall) in enumerate([(1411,136,-43),(1432,137,-35),(1457,129,-23),(1471,113,-18)]):
        cord(oval(0,y,-21,112-i*6,depth-35,36,tilt=(i-2)*10,lean=fall),
             (24,19),['A65033','E39843','FFCD81','F6BF62'][i],CHEST,ref=(0,1,0),loop=True)
    for h in [1451,1459]:
        cord(oval(0,h,-21,100,114,36,lean=-23),2,BONE,CHEST,loop=True,ref=(0,1,0))
    tails = [[(-61,1395,88),(-70,1353,84),(-89,1298,114),(-102,1247,104),(-95,1198,96)],
             [(-58,1394,84),(-30,1355,89),(0,1302,126),(26,1266,130),(41,1214,112)]]
    for i,tail in enumerate(tails):
        cord(tail,[(12,10),(27,12),(26,11),(24,9),(28,8)],['D87D38','F3B95F'][i],
             spine,n=12,ref=(1,0,0))
        cord([(x+10,y,z+9) for x,y,z in tail],2,BONE,spine)
    shape((-56,1391,93),(26,24,18),GOLD,CHEST,exp=.63,angle=.78)
    shape((-56,1391,106),(18,17,10),'13545C',CHEST,exp=1)
    loopline(-56,1391,112,14,13,2,'8BD1B9',CHEST)
    # Structured leather sketchbook satchel, carried on a narrow shoulder strap.
    path = [(114,948,127),(108,1067,92),(107,1178,77),(100,1278,106),(111,1347,51),
            (116,1393,14),(114,1448,-28),(112,1456,-82),(117,1423,-137),
            (123,1320,-149),(136,1207,-109),(157,1090,-67),(172,1037,6),(172,1008,52),(161,974,109)]
    cord(path,(15,7),'4B2427',spine,ref=(1,0,0))
    cord([(x-5,y,z+7.4) for x,y,z in path[:6]],2,GOLD,spine)
    shape((109,1120,91),(15,15,5),GOLD,spine,n=8)
    shape((109,1120,96),(9,7,3),LEATHER,spine,n=8)
    shape((100,927,125),(111,102,50),'5C2C27',HIP,exp=.28,angle=.1)
    shape((100,964,174),(113,66,16),'984B36',HIP,exp=.32,angle=.1)
    shape((100,912,190),(21,18,5),GOLD,HIP,n=12,angle=.1)
    shape((100,912,196),(9,6,3),'6F3828',HIP,n=8,angle=.1)
    for i in (-1,1):
        shape((100+74*i,1010+7*i,189),(10,17,4),GOLD,HIP,n=8,angle=.1)


def studio(models):
    # Load the actual finished GLBs into a single, editable Blender scene. Each
    # character has its own armature, facial shape keys, actions and packed images.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system='METRIC'
    for index,path in enumerate(models):
        offset=.83*(index-(len(models)-1)/2)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(path))
        parts = set(bpy.data.objects)-before
        rig = next(o for o in parts if o.type=='ARMATURE')
        collection = bpy.data.collections.new(path.stem.title())
        scene.collection.children.link(collection)
        assert len(rig.data.bones)>=80
        rig.name = path.stem.title()
        rig.location.x=offset
        for ob in parts:
            if ob.type not in {'ARMATURE','MESH'} or (ob.parent is None and ob!=rig):
                continue
            for old in list(ob.users_collection):
                old.objects.unlink(ob)
            collection.objects.link(ob)
            if ob.name.startswith('Hair'):
                mat = ob.data.materials[0]
                mat.surface_render_method = 'DITHERED'
        print(rig.name,'motion',rig.animation_data.action.name)

    # Keep the source notices with the portable Blender document.
    notes=bpy.data.texts.new('Credits.txt')
    notes.write((GUIDES/'LICENSE.txt').read_text(encoding='utf-8'))
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.use_denoising=True
    scene.render.resolution_x,scene.render.resolution_y = 1920,1300
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='AgX'
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.55,.60,.69)


    def look(ob,target):
        ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()


    bpy.ops.object.camera_add(location=(0,-6,1.27))
    scene.camera=bpy.context.object
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=max(2.97,len(models)*.83+.38)
    look(scene.camera,(0,0,.91))
    for pos,energy,size in [((-2,-3,3),245,3),((3,-1.7,1.8),95,2),((.4,2,2.65),240,2)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        bpy.context.object.data.energy=energy
        bpy.context.object.data.shape='DISK'
        bpy.context.object.data.size=size
        look(bpy.context.object,(0,0,1.12))
    scene.frame_set(0)
    bpy.ops.object.select_all(action='DESELECT')
    if blend:
        for screen in bpy.data.screens:
            if screen.name!='Layout':
                continue
            for area in screen.areas:
                if area.type=='VIEW_3D':
                    space=area.spaces.active
                    space.overlay.show_overlays=False
                    space.shading.color_type='TEXTURE'
                    space.region_3d.view_perspective='CAMERA'
        blend.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend))


if __name__ == '__main__':
    models=[]
    for name,base,design,accent,top in [
        ('nora','mei',trek,'E06A33','267163'),
        ('eli','marcus',radio,'EB723E',None),
        ('iris','olivia',arts,'B82745',None),
    ]:
        cast=Actor(name,base)
        design()
        models.append(cast.save(accent,top))
    studio(models)
