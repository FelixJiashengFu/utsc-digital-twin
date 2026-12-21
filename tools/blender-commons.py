"""Original campus-life props for UTSC Digital Twin. All dimensions are metres.

blender --background --factory-startup --python tools/blender-commons.py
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
    raise RuntimeError("Use a new background Blender process to generate the commons.")

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend') + 1]).resolve() if '--blend' in args else None
preview = Path(args[args.index('--render') + 1]).resolve() if '--render' in args else None
output = Path(__file__).resolve().parents[1] / 'src' / 'guides' / 'campus-commons.glb'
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
        'bark':'64351F', 'soil':'46271B', 'leaf':'517A31', 'fern':'9DC63F'}.items():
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

    def text(self, value, x, y, z, w, h, color='paper'):
        font = bpy.data.curves.new(value, 'FONT')
        font.body = value
        font.align_x = font.align_y = 'CENTER'
        font.resolution_u = 3
        font.offset = .009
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


def cup(m, x, y, z, sleeve):
    m.drum(x,y,z,z+.112,.032,'paper',10,.044)
    m.drum(x,y,z+.03,z+.076,.037,sleeve,10,.043)
    m.drum(x,y,z+.112,z+.12,.048,'foam',10)
    m.drum(x,y,z+.12,z+.131,.043,'foam',10,.039)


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


def wagon(m, half, depth, body, outer):
    m.box(0,0,-.095,2*outer,2*depth+.32,.24,'tarmac',.12)
    m.box(0,0,.035,2*outer-.06,2*depth+.26,.042,'tile',.11)
    m.box(0,0,.33,2*half,.84,.11,'iron',.03)
    for x in (-half+.23,half-.23):
        m.rod((x,-.5,.27),(x,.5,.27),.029,'coal')
        for dy in (-1,1):
            y = .46*dy
            m.hoop((x,y,.27),.191,.029,'coal',n=16)
            m.hoop((x,y,.27),.163,.01,'bronze',n=16)
            m.rod((x,y-.05,.27),(x,y+.05,.27),.046,'gold')
            for k in range(5):
                dx,dz = .16*cos(k*pi/5),.16*sin(k*pi/5)
                m.rod((x-dx,y,.27-dz),(x+dx,y,.27+dz),.007,'zinc',4)
    m.box(0,0,.66,2*half,.88,.62,body,.05)
    m.box(0,0,.41,2*half+.02,.9,.034,'bronze',.05)
    m.box(0,0,.924,2*half+.03,.91,.029,'gold',.05)
    m.box(0,0,.99,2*half+.15,2*depth,.074,'oak',.055)
    m.box(0,0,1.028,2*half+.16,2*depth+.01,.012,'ash',.06)
    m.part('Mobile counter, axles and spoked wheels')


def cafe():
    m = Model('CreekCoffee',-1.71,-3.36)
    wagon(m,1.38,.607,'pine',1.65)
    # Brass panel borders, vertically fluted cedar, enamel steam-cup emblem.
    for x in (-1.25,-.59,.59,1.25):
        m.box(x,-.45,.68,.022,.024,.42,'gold')
    for z in (.47,.89):
        m.box(0,-.45,z,2.52,.024,.022,'gold')
    for i in range(7):
        for side in (-1,1):
            m.box(side*(.65+i*.089),-.453,.68,.078,.027,.36,'oak' if i%2 else 'copper',.007)
    m.rod((0,-.455,.684),(0,-.476,.684),.209,'gold',24)
    m.rod((0,-.478,.684),(0,-.488,.684),.188,'pine',24)
    m.panel([(-.117,.71),(.074,.71),(.063,.63),(.028,.59),(-.077,.59),(-.105,.63)],-.493,.008,'paper')
    m.hoop((.078,-.492,.671),.04,.012,'paper',n=10)
    m.box(-.009,-.496,.572,.203,.009,.016,'gold')
    for x in (-.058,.005,.068):
        m.rod((x,-.499,.744),(x-.018,-.499,.8),.009,'paper',5)
    m.part('Cedar panels and enamel steam emblem')

    for x in (-1.304,1.304):
        for y in (-.424,.424):
            m.drum(x,y,1.03,2.36,.034,'pine')
            m.drum(x,y,1.032,1.12,.046,'gold')
            m.rod((x,y,1.86),(.75*x,y,2.22),.019,'bronze')
    m.box(0,.433,1.55,2.64,.054,1.067,'pine')
    m.box(0,.393,1.763,2.52,.055,.55,'malachite')
    m.rod((.12,.33,1.824),(.12,.36,1.824),.16,'lemon',24)
    for x, z, color, y in [(-.41,1.97,'sea',.302),(.34,1.86,'mint',.291),(.79,1.92,'sea',.28),(-.72,1.82,'pine',.27)]:
        m.panel([(max(-1.25,x-.61),1.48),(x,z),(min(x+.68,1.25),1.48)],y,.006,color)
    m.box(0,.42,2.14,2.65,.056,.138,'pine')
    m.box(0,.042,2.257,2.88,1.21,.075,'bronze',.05)
    m.box(0,-.706,2.113,2.595,.077,.279,'pine',.025)
    m.box(0,-.751,1.977,2.589,.016,.016,'gold')
    m.text('RAVINE COFFEE',.0,-.756,2.08,2.25,.136)
    # Curved striped awning, with a hem on each segment.
    stripe = 3.26/13
    for i in range(13):
        x = -1.63+i*stripe
        color = 'tomato' if i%2==0 else 'paper'
        profile = [(-.764,2.267),(-.521,2.482),(-.214,2.602),(.114,2.621),(.436,2.549),(.714,2.299)]
        m.extrude([[(u,v,w) for v,w in profile]+[(u,v,w-.032) for v,w in reversed(profile)]
                   for u in (x,x+stripe)],color)
        m.panel([(x,2.263),(x+stripe,2.263),(x+stripe,2.227)]+
                [(x+.5*stripe*(1+cos(j*pi/6)),2.228-.049*sin(j*pi/6)) for j in range(1,7)],
                -.751,.03,color)
    m.box(0,.71,2.24,3.25,.039,.097,'berry')
    for i in range(-3,4):
        x = .375*i
        m.drum(x,-.426,1.921,2.035,.011,'bronze',6)
        m.drum(x,-.426,1.892,1.944,.054,'gold',8,.026)
        m.sphere(x,-.426,1.882,.036,'Amber filaments')
    m.part('Canvas awning, service lights and ravine mural')

    # Coffee grinder and espresso machine with dials, steam wand and portafilters.
    m.box(-.758,-.093,1.212,.628,.398,.359,'iron',.042)
    m.box(-.758,-.142,1.357,.669,.44,.137,'tomato',.04)
    m.box(-.758,-.235,1.065,.657,.467,.041,'zinc',.022)
    for x in (-.921,-.595):
        m.drum(x,-.32,1.247,1.304,.055,'zinc')
        m.rod((x,-.328,1.255),(x+.066,-.482,1.255),.015,'coal')
        m.rod((x,-.368,1.359),(x,-.39,1.359),.042,'foam',10)
        m.box(x,-.392,1.376,.007,.006,.024,'coal')
        m.drum(x,-.36,1.087,1.159,.032,'paper',10,.044)
    m.rod((-1.046,-.318,1.315),(-1.135,-.375,1.14),.009,'zinc')
    m.box(-.222,-.121,1.137,.176,.26,.192,'iron',.022)
    m.drum(-.222,-.121,1.199,1.36,.084,'zinc')
    m.drum(-.222,-.121,1.36,1.535,.055,'bark',10,.103)
    m.drum(-.222,-.121,1.535,1.55,.106,'coal',10)
    for i in range(3):
        cup(m,.02+i*.144,-.398,1.034,['sea','copper','berry'][i])
    for i in range(3):
        for j in range(6):
            m.drum(-1.07+.106*i,.232,1.037+j*.037,1.071+j*.037,.042,'paper',8,.046)
    flowers(m,-1.285,-.274,1.034)
    flowers(m,1.20,-.365,1.034)
    m.part('Grinder, espresso machine, ceramic cups and posies')

    m.box(.818,.022,1.372,.666,.054,.675,'ash',.015)
    m.box(.818,-.011,1.372,.612,.02,.619,'chalk')
    m.text('UTSC',.818,-.027,1.599,.405,.089,'lemon')
    m.text('LATTE',.748,-.027,1.427,.29,.053)
    m.text('MOCHA',.758,-.027,1.31,.318,.053)
    m.text('CHAI',.716,-.027,1.194,.219,.053)
    for i in range(3):
        m.box(1.009,-.028,1.427-.117*i,.071,.01,.012,'mint')
    m.box(.818,-.023,1.504,.52,.007,.012,'mint')
    m.rod((.818,.028,1.636),(.818,.274,1.038),.026,'bark',5)
    m.part('A-frame chalk menu')


def book(m, x, y, z, color, yaw=0):
    m.box(x,y,z+.022,.208,.289,.036,'paper',yaw=yaw)
    for dz in (.002,.043):
        m.box(x,y,z+dz,.22,.3,.005,color,yaw=yaw)
    m.box(x-.107*cos(yaw),y-.107*sin(yaw),z+.022,.009,.298,.044,color,yaw=yaw)
    m.box(x,y,z+.046,.138,.042,.003,'gold',yaw=yaw)


def books():
    m = Model('ReadingCart',-3.63,3.51)
    wagon(m,1.035,.5,'ink',1.218)
    m.text('TAKE   A   BOOK',0,-.45,.69,1.47,.131,'mint')
    for x in (-.968,.968):
        m.box(x,.118,1.536,.089,.608,1.051,'oak',.008)
        m.box(x,-.187,1.535,.091,.021,1.05,'ash')
    m.box(0,.386,1.55,1.9,.067,1.073,'ink')
    jackets = ('tomato','lake','pine','apricot','lemon','sea','lilac','berry','leaf','zinc')
    for j in range(2):
        z = 1.035+j*.389
        m.box(0,.089,z+.021,1.88,.466,.042,'oak')
        for i in range(34):
            if j == 0 and i>24:
                continue
            x = -.885+i*.053
            y = (.01*(7*i%5))
            h = .221+.018*((13*i+3*j)%6)
            m.box(x,y,z+.043+.5*h,.049,.227,h,jackets[(3*i+4*j)%len(jackets)])
            m.box(x,y-.117,z+h-.022,.038,.009,.017,'paper' if i%3 else 'gold')
    for i in range(4):
        book(m,.687,-.012,1.077+.046*i,jackets[i],.12*(i%3)-.12)
    for i in range(4):
        book(m,-.647,-.315,1.034+.046*i,jackets[3+i],.16*(i%2)-.09)
    flowers(m,.765,-.337,1.034)
    m.part('Bookcases and second-hand hardcovers')

    m.box(0,-.545,1.943,2.12,.114,.254,'ink',.022)
    m.text('UTSC   BOOK   SWAP',0,-.609,1.901,1.805,.112)
    for i in range(2):
        side = 2*i-1
        m.extrude([[(x,0,2.37),(x,.627*side,2.096),(x,.627*side,2.038),(x,0,2.305)]
                   for x in (-1.226,1.226)],'malachite')
    m.box(0,0,2.355,2.49,.109,.061,'gold',.02)
    for x in (-1.225,1.225):
        for side in (-1,1):
            m.rod((x,0,2.333),(x,.626*side,2.06),.041,'mint',6)
    for i in range(11):
        x = -1.09+.218*i
        m.panel([(x-.089,2.062),(x+.089,2.062),(x,1.985)],-.614,.013,
                ['gold','tomato','mint','paper'][i%4])
    m.part('Mint gabled roof and pennant garland')


def terrace():
    m = Model('Patio',2.02,-3.36)
    m.drum(0,0,-.216,.032,1.188,'tarmac',24)
    m.drum(0,0,.031,.073,1.172,'tile',24)
    m.drum(0,0,.073,.143,.313,'iron',12,.246)
    m.drum(0,0,.141,.795,.078,'iron')
    m.drum(0,0,.695,.734,.474,'pine',24)
    for i in range(-5,6):
        x = i*.091
        m.box(x,0,.756,.084,2*math.sqrt(.509**2-x*x),.046,'oak' if i%3 else 'ash',.009)
    book(m,.267,.067,.782,'tomato',-.32)
    cup(m,-.19,-.215,.782,'malachite')
    cup(m,.046,.331,.782,'gold')
    m.part('Slatted cafe table, coffee and reading')

    for i in range(3):
        yaw = i*tau/3+.08
        def at(u, v, z):
            return (cos(yaw)*u-sin(yaw)*v, sin(yaw)*u+cos(yaw)*v, z)
        for x in (-.175,.175):
            for y in (.61,.936):
                m.rod(at(1.1*x,y,.071),at(.92*x,.748+(y-.748)*.75,.521),.023,'pine')
            m.rod(at(x,.916,.478),at(x,1.008,.969),.023,'pine')
        for k in range(4):
            m.box(*at(0,.601+.113*k,.53),.46,.103,.049,'oak',.021,yaw)
        for k in range(2):
            m.box(*at(0,.935+k*.024,.773+k*.121),.489,.044,.103,'malachite',.013,yaw)
        m.part('Bent steel and cedar chair %d' % (i+1))

    m.drum(0,0,.78,2.604,.03,'bronze')
    m.drum(0,0,2.59,2.619,.092,'gold')
    m.sphere(0,0,2.641,.048,'gold')
    m.drum(0,0,1.88,1.965,.055,'pine')
    for i in range(12):
        a,b = tau*i/12,tau*(i+1)/12
        m.rod((0,0,1.946),(.875*cos(a),.875*sin(a),2.241),.014,'bronze',6)
        m.rod((0,0,2.573),(1.265*cos(a),1.265*sin(a),2.094),.013,'bronze',6)
        canopy = 'sea' if i%2 else 'paper'
        m.extrude([[(r*cos(t),r*sin(t),z) for r,z in
                    ((.016,2.606),(1.284,2.123),(1.284,2.002),(1.267,2.002),(1.267,2.09),(.016,2.577))]
                   for t in (a,b)],canopy)
        m.rod((1.282*cos(a),1.282*sin(a),2.006),(1.282*cos(b),1.282*sin(b),2.006),.012,'pine',5)
    m.part('Twelve-panel parasol, ribs and finial')


def bulletin():
    m = Model('ClubBoard',-.262,3.524)
    for x in (-.821,.821):
        m.box(x,0,.917,.103,.103,2.224,'ink',.018)
        m.box(x,0,.008,.256,.36,.27,'tarmac',.038)
        m.box(x,0,.209,.126,.144,.184,'zinc',.012)
    m.box(0,0,1.347,1.898,.145,1.343,'ink',.034)
    m.box(0,0,2.061,1.994,.403,.086,'pine',.04)
    m.box(0,0,2.014,1.976,.372,.035,'gold',.018)
    m.box(0,-.084,1.249,1.76,.053,.997,'oak')
    m.text('UTSC    CLUBS',0,-.081,1.86,1.453,.124)
    m.part('Community notice board and rain cap')

    for i,(ground,art,title) in enumerate([('indigo','lilac','JAZZ'),('lemon','berry','ART'),('mint','pine','HIKE')]):
        x = -.56+.56*i
        m.box(x,-.116,1.342,.489,.012,.693,ground)
        m.text(title,x,-.138,1.558,.373,.096,'paper' if i==0 else 'ink')
        if i==0:
            for j in (-1,1):
                cx = x+.106*j
                cz = 1.163+.035*j
                m.rod((cx,-.14,cz),(cx,-.123,cz),.064,art,12)
                m.box(cx+.053,-.132,cz+.117,.025,.015,.238,art)
            m.rod((x-.055,-.13,1.354),(x+.16,-.13,1.43),.029,art,6)
        elif i==1:
            m.rod((x,-.134,1.283),(x,-.123,1.283),.172,art,24)
            m.panel([(x-.203,1.247),(x+.204,1.412),(x-.092,1.103)],-.145,.009,'tomato')
            m.box(x+.088,-.149,1.222,.119,.01,.154,'paper')
        else:
            m.rod((x+.076,-.136,1.36),(x+.076,-.122,1.36),.078,'tomato',12)
            m.panel([(x-.22,1.057),(x-.073,1.401),(x+.203,1.057)],-.14,.009,art)
            m.panel([(x-.105,1.057),(x+.133,1.315),(x+.222,1.057)],-.15,.009,'malachite')
        for j in (-1,1):
            m.rod((x+.207*j,-.145,1.649),(x+.207*j,-.122,1.649),.016,'gold',8)
    for i in range(7):
        x = -.723+i*.241
        m.box(x,-.117,.872,.206,.01,.139,'paper' if i%2 else 'tile')
        for k in range(3):
            m.box(x-.01*(k==2),-.13,.898-.031*k,.152-.024*(k==2),.012,.01,'zinc')
    m.part('Screenprinted student posters and paper slips')


def sculpture():
    m = Model('ScienceArt',3.13,3.51)
    m.drum(0,0,-.255,.122,.864,'tarmac',24)
    m.drum(0,0,.12,.174,.794,'zinc',24)
    m.box(0,0,.399,1.096,.98,.456,'ink',.083)
    m.box(0,0,.625,1.117,1.01,.047,'gold',.084)
    m.text('CARBON',0,-.501,.413,.795,.144,'mint')
    m.drum(0,0,.641,.861,.262,'bronze',16,.132)
    m.part('Stone plinth and engraved name')
    # Four identical bonds at tetrahedral angles, inside a pair of armillary rings.
    centre = (0,0,1.764)
    for tilt in (.39,-.83):
        m.hoop(centre,1.015,.044,'gold' if tilt>0 else 'bronze',tilt,40)
    m.drum(0,0,.798,1.578,.048,'bronze')
    m.sphere(*centre,.33,'malachite',16)
    for q in ((1,1,1),(-1,1,-1),(1,-1,-1),(-1,-1,1)):
        tip = Vector(centre)+Vector(q).normalized()*.781
        m.rod(centre,tip,.056,'zinc',10)
        m.sphere(*tip,.166,'sea' if q[1]>0 else 'mint',12)
    m.part('Armillary bands and tetrahedral carbon')


cafe()
books()
terrace()
bulletin()
sculpture()

# The studio floor, softbox and camera are only part of the editable document.
def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.004))
bpy.context.object.name = 'Studio floor'
bpy.context.object.data.materials.append(palette['tile'])
bpy.ops.object.camera_add(location=(2.2,-21.2,12.54))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 14.2
aim(scene.camera,(-.18,-.07,1.12))
bpy.ops.object.light_add(type='SUN',location=(-5,-9,10))
bpy.context.object.data.energy = 2.1
bpy.context.object.data.angle = .18
aim(bpy.context.object,(0,0,0))
bpy.ops.object.light_add(type='AREA',location=(2,-4,6))
bpy.context.object.data.energy = 440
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
flat = finish('Commons palette','FFFFFF')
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
    export_copyright='Original campus commons for UTSC Digital Twin')
print('Saved', output, output.stat().st_size,'bytes')
