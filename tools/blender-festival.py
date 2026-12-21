"""Open-air student festival for UTSC Digital Twin. All dimensions are metres.

blender --background --factory-startup --python tools/blender-festival.py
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
    raise RuntimeError("Use a new background Blender process to generate the festival.")

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend') + 1]).resolve() if '--blend' in args else None
preview = Path(args[args.index('--render') + 1]).resolve() if '--render' in args else None
output = Path(__file__).resolve().parents[1] / 'src' / 'guides' / 'campus-festival.glb'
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
        'bark':'64351F', 'soil':'46271B', 'violet':'582688', 'berry-red':'DD244C','aqua':'53E6D8','lemonade':'FFD344', 'leaf':'517A31', 'fern':'9DC63F'}.items():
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

    def text(self, value, x, y, z, w, h, color='paper', depth=0, reverse=False):
        font = bpy.data.curves.new(value, 'FONT')
        font.body = value
        font.align_x = font.align_y = 'CENTER'
        font.resolution_u = 3
        font.offset = .011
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
        if reverse:
            obj.rotation_euler.z = pi
        obj.location = self.origin + Vector((x-sx*(hi[0]+lo[0])/2*(-1 if reverse else 1), y, z-sy*(hi[1]+lo[1])/2))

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


def flowers(m, x, y, z):
    m.drum(x,y,z,z+.146,.076,'copper',10,.101)
    m.drum(x,y,z+.122,z+.151,.11,'ash',10)
    m.drum(x,y,z+.15,z+.157,.096,'soil',10)
    for i in range(7):
        u = i*tau/7
        tip = (x+.105*cos(u),y+.105*sin(u),z+.262+.035*(i%3))
        m.rod((x,y,z+.15),tip,.028,'leaf' if i%2 else 'fern',5,.007)
        if i%3:
            m.sphere(*tip,.035,'lemon' if i%2 else 'tomato',6)




LIGHT = 'Amber filaments'
BRIGHTS = ['aqua','tomato','lemonade','lilac','foam']


def bulb_string(m, x, y, z, w, dip, count):
    last = None
    for i in range(count+1):
        t = i/count
        tip = (x+(t-.5)*w,y,z-4*dip*t*(1-t))
        if last:
            m.rod(last,tip,.013,'coal',5)
        m.drum(tip[0],y,tip[2]-.09,tip[2],.019,'iron',6)
        m.sphere(tip[0],y,tip[2]-.12,.048,LIGHT)
        last = tip


def speaker(m, x, y):
    m.box(x,y,1.43,.774,.699,1.58,'coal',.054)
    m.box(x,y-.346,1.43,.715,.017,1.493,'iron')
    for dz,r in ((1.102,.299),(1.744,.247)):
        m.rod((x,y-.352,dz),(x,y-.383,dz),r,'coal',20)
        m.hoop((x,y-.384,dz),r-.014,.015,'zinc',n=20)
        m.rod((x,y-.387,dz),(x,y-.415,dz),r*.364,'iron',12,.074)
    m.box(x,y-.367,2.069,.395,.041,.074,'coal')
    for z in (.692,2.166):
        m.box(x,y,z,.785,.709,.043,'iron',.036)


def mic(m, x, y):
    for a in (0,2.094,4.189):
        m.rod((x,y,.727),(x+.247*cos(a),y+.247*sin(a),.65),.015,'coal')
    m.drum(x,y,.703,1.987,.015,'zinc')
    m.drum(x,y,.703,1.548,.021,'coal')
    m.rod((x+.095,y-.059,1.897),(x-.257,y+.038,2.172),.015,'iron')
    m.rod((x-.227,y+.03,2.155),(x-.319,y+.121,2.188),.028,'coal')
    m.sphere(x-.334,y+.134,2.198,.043,'zinc')


def band(m):
    # The two players bring their own drum kit and keyboard.
    x = 2.527
    m.box(x+.261,.414,.935,.832,.433,.589,'coal',.048)
    m.box(x+.261,.192,.911,.74,.02,.433,'iron')
    for i in range(5):
        m.rod((x+i*.12,.17,1.179),(x+i*.12,.221,1.179),.021,'gold')
    m.box(x,-.366,.665,.39,.301,.049,'coal')
    m.rod((x,-.278,.666),(x,-.278,1.538),.021,'iron')
    outline=[(-.144,0),(-.214,.068),(-.226,.191),(-.146,.299),(-.181,.387),(-.168,.513),
             (-.093,.442),(.061,.435),(.147,.496),(.156,.417),(.11,.313),(.214,.221),(.212,.069),(.137,0)]
    m.panel([(x+u,.694+v) for u,v in outline],-.416,.088,'tomato')
    m.panel([(x-.074,.914),(x-.111,1.119),(x+.108,1.117),(x+.034,.893)],-.466,.008,'paper')
    m.box(x,-.472,1.438,.084,.024,.761,'bark')
    m.box(x,-.472,1.858,.097,.033,.171,'oak')
    for k in range(9):
        m.box(x,-.488,1.147+k*.065,.082,.008,.007,'ash')
    for k in range(3):
        m.box(x,-.471,1.803+k*.058,.14,.017,.022,'zinc')
    for z in (.872,.972,1.071):
        m.box(x,-.49,z,.13,.016,.039,'coal')
    for dx in (-.027,0,.027):
        m.rod((x+dx,-.502,.872),(x+dx,-.502,1.914),.0026,'zinc',4)
    m.part('Guitar and practice amp')
    mic(m,.334,-1.317)
    m.part('Centre vocal microphone and tripod')
    for x in (-3.698,3.698):
        speaker(m,x,-1.12)
    m.part('Twin live sound cabinets')


def stage():
    m=Model('ArtsStage',-4.943,5.65)
    for x in (-4.19,-2.095,0,2.095,4.19):
        for y in (-1.517,1.517):
            m.box(x,y,.041,.328,.323,.099,'coal',.032)
            m.box(x,y,.294,.148,.149,.486,'iron')
            m.box(x,y,.253,.172,.175,.052,'zinc')
    for x in (-3.142,-1.047,1.047,3.142):
        for side in (-1,1):
            m.rod((x-.957,-1.511,.286+.178*side),(x+.957,-1.511,.286-.178*side),.029,'zinc',6)
    m.box(0,0,.509,8.785,3.416,.168,'bark',.06)
    for i in range(22):
        m.box(-4.2+i*.4,0,.613,.396,3.44,.054,['ash','oak','ash','oak','copper'][i%5],.009)
    m.box(0,-1.711,.517,8.716,.033,.151,'ink')
    m.box(0,-1.733,.524,8.702,.018,.021,'aqua')
    for side in (-1,1):
        for i in range(4):
            m.box(side*4.265,-.79+i*.54,.642,.105,.298,.005,'lemonade')
    m.part('Raised timber stage, legs and safety trim')

    # Illustrated backdrop and projecting marquee letters.
    m.box(0,1.411,2.323,7.868,.132,3.34,'ink')
    for i in range(14):
        h=[1.49,2.04,1.28,1.72,1.153,1.207,.884,1.146,1.597,1.239,1.62,1.15,1.812,2.005][i]
        x=-3.512+i*.54
        m.box(x,1.329,.662+h*.5,.525,.041,h,['indigo','violet','lake'][i%3])
    for side in (-1,1):
        x=side*3.052
        m.rod((x,1.201,2.74),(x,1.264,2.74),.632,'malachite' if side<0 else 'berry-red',32)
        m.hoop((x,1.19,2.74),.579,.016,'aqua' if side<0 else 'apricot',n=28)
        for d in (-1,1):
            m.rod((x+d*.178-.05,1.159,2.579+d*.048),(x+d*.178-.05,1.18,2.579+d*.048),.121,'paper',14)
            m.box(x+d*.178+.04,1.154,2.788+d*.048,.054,.024,.411,'paper')
        m.rod((x-.14,1.151,2.944),(x+.22,1.151,3.04),.048,'paper',5)
        for i in range(8):
            h=.221+.057*(i*7%9)
            m.box(side*(.35+.414*i),1.272,.714+.5*h,.306,.031,h,BRIGHTS[i%5])
    for i in range(13):
        m.box(-2.09+.348*i,1.273,2.544,.212,.056,.031,BRIGHTS[(i*3)%5])
    m.text('UTSC LIVE',0,1.148,3.088,4.34,.729,'bronze',.075)
    m.text('UTSC LIVE',-.021,1.05,3.127,4.34,.729,'lemonade',.052)
    m.text('CAMPUS  ARTS  FEST',0,1.187,2.256,3.955,.245,'paper',.019)
    m.part('Screenprinted mural and sound waves')

    for sign in (-1,1):
        for dx in (-.164,.164):
            for y in (.865,1.184):
                m.drum(sign*4.124+dx,y,.642,4.427,.043,'zinc')
        for i in range(11):
            d=(-1)**i*.164
            m.rod((sign*4.124+d,.865,.642+i*.312),(sign*4.124-d,.865,.954+i*.312),.025,'zinc',6)
            m.rod((sign*4.288,1.024+d,.642+i*.312),(sign*4.288,1.024-d,.954+i*.312),.022,'iron',6)
    for z in (4.101,4.426):
        for y in (.865,1.184):
            m.rod((-4.288,y,z),(4.288,y,z),.043,'zinc')
    for i in range(26):
        m.rod((-4.29+.33*i,.86,4.101+.324*(i%2)),(-3.96+.33*i,.86,4.425-.324*(i%2)),.023,'zinc',6)
    for i in range(8):
        x=-3.584+1.024*i
        m.rod((x,.855,4.256),(x,.502,4.256),.042,'iron')
        m.rod((x,.578,4.194),(x,.288,4.011),.154,'coal',12,.208)
        m.rod((x,.28,4.006),(x,.258,3.992),.165,BRIGHTS[i%5],12)
        m.rod((x,.257,3.99),(x,.242,3.982),.105,LIGHT,12)
    bulb_string(m,0,.626,3.996,8.184,.193,26)
    m.part('Box truss, coloured spotlights and festoon bulbs')
    band(m)



def gate():
    m=Model('RaceArch',-5.713,-3.617)
    for side in (-1,1):
        x=2.205*side
        m.box(x,0,-.154,.926,.962,.532,'iron',.083)
        m.box(x,0,.126,.834,.884,.129,'ink',.074)
        m.box(x,0,1.823,.591,.604,3.341,'lake',.096)
        m.box(x+.203*side,0,1.793,.118,.609,3.322,'sea',.02)
        m.box(x,0,.467,.607,.62,.518,'ink',.081)
        for i in range(3):
            m.box(x,0,.899+.142*i,.607,.623,.065,'lemonade',.084)
        for dy in (-1,1):
            for i in range(3):
                z=1.426+.36*i
                m.panel([(x-.173,z),(x,z+.185),(x+.173,z),(x+.173,z+.149),(x,z+.336),(x-.173,z+.149)],
                        dy*.317,.016,'foam' if i!=1 else 'aqua')
        m.rod((x,0,2.928),(side*1.741,0,3.413),.198,'sea')
    m.box(0,0,3.519,5.32,.69,1.051,'ink',.084)
    m.box(0,0,4.096,5.38,.733,.114,'sea',.062)
    m.box(0,0,2.979,5.3,.704,.061,'lemonade',.059)
    for back,side in [(False,-1),(True,1)]:
        m.text('UTSC  ALUMNI  RUN',0,.369*side,3.737,3.675,.293,'foam',.012,back)
        m.text('FINISH' if back else 'START',0,.369*side,3.274,1.942,.32,'lemonade',.012,back)
        for q in (-1,1):
            for i in range(5):
                for j in range(3):
                    if (i+j)%2==0:
                        m.box((2.015+.181*j)*q,.353*side,3.164+.181*i,.181,.02,.181,'foam')
            m.box(1.418*q,.357*side,3.259,.645,.022,.045,'sea')
    m.part('Alumni start and finish gantry')

    m=Model('RacePennant',-9.37,-3.532)
    m.drum(0,0,-.421,.087,.236,'iron',10,.142)
    m.drum(0,0,.081,2.913,.023,'zinc')
    m.sphere(0,0,2.95,.062,'gold')
    for i in range(4):
        z=2.864-i*.456
        m.panel([(.019,z),(.634,z-.146),(.626,z-.602),(.019,z-.456)],0,.016,
                ['indigo','tomato','indigo','tomato'][i])
        m.panel([(.18,z-.127),(.524,z-.317),(.18,z-.471),(.18,z-.355),(.342,z-.3),(.18,z-.244)],0,.024,'foam')
    m.part('Two-tone cheering flag')
    m=Model('RaceCone',-9.05,-4.105)
    m.box(0,0,.023,.316,.316,.045,'coal',.039)
    m.drum(0,0,.044,.454,.137,'tomato',12,.034)
    for h in (.168,.312):
        r=.141-(h-.044)*.25
        m.drum(0,0,h,h+.066,r,'foam',12,r-.0165)
    m.drum(0,0,.453,.456,.022,'berry')
    m.part('Reflective course marker')


def cup(m,x,y,z,index):
    # z is the centre of the vessel, including the lid. A hand can grip it
    # at the local origin in any rotation, with the logo facing forward.
    tint=['malachite','lake','berry'][index]
    m.drum(x,y,z-.0625,z+.043,.029,['paper','bronze','tomato'][index],16,.04)
    m.drum(x,y,z-.038,z+.018,.0326,tint,16,.0386)
    m.rod((x,y-.037,z-.011),(x,y-.0397,z-.011),.014,'paper',12)
    m.rod((x,y-.0397,z-.011),(x,y-.0405,z-.011),.009,tint,10)
    lid=['foam','mint','bark'][index]
    m.drum(x,y,z+.042,z+.049,.0425,lid,16)
    if index==1:
        m.drum(x,y,z+.049,z+.054,.039,'oak',16)
        for u,v in [(-.016,-.013),(.012,.017),(.012,-.017),(-.013,.016)]:
            m.box(x+u,y+v,z+.058,.016,.013,.009,'aqua',.003,yaw=v*43)
    else:
        m.drum(x,y,z+.049,z+.061,.039,lid,16,.036)
        m.drum(x,y,z+.061,z+.0625,.029,lid,16)
        m.box(x,y-.032,z+.0616,.011,.003,.001,'coal')


def cafe():
    m=Model('BrewBar',-.31,-3.617)
    # Open workspace for the server. The 1.035 m countertop sits 0.73 m
    # in front of the barista and the middle metre is clear for hand-offs.
    m.box(0,-.458,.497,3.641,.398,.99,'pine',.051)
    for side in (-1,1):
        m.box(side*1.722,.043,.496,.178,1.293,.992,'pine',.022)
        m.box(side*1.722,.096,.988,.208,1.244,.084,'ash',.021)
    m.box(0,-.43,.994,3.696,.48,.082,'ash',.028)
    for i in range(24):
        m.box(-1.711+.149*i,-.668,.504,.127,.039,.801,['copper','oak','ash'][i%3],.01)
    m.box(0,-.701,.505,2.015,.05,.544,'pine',.016)
    m.text('UTSC',0,-.745,.498,1.143,.31,'paper',.008)
    for x in (-.797,.797):
        m.rod((x,-.747,.5),(x,-.729,.5),.094,'gold',10)
    m.part('U-shaped cedar counter with service gap')

    for x in (-1.732,1.732):
        for y in (-.524,.613):
            m.drum(x,y,.024,2.438,.045,'bronze')
            m.drum(x,y,1.028,1.154,.062,'gold')
            m.rod((x,y,1.884),(x*.81,y,2.321),.023,'pine')
    for i in range(15):
        x=-1.995+.266*i
        m.extrude([[(u,-.916,2.49),(u,.785,2.869),(u,.785,2.798),(u,-.916,2.405)]
                   for u in (x,x+.266)],'malachite' if i%2 else 'paper')
        m.panel([(x,2.446),(x+.266,2.446),(x+.266,2.393),(x+.224,2.36),(x+.043,2.36),(x,2.393)],
                -.907,.052,'malachite' if i%2 else 'paper')
    m.box(0,-.864,2.274,3.619,.095,.285,'pine',.026)
    m.box(0,-.923,2.145,3.605,.024,.026,'gold')
    m.text('RAVINE  COFFEE',0,-.936,2.258,2.898,.159,'paper',.009)
    bulb_string(m,0,.607,2.344,3.461,.205,10)
    m.part('Striped canvas sunshade and string lights')
    m.box(-1.019,-.348,1.22,.606,.252,.351,'iron',.027)
    m.box(-1.019,-.389,1.347,.637,.339,.142,'tomato',.034)
    m.box(-1.019,-.42,1.063,.638,.418,.045,'zinc',.022)
    for dx in (-.146,.146):
        x=-1.019+dx
        m.rod((x,-.579,1.346),(x,-.557,1.346),.045,'paper',10)
        m.drum(x,-.529,1.217,1.281,.047,'zinc')
        m.rod((x,-.532,1.237),(x+.061,-.675,1.237),.014,'coal')
        cup(m,x,-.53,1.148,0)
    m.box(.791,-.357,1.311,.456,.066,.551,'ash',.011)
    m.box(.791,-.394,1.311,.414,.01,.505,'chalk')
    m.text('LATTE',.791,-.409,1.464,.317,.066)
    m.text('ICED',.791,-.409,1.318,.266,.062,'aqua')
    m.text('COCOA',.791,-.409,1.172,.326,.06,'lemonade')
    for i in range(3):
        cup(m,1.114+i*.121,-.465,1.098,i)
    for side in (-1,1):
        flowers(m,side*1.551,-.398,1.034)
    m.part('Espresso machine, menu and display cups')

    for i,name in enumerate(['Latte','IcedCoffee','Cocoa']):
        drink=Model(name,-.452+i*.138,-4.104)
        drink.origin.z=1.0975
        cup(drink,0,0,0,i)
        drink.part(name+' takeaway cup')


def social():
    m=Model('FestBench',6.434,-3.588)
    for side in (-1,1):
        x=.733*side
        for y in (-.212,.211):
            m.box(x,y,.219,.064,.069,.441,'iron',.013)
            m.box(x,y,.025,.135,.13,.054,'zinc',.017)
        m.box(x,0,.4,.083,.561,.068,'pine',.012)
        m.rod((x,.214,.372),(x,.329,.96),.035,'iron')
        m.box(.981*side,-.04,.569,.043,.053,.253,'pine')
        m.box(.981*side,.011,.705,.084,.437,.047,'pine',.018)
    for k in range(5):
        m.box(0,-.238+k*.116,.447,2.022,.105,.046,'oak' if k%2 else 'ash',.012)
    for k in range(3):
        y=.258+.026*k
        m.box(0,y,.62+.131*k,2.022,.057,.111,'oak',.01)
        for side in (-1,1):
            m.rod((side*.733,y-.033,.62+.131*k),(side*.733,y-.028,.62+.131*k),.012,'bronze')
    m.part('Twin-seat cedar bench and cast frame')
    m=Model('LowTable',4.244,-3.804)
    m.drum(0,0,0,.048,.364,'iron',20,.344)
    m.drum(0,0,.048,.623,.071,'pine')
    m.drum(0,0,.608,.666,.632,'pine',24)
    m.drum(0,0,.664,.69,.618,'ash',24)
    flowers(m,0,0,.691)
    m.box(.299,-.015,.705,.185,.253,.03,'berry',.009,.31)
    m.box(.299,-.015,.708,.189,.249,.017,'paper',.008,.31)
    cup(m,-.243,.174,.7525,0)
    m.part('Round reading table with flowers and journal')
    m=Model('FestPlanter',8.393,-3.587)
    m.drum(0,0,-.042,.494,.311,'copper',14,.413)
    m.drum(0,0,.452,.545,.442,'ash',14)
    m.drum(0,0,.546,.555,.397,'soil',14)
    for i in range(19):
        angle=i*2.4
        r=.099+.103*(i%4)
        x,y=r*cos(angle),r*sin(angle)
        z=.734+.094*((i*3)%5)
        m.rod((x*.67,y*.67,.539),(x,y,z),.071,'leaf' if i%2 else 'fern',5,.012)
        if i%2==0:
            m.sphere(x,y,z,.07,'tomato' if i%3 else 'lemonade',8)
    m.part('Terracotta bowl of festival marigolds')


stage()
gate()
cafe()
social()



def maple(m,x,y,z,r):
    # An original folded maple in gold and vermilion enamel.
    right=[(0,1),(.174,.68),(.353,.748),(.31,.324),(.56,.525),(.619,.348),(.931,.399),
           (.804,.132),(.981,.032),(.473,-.337),(.56,-.528),(.055,-.424),(.071,-.782)]
    m.panel([(x+u*r,z+v*r) for u,v in right]+[(x-u*r,z+v*r) for u,v in right[:0:-1]],y,.082,'tomato')
    m.panel([(x,z+r*.971)]+[(x+u*r*.971,z+v*r*.971) for u,v in right[1:]]+[(x,z-r*.758)],y-.05,.021,'berry-red')
    for a,b in [(.666,.204),(-.666,.204),(0,.746)]:
        m.rod((x,y-.075,z-.34*r),(x+a*r,y-.075,z+b*r),.018,'gold',6)


def portrait():
    m=Model('PhotoTerrace',4.716,5.65)
    for i in range(3):
        front=-1.725+i*1.15
        lift=i*.26
        m.box(0,(front+2.15)/2,lift-.173,8.46,2.15-front,.210,'tarmac',.022)
        m.box(0,(front+2.15)/2,lift-.034,8.46,2.15-front,.068,'tile',.022)
        m.box(0,front-.007,lift-.111,8.384,.024,.038,'gold')
        if i:
            for k in range(15):
                m.box(-3.85+.55*k,front-.012,lift-.176,.277,.021,.016,LIGHT)
    m.part('Three limestone portrait steps with brass nosings')

    # Recess the back panel to give the last row room for shoulders and hair.
    m.origin.y+=.241
    # Crown rises above the tallest row, leaving the name entirely unobscured.
    m.box(0,1.973,2.513,8.424,.216,4.033,'pine',.066)
    for i in range(39):
        x=-4.066+i*.214
        top=4.966-.303*(x/4.066)**2
        m.box(x,1.839,(top+.515)*.5,.194,.13,top-.515,['oak','copper','ash','oak'][i%4],.012)
    m.box(0,1.726,2.562,7.885,.155,3.987,'ink',.041)
    for i in range(3):
        w=7.54+.113*i
        m.box(0,1.599-i*.018,4.439-.044*i,w,.012,.029,['lake','sea','gold'][i])
    # Three bands of ravine hills, softened at the edges of the photograph.
    for i,color in enumerate(['lake','malachite','pine']):
        pts=[(-3.882,.542),(3.882,.542)]
        for k in range(17):
            x=3.882-.48525*k
            z=2.339-.436*i+.243*cos(x*1.29-i*2.4)+.098*cos(3.3*x+i)
            pts.append((x,z))
        m.panel(pts,1.615-.06*i,.027,color)
    for q in (-1,1):
        for i in range(6):
            x=q*(2.495+i*.243)
            h=.461+.089*((i*5)%6)
            for j in range(3):
                z=.664+.125*j
                w=.252-.036*j
                m.panel([(x-w,z),(x+w,z),(x,z+h)],1.403-.023*j-.007*i,.016,'pine' if j==1 else 'malachite')
        m.hoop((q*2.913,1.556,3.496),.774,.026,'gold',n=40)
        m.hoop((q*2.913,1.571,3.496),.719,.012,'apricot',n=36)
        maple(m,q*2.913,1.477,3.482,.676)
    m.part('Cedar ribs, ravine panorama and twin enamel maples')

    m.text('UTSC',0,1.461,3.702,3.732,1.012,'lake',.143)
    m.text('UTSC',-.039,1.267,3.746,3.732,1.012,'paper',.067)
    m.text('SCARBOROUGH',0,1.509,2.942,3.624,.231,'aqua',.016)
    for q in (-1,1):
        x=q*4.115
        m.box(x,1.344,2.48,.179,.192,4.131,'ink',.018)
        m.box(x,1.218,2.478,.039,.043,4.013,LIGHT)
        m.box(x,1.341,4.566,.212,.217,.114,'gold',.016)
        m.sphere(x,1.341,4.783,.177,LIGHT,12)
    bulb_string(m,0,1.271,4.799,7.976,.147,31)
    m.part('Warm marquee crown and glowing vertical rails')

    m.origin.y-=.241
    for q in (-1,1):
        x=q*3.99
        m.box(x,.318,.682,.458,2.248,.735,'pine',.026)
        for i in range(13):
            m.box(x+.221*q,-.682+i*.168,.679,.039,.15,.72,'oak')
        m.box(x,.318,1.059,.503,2.277,.079,'gold',.028)
        m.box(x,.318,1.101,.437,2.207,.026,'soil')
        m.box(x,-.926,.226,.485,.403,.481,'pine',.021)
        for j in range(26):
            y=-.652+.077*j
            dx=.174*cos(2.4*j)
            h=1.301+.139*((j*7)%3)
            m.rod((x,y,1.11),(x+dx,y,h),.071,'fern' if j%3 else 'leaf',5,.009)
            if j%2:
                m.sphere(x+dx,y,h,.084,['gold','tomato','berry-red','paper','lemonade'][j%5],6)
    m.part('Long beds of marigolds and autumn colour')


def path_light():
    m=Model('ArtsLantern',2.683,-3.47)
    m.drum(0,0,-.492,.139,.187,'ink',10,.142)
    m.drum(0,0,.123,.723,.081,'pine')
    m.drum(0,0,.676,.732,.13,'gold')
    m.drum(0,0,.729,.956,.113,LIGHT,12)
    m.drum(0,0,.961,1.032,.157,'ink',12,.097)
    for i in range(4):
        m.drum(.112*cos(i*pi/2),.112*sin(i*pi/2),.721,.964,.012,'pine',5)
    m.part('Shielded brass path marker')


def garland():
    m=Model('LightGarland',4.584,-1.486)
    for x in (-4.49,4.49):
        m.drum(x,0,-.203,.218,.146,'iron',10,.12)
        m.drum(x,0,.182,3.79,.041,'pine',10,.032)
        m.drum(x,0,3.648,3.779,.063,'gold',10)
        m.sphere(x,0,3.841,.094,LIGHT,8)
    bulb_string(m,0,0,3.694,8.98,.461,18)
    for i in range(18):
        t=(i+.5)/18
        x,z=8.98*(t-.5),3.694-4*.461*t*(1-t)
        dz=.033*(1-2*t)
        m.panel([(x-.156,z+dz),(x+.156,z-dz),(x,z-.331)],0,.013,
                ['malachite','lemonade','tomato','aqua','indigo'][i%5])
    m.part('Pennants over the lawn with catenary lights')


portrait()
path_light()
garland()

# The studio floor, softbox and camera are only part of the editable document.
def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.004))
bpy.context.object.name = 'Studio floor'
bpy.context.object.data.materials.append(palette['tile'])
bpy.ops.object.camera_add(location=(1.97,-25,18.38))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 25.3
aim(scene.camera,(-.32,1.43,2.276))
bpy.ops.object.light_add(type='SUN',location=(-5,-9,10))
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
flat = finish('Festival palette','FFFFFF')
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
    export_copyright='Original alumni festival for UTSC Digital Twin')
print('Saved', output, output.stat().st_size,'bytes')
