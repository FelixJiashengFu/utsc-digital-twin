"""Original street-distance trees and meadow tufts for UTSC Digital Twin.

blender --background --factory-startup --python tools/blender-grove.py
Optional -- --blend <new-file.blend> --render <preview.png>.
All dimensions in metres. The editable studio uses a sample autumn palette.
The GLB instead stores neutral leaf tones for the campus season shader.
"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError('Run in a separate background process.')

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
blend = Path(args[args.index('--blend')+1]).resolve() if '--blend' in args else None
image = Path(args[args.index('--render')+1]).resolve() if '--render' in args else None
web = Path(__file__).resolve().parents[1] / 'src' / 'guides' / 'campus-grove.glb'
if blend and blend.exists():
    raise FileExistsError(blend)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.render.resolution_x = 1940
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Soft October sky')
scene.world.color = (.57,.66,.76)
rng = random.Random(12945)
rand = rng.uniform
pi,tau,sin,cos = math.pi,math.tau,math.sin,math.cos
up = Vector((0,0,1))
pieces = []


def radial(angle,r,z=0):
    return Vector((r*cos(angle),r*sin(angle),z))


def pigment(name,hexcode,tint=None):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    rgb = [int(hexcode[i:i+2],16)/255 for i in (0,2,4)]
    linear = [v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    mat.diffuse_color = (*linear,1)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = .94
    mat['export_tint'] = tuple(tint or linear)
    return mat


def wood(name,colors):
    return [pigment(name+' %d'%i,c) for i,c in enumerate(colors)]


def leaves(name,colors):
    # Multipliers in linear light. Undersides are cool and the sunlit
    # perimeter is warmer. Web instances supply the actual seasonal colour.
    tones=[(.30,.35,.37),(.49,.52,.48),(.65,.66,.58),(.79,.80,.68),(.95,.91,.72),(1,1,.91)]
    return [pigment(name+' %d'%i,c,t) for i,(c,t) in enumerate(zip(colors,tones))]


class Plant:
    def __init__(self,name,x,y):
        self.name = name
        self.origin = Vector((x,y,0))
        self.collection = bpy.data.collections.new(name)
        scene.collection.children.link(self.collection)
        self.vertices,self.faces,self.colors = [],[],[]
        pieces.append(self)

    def patch(self,points,polygons,colors):
        start=len(self.vertices)
        self.vertices.extend(points)
        self.faces.extend([start+j for j in f] for f in polygons)
        self.colors.extend(colors)

    def mesh(self,name):
        geom=bpy.data.meshes.new(name)
        geom.from_pydata(self.vertices,[],self.faces)
        mats=list(dict.fromkeys(self.colors))
        for m in mats:
            geom.materials.append(m)
        for p,c in zip(geom.polygons,self.colors):
            p.material_index=mats.index(c)
        bm=bmesh.new()
        bm.from_mesh(geom)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(geom)
        bm.free()
        geom.update()
        obj=bpy.data.objects.new(name,geom)
        obj.location=self.origin
        self.collection.objects.link(obj)
        self.vertices,self.faces,self.colors=[],[],[]
        return obj

    def stem(self,points,radii,bark,sides=5):
        # Parallel transport keeps bark ridges continuous around the bends.
        vs,fs,colors=[],[],[]
        normal=(points[1]-points[0]).orthogonal().normalized()
        lengths=[rand(.88,1.16) for i in range(sides)]
        shades=[rng.choice([0,1,1,1,2,2,3]) for i in range(sides)]
        for i,(p,r) in enumerate(zip(points,radii)):
            axis=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            normal=(normal-normal.dot(axis)*axis).normalized()
            side=axis.cross(normal)
            for j in range(sides):
                a=j*tau/sides
                vs.append(p+(cos(a)*normal+sin(a)*side)*lengths[j]*r)
                if i:
                    b=(i-1)*sides
                    k=(j+1)%sides
                    fs.append((b+j,b+k,b+sides+k,b+sides+j))
                    colors.append(bark[shades[j]])
        fs.append(tuple(range(len(vs)-sides,len(vs))))
        self.patch(vs,fs,colors+[bark[1]])


def roots(obj,bark,spread=1):
    for i in range(6):
        a=i*tau/6+rand(-.13,.13)
        obj.stem([radial(a,.077,.62),radial(a,.255,.162),radial(a+.062,.44,.038),
                  radial(a+rand(-.14,.14),rand(.61,.88)*spread,-.132)],
                 [.161,.14,.089,.025],bark,4)
    obj.mesh('Buttress roots')


def cluster(obj,p,size,fills,shade,n=6):
    # Deliberately broken ring silhouettes, with no smooth UV spheres.
    rx,ry,rz=size
    a=rand(0,tau)
    points=[p-Vector((.054*rx,0,.83*rz))]
    faces,tones=[],[]
    for row,(radius,z) in enumerate(((.814,-.478),(1,.018),(.722,.591))):
        for i in range(n):
            u=a+(i+rand(-.21,.21)+.25*(row%2))*tau/n
            r=radius*rand(.735,1.214)
            points.append(p+Vector((rx*r*cos(u),ry*r*sin(u),rz*(z+rand(-.192,.199)))))
    top=len(points)
    points.append(p+Vector((rx*rand(-.29,.29),ry*rand(-.31,.31),rz*.988)))
    for j in range(n):
        k=(j+1)%n
        faces.append((0,1+k,1+j))
        tones.append(fills[0])
        for layer in (0,1):
            base=1+layer*n
            faces.append((base+j,base+k,base+n+k,base+n+j))
            tones.append(fills[min(5,shade+layer+rng.choice([-1,0,0,1]))])
        faces.append((top,1+2*n+j,1+2*n+k))
        tones.append(fills[min(5,shade+2)])
    obj.patch(points,faces,tones)


def spray(obj,p,angle,size,fills):
    # Small folded shoots break up the edge of the larger leaf masses.
    for da in (-.55,.34):
        a=angle+da
        mid=p+radial(a,size*.508,rand(-.12,.21)*size)
        tip=p+radial(a,size,rand(-.63,.19)*size)
        q=radial(a+pi/2,size*.245,.091*size)
        obj.patch([p,mid+q,tip,mid-q,mid+up*.109*size],[(0,1,2,4),(0,4,2,3)],
                  [fills[rng.choice([1,2,3])],fills[rng.choice([3,4,5])]])


def hardwood(name,x,y,light=False):
    trunk=Plant(name+'Wood',x,y)
    crown=Plant(name+'Leaves',x,y)
    bark=wood(name+' bark',['665344','938071','A48D78','B6A799'] if light else
              ['49342D','644233','805A42','95694B'])
    foliage=leaves(name+' spray',['26442C','3F6636','5E8C41','7EAC52','9EC45F','C5D26B'] if light else
                   ['803220','AB4422','D56524','EE832D','FFAA38','FFCA62'])
    roots(trunk,bark)
    drift=-.119 if light else .149
    core=[Vector(v) for v in [(0,0,-.63),(0,0,.144),(.008,.018,.71),(drift,0,1.98),
          (drift*1.28,-.067,3.05),(drift*.36,.131,4.262),(-drift,.255,5.511),
          (-.296,.163,6.642),(-.187,.029,7.835),(-.022,.041,9.011)]]
    trunk.stem(core,[.308,.272,.221,.195,.184,.16,.126,.102,.067,.029],bark,8)
    trunk.mesh('Tapered central leader')
    head=.79 if light else 1
    # A golden-angle branch spiral and two secondary leaders per fork.
    for j in range(10):
        a=j*2.4+rand(-.23,.23)
        t=j/9
        h=2.36+4.868*t
        b=next(i for i in range(1,len(core)) if core[i].z>=h)
        root=core[b-1].lerp(core[b],(h-core[b-1].z)/(core[b].z-core[b-1].z))
        width=head*(1.965-.87*t*t)*rand(.82,1.08)
        elbow=root+radial(a,.489*width,.522+rand(.08,.448))
        fork=root+radial(a+.092,width*.783,1.321+rand(-.233,.215))
        end=root+radial(a+.165,width,1.883+rand(-.192,.32))
        thick=.123-.066*t
        trunk.stem([root,elbow,fork,end],[thick,thick*.739,thick*.397,.021],bark)
        center=end+up*.132
        radius=rand(.827,1.18)
        cluster(crown,center,(radius*head,radius*.921*head,1.095*radius),foliage,
                1 if j<3 else 2)
        for k,d in enumerate((-1,1)):
            direction=a+d*rand(.647,1.109)
            base=fork if k else elbow
            mid=base+radial(direction,.511*head,rand(.14,.362))
            tip=mid+radial(direction-d*.183,.403*head,rand(.312,.779))
            trunk.stem([base,mid,tip],[thick*.485,.026,.009],bark,3)
            r=rand(.593,.818)*(1-.18*t)
            cluster(crown,tip,(r*head,r*.94,r*1.124),foliage,1+k+(j>6),5)
            for q in range(2):
                branch=direction+(-.62 if q==0 else .74)
                leaf=tip+radial(branch,r*.446,-.228*r+q*.327*r)
                spray(crown,leaf,branch,rand(.412,.598),foliage)
        if j%2==0:
            tip=fork+radial(a-.67,.72*head,.899)
            trunk.stem([fork,tip],[.044,.011],bark,3)
            spray(crown,tip,a-.67,.47,foliage)
        if j<5:
            # Lower, splayed twigs visible from the path beneath the canopy.
            foot=elbow+radial(a-.437,.71*head,.214)
            reach=foot+radial(a-.669,.481*head,.209)
            twig=foot+radial(a-.023,.405*head,.392)
            trunk.stem([elbow,foot,reach],[.046,.021,.006],bark,3)
            trunk.stem([foot,twig],[.015,.004],bark,3)
            spray(crown,reach,a-.669,.344,foliage)
            spray(crown,twig,a-.023,.322,foliage)
    cluster(crown,core[-1],(1.252*head,1.057*head,1.013),foliage,3,7)
    for point in core[5:8]:
        cluster(crown,point,(1.262*head,1.342*head,1.3),foliage,2)
    trunk.mesh('Branches and split twigs')
    crown.mesh('Layered leaf sprays')


def pine(x,y):
    trunk=Plant('PineWood',x,y)
    crown=Plant('PineLeaves',x,y)
    bark=wood('Scale bark',['42332D','684435','79543F','856452'])
    needles=leaves('Pine needles',['143229','1A4C3D','24604D','377656','508663','75A476'])
    roots(trunk,bark,.808)
    stem=[Vector((.06*sin(i*.76),0,z)) for i,z in enumerate((-.592,.07,.699,2.385,4.901,7.528,9.85))]
    trunk.stem(stem,[.292,.268,.217,.182,.136,.072,.019],bark,8)
    trunk.mesh('Pine trunk')
    for level in range(9):
        n=7 if level<5 else 6
        for i in range(n):
            a=(i+.398*level+rand(-.116,.116))*tau/n
            h=2.868+.789*level+rand(-.186,.208)
            r=(2.137-.193*level)*rand(.812,1.071)
            tip=radial(a,r,h-rand(.476,.693)*r)
            mid=radial(a+.044,.587*r,h-.36*r)
            origin=Vector((.04,0,h))
            if level<4:
                trunk.stem([origin,mid,tip],[.066-.006*level,.034,.011],bark,4)
            # Irregular sweeps of needles. Lift the central ridge and let
            # both outer lobes drape below the woody branch.
            tang=radial(a+pi/2,.271*r)
            peak=mid+up*(.413+.059*r)
            low=mid-up*.278
            lobe=radial(a,.868*r,h-.63*r)
            vs=[origin+up*.785,mid+tang*1.17,tip,mid-tang,peak,low,origin-up*.25,
                lobe+tang*.735-up*.146,lobe-tang*.797-up*.08]
            fs=[(0,1,4),(0,4,3),(1,7,4),(7,2,4),(4,2,8),(4,8,3),
                (6,5,1),(1,5,7),(7,5,2),(2,5,8),(8,5,3),(3,5,6),(0,6,1),(0,3,6)]
            tint=min(5,2+level//5+rng.choice([0,1]))
            crown.patch(vs,fs,[needles[k] for k in (tint,tint,tint+1,tint,tint+1,tint,0,1,0,1,0,1,1,1)])
    trunk.mesh('Spreading lower boughs')
    crown.mesh('Staggered whorls of needles')


def grass():
    m=Plant('Meadow',.362,-2.634)
    shades=leaves('Grass',['3F531E','5F762A','6C8334','819843','A7AC52','CFC268'])
    for j in range(12):
        a=j*2.4
        base=radial(a,.024*j,-.057)
        h=rand(.094,.218)
        mid=base+radial(a,.033,h*.867)
        tip=mid+radial(a+rand(-.6,.6),rand(.04,.112),h*.368)
        across=radial(a+pi/2,rand(.014,.03))
        m.patch([base+across,base-across,mid-across*.648,mid+across*.648,tip],
                [(0,1,2,3),(3,2,4)],[shades[rng.randint(0,2)],shades[rng.randint(3,5)]])
    return m.mesh('Bent meadow blades')


hardwood('Maple',-7.283,0)
hardwood('Linden',.116,1.015,True)
pine(6.813,-.314)
tuft=grass()

# Studio-only objects. The GLB has exactly one geometry per batch.
def look_at(obj,destination):
    obj.rotation_euler=(Vector(destination)-obj.location).to_track_quat('-Z','Y').to_euler()


for i in range(50):
    copy=tuft.copy()
    copy.name='Studio meadow'
    copy.location=(rand(-10,10),rand(-2.7,2.17),0)
    copy.rotation_euler.z=rand(0,tau)
    copy.scale*=rand(.813,1.401)
    scene.collection.objects.link(copy)
bpy.ops.mesh.primitive_plane_add(size=250,location=(0,0,-.006))
floor=bpy.context.object
floor.name='Studio clearing'
floor.data.materials.append(pigment('Warm limestone','CBC8B2'))
bpy.ops.object.camera_add(location=(2.24,-32.9,10.884))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=24.461
look_at(scene.camera,(-.532,.064,4.913))
bpy.ops.object.light_add(type='SUN',location=(-9,-13,20))
bpy.context.object.data.energy=2.24
bpy.context.object.data.angle=.19
look_at(bpy.context.object,(0,0,0))
bpy.ops.object.light_add(type='AREA',location=(0,-8,12))
bpy.context.object.data.energy=1200
bpy.context.object.data.size=10
look_at(bpy.context.object,(0,0,4))
bpy.ops.object.select_all(action='DESELECT')
if blend:
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
            view.region_3d.view_perspective='CAMERA'
    blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
if image:
    scene.cycles.samples=6
    scene.render.resolution_percentage=72
    scene.render.filepath=str(image)
    bpy.ops.render.render(write_still=True)

mat=pigment('Grove palette','FFFFFF')
nodes=mat.node_tree.nodes
tint=nodes.new('ShaderNodeVertexColor')
tint.layer_name='Tint'
mat.node_tree.links.new(tint.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
for tree in pieces:
    vertices,faces,colors=[],[],[]
    for obj in tree.collection.objects:
        source=obj.data
        first=len(vertices)
        vertices.extend(v.co.copy() for v in source.vertices)
        for f in source.polygons:
            faces.append([i+first for i in f.vertices])
            colors.append(tuple(source.materials[f.material_index]['export_tint'])+(1,))
    geom=bpy.data.meshes.new(tree.name)
    geom.from_pydata(vertices,[],faces)
    geom.materials.append(mat)
    layer=geom.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='CORNER')
    for face,rgba in zip(geom.polygons,colors):
        for i in face.loop_indices:
            layer.data[i].color=rgba
    geom.update()
    baked=bpy.data.objects.new(tree.name,geom)
    scene.collection.objects.link(baked)
    baked.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(web),export_format='GLB',use_selection=True,
    check_existing=False,export_normals=True,export_vertex_color='ACTIVE',export_texcoords=False,
    export_materials='EXPORT',export_animations=False,export_cameras=False,export_lights=False,
    export_copyright='Original stylised tree study for UTSC Digital Twin')
print('Saved',web,web.stat().st_size,'bytes')
