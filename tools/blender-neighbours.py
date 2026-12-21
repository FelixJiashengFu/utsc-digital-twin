"""Build Kai, Lina and Theo using Blender 5.2 in a separate background process.

blender --background --factory-startup --python tools/blender-neighbours.py
Add -- --blend path/to/new-file.blend for the editable studio scene.
Inputs are local Rocketbox derivatives. See src/guides/LICENSE.txt.
The patterns below use the same millimetre Y-up rest space as blender-people.py.
"""
from importlib.util import module_from_spec, spec_from_file_location
from math import cos, sin, pi, tau, exp
from pathlib import Path
import sys

import numpy as np
from mathutils import Vector

sys.dont_write_bytecode=True
spec = spec_from_file_location('people', Path(__file__).with_name('blender-people.py'))
kit = module_from_spec(spec)
spec.loader.exec_module(kit)
HEAD, CHEST, HIP, TOP, ACCENT = kit.HEAD, kit.CHEST, kit.HIP, kit.TOP, kit.ACCENT
cord, shape, oval, profile = kit.cord, kit.shape, kit.oval, kit.profile
spine, angles, linear = kit.spine, kit.angles, kit.linear
ink, cream, brass, white = '192836','FFEAC9','E4AC51','FFFFFF'


def material(label):
    return person.d['materials'][person.primitive(label)['material']]['pbrMetallicRoughness']


def pigment(label, tint, skip_eyes=False):
    # Dye skin at the vertex level so eyes, tongue and teeth keep their own colour.
    p = person.primitive(label)
    attrs = p['attributes']
    rgba = np.ones((person.d['accessors'][attrs['POSITION']]['count'],4))
    if 'COLOR_0' in attrs:
        rgba = person.read(attrs['COLOR_0'])/255.
    if skip_eyes:
        island = max(kit.components(person.read(p['indices']).reshape(-1,3)),key=len)
        rgba[np.unique(island)] *= linear(tint)
    else:
        rgba *= linear(tint)
    attrs['COLOR_0'] = person.accessor(np.rint(rgba*255),'VEC4',5121,True)


def sculpt(tint,jaw,cheek,nose,lip,brow,chin):
    """Reshape the neutral face. Keep each of the expression deltas intact."""
    face = person.primitive('Body')['attributes']
    pos = person.read(face['POSITION'])
    x,y,z = pos.T*1000.
    if person.name not in ('lina','june'):
        y -= 70
        z -= 71

    def mask(h,w,centre,spread):
        return np.exp(-((y-h)/w)**2-((abs(x)-centre)/spread)**2)*np.clip((z+15)/42,0,1)

    pos[:,0] += x*.001*(jaw*mask(1539,27,43,32)+cheek*mask(1580,30,55,36)
                         +lip*mask(1546,11,21,18))
    pos[:,1] += .001*(brow*mask(1632,8,43,23)+chin*mask(1511,24,10,45))
    pos[:,2] += .001*(nose*mask(1576,15,0,12)-.72*chin*mask(1513,18,11,29))
    face['POSITION'] = person.accessor(pos,bounds=True)
    pigment('Body',tint,True)
    if person.name=='lina':
        pigment('Skin_tee',tint)
        pigment('Neckline',tint)
    elif person.name=='june':
        pigment('Skin_original',tint)
        pigment('Outfit_original',tint)
    else:
        pigment('Skin_original',tint)


def fit_pants(runner=False):
    """Retain the motion-calibrated soles. Separate shoes from the trouser cloth."""
    p = person.primitive('Outfit_original')
    attrs = p['attributes']
    pos = person.read(attrs['POSITION'])*1000
    shoes, pants, soles = [], [], []
    for island in kit.components(person.read(p['indices']).reshape(-1,3)):
        lo = pos[np.unique(island)].min(0)
        hi = pos[np.unique(island)].max(0)
        if hi[1] < 27:
            soles.extend(island)
        elif hi[1] < 110:
            shoes.extend(island)
        elif hi[1] < 975 and lo[1] < 105:
            pants.extend(island)
    tex = person.neutral_fabric(p['material'],.015)
    # A rib-knit inner neck bridges the original collar seam at the nape.
    profile([oval(0,h,-12,w,d,36,lean=l) for h,w,d,l in [
        (1493,73,78,0),(1535,66,71,-23),(1555,64,68,-34),(1560,62,67,-36)]],
        cream if person.name=='sam' else ink,lambda v: {12:.65,CHEST:.35})
    # Taper Kai's track pants at the ankle but leave the shoe vertices untouched.
    if runner:
        idx=np.unique(pants)
        x,h,z=pos[idx].T
        falloff=np.clip((490-h)/315,0,1)
        pos[idx,0] -= .19*falloff*(x-np.sign(x)*117)
        pos[idx,2] -= .15*falloff*(z+15)
    p['indices']=person.accessor(pants,'SCALAR',5123)
    p['attributes']['POSITION']=person.accessor(pos*.001,bounds=True)
    person.node('Outfit_original')['name']='TrousersCut'
    cloth=person.d['materials'][p['material']].copy()
    cloth['pbrMetallicRoughness']={'baseColorTexture':{'index':tex},'metallicFactor':0.,
        'roughnessFactor':.91,'baseColorFactor':linear({'kai':'172538','theo':'29263A','sam':'947557'}[person.name])}
    if person.name=='sam':
        cloth['pbrMetallicRoughness'].pop('baseColorTexture')
    cloth['name']='Track pants' if runner else 'Chinos' if person.name=='sam' else 'Indigo jeans'
    p['material']=person.append('materials',cloth)
    person.geometry('Shoes',attrs,shoes,'DBF0F5' if runner else '50352F',tex)
    person.geometry('Soles',attrs,soles,'FFFBE8' if runner else 'D5A477',tex)
    for s,foot in [(-1,8),(1,4)]:
        for i in range(3):
            z=84+i*19
            x=145+.19*z
            y=85-8*i
            cord([((x-25)*s,y-5,z+4),(x*s,y,z),((x+20)*s,y-6,z-4)],2.8,
                 ink if runner else cream,foot,n=5)
        if runner:
            cord([(181*s,52,24),(191*s,36,64),(203*s,41,96)],
                 [5,8,3],'09858E',foot)
            cord([(174*s,57,21),(186*s,43,61),(196*s,50,87)],3,'FD793D',foot,n=5)


def hem(v):
    # The hip crease carries the front of a short garment with the thigh on
    # a high step or seated pose. Blend left to right across the centre seam.
    if v.y<1010 and v.z>0 and abs(v.x)<225:
        weight = min(.48, max(0.,(1010-v.y)/216)) * min(1.,v.z/104)
        side = max(0.,min(1.,.5+v.x/115))
        return {HIP:1-weight,2:side*weight,6:(1-side)*weight}
    return spine(v)


def stitch(ring,r,color,joint,channel='CampusDetails'):
    cord(ring,r,color,joint,channel,n=6,loop=True,ref=(0,1,0))


def shell(levels,channel=TOP,color=white,fit=hem,power=.89):
    """Smooth folded knit courses, each level is height, half width, front and back."""
    sections=[]
    for y,w,f,b in levels:
        d=(f-b)/2
        ring=oval(0,y,(b+f)/2,w,d,40,exp=power)
        sections.append(ring)
    profile(sections,color,fit,channel)


def sleeves(runner):
    # The sleeve bends around the elbow. A short band across the shoulder
    # blends with the torso so the underarm is closed during a raised wave.
    for s,arm in [(-1,62),(1,43)]:
        path=[(112,1430,-24,61),(151,1423,-24,74),(193,1405,-24,88),
              (232,1392,-20,82),(266,1364,-18,77),(311,1322,-18,69),
              (357,1280,-22,64),(386,1247,-23,60),(397,1237,-17,63),
              (412,1222,-11,59),(430,1214,-6,61),(442,1201,0,57),
              (459,1180,9,60),(483,1150,24,57),(534,1099,51,51),
              (559,1070,65,48),(565,1062,70,50),(571,1056,72,46)]
        points=[(s*x,h,z) for x,h,z,r in path]

        def joints(v,arm=arm):
            share = min(1.,max(0.,(abs(v.x)-110)/120))
            fore = min(1.,max(0.,(abs(v.x)-v.y+905)/165))
            return {CHEST:1-share, arm:share*(1-fore),arm+1:share*fore}

        extra = 0 if runner else 6
        cord(points,[r+extra for x,h,z,r in path],white,joints,TOP,n=18,ref=(0,0,1))
        wrist=Vector((581*s,1045,79))
        axis=Vector((.59*s,-.74,.33)).normalized()
        cord([wrist+axis*t for t in (-31,-24,11,15)],
             [52+extra,54+extra,51,47],ink,arm+1,n=16)
        if person.name=="kai":
            for f in (0.,.17):
                cord([(s*(x+(.68-f)*r),h+.63*r,z+r*(.40+f)) for x,h,z,r in path[2:8]],
                     3.8,cream if not f else '7BF3D3',joints,n=6)
            if s==1:
                cord([wrist+axis*t for t in (-22,-2)],56,'18222B',arm+1,n=14)
                shape((618,1066,102),(15,22,12),'263740',arm+1,n=10,angle=.65)
                shape((626,1071,108),(11,12,9),'79EADA',arm+1,n=8,angle=.65)
        else:
            for delta in (-19,1):
                cord([wrist+axis*t for t in (delta,delta+4)],57 if delta<0 else 54,
                     brass,arm+1,n=16)


def tuft(knots,radii,colour,thickness=.56):
    # Subdivide a tapered lock with Chaikin corner cutting.
    edges=list(zip(knots,radii))
    path=[(Vector(knots[0]),radii[0])]
    for (a,r),(b,s) in zip(edges,edges[1:]):
        path.extend((Vector(a).lerp(Vector(b),t),r+(s-r)*t) for t in (.22,.78))
    path.append((Vector(knots[-1]),radii[-1]))
    cord([p for p,r in path],[(r,r*thickness) for p,r in path],colour,HEAD,n=7,ref=(0,0,1))


def track():
    sculpt('C69E8F',-.092,.047,-3,.052,2,-2)
    fit_pants(True)
    shell([(886,190,148,-134),(892,191,151,-141),(926,191,143,-139),
           (954,189,149,-133),(978,184,142,-142),(1045,166,128,-129),
           (1077,171,123,-135),(1091,165,126,-131),(1180,169,119,-129),
           (1272,181,118,-145),(1360,189,116,-152),(1413,202,106,-147),
           (1457,200,79,-119),(1493,150,57,-102),(1516,82,57,-84)])
    sleeves(True)
    # The high zip collar has a dark binding and a reflective edge.
    shell([(1463,119,90,-108),(1494,103,91,-106),(1542,81,82,-95),
           (1548,76,79,-92)],ACCENT)
    stitch(oval(0,1545,-6,79,88),3,'FFF3CC',CHEST)
    trackzip=[(0,h,z) for h,z in [(887,153),(948,151),(980,145),(1044,131),(1100,129),
             (1190,122),(1270,121),(1360,119),(1416,109),(1453,92),(1500,94),(1548,84)]]
    cord(trackzip,(4,3),ink,hem,ref=(1,0,0))
    shape((0,1524,95),(5,14,4),cream,CHEST,n=8)
    for s in [-1,1]:
        cord([(0,1244,123),(67*s,1283,113),(122*s,1328,94),(162*s,1365,65)],
             (7,4),'FCF3D9',spine,ref=(0,1,0))
        cord([(0,1225,123),(67*s,1266,113),(122*s,1311,94),(162*s,1348,65)],
             3,'A3EBD0',spine)
        cord([(117*s,963,117),(124*s,1002,97),(127*s,1054,78),(129*s,1092,69)],
             4,'543326',spine)
    # Running club badge and a second pace stripe.
    for i,color in enumerate(['FFF8D8','A1FDE3']):
        cord([(47,1373-i*13,115),(72,1396-i*13,106),(89,1384-i*13,101),
              (99,1395-i*13,95)],4,color,CHEST)
    stitch(oval(0,907,5,190,147,40,exp=.88),4,ink,hem)
    # Short, textured crop, with a contrasting stretch headband.
    profile([oval(0,h,23,w,d,40,lean=m) for h,w,d,m in [
        (1720,85,108,30),(1750,83,107,10),(1782,71,91,5),(1803,48,65,0),
        (1812,14,24,0)]],'251D1C')
    for i in range(18):
        x=(i-8.5)*7
        d=abs(x)
        tuft([(x,1750,121-d*.35),(x+3,1774,109-d*.56),(x+7,1808-d*.36,69-d*.23),
              (x+6,1812-d*.37,31)],[2,6,8,1],['302423','241B1C','362823'][i%3])
    # Athlete's printed race panel, with geometric team stripes.
    shape((0,1318,-149),(79,49,7),'E8E9D5',CHEST,n=12)
    for x in (-36,0,36):
        bars = [(x-12,1337),(x+11,1337),(x+11,1320),(x-11,1300),(x+12,1300)]
        if x==0:
            bars=[(x-12,1337),(x-12,1317),(x+12,1317),(x+12,1337),(x+12,1300)]
        cord([(u,v,-157) for u,v in bars],4,ink,CHEST,n=6)
    profile([oval(0,h,23,w,d,48,tilt=-2,lean=30) for h,w,d in [
        (1698,81,106),(1701,86,109),(1727,86,110),(1730,82,107)]],white,HEAD,ACCENT)
    for h in (1704,1724):
        stitch(oval(0,h,23,86,109,48,tilt=-2,lean=30),1.6,cream,HEAD)
    for i in [-1,1]:
        x=12*i
        cord([(x-6,1741,134),(x+2,1749,134),(x+8,1741,133)],1.6,'D4FCD1')


def singer():
    sculpt('FFF8EB',.05,-.087,4,-.058,-1.7,3.6)
    fit_pants()
    sleeves(False)
    # Short mauve concert jacket over a dark round neck shirt.
    shell([(861,191,148,-133),(865,199,152,-142),(909,199,159,-146),
           (928,202,163,-143),(943,195,159,-139),(980,193,154,-143),
           (1051,185,155,-137),(1090,182,144,-133),(1110,178,147,-131),
           (1210,177,140,-140),(1322,189,136,-154),(1396,200,117,-151),
           (1453,198,97,-124),(1494,143,64,-109),(1519,90,63,-85)])
    shell([(1452,110,98,-114),(1491,93,90,-107),(1516,91,89,-100),
           (1530,84,85,-92)],'CampusDetails',ink)
    # Chest insert, binding, suede lapels, sleeve snaps and a beamed eighth-note motif.
    levels=[(895,63,170),(934,62,176),(970,58,167),(1051,57,163),(1100,58,155),
            (1210,60,148),(1319,65,144),(1393,81,126),(1455,90,105),(1505,84,83)]
    rows=[]
    for h,w,z in levels:
        rows.append([(w*u,h,z-10*u*u) for u in np.linspace(-1.,1.,9)] +
                    [(w*u,h,z-25) for u in np.linspace(1.,-1.,9)])
    profile(rows,ink,hem)
    for s in (-1,1):
        edge=[(w*s,y,z-8) for y,w,z in levels]
        cord(edge,(8,6),white,hem,ACCENT,ref=(1,0,0))
        cord([(s*(w+5),y,z-3) for y,w,z in levels],1.5,'E9BA85',hem)
        for h,x,z in [(978,82,150),(1051,79,149),(1180,80,139),(1288,81,135)]:
            shape((s*x,h,z),(4,4,3),brass,spine,n=8,exp=1)
        cord([(87*s,1323,133),(138*s,1410,102),(125*s,1441,100),
              (158*s,1456,71),(93*s,1513,58)],[(6,4),(27,13),(16,10),(10,9),(14,8)],
             '441E44',CHEST,ref=(1,0,0))
        cord([(88*s,1099,134),(126*s,1098,107),(155*s,1095,69)],5,'E0AA6C',spine)
    for s in [-1,1]:
        y=1260+s*7
        shape((s*22-8,y,149),(14,9,3),'F8D070',spine,n=12,exp=1,angle=.4)
        cord([(s*22+2,y+2,149),(s*22+2,y+62,146)],3,cream,spine)
    cord([(-20,1310,146),(24,1324,146)],(6,3),cream,spine,ref=(0,1,0))
    # Swept side part with darker roots and chestnut highlights.
    profile([oval(x,h,21,w,d,42,tilt=-6,lean=l) for x,h,w,d,l in [
        (0,1704,84,105,43),(0,1733,89,110,23),(-3,1775,87,105,8),
        (-6,1806,71,91,5),(-13,1825,37,60,7),(-16,1831,17,23,5)]],'39231F')
    palette=['513226','452920','583425','482C25','523229']
    for i in range(17):
        h=3.6*i
        wave=sin(i*1.37)*4
        path=[(56-i,1746+h,100-h*.6),(18-i,1762+h*1.29,129-h*.64),
              (-17-i*2,1754+h*1.5+wave,131-h*.56),(-47-i*1.47,1730+h*1.73,116-h*.47),
              (-67-i*1.13,1710+h*1.83,90-h*.41),(-82,1696+h*1.91+wave,52-h*.45)]
        tuft(path,[3,9,9,11,7,1],palette[(i*3)%5],1.04)
    for i in range(9):
        h=6*i
        tuft([(44,1745+h,108-h*.59),(68,1750+h,97-h*.49),
              (81,1722+h,73-h*.24),(79,1698+h,56)], [4,11,11,2],palette[i%5])
    for s in [-1,1]:
        # Rimless, tapered brows and short sideburns.
        cord([(s*9,1704,128),(s*23,1708,126),(s*38,1709,121),
              (s*48,1707,113),(s*58,1702,102)], [1,3.7,4,3,1],'482A24')
        tuft([(81*s,1730,57),(81*s,1700,60),(77*s,1666,56)],[9,8,1],'452A20')
    kit.loopline(78,1628,28,8,13,2,brass)
    shape((78,1640,28),(4,4,3),cream,n=8,exp=1)


def remove_long_hair():
    head=person.primitive('Body')
    pos=person.read(head['attributes']['POSITION'])*1000
    faces = []
    for island in kit.components(person.read(head['indices']).reshape(-1,3)):
        inds = np.unique(island)
        # The solid underlayer is part of Body on both original long-haired rigs.
        if len(inds)<500 and pos[inds,2].max()<0 and pos[inds,1].min()<1550:
            continue
        faces.extend(island)
    head['indices']=person.accessor(faces,'SCALAR',5123)
    hair=person.node('Hair')
    person.node('Rig')['children'].remove(person.d['nodes'].index(hair))
    hair.pop('skin')
    hair.pop('mesh')


def barista():
    remove_long_hair()
    sculpt('FFE7D2',.102,-.032,-3,.082,2.4,1.9)
    tee=person.primitive('Top_tee')
    orig=person.read(tee['indices']).reshape(-1,3)
    tri=person.read(tee['attributes']['POSITION'])[orig]
    good=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)>1e-11
    hidden=tri[:,:,1].min(axis=1)<1.038
    tee['indices']=person.accessor(orig[good & ~hidden],'SCALAR',5123)
    material('Top_tee')['baseColorFactor']=linear('FCE6BC')
    material('Trousers')['baseColorFactor']=linear('414147')
    person.node('Top_tee')['name']='Jersey'
    person.node('Trousers')['name']='Denim'
    # A short bib apron sits above the hip crease, clear of a raised thigh.
    shell([(908,196,129,-170),(917,196,131,-172),(966,192,125,-169),
           (1036,165,118,-154),(1084,146,109,-124),(1128,138,102,-116)],power=.83)
    sections=[(1089,128,114,80),(1110,133,107,66),(1155,125,105,58),
              (1211,109,104,61),(1275,104,125,90),(1325,100,116,80),(1331,98,115,79)]
    front=[]
    for h,w,z,side in sections:
        front.append([(w*u,h,z-(z-side)*u*u) for u in np.linspace(-1.,1.,19)]
                     +[(w*u,h,z-(z-side)*u*u-9) for u in np.linspace(1.,-1.,19)])
    profile(front,white,spine,TOP)
    for s in (-1,1):
        cord([(w*s,h,z) for h,w,_,z in sections],3,'4E261A',spine)
        path=[(84*s,1302,100),(89*s,1348,74),(95*s,1400,31),(104*s,1453,-28),
              (101*s,1465,-85),(95*s,1424,-141),(81*s,1355,-160),(30*s,1248,-145),
              (-30*s,1172,-136),(-97*s,1108,-94)]
        cord(path,(13,6),'874024',spine,ref=(1,0,0))
        for h,z in [(1313,93),(1321,91)]:
            shape((85*s,h,z+7),(5,4,3),brass,spine,n=8,exp=1)
    profile([oval(0,h,-7,w,d,44,exp=.83) for h,w,d in [
        (1085,147,119),(1088,151,122),(1115,147,121),(1119,143,116)]],'703929',spine)
    for h in (1095,1111):
        stitch(oval(0,h,-7,150,122,44,exp=.83),1.3,'D99F68',spine)
    # Patch pockets, a pencil, enamel pen and two brass rivets.
    shape((0,1003,119),(101,53,9),'6F3827',spine,exp=.22)
    for x in (-92,0,92):
        cord([(x,957,129),(x,1051,129)],1.2,'DA9B6C',spine,n=5)
        shape((x,1047,129),(3,3,3),brass,spine,n=8,exp=1)
    for x,h,col in [(-77,1284,ink),(-61,1264,'F9B646')]:
        cord([(x,1172,97),(x,h,116)],4,col,spine)
        cord([(x,h-18,116),(x,h-12,116)],4.5,brass,spine)
    shape((-67,1178,102),(26,43,9),'793C29',spine,n=10)
    # A cup emblem with a loop handle and steam.
    shape((26,1254,123),(28,31,6),'522C25',spine,exp=.68,n=12)
    shape((23,1252,130),(14,10,2),cream,spine,exp=.36,n=10)
    kit.loopline(38,1253,130,5,5,1.8,cream,spine,n=12)
    for x in (19,26):
        cord([(x,1266,130),(x+3,1270,130),(x+1,1277,128)],1.3,cream,spine,n=5)
    # High braided bun and a knotted bandana, clear of the face.
    hair='3D211A'
    profile([oval(0,h,-56,w,d,42,lean=l) for h,w,d,l in [
        (1600,87,111,77),(1633,95,119,54),(1665,91,115,31),
        (1703,76,104,8),(1731,48,72,-4),(1741,12,35,-9)]],hair)
    shape((0,1713,-152),(65,60,64),hair,exp=1,n=18)
    for i in range(15):
        a=i*tau/15
        cord([(48*sin(a),1690,-150+51*cos(a)),(66*sin(a+.23),1729,-150+60*cos(a+.23)),
              (42*sin(a+.56),1763,-150+39*cos(a+.56)),(4*sin(a),1768,-151+4*cos(a))],
              [9,11,9,2],['4A291E','5A3526','37201C'][i%3])
    profile([oval(0,h,-59,w,d,48,tilt=7,lean=33) for h,w,d in [
        (1626,97,122),(1632,100,125),(1653,101,126),(1658,95,122)]],white,HEAD,ACCENT)
    stitch(oval(0,1649,-59,102,125,48,7,33),1.6,cream,HEAD)
    shape((72,1676,30),(17,14,8),white,HEAD,ACCENT,exp=.65,n=10)
    for s in [-1,1]:
        tuft([(74,1676,32),(72+s*21,1693,36),(72+s*31,1709,31)],
             [6,11,1],'AD3B27')
        shape((s*77,1551,-37),(6,9,5),brass,exp=1,n=10)
        tuft([(s*86,1641,-19),(s*85,1615,-14),(s*77,1576,-26)],
             [6,9,1],hair)


def add_separates():
    # The two women share the same leg rig. Transfer the jeans and flat
    # shoes with all donor weighting, leaving June's own action tracks intact.
    donor=kit.Actor('donor','mei')
    assert [donor.d['nodes'][i]['name'] for i in donor.d['skins'][0]['joints']] == [
        person.d['nodes'][i]['name'] for i in person.d['skins'][0]['joints']]
    for label,tone in [('Trousers','29435C'),('Shoes','DDC6AD')]:
        p=donor.primitive(label)
        attrs={}
        for channel,idx in p['attributes'].items():
            a=donor.d['accessors'][idx]
            attrs[channel]=person.accessor(donor.read(idx),a['type'],a['componentType'],
                                            a.get('normalized',False),channel=='POSITION')
        mat=donor.d['materials'][p['material']]['pbrMetallicRoughness']
        tex=donor.d['textures'][mat['baseColorTexture']['index']]
        img=donor.d['images'][tex['extensions']['EXT_texture_webp']['source']]
        view=donor.d['bufferViews'][img['bufferView']]
        start=view['byteOffset']
        src=person.append('images',{**img,'bufferView':person.view(donor.bin[start:start+view['byteLength']])})
        texture=person.append('textures',{'sampler':0,'extensions':{'EXT_texture_webp':{'source':src}}})
        person.geometry('CollegeTrousers' if label=='Trousers' else label,attrs,donor.read(p['indices']),tone,texture)


def collegiate():
    remove_long_hair()
    sculpt('E5B8A1',-.11,.07,3,-.05,-2.1,-3)
    add_separates()
    p=person.primitive('Outfit_original')
    # Leave the blouse, neckline and cuffs. Remove the old skirt and boots.
    pos=person.read(p['attributes']['POSITION'])*1000
    islands=kit.components(person.read(p['indices']).reshape(-1,3))
    keep,cloth=[],[]
    for group in islands:
        ids=np.unique(group)
        if len(ids)>700:
            cloth.extend(group)
        elif pos[ids,1].min()>1180:
            keep.extend(group)
    p['indices']=person.accessor(keep,'SCALAR',5123)
    tex=person.neutral_fabric(p['material'],.153)
    cloth=np.array(cloth)
    cloth=cloth[pos[cloth,1].min(axis=1)>1010]
    person.geometry('Blouse',p['attributes'],cloth,'D0E8F2',tex)
    # Short collegiate cable knit and double contrast binding.
    shell([(901,188,123,-171),(911,190,126,-174),(955,187,125,-173),
           (977,182,122,-163),(1066,165,116,-131),(1104,154,115,-134),
           (1170,158,114,-141),(1235,163,123,-152),(1296,174,131,-168),
           (1346,171,94,-165),(1387,164,50,-172),(1422,164,22,-157),(1446,141,-4,-142),(1462,104,-21,-123)],
           TOP,white)
    for y in [923,943]:
        stitch(oval(0,y,-24,189,150,40,exp=.89),4,ink,hem)
    for s in [-1,1]:
        cord([(106*s,1432,-7),(81*s,1394,49),(53*s,1348,102),(27*s,1298,140),(0,1259,143)],
             [(13,6),(14,7),(15,8),(13,7),(11,6)],ink,CHEST,ref=(1,0,0))
        cord([(106*s,1433,-1),(81*s,1394,57),(53*s,1348,111),(27*s,1298,148),(0,1259,149)],
             3,cream,CHEST)
    for x in [-77,-42,0,42,77]:
        path=[]
        for h,w,z in [(961,187,125),(1040,168,118),(1100,154,115),(1173,158,115),(1220,164,123)]:
            path.append((x,h,z-105*(x/w)**2*.54))
        cord(path,3,'E7AA52',hem,n=6)
    shape((83,1322,117),(17,20,5),ink,CHEST,exp=.55,n=12,angle=.16)
    cord([(76,1331,123),(76,1315,123),(83,1311,123),(90,1316,123),(90,1332,123)],
         2.8,cream,CHEST,n=6)
    # Rounded chin-length bob with brushed copper locks, satin hair band and studs.
    brown='713C29'
    profile([oval(0,h,-60,w,d,42,lean=l) for h,w,d,l in [
        (1590,100,114,96),(1624,101,120,62),(1666,95,120,22),
        (1716,76,89,10),(1742,39,54,4),(1746,11,17,0)]],brown)
    for i,t in enumerate(np.linspace(.84,tau-.84,23)):
        points=[]
        for h,w,d,b in [(1712,67,89,0),(1658,91,111,.07),(1595,99,115,.03),
                        (1545,106,107,0),(1510,92,96,-.04),(1501,78,85,-.09)]:
            points.append((w*sin(t+b),h-5*cos(3*t),-59+d*cos(t+b)))
        cord(points,[10,17,19,20,15,3],['79452E','784029','613022','8B5132'][i%4],n=8)
    arc=[(108*sin(t),1618+136*cos(t),-14-48*cos(t)) for t in np.linspace(-1.58,1.58,30)]
    cord(arc,(19,6),white,HEAD,ACCENT,ref=(0,0,1))
    cord([(x*1.024,y+4,z+16) for x,y,z in arc],2,cream)
    for s in [-1,1]:
        shape((81*s,1544,-8),(9,12,8),cream,n=12,exp=1)
    for j in range(8):
        x=-52+j*12
        tuft([(x+20,1719,5),(x+5,1698,34),(x-10,1683,53),(x-16,1661+sin(j*.85)*7,51-abs(x)*.3)],
             [8,13,11,1],['874C33','64311F','8D553C'][j%3])


def camera():
    sculpt('E2B298',.083,-.075,2.5,.095,.3,-3.4)
    fit_pants()
    # A stand collar, open plaid overshirt and field cap.
    shell([(851,191,146,-141),(858,196,150,-145),(923,194,144,-147),
           (990,183,142,-141),(1060,182,144,-138),(1090,186,142,-136),
           (1170,178,139,-145),(1250,179,134,-142),(1340,191,130,-148),
           (1428,205,103,-141),(1473,189,76,-123),(1508,110,65,-94),(1520,85,63,-86)])
    sleeves(True)
    shell([(1483,103,86,-105),(1538,79,88,-92),(1543,75,85,-89)],'CampusDetails','F4D8A0')
    # Work shirt pockets, stitching and tortoiseshell buttons.
    for h,w,z,b in [(980,186,143,-144),(1128,183,142,-141),(1285,186,134,-146),(1429,205,103,-141)]:
        for offset,r in [(-5,2.8),(4,1.6)]:
            stitch(oval(0,h+offset,(z+b)/2,w,(z-b)/2,40,exp=.89),r,'B1D5AD',hem)
    path=[(0,h,z) for h,z in [(863,165),(921,153),(988,148),(1060,147),(1170,142),(1250,137),
                               (1340,133),(1428,106),(1473,80),(1502,87)]]
    cord(path,(12,5),'173C39',hem,ref=(1,0,0))
    for x,h,z in path[1:]:
        shape((x,h,z+6),(4,4,2),cream,spine,n=8,exp=1)
    for s in [-1,1]:
        cord([(102*s,1313,122),(122*s,1381,122),(122*s,1437,99),
              (105*s,1483,78),(84*s,1514,48),(59*s,1523,-54),(0,1510,-94)],
             (10,5),'523026',CHEST,ref=(1,0,0))
        cord([(102*s,1316,122),(91*s,1277,128),(78*s,1214,147),(71*s,1160,155)],
             (9,5),'523026',spine,ref=(1,0,0))
        shape((97*s,1301,124),(12,10,4),brass,CHEST,n=8)
    # Small twin-tone film camera. Body, viewfinder, grip and knurled lens.
    shape((0,1123,165),(86,51,29),'202931',10,n=14)
    shape((0,1165,165),(88,14,29),'C9C8B5',10,n=12)
    shape((44,1186,163),(17,8,19),'242931',10,n=10)
    shape((-38,1163,195),(15,8,4),'192235',10,n=8)
    for z0,z1,r,c in [(187,204,38,'C7C5AC'),(199,219,33,ink),
                      (217,222,31,'B2A895'),(221,228,28,'101720'),
                      (227,229,22,'245667'),(229,230,16,'0C2632')]:
        cord([(0,1118,z0),(0,1118,z1)],r,c,10,n=24)
    shape((-6,1124,231),(5,4,1),'9EDCDD',10,n=8,exp=1)
    # Soft five-panel cap. The brim is a bent oval bill.
    profile([oval(0,h,z,w,d,44,lean=l) for h,z,w,d,l in [
        (1708,22,88,109,25),(1722,22,94,114,26),(1767,22,94,111,12),
        (1803,21,78,92,6),(1821,21,53,64,4),(1831,19,19,27,0)]],white,HEAD,ACCENT)
    for t in angles(6):
        cord([(w*sin(t),h+l*cos(t),22+d*cos(t)) for h,w,d,l in
              [(1719,94,114,26),(1767,94,111,12),(1803,78,92,6),
               (1821,53,64,4),(1832,9,11,0)]],1.4,'BCC393')
    shape((0,1832,20),(10,5,10),ink,n=10,exp=1)
    brim=[]
    for x in np.linspace(-88,88,21):
        t=x/90
        z=22+101*(1-t*t)**.5
        y=1747-23*t*t
        v=z+98*(1-t*t)**.8
        brim.append([(x,y-3,z-28),(x,y+3,z-28),(x,y-10,v),(x,y-16,v)])
    profile(brim,ink)
    for s in [-1,1]:
        # Slim rectangular frames sit below the bill.
        frame=[]
        for t in angles(28):
            x=34+27*kit.powers(sin(t),.61)
            y=1685+19*kit.powers(cos(t),.61)
            frame.append((x*s,y,144-(x-13)*.33))
        cord(frame,2.4,'30251E',HEAD,n=6,loop=True,ref=(0,0,1))
        cord([(61*s,1690,128),(76*s,1689,93),(84*s,1686,23)],2,brass)
    cord([(-7,1686,145),(0,1689,146),(7,1686,145)],2.4,ink)
    # A small stitched skyline patch.
    shape((0,1772,133),(23,15,3),ink,n=12)
    for x,h in [(-12,11),(-5,20),(3,16),(11,13)]:
        shape((x,1764+h/2,137),(2,h/2,1),cream,n=8)


models=[]
for name,base,design,accent,top in [
    ('kai','marcus',track,'00655C','EF6629'),
    ('lina','mei',barista,'D54E39','486852'),
    ('theo','marcus',singer,'DE7763','864B80'),
    ('june','olivia',collegiate,'193B6A','FFD249'),
    ('sam','marcus',camera,'987C38','1F726E'),
]:
    person=kit.cast=kit.Actor(name,base)
    design()
    models.append(person.save(accent,top))

kit.studio(models)
