"""Build the original fictional streetscape used by the UTSC viewer.

Blender 5.2: blender --background --factory-startup --python tools/blender-campus.py
Append -- --blend <new-file.blend> to keep a fully editable Blender source scene.
Coordinates in metres. Local front is -Y in Blender (+Z after glTF export).
No photos, imported geometry, add-ons or external font files are required.
"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

if not bpy.app.background:
    raise RuntimeError("Run this script in a separate background Blender process.")

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'src' / 'guides' / 'campus-furniture.glb'
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend') + 1]).resolve() if '--blend' in args else None
if blend and blend.exists():
    raise FileExistsError(blend)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.render.resolution_x = 2000
scene.render.resolution_y = 1100
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Overcast daylight')
scene.world.color = (.38, .45, .53)

sin, cos, pi, tau = math.sin, math.cos, math.pi, math.tau
rng = random.Random(32671)
M = {}


def color(hex_value):
    def linear(s):
        v = int(s, 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(linear(hex_value[i:i+2]) for i in (0, 2, 4)) + (1,)


def material(name, shade, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = color(shade)
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = mat.diffuse_color
    bs.inputs['Roughness'].default_value = .76
    if glow:
        bs.inputs['Emission Color'].default_value = mat.diffuse_color
        bs.inputs['Emission Strength'].default_value = glow
    M[name] = mat
    return mat


for name, shade in {
    'navy': '103257', 'ink': '142534', 'steel': '355068', 'alloy': '93A6AF',
    'silver': 'D0DEE1', 'blue': '216BD8', 'teal': '1ABAB6', 'mint': '81F1D6',
    'cream': 'F0EAD8', 'stone': 'B9B6AD', 'charcoal': '43484A', 'rubber': '16191E',
    'oak': 'DA9352', 'cedar': 'B86736', 'honey': 'E3AC68', 'walnut': '74432A',
    'bark': '543C30', 'soil': '382B23', 'fern': '487747', 'leaf': '76AA41',
    'sage': 'A2C15E', 'lime': 'C7DA76', 'spruce': '366859', 'copper': 'C65122',
    'pollen': 'FFBA2B', 'petal': 'EC6757', 'purple': '956FCD', 'cranberry': 'AA3430',
    'azure': '17A7BA', 'amber': 'E98129', 'lemon': 'F1B739', 'lawn': '87A945',
    'skyglass': '527790', 'window': '294760', 'sunset': 'FA8B56', 'horizon': 'C45A54',
}.items():
    material(name, shade)
material('Light lettering', 'E5F7FF', .43)
material('Warm diffuser', 'FFE6A3', 1.65)
material('Cyan inlay', '44EEE7', .65)
facilities = {}


class Kit:
    """Keep component meshes and live text separate in the source scene."""
    def __init__(self, name, origin):
        self.name = name
        self.origin = Vector((*origin, 0))
        self.collection = bpy.data.collections.new(name)
        scene.collection.children.link(self.collection)
        facilities[name] = self
        self.verts, self.faces, self.finishes = [], [], []

    def add(self, points, polygons, finish):
        n = len(self.verts)
        self.verts.extend(points)
        self.faces.extend(tuple(n+i for i in poly) for poly in polygons)
        self.finishes.extend([finish] * len(polygons))

    def part(self, label):
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(self.verts, [], self.faces)
        indices = {}
        for poly, key in zip(mesh.polygons, self.finishes):
            if key not in indices:
                indices[key] = len(indices)
                mesh.materials.append(M[key])
            poly.material_index = indices[key]
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob = bpy.data.objects.new(label, mesh)
        ob.location = self.origin
        self.collection.objects.link(ob)
        self.verts, self.faces, self.finishes = [], [], []

    def text(self, label, x, y, z, width, height, finish='Light lettering', weight=.002):
        font = bpy.data.curves.new(label, 'FONT')
        font.body = label
        font.extrude = .018
        font.offset = weight
        font.resolution_u = 4
        font.align_x = 'CENTER'
        font.align_y = 'CENTER'
        font.space_character = 1.04
        font.materials.append(M[finish])
        ob = bpy.data.objects.new(label, font)
        self.collection.objects.link(ob)
        bpy.context.view_layer.update()
        lo = [min(c[i] for c in ob.bound_box) for i in range(2)]
        hi = [max(c[i] for c in ob.bound_box) for i in range(2)]
        sx, sy = [v / (hi[i] - lo[i]) for i, v in enumerate((width, height))]
        ob.scale = (sx, sy, min(.55, max(.15, sy)))
        ob.rotation_euler.x = pi/2
        ob.location = self.origin + Vector((x-(hi[0]+lo[0])*sx/2, y, z-(hi[1]+lo[1])*sy/2))

    def rings(self, layers, finish, closed=False):
        n = len(layers[0])
        count = len(layers)
        polygons = []
        for k in range(count if closed else count-1):
            p, q = k*n, (k+1) % count*n
            for i in range(n):
                j = (i+1) % n
                polygons.append((p+i,p+j,q+j,q+i))
        if not closed:
            polygons.extend([tuple(reversed(range(n))),tuple(range((count-1)*n,count*n))])
        self.add([p for layer in layers for p in layer], polygons, finish)

    def box(self,x,y,z,w,d,h,finish,bevel=0,lean=0):
        a,b,c = w/2,d/2,h/2
        o = Vector((x,y,z))
        spin = Matrix.Rotation(lean,3,'X')
        t = min(bevel,a*.75,b*.75,c*.75)
        layers = []
        for dz,inset in ([(-c,t),(-c+t,0),(c-t,0),(c,t)] if t else [(-c,0),(c,0)]):
            i,j = a-inset,b-inset
            cut = min(t if not inset else t*.35,i*.6,j*.6)
            outline = [(-i,-j),(i,-j),(i,j),(-i,j)] if not t else [
                (-i+cut,-j),(i-cut,-j),(i,-j+cut),(i,j-cut),
                (i-cut,j),(-i+cut,j),(-i,j-cut),(-i,-j+cut)]
            layers.append([o + spin @ Vector((u,v,dz)) for u,v in outline])
        self.rings(layers,finish)

    def rod(self,a,b,r,finish,n=8,r2=None):
        a,b = Vector(a),Vector(b)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        unit = [cos(tau*i/n)*u+sin(tau*i/n)*v for i in range(n)]
        self.rings([[o+size*p for p in unit] for o,size in [(a,r),(b,r if r2 is None else r2)]], finish)

    def pole(self,x,y,z0,z1,r,finish,n=12,r2=None):
        self.rod((x,y,z0),(x,y,z1),r,finish,n,r2)

    def wheel(self,x,y,z,r,t,finish,n=32,k=6,vertical=True):
        layers = []
        for i in range(n):
            a = tau*i/n
            layer = []
            for j in range(k):
                b = tau*j/k
                s = r + t*cos(b)
                if vertical:
                    layer.append((x+s*cos(a),y+t*sin(b),z+s*sin(a)))
                else:
                    layer.append((x+s*cos(a),y+s*sin(a),z+t*sin(b)))
            layers.append(layer)
        self.rings(layers,finish,True)

    def relief(self,x,y,z,points,thickness,finish):
        self.rings([[(x+px,y+depth,z+pz) for px,pz in points] for depth in [0,-thickness]],finish)

    def crest(self,x,y,z,w):
        for level,finish in [(0,'blue'),(.27,'Cyan inlay')]:
            self.relief(x,y,z,[(a*w,(b+level)*w) for a,b in [
                (-.5,.12),(0,-.15),(.5,.12),(.5,-.065),(0,-.34),(-.5,-.065)]],.024,finish)
        self.relief(x,y,z,[(-.5*w,.47*w),(0,.74*w),(.5*w,.47*w),(0,.2*w)],.025,'Light lettering')
        self.relief(x,y-.024,z,[(-.25*w,.47*w),(0,.60*w),(.25*w,.47*w),(0,.34*w)],.003,'teal')


def welcome():
    f = Kit('Welcome',(-10,0))
    f.box(0,0,.055,3.92,.75,.25,'stone',.035)
    f.box(0,0,.21,3.72,.56,.12,'steel',.014)
    f.box(0,0,.31,3.65,.50,.10,'alloy',.013)
    f.box(0,0,.993,3.58,.39,1.31,'navy',.025)
    f.box(0,0,1.67,3.71,.51,.084,'steel',.018)
    f.box(0,0,1.714,3.69,.49,.023,'silver',.008)
    for side in [-1,1]:
        f.box(side*1.77,0,1.0,.047,.406,1.285,'teal')
    f.part('Stepped limestone pedestal and enamel casing')
    f.box(0,-.201,1.61,3.48,.019,.022,'Warm diffuser')
    f.box(.41,-.204,.754,2.27,.024,.013,'teal')
    f.crest(-1.22,-.203,1.005,.662)
    f.text('UTSC',.437,-.222,1.16,2.195,.57,weight=.017)
    f.text('University of Toronto Scarborough',.436,-.21,.566,2.247,.132)
    f.box(-.782,-.202,1.004,.013,.022,.968,'alloy')
    for side in [-1,1]:
        for z in [.44,1.54]:
            x=side*1.665
            f.rod((x,-.19,z),(x,-.213,z),.016,'alloy',8)
    for i in range(31):
        f.box((i-15)*.11,.215,.976,.074,.048,1.20,['oak','cedar','honey'][i%3])
    f.part('Inlaid twin map, bronze studs, light and cedar screen')


def bench():
    f=Kit('Bench',(-6.1,0))
    for side in [-1,1]:
        x=side*.716
        f.box(x,0,.004,.19,.585,.09,'alloy',.015)
        for y in [-.196,.196]:
            f.box(x,y,.194,.095,.076,.349,'ink',.008)
            f.pole(x+side*.068,y,.048,.065,.013,'silver',6)
        f.box(x,0,.366,.102,.562,.071,'steel',.009)
        f.rod((x,.206,.328),(x,.331,.921),.033,'ink')
        f.rod((x,-.193,.423),(x,-.196,.63),.019,'steel')
        f.rod((x,-.196,.63),(x,.278,.65),.02,'steel')
        f.box(x,.017,.66,.061,.452,.036,'oak',.009)
    f.rod((-.73,0,.17),(.73,0,.17),.024,'steel')
    f.part('Bench frame, armrests and foot plates')
    for i in range(5):
        y=(i-2)*.104
        f.box(0,y,.421,1.91,.091,.055,['oak','cedar','honey','oak','cedar'][i],.007)
        for x in [-.716,.716]:
            f.pole(x,y,.445,.452,.009,'silver',6)
    for i in range(4):
        y=.210+i*.024
        z=.542+i*.108
        f.box(0,y,z,1.91,.047,.094,['cedar','oak','honey','oak'][i],.008,-.21)
        for x in [-.716,.716]:
            f.rod((x,y-.022,z),(x,y-.029,z),.009,'silver',6)
    f.part('Nine eased hardwood slats and stainless fixings')


def lamp():
    f=Kit('Lamp',(-3.44,0))
    f.box(0,0,.011,.394,.394,.138,'stone',.02)
    f.pole(0,0,.067,.145,.172,'steel',12,.15)
    f.pole(0,0,.14,.76,.119,'ink',12,.082)
    f.pole(0,0,.742,.816,.102,'alloy')
    f.pole(0,0,.814,2.7,.078,'steel',12,.048)
    f.pole(0,0,2.684,2.773,.076,'Cyan inlay')
    f.pole(0,0,2.755,2.89,.087,'ink',12,.175)
    f.pole(0,0,2.89,3.282,.172,'Warm diffuser',16,.226)
    for i in range(4):
        a=tau*(i+.5)/4
        f.rod((.18*cos(a),.18*sin(a),2.875),(.237*cos(a),.237*sin(a),3.285),.014,'ink',6)
    f.pole(0,0,3.28,3.325,.31,'steel',16)
    f.pole(0,0,3.324,3.413,.307,'navy',16,.077)
    f.pole(0,0,3.4,3.45,.05,'alloy')
    f.part('Flared laneway lantern with warm LED diffuser')


def petals(f,o,amount=8,spread=.22):
    p=Vector(o)
    for i in range(amount):
        a = i*2.399 + rng.uniform(-.29,.29)
        tilt = Vector((cos(a),sin(a),0))
        side = Vector((-sin(a),cos(a),0))*rng.uniform(.034,.056)
        reach = rng.uniform(.09,spread)
        rise = rng.uniform(.15,.38)
        mid = p+tilt*reach*.5+Vector((0,0,rise*.71))
        tip = p+tilt*reach+Vector((0,0,rise))
        f.add([p,mid+side,tip,mid-side,mid+Vector((0,0,.023)),mid-Vector((0,0,.012))],
              [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)],
              rng.choice(['leaf','fern','lime','sage','spruce']))


def planter():
    f=Kit('Planter',(-1.6,0))
    f.box(0,0,.032,1.30,.53,.16,'steel',.024)
    f.box(0,0,.282,1.46,.61,.398,'charcoal',.019)
    for side in [-1,1]:
        for i in range(3):
            f.box(0,side*.31,.182+.109*i,1.38,.024,.088,['oak','cedar','honey'][i],.006)
    f.box(0,0,.478,1.51,.675,.078,'alloy',.015)
    f.box(0,0,.517,1.393,.57,.032,'soil',.008)
    f.part('Cedar planter with folded rim')
    for i in range(7):
        x=(i-3)*.18
        for y in [-.143,.124]:
            petals(f,(x,y,.512),8,.19)
            p=Vector((x,y,.518))
            bud=p+Vector((rng.uniform(-.055,.055),rng.uniform(-.056,.056),rng.uniform(.28,.465)))
            f.rod(p,bud,.007,'fern',4)
            shade=rng.choice(['petal','purple','pollen','cream'])
            for j in range(6):
                a=tau*j/6
                side=Vector((-sin(a),cos(a),0))*.027
                tip=Vector((cos(a),sin(a),0))*.084+Vector((0,0,-.031))
                m=bud+tip*.595
                f.add([bud,m+side,bud+tip,m-side,m+Vector((0,0,.019))],
                      [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(0,3,2,1)],shade)
            f.rod(bud-Vector((0,0,.009)),bud+Vector((0,0,.014)),.026,'copper',6,.014)
    f.part('Planting and coneflowers')


def cycle():
    f=Kit('Cycle',(1.1,0))
    for x in [-.32,.32]:
        f.pole(x,.268,-.09,.798,.034,'steel')
        f.box(x,.268,.022,.152,.145,.075,'alloy',.008)
    f.rod((-.32,.268,.78),(.32,.268,.78),.034,'steel')
    f.rod((-.32,.268,.428),(.32,.268,.428),.025,'alloy')
    f.part('Galvanized staple rack')
    for x in [-.546,.546]:
        f.wheel(x,0,.339,.317,.027,'rubber',32,6)
        f.wheel(x,0,.339,.288,.012,'alloy',28,4)
        f.rod((x,-.058,.339),(x,.058,.339),.031,'steel',10)
        for i in range(12):
            a=i*tau/12
            f.rod((x,(-1)**i*.029,.339),(x+.282*cos(a),0,.339+.282*sin(a)),.0038,'silver',3)
        f.box(x-.182,0,.46,.042,.017,.033,'pollen')
    f.part('Tyres, hubs, anodized rims and 24 spokes')
    back=(-.546,0,.339)
    front=(.546,0,.339)
    bottom=(-.075,0,.305)
    saddle=(-.213,0,.81)
    head=(.395,0,.75)
    stem=(.343,0,.88)
    for a,b,r in [(saddle,head,.021),(head,bottom,.027),(bottom,saddle,.021),(stem,head,.026)]:
        f.rod(a,b,r,'azure')
    for y in [-.052,.052]:
        f.rod((back[0],y,back[2]),saddle,.014,'teal')
        f.rod((back[0],y,back[2]),bottom,.014,'teal')
        f.rod((front[0],y,front[2]),head,.018,'azure')
    f.rod(saddle,(-.238,0,.937),.019,'alloy')
    f.box(-.234,0,.954,.24,.125,.055,'ink',.024)
    f.rod(stem,(.304,0,1.00),.019,'alloy')
    f.rod((.304,0,1),(.408,0,1.025),.016,'steel')
    f.rod((.408,-.295,1.025),(.408,.295,1.025),.014,'alloy')
    for side in [-1,1]:
        f.rod((.408,.176*side,1.025),(.408,.302*side,1.025),.021,'rubber')
        y=side*.095
        crank=(-.075+side*.1,y,.305+side*.109)
        f.rod((-.075,y,.305),crank,.013,'steel')
        f.box(crank[0],side*.127,crank[2],.094,.102,.016,'ink')
    f.rod((-.075,-.096,.305),(-.075,.096,.305),.02,'steel')
    f.rod((-.075,-.075,.305),(-.075,-.055,.305),.084,'charcoal',16)
    f.wheel(-.075,-.075,.305,.073,.008,'alloy',16,4)
    for u in [-1,1]:
        f.rod((-.546,-.065,.339+u*.031),(-.075,-.065,.305+u*.082),.006,'ink',4)
    f.box(.422,0,.892,.075,.072,.056,'Warm diffuser',.012)
    f.box(-.275,0,.872,.044,.044,.059,'cranberry',.006)
    f.part('Turquoise commuter bicycle and drivetrain')


def tree():
    f=Kit('Maple',(4.66,-1.25))
    f.pole(0,0,-.09,.115,.62,'steel',16,.657)
    f.pole(0,0,.115,.452,.65,'stone',16,.725)
    f.pole(0,0,.452,.486,.655,'soil',16)
    f.wheel(0,0,.444,.733,.061,'cedar',16,6,False)
    f.pole(0,0,.466,1.81,.125,'walnut',9,.078)
    f.rod((0,0,1.80),(-.09,.023,3.32),.081,'walnut',8,.027)
    for j in range(8):
        a=tau*j/8
        petals(f,(.435*cos(a),.435*sin(a),.481),7,.195)
        f.rod((0,0,1.473+j*.11),(.65*cos(a),.65*sin(a),2.60+j*.095),.057,'walnut',7,.018)
    f.part('Granite tree pit, cedar rim, underplanting and trunk')
    for level,(count,radius,height,size) in enumerate([(9,.67,2.76,.69),(7,.56,3.34,.625),(4,.297,3.80,.584)]):
        for j in range(count):
            a=tau*j/count+level*.376
            x,y,z=radius*cos(a),radius*sin(a),height+rng.uniform(-.13,.13)
            layers=[]
            for dz,r in [(-.93,.33),(-.36,.87),(.33,1),(.87,.54)]:
                layer=[]
                for i in range(7):
                    u=tau*i/7+dz*.22
                    rx=size*r*rng.uniform(.87,1.09)
                    layer.append((x+rx*cos(u),y+rx*sin(u),z+size*dz+rng.uniform(-.057,.057)))
                layers.append(layer)
            f.rings(layers,rng.choice([['copper','amber','cranberry'],['amber','copper','lemon'],['pollen','lemon','amber']][level]))
    f.part('Autumn maple, layered foliage')


def frontage(code,caption,w,origin):
    f=Kit('Wall'+code,origin)
    f.box(0,.022,1.553,w,.095,3.12,'navy',.018)
    for side in [-1,1]:
        for i in range(14):
            x=side*(w/2-.097-i*.115)
            f.box(x,-.064,1.553,.083,.132,3.093,['cedar','oak','honey','oak'][i%4],.009)
        f.box(side*(w/2-1.735),-.046,1.573,.057,.06,3.0,'Cyan inlay')
    f.part('Vertical cedar fins and turquoise reveals')
    f.box(0,-.11,.068,w+.14,.29,.14,'steel',.015)
    f.box(0,-.268,3.158,w+.24,.628,.149,'steel',.022)
    f.box(0,-.55,3.082,w,.043,.023,'Warm diffuser')
    f.box(0,-.586,3.16,w+.14,.025,.044,'alloy',.006)
    for x in [-w/2+.12,-w/2+1.62,w/2-1.62,w/2-.12]:
        f.rod((x,-.045,2.498),(x,-.454,3.12),.029,'steel')
    f.part('Shelter, soffit light and brackets')
    f.crest(-1.18,-.033,2.003,.851)
    f.text(code,.616,-.048,2.162,1.81,.837,weight=.016)
    f.text(caption,0,-.048,.907,w-4.084,.291,weight=.004)
    f.box(0,-.047,1.361,w-4.084,.052,.022,'alloy')
    f.part('Building mark and lettering rail')


def gallery():
    f=Kit('Mural',(10.43,0))
    f.box(0,.042,1.51,6.81,.167,3.041,'ink',.029)
    f.box(0,-.006,1.519,6.646,.09,2.803,'navy')
    # Three folded ridges referencing the ravine and the stacked map icon.
    for i in range(12):
        x=-3.186+i*.531
        u=sin(i*.546+.217)
        v=sin((i+1)*.546+.217)
        lo=[.171, .83+.18*u, 1.38+.41*u, 2.18+.42*u, 2.875]
        hi=[.171, .83+.18*v, 1.38+.41*v, 2.18+.42*v, 2.875]
        shades=[('steel','blue'),('teal','spruce'),('mint','sage'),('amber','lemon')]
        for j,pair in enumerate(shades):
            a,b,c,d=(0,lo[j]),(.52,hi[j]),(.52,hi[j+1]),(0,lo[j+1])
            f.relief(x,-.057,0,[a,b,c],.029,pair[0])
            f.relief(x,-.057,0,[a,c,d],.044,pair[1])
    f.box(0,-.128,3.06,6.85,.354,.10,'alloy',.012)
    f.box(0,-.262,3.001,6.68,.041,.026,'Warm diffuser')
    f.part('Highland Creek folded relief')


def glass_bay():
    f = Kit('Bay',(-3.33,6.5))
    f.box(0,.034,1.38,2.63,.122,4.38,'steel')
    for x in [-.621,.621]:
        f.box(x,-.045,1.44,1.176,.068,2.734,'window')
        f.box(x,-.045,3.195,1.176,.068,.614,'skyglass')
        f.relief(x,-.081,0,[(-.586,1.52),(.586,2.55),(.586,2.80),(.23,2.80),(-.586,2.09)],.006,'skyglass')
        f.relief(x,-.081,0,[(-.586,1.21),(.586,2.24),(.586,2.34),(-.586,1.31)],.006,'alloy')
        f.box(x,-.103,1.323,1.176,.037,.081,'teal')
        f.box(x,-.102,.18,1.174,.071,.191,'alloy')
        hx=.16 if x>0 else -.16
        f.pole(hx,-.18,.89,1.56,.019,'silver')
        for z in [1.0,1.48]:
            f.rod((hx,-.085,z),(hx,-.18,z),.018,'silver')
    for x in [-1.253,0,1.253]:
        f.box(x,-.091,1.36,.082,.174,4.34,'ink')
        f.box(x,-.178,1.36,.024,.01,4.34,'alloy')
    f.box(0,-.101,2.847,2.58,.164,.076,'ink')
    f.box(0,-.167,3.59,2.74,.50,.154,'navy',.021)
    f.box(0,-.365,3.51,2.57,.043,.042,'Warm diffuser')
    f.part('Illustrative glazed bay, brushed metal mullions and hardware')


def campus_art():
    f = Kit('CampusArt',(2.1,6.5))
    # Glazing on the descending east return of the Student Centre.
    f.box(0,.028,2.04,7.562,.124,4.13,'steel')
    for i in range(6):
        x = (i-2.5)*1.229
        f.box(x,-.052,2.03,1.175,.06,3.954,'window')
        f.relief(x,-.086,0,[(-.583,1.3),(.583,2.34),(.583,3.7),(-.583,2.66)],.004,'skyglass')
        f.relief(x,-.086,0,[(-.583,1.03),(.583,2.07),(.583,2.2),(-.583,1.16)],.004,'skyglass')
    for i in range(7):
        x = (i-3)*1.229
        f.box(x,-.088,2.03,.083,.162,4.066,'ink')
        f.box(x,-.17,2.03,.026,.019,4.066,'alloy')
    for z in [.075,2.547,4.029]:
        f.box(0,-.089,z,7.54,.18,.085,'steel')
    f.box(0,-.19,2.554,7.52,.051,.035,'teal')
    f.part('Six glazed bays with reflection bands')

    z=4.09
    f.box(0,-.038,z+1.04,7.65,.19,2.13,'ink',.022)
    f.box(0,-.142,z+1.04,7.48,.047,1.962,'sunset')
    f.box(0,-.206,z+2.132,7.735,.58,.098,'steel',.011)
    f.box(0,-.45,z+2.07,7.617,.042,.04,'Warm diffuser')
    f.box(0,-.21,z+.01,7.71,.465,.08,'alloy',.008)
    f.rod((2.17,-.165,z+1.429),(2.17,-.181,z+1.429),.46,'Warm diffuser',32)
    f.relief(0,-.176,z,[(-3.735,.10),(-3.735,.993),(-2.985,1.22),(-2.38,1.079),(-1.633,1.313),
      (-1.11,1.04),(-.48,1.335),(.22,1.243),(.917,1.115),(1.289,1.248),(2.32,.873),
      (3.734,1.32),(3.734,.10)],.017,'horizon')
    for x,w,h in [(-3.095,.7,.97),(-2.357,.67,1.48),(-1.73,.52,1.14),(-1.06,.74,1.295),
                  (-.645,.167,1.785),(-.073,.91,1.085),(.974,.97,1.20),(1.746,.48,.926)]:
        f.box(x,-.21,z+(.33+h)/2,w,.038,h-.33,'navy')
        f.box(x,-.23,z+h,w+.048,.064,.047,'cream')
        n=max(1,round(w/.132))
        for k in range(n):
            cx=x+w*((.5+k)/n-.5)
            for iz in range(int((h-.63)/.205)):
                f.box(cx,-.235,z+h-.12-.205*iz,.066,.022,.112,
                    ['blue','teal','alloy','pollen'][(k+2*iz)%4])
    for x,w,h in [(2.70,.53,.898),(3.125,.39,1.334),(3.431,.337,1.081),(-3.476,.394,1.28)]:
        f.box(x,-.229,z+.62,.047,.049,.97,'bark')
        for i in range(3):
            dz=z+.481+i*h*.238
            wing=w*(1-i*.20)
            f.relief(x,-.26-.008*i,dz,[(-wing*.72,0),(0,h*.555),(wing*.72,0)],.009,
                     ['spruce','fern','leaf'][i])
    for x,t in [(.19,1.70),(.46,1.79),(.702,1.605)]:
        for dx in [-.10,.10]:
            f.rod((x,-.23,z+t),(x+dx,-.23,z+t+.052),.011,'ink',5)
    f.relief(0,-.30,z,[(-3.737,.065),(-3.737,.744),(-2.054,.54),(-1.15,.79),(.203,.65),
                       (.827,.405),(2.102,.52),(3.737,.904),(3.737,.065)],.015,'spruce')
    f.relief(0,-.32,z,[(-3.737,.064),(-3.737,.422),(-1.81,.318),(-.82,.487),(.647,.338),
                       (1.311,.376),(2.193,.33),(3.737,.52),(3.737,.064)],.013,'teal')
    for i in range(13):
        x=(i-6)*.525
        f.box(x,-.342,z+.172+(i%3)*.058,.34,.016,.019,'mint')
    f.part('Scarborough at dusk. Original relief skyline, sky, bird silhouettes and ravine')


welcome()
bench()
lamp()
planter()
cycle()
tree()
frontage('SL','STUDENT CENTRE',7.97,(-9.0,6.5))
frontage('BV','BLADEN WING',7.42,(10.32,6.5))
glass_bay()
campus_art()
gallery()
bpy.context.view_layer.update()

# An editable studio scene. Export only baked, local-coordinate copies below.
def look(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=128,location=(0,0,-.115))
bpy.context.object.name='Studio ground (not exported)'
bpy.context.object.data.materials.append(M['stone'])
bpy.ops.object.camera_add(location=(1.45,-25,14.6))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=29.4
look(scene.camera,(.57,3.43,2.26))
bpy.ops.object.light_add(type='SUN',location=(-5,-9,8))
bpy.context.object.data.energy=2.24
bpy.context.object.data.angle=.20
look(bpy.context.object,(1,2.5,0))
bpy.ops.object.light_add(type='AREA',location=(3,-3,6))
bpy.context.object.data.energy=650
bpy.context.object.data.shape='DISK'
bpy.context.object.data.size=6
look(bpy.context.object,(1,2.5,1))
if blend:
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        if screen.name != 'Layout':
            continue
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.region_3d.view_perspective='CAMERA'
    blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))

# Bake component colours to one vertex colour channel. A separate material is
# retained for each emissive finish, with no raster maps or external sidecars.
flat = material('Campus palette','FFFFFF')
nt=flat.node_tree
colors=nt.nodes.new('ShaderNodeVertexColor')
colors.layer_name='Tint'
nt.links.new(colors.outputs['Color'],nt.nodes.get('Principled BSDF').inputs['Base Color'])
bpy.ops.object.select_all(action='DESELECT')
graph=bpy.context.evaluated_depsgraph_get()
baked=[]
for i,kit in enumerate(facilities.values()):
    verts=[]
    faces=[]
    swatches=[]
    for obj in kit.collection.objects:
        ref=obj.evaluated_get(graph)
        mesh=ref.to_mesh()
        verts.extend([(ref.matrix_world @ v.co)-kit.origin for v in mesh.vertices])
        skip=len(verts)-len(mesh.vertices)
        for p in mesh.polygons:
            faces.append([v+skip for v in p.vertices])
            swatches.append(mesh.materials[p.material_index])
        ref.to_mesh_clear()
    mesh=bpy.data.meshes.new(kit.name)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(flat)
    indices={}
    layer=mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='CORNER')
    for p,swatch in zip(mesh.polygons,swatches):
        if swatch.name in {'Light lettering','Warm diffuser','Cyan inlay'}:
            if swatch.name not in indices:
                indices[swatch.name]=len(mesh.materials)
                mesh.materials.append(swatch)
            p.material_index=indices[swatch.name]
            rgba=(1,1,1,1)
        else:
            rgba=tuple(swatch.diffuse_color)
        for loop in p.loop_indices:
            layer.data[loop].color=rgba
    mesh.update()
    obj=bpy.data.objects.new(kit.name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
    baked.append(obj)
bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format='GLB',check_existing=False,
    use_selection=True,export_normals=True,export_materials='EXPORT',export_vertex_color='ACTIVE',
    export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False,
    export_copyright='Original illustrative street furniture for UTSC Digital Twin')
print('Saved',OUTPUT,OUTPUT.stat().st_size,'bytes;',len(baked),'models.')
