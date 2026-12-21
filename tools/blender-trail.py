"""Four fictional outdoor stamp stations for UTSC Digital Twin. All dimensions are metres.

blender --background --factory-startup --python tools/blender-trail.py
Optional arguments after -- are --blend <new-file.blend> and --render <preview.png>.
Front faces local -Y (glTF +Z). Editable lettering uses Blender's built-in font.
The web export bakes the illustrations and finishes to a single vertex palette.
"""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

if not bpy.app.background:
    raise RuntimeError("Use a new background Blender process to generate the trail.")

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend') + 1]).resolve() if '--blend' in args else None
preview = Path(args[args.index('--render') + 1]).resolve() if '--render' in args else None
output = Path(__file__).resolve().parents[1] / 'src' / 'guides' / 'campus-trail.glb'
if blend and blend.exists():
    raise FileExistsError(blend)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.render.resolution_x = 1800
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Autumn daylight')
scene.world.color = (.52, .62, .74)

sin, cos, pi, tau = math.sin, math.cos, math.pi, math.tau
assets, palette = [], {}


def finish(name, hexcode, glow=0):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    rgb = [int(hexcode[k:k+2], 16)/255 for k in (0, 2, 4)]
    mat.diffuse_color = tuple(t/12.92 if t <= .04045 else ((t+.055)/1.055)**2.4 for t in rgb) + (1,)
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = mat.diffuse_color
    bs.inputs['Roughness'].default_value = .62
    if glow:
        bs.inputs['Emission Color'].default_value = mat.diffuse_color
        bs.inputs['Emission Strength'].default_value = glow
    palette[name] = mat
    return mat


for name, hexcode in {
        'tarmac':'7E8B92', 'coal':'18202A', 'ink':'152F4D', 'iron':'364653', 'zinc':'8FADC1',
        'tile':'D5D0BF', 'paper':'FFF7DE', 'foam':'FFFDF8', 'bronze':'B27034', 'gold':'F9BB46',
        'chalk':'203739', 'pine':'09504F', 'malachite':'067B72', 'sea':'24AFA6', 'mint':'85E2C5',
        'lake':'1B62AD', 'indigo':'423277', 'lilac':'AE87DB', 'berry':'A43132', 'tomato':'E64A32',
        'apricot':'FF9756', 'lemon':'FFDD67', 'copper':'C36535', 'oak':'D89152', 'ash':'F3BD79',
        'bark':'64351F', 'soil':'46271B', 'blush':'FFC3BB', 'teal':'42D6C7', 'violet':'6235BB', 'berry-red':'DD244C',
        'citrus':'FFD344','leaf':'517A31','fern':'9DC63F','fir':'214931',
        'cycle':'FFBE60','books':'72E4C7','maple':'FF8675','orbit':'B9A0FF'}.items():
    finish(name, hexcode)
bulb = finish('Amber filaments', 'FFE393', 2.8)


class Model:
    """Build one independently editable collection, with a mesh per assembly."""
    def __init__(self, name, x, y):
        self.name = name
        self.origin = Vector((x, y, 0))
        self.group = bpy.data.collections.new(name)
        scene.collection.children.link(self.group)
        assets.append(self)
        self.reset()

    def reset(self):
        self.vertices, self.faces, self.mats = [], [], []

    def part(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        colors = list(dict.fromkeys(self.mats))
        for key in colors:
            mesh.materials.append(palette[key])
        for f, key in zip(mesh.polygons, self.mats):
            f.material_index = colors.index(key)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        self.group.objects.link(obj)
        obj.location = self.origin
        self.reset()

    def text(self, value, x, y, z, w, h, color='paper', depth=0):
        font = bpy.data.curves.new(value, 'FONT')
        font.body = value
        font.align_x = font.align_y = 'CENTER'
        font.resolution_u = 2
        font.offset = .009
        font.extrude = depth
        font.space_character = 1.05
        font.materials.append(palette[color])
        obj = bpy.data.objects.new(value, font)
        self.group.objects.link(obj)
        bpy.context.view_layer.update()
        lo, hi = ([op(q[i] for q in obj.bound_box) for i in (0, 1)] for op in (min, max))
        sx, sy = w/(hi[0]-lo[0]), h/(hi[1]-lo[1])
        obj.scale = (sx, sy, 1)
        obj.rotation_euler.x = pi/2
        obj.location = self.origin + Vector((x-sx*(hi[0]+lo[0])/2, y, z-sy*(hi[1]+lo[1])/2))

    def extrude(self, layers, color, closed=False):
        n, m, start = len(layers[0]), len(layers), len(self.vertices)
        self.vertices.extend(p for loop in layers for p in loop)
        first = len(self.faces)
        for k in range(m if closed else m-1):
            u, v = start+k*n, start+((k+1) % m)*n
            for i in range(n):
                j = (i+1) % n
                self.faces.append((u+i, u+j, v+j, v+i))
        if not closed:
            self.faces += [tuple(range(start, start+n)), tuple(range(start+(m-1)*n, start+m*n))]
        self.mats.extend([color]*(len(self.faces)-first))

    def box(self, x, y, z, w, d, h, color, bevel=0, yaw=0):
        a, b = w/2, d/2
        outline = [(-a,-b),(a,-b),(a,b),(-a,b)]
        if bevel:
            t = min(bevel, a*.85, b*.85)
            outline = [(-a+t,-b),(a-t,-b),(a,-b+t),(a,b-t),(a-t,b),(-a+t,b),(-a,b-t),(-a,-b+t)]
        self.extrude([[(x+u*cos(yaw)-v*sin(yaw), y+v*cos(yaw)+u*sin(yaw), z+j) for u,v in outline]
                      for j in (-h/2,h/2)], color)

    def panel(self, points, y, depth, color):
        self.extrude([[(x, t, z) for x,z in points] for t in (y-depth/2,y+depth/2)], color)

    def rod(self, a, b, r, color, n=8, top=None):
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        ring = [u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
        self.extrude([[Vector(c)+p*s for p in ring] for c,s in ((a,r),(b,top or r))], color)

    def drum(self, x, y, bottom, top, r, color, n=12, end=None):
        self.rod((x,y,bottom),(x,y,top),r,color,n,end)

    def sphere(self, x, y, z, r, color, n=8):
        lat = [pi*(i/n-.5) for i in range(1,n,2)]
        self.extrude([[(x+r*cos(u)*cos(tau*k/n),y+r*cos(u)*sin(tau*k/n),z+r*sin(u))
                       for k in range(n)] for u in lat], color)

    def hoop(self, center, radius, tube, color, tilt=0, n=20):
        rotate = Matrix.Rotation(tilt, 3, 'Z')
        self.extrude([[Vector(center)+rotate @ Vector(((radius+tube*cos(a))*cos(u),
                         tube*sin(a), (radius+tube*cos(a))*sin(u))) for a in (tau*t/6 for t in range(6))]
                      for u in (tau*k/n for k in range(n))], color, True)




LIGHT='Amber filaments'


def slab(m,w,d):
    # The deep skirt meets the terrain even at the low end of the slope.
    m.box(0,0,-.291,w,d,.523,'tarmac',.161)
    m.box(0,0,-.021,w-.049,d-.049,.042,'tile',.145)
    for side in (-1,1):
        m.box(0,side*(d/2-.072),-.002,w-.402,.029,.007,'bronze')


def stamp(m,x,y,number,tint):
    # A hexagonal enamel badge identifies a virtual, in-game checkpoint.
    m.drum(x,y,0,.112,.199,'iron',8,.146)
    m.drum(x,y,.11,.961,.102,'ink',8)
    m.drum(x,y,.172,.237,.11,tint,8)
    m.box(x,y,.796,.354,.346,.055,'bronze',.056)
    m.box(x,y,.827,.363,.35,.017,'ash',.062)
    m.rod((x,y-.104,1.125),(x,y+.083,1.125),.279,'ink',6)
    m.rod((x,y-.12,1.125),(x,y-.103,1.125),.245,tint,6)
    m.text('0'+str(number),x,y-.125,1.151,.232,.142,'ink')
    m.text('VIRTUAL',x,y-.125,1.014,.218,.043,'ink')
    m.drum(x,y,1.386,1.429,.044,LIGHT,8)
    m.part('Digital trail checkpoint 0'+str(number))


def blossom(m,x,y,z,angle,color):
    u,v=.127*cos(angle),.127*sin(angle)
    m.rod((x-u*.52,y-v*.52,z-.219),(x,y,z),.014,'leaf',5)
    m.rod((x-u*.35,y-v*.35,z-.134),(x+u,y+v,z-.052),.04,'fern',4,.004)
    for i in range(5):
        a=i*tau/5
        m.rod((x,y,z),(x+.061*cos(a),y+.039*sin(a),z+.053*sin(a)),.029,color,5,.012)
    m.sphere(x,y-.013,z+.012,.029,'citrus',6)


def planter(m,x,y,z=0,r=.263):
    m.drum(x,y,z,z+r*1.59,.74*r,'copper',12,r)
    m.drum(x,y,z+r*1.354,z+r*1.609,1.079*r,'ash')
    m.drum(x,y,z+r*1.61,z+r*1.639,.96*r,'soil')
    for i in range(11):
        a=tau*i/11
        h=2.51+.193*((i*13)%5)
        end=(x+r*cos(a)*1.182,y+r*sin(a)*1.182,z+r*h)
        m.rod((x+.25*r*cos(a),y+.25*r*sin(a),z+r*1.59),end,r*.221,
              ['fir','fern','leaf'][i%3],5,.009)
        if i%3==0:
            blossom(m,*end,a,['berry-red','citrus','paper','maple'][i//3])


def workshop():
    m=Model('BikeWorks',-2.579,-3.501)
    slab(m,3.62,1.914)
    # Two braced uprights, shallow roof with a rolled lip, and a pegboard.
    for x in (-1.249,1.249):
        m.box(x,.59,1.294,.115,.117,2.588,'malachite',.024)
        m.box(x,.59,.072,.223,.192,.144,'ink',.024)
        m.rod((x,.59,2.03),(x,-.075,2.499),.037,'zinc')
    m.box(0,.604,1.552,2.422,.069,1.11,'pine')
    m.box(0,-.106,2.314,2.727,.119,.422,'ink',.034)
    m.text('BIKE  WORKS',0,-.183,2.297,2.23,.226,'cycle',.023)
    m.box(0,.339,2.572,3.093,1.025,.122,'malachite',.038)
    m.box(0,-.166,2.554,3.024,.039,.086,'cycle',.014)
    m.box(0,-.12,2.098,2.678,.04,.021,LIGHT)
    for i in range(14):
        m.box(-1.397+i*.215,.34,2.642,.021,.958,.033,'teal')
    m.box(0,.407,1.016,2.532,.414,.091,'ash',.017)
    for z in (1.27,1.812):
        m.box(-.413,.552,z,1.429,.037,.023,'teal')
    m.part('Service rack with ribbed steel canopy')

    # Ring spanners, hex keys and screwdrivers on individual hooks.
    for i in range(4):
        x=-.974+i*.166
        top=1.859
        bottom=1.396+.078*i
        m.hoop((x,.492,top),.045,.012,'zinc',n=10)
        m.rod((x,.494,top-.041),(x,.494,bottom),.018,'zinc',6)
        for side in (-1,1):
            m.rod((x,.495,bottom),(x+side*.046,.495,bottom-.074),.016,'zinc',5)
        m.rod((x,.452,top+.029),(x,.57,top+.029),.015,'gold')
    for i in range(4):
        x=-.261+i*.111
        m.drum(x,.498,1.459,1.721,.012,'zinc',6)
        m.drum(x,.498,1.707,1.873,.032,['tomato','sea','cycle','maple'][i],8)
    for i in range(4):
        x=.009+i*.048
        m.drum(x,.494,1.197,1.339,.008,'zinc',5)
        m.rod((x,.494,1.339),(x+.055,.494,1.339),.008,'zinc',5)
    # Spare tyre and wheel truing gauge.
    m.hoop((.752,.461,1.644),.324,.036,'coal',n=24)
    m.hoop((.752,.449,1.644),.297,.012,'zinc',n=24)
    m.rod((.752,.331,1.938),(.752,.59,1.938),.019,'gold')
    for i in range(3):
        x=-1.032+i*.126
        m.drum(x,.364,1.065,1.278,.043,['tomato','lake','cycle'][i],8)
        m.drum(x,.364,1.277,1.313,.031,'paper',8)
    m.part('Peg tools, service oil and a spare tyre')

    # Ninety-one centimetre commuter, 700c wheels, drivetrain and rear light.
    cy=-.331
    rear,front=-.681,.448
    for x in (rear,front):
        m.hoop((x,cy,.349),.328,.021,'coal',n=28)
        m.hoop((x,cy,.349),.301,.012,'zinc',n=24)
        for i in range(10):
            u=.296*cos(i*pi/10)
            v=.296*sin(i*pi/10)
            m.rod((x-u,cy,.349-v),(x+u,cy,.349+v),.0036,'zinc',4)
        m.rod((x,cy-.069,.349),(x,cy+.069,.349),.031,'iron')
        points=[(x+.371*cos(i*pi/12),cy,.349+.371*sin(i*pi/12)) for i in range(2,11)]
        for a,b in zip(points,points[1:]):
            m.rod(a,b,.017,'bronze',6)
    pedal=(-.223,cy,.296)
    saddle=(-.34,cy,.821)
    crown=(.326,cy,.797)
    for a,b in [(saddle,pedal),(crown,pedal),(saddle,crown)]:
        m.rod(a,b,.026,'cycle')
    for d in (-.045,.045):
        hub=(rear,cy+d,.349)
        m.rod(hub,pedal,.013,'cycle')
        m.rod(hub,saddle,.013,'cycle')
        m.rod((front,cy+d,.349),crown,.018,'tomato')
    m.rod(saddle,(-.369,cy,.922),.019,'zinc')
    m.box(-.407,cy,.935,.252,.139,.057,'bark',.049)
    m.rod(crown,(.292,cy,.964),.018,'zinc')
    m.rod((.292,cy,.964),(.278,cy,1.043),.014,'iron')
    m.rod((.278,cy-.266,1.043),(.278,cy+.266,1.043),.013,'zinc')
    for q in (-1,1):
        m.rod((.278,cy+q*.261,1.043),(.163,cy+q*.286,1.066),.019,'bark')
    m.rod((.321,cy,.872),(.418,cy,.872),.043,'ink',10,.059)
    m.rod((.414,cy,.872),(.435,cy,.872),.046,LIGHT)
    m.hoop((pedal[0],cy-.074,pedal[2]),.096,.011,'iron',n=18)
    m.hoop((rear,cy-.074,.349),.042,.009,'bronze',n=12)
    for side in (-1,1):
        m.rod((rear,cy-.075,.349+side*.042),(-.223,cy-.075,.296+side*.094),.006,'iron',4)
        m.rod((-.223,cy+side*.074,.296),(-.223+side*.113,cy+side*.074,.296-side*.084),.015,'iron')
        m.box(-.223+side*.113,cy+side*.119,.296-side*.084,.073,.127,.032,'coal')
    m.rod((-.321,cy,.291),(-.462,cy+.18,.009),.012,'iron',6)
    m.box(-.758,cy,.748,.411,.139,.025,'iron',.01)
    m.box(-.941,cy,.774,.035,.084,.051,'berry-red')
    for q in (-1,1):
        m.rod((rear,cy+q*.064,.35),(-.866,cy+q*.064,.751),.008,'iron',5)
    m.box(-.768,cy-.144,.591,.302,.142,.302,'malachite',.039)
    m.box(-.768,cy-.16,.704,.311,.162,.079,'mint',.028)
    m.box(-.768,cy-.251,.658,.049,.016,.056,'bronze')
    m.part('Amber touring bike, pannier and chainset')

    # Track pump with a visible pressure dial and looped hose.
    x,y=.994,-.316
    m.box(x,y,.042,.324,.248,.077,'ink',.038)
    m.drum(x,y,.067,.825,.059,'tomato')
    m.drum(x,y,.831,1.072,.032,'zinc')
    m.rod((x-.166,y,1.072),(x+.166,y,1.072),.039,'coal')
    m.rod((x,y-.099,.757),(x,y,.757),.09,'ink',16)
    m.rod((x,y-.112,.757),(x,y-.099,.757),.076,'paper',16)
    m.rod((x,y-.118,.757),(x+.046,y-.118,.792),.008,'tomato',5)
    cable=[(x,y,.078),(1.244,y,.102),(1.312,y,.21),(1.327,y,.712),(1.286,y,.813),(1.171,y,.846),(1.117,y,.776),(1.108,y,.537)]
    for a,b in zip(cable,cable[1:]):
        m.rod(a,b,.016,'coal')
    m.part('Air pump and rubber hose')
    stamp(m,-1.476,-.537,1,'cycle')


JACKETS=['tomato','ink','gold','sea','blush','lilac','books','pine','cycle','berry','lake','paper']


def book(m,x,y,z,c,yaw):
    m.box(x,y,z+.019,.199,.274,.036,'paper',.004,yaw)
    for v in (0,.042):
        m.box(x,y,z+v,.217,.29,.006,c,.006,yaw)
    m.box(x-.103*cos(yaw),y-.103*sin(yaw),z+.02,.012,.288,.04,c,.005,yaw)
    m.box(x,y,z+.045,.128,.036,.005,'gold',yaw=yaw)


def library():
    m=Model('BookNook',2.614,-3.498)
    slab(m,3.768,2.267)
    m.box(0,.731,1.102,2.946,.135,2.179,'bark')
    for i in range(19):
        m.box((i-9)*.148,.651,1.131,.139,.072,2.133,'oak' if i%2 else 'copper')
    for side in (-1,1):
        m.box(side*1.427,.207,1.164,.146,1.149,2.291,'oak',.018)
        m.box(side*1.425,-.379,1.159,.173,.08,2.284,'ash',.019)
        m.box(side*1.427,.118,.134,.176,1.178,.211,'bark',.024)
        m.box(side*1.427,.118,.233,.187,1.189,.032,'gold')
    m.box(0,.123,2.155,2.838,1.211,.143,'bark')
    m.part('Cedar siding and corner beams')

    # Folded metal roof with matching front bargeboards.
    m.panel([(-1.536,2.18),(1.536,2.18),(0,3.133)],-.196,.117,'pine')
    m.panel([(-1.536,2.18),(1.536,2.18),(0,3.133)],.731,.117,'bark')
    for side in (-1,1):
        end=side*1.813
        m.extrude([[(0,y,3.194),(end,y,2.161),(end,y,2.072),(0,y,3.105)] for y in (-.819,.969)],'malachite')
        for i in range(9):
            y=-.79+.213*i
            m.rod((0,y,3.201),(end,y,2.168),.022,'books',6)
        m.rod((0,-.819,3.16),(end,-.819,2.13),.067,'ash',6)
        m.rod((end,-.833,2.134),(end,.973,2.134),.067,'pine',8)
        m.rod((side*1.417,-.36,1.714),(side*1.417,-.773,2.249),.041,'bark',6)
    m.rod((0,-.899,3.18),(0,.986,3.18),.07,'bronze')
    # A projecting open-book sign hung from brass chains.
    m.box(0,-.599,2.114,2.335,.087,.361,'pine',.024)
    for x in (-.973,.973):
        m.drum(x,-.6,2.255,2.584,.011,'gold',6)
    m.text('BOOK  NOOK',0,-.658,2.113,1.846,.186,'paper',.008)
    for side in (-1,1):
        m.panel([(0,2.346),(side*.39,2.426),(side*.39,2.681),(0,2.603)],-.433,.047,'gold')
        m.panel([(0,2.395),(side*.345,2.469),(side*.345,2.744),(0,2.645)],-.447,.042,'paper')
        m.rod((0,-.471,2.402),(side*.349,-.471,2.471),.008,'oak',5)
    m.box(0,-.401,1.978,2.257,.046,.018,LIGHT)
    m.part('Green gables, brass ridge and book crest')

    # Spines have a cloth headcap, a coloured title block and room between rows.
    m.box(-.57,.38,1.034,1.562,.359,1.83,'bark')
    for x in (-1.308,.145):
        m.box(x,.062,1.082,.079,.394,1.948,'oak')
    for band in range(5):
        z=.203+band*.342
        m.box(-.581,.03,z,1.52,.49,.037,'ash')
        for i in range(22):
            if band==0 and i>=16 or band==3 and i<7:
                continue
            x=-1.235+i*.061
            height=.199+((i*5+band*3)%7)*.013
            face=-.153-.009*((band+i*3)%3)
            shade=JACKETS[(i*5+3*band)%len(JACKETS)]
            m.box(x,face+.127,z+.023+height/2,.057,.254,height,shade)
            m.box(x,face-.004,z+height-.03,.043,.007,.023,'paper' if i%2 else 'gold')
    for stack in range(4):
        book(m,-.086,-.041,.223+.047*stack,JACKETS[3+stack],-.099*stack)
    planter(m,-1.081,-.033,1.248,.093)
    m.part('Five shelves of cloth-bound books and a tiny succulent')

    m.rod((.771,.562,1.427),(.771,.624,1.427),.492,'ink',28)
    m.rod((.771,.533,1.427),(.771,.573,1.427),.398,'books',28)
    m.rod((.771,.511,1.427),(.771,.534,1.427),.363,'sea',28)
    m.rod((.907,.476,1.569),(.907,.497,1.569),.113,LIGHT,16)
    m.panel([(.427,1.31),(.626,1.573),(.88,1.219),(1.09,1.411),(1.134,1.313),
             (.949,1.116),(.621,1.112)],.456,.017,'pine')
    m.hoop((.771,.486,1.427),.417,.044,'ash',n=28)
    m.box(.771,.452,1.427,.021,.032,.838,'bronze')
    m.box(.771,.452,1.427,.845,.032,.022,'bronze')
    m.box(.783,.145,.398,1.17,.908,.757,'copper',.024)
    for x in (.504,1.06):
        m.box(x,-.321,.418,.526,.043,.623,'oak',.009)
        m.rod((x,-.354,.61),(x,-.328,.61),.034,'bronze')
    m.box(.78,.036,.811,1.237,1.106,.092,'ash',.034)
    for k in range(5):
        book(m,1.151,.098,.86+.05*k,JACKETS[k],.12*k)
    for side in (-1,1):
        x=.568
        m.panel([(x,.863),(x+side*.257,.934),(x+side*.257,.988),(x,.918)],-.231,.347,'paper')
        m.rod((x,-.405,.863),(x+side*.262,-.405,.944),.012,'berry',5)
        for j in range(6):
            y=-.366+j*.049
            m.rod((x+side*.053,y,.934),(x+side*(.217-.044*(j%2)),y,.979-.012*(j%2)),.003,'iron',4)
    m.part('Ravine window, reading counter and open novel')
    planter(m,-1.452,-.803,r=.244)
    m.part('Window-box marigolds')
    stamp(m,1.464,-.727,2,'books')


def leaf(m,x,y,z,r,angle,color):
    right=[(0,1),(.169,.612),(.347,.708),(.277,.271),(.515,.505),(.613,.339),(.948,.39),
           (.779,.029),(.926,-.037),(.494,-.335),(.573,-.527),(.062,-.434),(.054,-.816)]
    def at(u,v):
        return x+r*(u*cos(angle)-v*sin(angle)),z+r*(u*sin(angle)+v*cos(angle))
    m.panel([at(u,v) for u,v in right]+[at(-u,v) for u,v in right[:0:-1]],y,.046,color)
    if r>.205:
        m.panel([at(u*.977,v*.977) for u,v in right]+[at(0,-.765)],y-.029,.018,'berry-red')
        for u,v in [(.536,.193),(-.536,.193),(0,.713)]:
            a,b=at(0,-.359)
            c,d=at(u,v)
            m.rod((a,y-.05,b),(c,y-.05,d),.011,'gold',6)


def arbour():
    m=Model('MapleArbour',-2.59,4.638)
    slab(m,4.197,2.036)
    # A clear, person-sized central opening with a stepped hardwood threshold.
    for i in range(15):
        m.box(-1.085+.155*i,0,.013,.151,1.894,.022,'ash' if i%3 else 'oak')
    for q in (-1,1):
        x=q*1.486
        for y in (-.42,.42):
            m.box(x,y,1.354,.175,.168,2.696,'copper',.018)
            m.box(x,y,.211,.244,.236,.427,'bark',.023)
            m.box(x,y,2.479,.213,.208,.117,'gold',.013)
            m.rod((x,y,1.906),(q*.879,y,2.763),.077,'oak',6)
        for j in range(5):
            m.box(x,.0,.671+.367*j,.082,.82,.096,'oak')
    for y in (-.46,.46):
        m.box(0,y,2.739,3.94,.168,.19,'bark',.031)
        m.box(0,y,2.86,4.074,.192,.081,'ash',.034)
    for i in range(11):
        m.box(-1.8+.36*i,.0,2.933,.114,1.671,.211,'copper',.029)
    m.part('Mortised cedar frame and pergola slats')

    # Gold-trimmed arch, pendant lamps and a large two-tone maple medallion.
    def curve(radius,y,depth,width,color):
        m.extrude([[(r*cos(a),dy,1.315+r*sin(a)) for r,dy in
                    ((radius-width,y-depth),(radius+width,y-depth),(radius+width,y+depth),(radius-width,y+depth))]
                   for a in [pi*k/28 for k in range(29)]],color)
    curve(1.329,-.487,.065,.104,'pine')
    curve(1.232,-.495,.067,.016,'gold')
    curve(1.419,-.495,.067,.014,'gold')
    for side in (-1,1):
        m.box(side*1.329,-.487,.66,.208,.13,1.313,'pine')
        m.box(side*1.226,-.491,.667,.03,.137,1.311,'gold')
        x=side*1.804
        m.drum(x,-.433,2.033,2.698,.012,'bronze',5)
        m.drum(x,-.433,1.741,1.992,.133,LIGHT,8)
        m.drum(x,-.433,1.691,1.743,.118,'bronze',8,.152)
        m.drum(x,-.433,1.988,2.09,.183,'ink',8,.036)
        for i in range(4):
            m.drum(x+.122*cos(i*pi/2),-.433+.122*sin(i*pi/2),1.722,1.994,.012,'bronze',5)
    for k in range(19):
        a=pi*(k+.5)/19
        x,z=1.324*cos(a),1.315+1.324*sin(a)
        m.sphere(x,-.557,z,.043,LIGHT,6)
    m.rod((0,-.837,2.907),(0,-.782,2.907),.451,'ink',24)
    m.hoop((0,-.864,2.907),.442,.025,'gold',n=24)
    leaf(m,0,-.887,2.911,.388,0,'tomato')
    m.part('Illuminated maple keystone and arch')

    for q in (-1,1):
        x=q*1.616
        m.box(x,.045,.262,.857,1.731,.526,'bark',.053)
        for k in range(3):
            m.box(x,.045,.121+.148*k,.888,1.757,.127,'oak',.047)
        m.box(x,.045,.491,.903,1.772,.071,'ash',.03)
        m.box(x,.045,.533,.807,1.695,.028,'soil',.032)
        for i in range(17):
            if q<0 and i<6:
                continue
            angle=i*2.4
            offset=.309*cos(angle)
            y=-.692+i*.087
            h=.72+.068*((i*7)%6)
            m.rod((x+offset*.6,y,.532),(x+offset,y,h),.076,'leaf' if i%2 else 'fern',5,.008)
            if i%2==0:
                blossom(m,x+offset,y,h,angle,['tomato','paper','blush','gold'][i//2%4])
        for k in range(7):
            a=k*2.4
            leaf(m,q*1.42+cos(a)*.139,-.591,1.111+k*.244,.151,a*.371,
                 ['tomato','maple','gold','berry'][k%4])
    m.part('Vines and colourful flower beds')
    m.origin.z+=.541
    stamp(m,-1.667,-.586,3,'maple')
    m.origin.z-=.541


def orbit_ring(m,center,r,tube,tilt,color,n):
    rotation=Matrix.Rotation(tilt,3,'X')
    m.extrude([[Vector(center)+rotation @ Vector(((r+tube*cos(u))*cos(a),
                (r+tube*cos(u))*sin(a),tube*sin(u))) for u in (k*tau/5 for k in range(5))]
               for a in (i*tau/n for i in range(n))],color,True)


def planetarium():
    # The orrery is an art piece. Distances, periods and planet sizes are
    # intentionally not astronomical scale. Each arm has its own pivot mesh.
    x,y=0,0
    m=Model('PlanetGarden',2.667,6.051)
    m.drum(x,y,-.324,-.039,1.744,'tarmac',36)
    m.drum(x,y,-.043,.018,1.723,'tile',36)
    m.drum(x,y,.018,.163,1.307,'indigo',32,1.221)
    m.drum(x,y,.163,.21,1.221,'gold',32)
    m.drum(x,y,.207,.488,.912,'pine',24,.761)
    m.drum(x,y,.483,.543,.772,'bronze',24)
    m.drum(x,y,.538,.594,.787,'ink',24)
    m.drum(x,y,.589,1.117,.438,'zinc',14,.22)
    m.drum(x,y,1.107,1.193,.26,'gold',16,.191)
    m.drum(x,y,1.193,1.966,.122,'bronze',12,.071)
    for k in range(32):
        a=k*tau/32
        m.box(1.054*cos(a),1.054*sin(a),.223,.247 if k%4==0 else .114,.024,.022,'ink',yaw=a)
        if k%8==0:
            m.sphere(.649*cos(a),.649*sin(a),.603,.066,LIGHT)
    m.box(0,-.857,.424,1.479,.136,.283,'ink',.023)
    m.text('PLANET  GARDEN',0,-.94,.428,1.233,.126,'gold',.009)
    m.part('Brass sundial base with cardinal lights')

    for k in range(11):
        if k in (7,8,9):
            continue
        a=tau*k/11
        x,y=1.483*cos(a),1.483*sin(a)
        m.drum(x,y,.016,.189,.174,'copper',8,.207)
        for j in range(5):
            u=a+j*tau/5
            tip=(x+.159*cos(u),y+.159*sin(u),.419+.059*(j%3))
            m.rod((x,y,.183),tip,.063,'fir' if j%2 else 'fern',5,.009)
            if j in (0,3):
                m.sphere(*tip,.069,['lilac','paper','orbit','gold'][k%4],6)
    m.part('Amethyst border planting')
    stamp(m,1.027,-1.135,4,'orbit')

    z=1.969
    m.sphere(0,0,z,.251,LIGHT,20)
    m.hoop((0,0,z),.281,.013,'gold',n=32)
    worlds=[
        ('Mercury',.349,.038,.91,'zinc'), ('Venus',.474,.053,2.832,'cycle'),
        ('Earth',.641,.079,5.751,'lake'), ('Mars',.797,.054,3.953,'tomato'),
        ('Jupiter',1.003,.123,3.463,'ash'), ('Saturn',1.319,.101,.515,'gold'),
        ('Uranus',1.584,.076,1.963,'teal'), ('Neptune',1.742,.068,5.123,'lake'),
    ]
    for i,world in enumerate(worlds):
        r=world[1]
        orbit_ring(m,(0,0,z),r,.013 if i%2 else .011,.537,'bronze' if i%2 else 'gold',40)
    for i in range(4):
        a=i*pi/2+.284
        tip=Matrix.Rotation(.537,3,'X') @ Vector((1.742*cos(a),1.742*sin(a),0))
        m.rod((0,0,z),Vector((0,0,z))+tip,.012,'bronze',6)
    # Stagger the drive arms beneath the orbital plane so the planets
    # can pass one another without a radial bar cutting through a neighbour.
    tilt=Matrix.Rotation(.537,3,'X')
    spindle=tilt @ Vector((0,0,-.346))
    m.rod((0,0,z),Vector((0,0,z))+spindle,.046,'bronze',10)
    m.part('Golden orbit tracks and glowing sun')

    for i,(name,r,radius,angle,tone) in enumerate(worlds):
        p=Model(name,m.origin.x,m.origin.y)
        p.origin.z=z
        pos=tilt @ Vector((r*cos(angle),r*sin(angle),0))
        x,y,h=pos
        offset=tilt @ Vector((0,0,-.143-.027*i))
        p.rod(offset,pos+offset,.009,'zinc',5)
        p.rod(pos+offset,pos,.011,'bronze',5)
        p.sphere(x,y,h,radius,tone,14 if i in (2,4,5) else 10)
        if name=='Earth':
            for a in (0,.67,2.12,3.8):
                p.sphere(x+.056*cos(a),y+.056*sin(a),h+.038*sin(a*4),.031,'fern',6)
        if name=='Jupiter':
            for j in (-1,0,1):
                p.drum(x,y,h-.012+.057*j,h+.012+.057*j,.125 if j==0 else .114,'paper' if j else 'copper',16)
            p.sphere(x-.039,y-.105,h-.033,.021,'berry',8)
        if name=='Saturn':
            orbit_ring(p,(x,y,h),.143,.017,-.34,'paper',24)
            orbit_ring(p,(x,y,h),.174,.006,-.34,'gold',24)
        p.part(name+' arm')


workshop()
library()
arbour()
planetarium()

# The studio floor, softbox and camera are only part of the editable document.
def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.004))
bpy.context.object.name = 'Studio floor'
bpy.context.object.data.materials.append(finish('Studio linen','A9B9B6'))
bpy.ops.object.camera_add(location=(2.4,-24,13.27))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 16.14
aim(scene.camera,(-.18,.838,1.47))
bpy.ops.object.light_add(type='SUN',location=(-3,-8,13))
bpy.context.object.data.energy = 2.1
bpy.context.object.data.angle = .18
aim(bpy.context.object,(0,0,0))
bpy.ops.object.light_add(type='AREA',location=(2,-5,8))
bpy.context.object.data.energy = 760
bpy.context.object.data.size = 7
aim(bpy.context.object,(0,0,1))
bpy.ops.object.select_all(action='DESELECT')
if blend:
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.region_3d.view_perspective = 'CAMERA'
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

if preview:
    scene.render.resolution_percentage = 80
    scene.cycles.samples = 5
    scene.render.filepath = str(preview)
    bpy.ops.render.render(write_still=True)

# Each local mesh exports with one vertex colour material. Only the cafe
# needs a second draw call for the emissive filament bulbs.
flat = finish('Trail palette','FFFFFF')
nodes = flat.node_tree.nodes
tint = nodes.new('ShaderNodeVertexColor')
tint.layer_name = 'Tint'
flat.node_tree.links.new(tint.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
graph = bpy.context.evaluated_depsgraph_get()
for item in assets:
    verts, faces, swatches = [], [], []
    for obj in item.group.objects:
        ref = obj.evaluated_get(graph)
        source = ref.to_mesh()
        offset = len(verts)
        verts.extend((ref.matrix_world @ p.co)-item.origin for p in source.vertices)
        for poly in source.polygons:
            faces.append([i+offset for i in poly.vertices])
            swatches.append(palette[source.materials[poly.material_index].name])
        ref.to_mesh_clear()
    mesh = bpy.data.meshes.new(item.name)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(flat)
    if bulb in swatches:
        mesh.materials.append(bulb)
    layer = mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='CORNER')
    for face, mat in zip(mesh.polygons,swatches):
        face.material_index = int(mat==bulb)
        for k in face.loop_indices:
            layer.data[k].color = (1,1,1,1) if mat==bulb else mat.diffuse_color
    mesh.update()
    obj = bpy.data.objects.new(item.name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',check_existing=False,
    use_selection=True,export_normals=True,export_materials='EXPORT',export_vertex_color='ACTIVE',
    export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False,
    export_copyright='Original virtual stamp trail for UTSC Digital Twin')
print('Saved', output, output.stat().st_size,'bytes')
