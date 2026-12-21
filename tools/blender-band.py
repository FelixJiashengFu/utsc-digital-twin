"""Make two articulated players and their instruments for the festival stage.

blender --background --factory-startup --python tools/blender-band.py
Append -- --blend path/to/new-file.blend to save the editable instrument studio.
The optional --frames-stdin reads a JSON sequence of poses sampled by the
viewer at 24 fps. Each pose maps object names to glTF local matrices.
Original clothing, heads of hair, articulated limbs and instruments modelled in
millimetres (+Y up, +Z towards the audience). Face surfaces are adapted from
the same MIT sources as the other actors. See src/guides/LICENSE.txt.
"""
from collections import defaultdict
import json
from importlib.util import module_from_spec, spec_from_file_location
from math import sin, cos, pi, tau
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

import bpy
from mathutils import Vector, Matrix

sys.dont_write_bytecode=True
spec=spec_from_file_location('people',Path(__file__).with_name('blender-people.py'))
kit=module_from_spec(spec)
spec.loader.exec_module(kit)
scene=kit.scene
ink, iron, steel = '161929','323747','B8CAD4'
pearl, satin, gel = 'FFFAE6','ECB357','59DFDD'
coral, wine, teal = 'CB3C37','812235','107978'
timber, oak = '80422E','F7BF77'
pale, umber = 'E0AB86','9F6345'
pack=kit.cast=type('Parts',(),{'batches':defaultdict(list)})()
cord,oval,shape,profile=kit.cord,kit.oval,kit.shape,kit.profile
basis=Matrix.Rotation(pi/2,3,'X')

palette=bpy.data.materials.new('Enamel, fabric and wood')
if not palette.node_tree:
    palette.use_nodes=True
nodes=palette.node_tree.nodes
col=nodes.new('ShaderNodeVertexColor')
col.layer_name='Finish'
shader=nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value=.64
palette.node_tree.links.new(col.outputs['Color'],shader.inputs['Base Color'])


def group(name,pos,parent=None):
    obj=bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    obj.empty_display_size=.06
    obj.parent=parent
    obj.location=basis@(Vector(pos)*.001)
    return obj


def bake(name,parent,at=(0,0,0)):
    verts,tris,swatches=[],[],[]
    for mesh,_,color in pack.batches.pop('CampusDetails'):
        offset=len(verts)
        verts.extend(basis@(v.co*.001) for v in mesh.vertices)
        tris.extend(tuple(offset+k for k in f.vertices) for f in mesh.polygons)
        swatches.extend([kit.linear(color)]*len(mesh.vertices))
        bpy.data.meshes.remove(mesh)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],tris)
    mesh.update()
    mesh.materials.append(palette)
    layer=mesh.color_attributes.new(name='Finish',type='BYTE_COLOR',domain='POINT')
    for item,color in zip(layer.data,swatches):
        item.color=color
    for poly in mesh.polygons:
        poly.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.parent=parent
    obj.location=basis@(Vector(at)*.001)
    return obj


def orient(obj,direction):
    obj.rotation_mode='QUATERNION'
    obj.rotation_quaternion=Vector((0,-1,0)).rotation_difference((basis@Vector(direction)).normalized())


def block(pos,size,color,bevel=2):
    x,y,z=pos
    w,h,d=(v/2 for v in size)
    k=min(bevel,w*.32,d*.32,h*.32)
    def ring(v,a,b):
        return [(x+u,y+v,z+t) for u,t in [(-a,-b),(a,-b),(a,b),(-a,b)]]
    profile([ring(-h,w-k,d-k),ring(-h+k,w,d),ring(h-k,w,d),ring(h,w-k,d-k)],color)


def pole(a,b,r,tint,n=10):
    cord([a,b],r,tint,n=n)


def hoop(x,y,z,r,t,color,front=False,n=24):
    if front:
        kit.loopline(x,y,z,r,r,t,color,n=n)
    else:
        cord(oval(x,y,z,r,r,n),t,color,n=6,loop=True,ref=(0,1,0))


def face(parent,drummer):
    """Use the existing UVs. Retain just the visible head, eyes, teeth and lips."""
    actor=kit.Actor('instrumentalist','marcus' if drummer else 'mei')
    p=actor.primitive('Body')
    coords=actor.read(p['attributes']['POSITION'])
    uv=actor.read(p['attributes']['TEXCOORD_0'])
    idx=actor.read(p['indices']).reshape(-1,3)
    triangles=[]
    for component in kit.components(idx):
        ids=kit.np.unique(component)
        points=coords[ids]
        if not drummer and len(ids)<500 and points[:,2].max()<0 and points[:,1].min()<1.55:
            continue
        triangles.extend(tuple(map(int,t)) for t in component)
    verts=[]
    for x,h,z in coords*1000:
        if drummer:
            h-=1587
            z-=8
            x*=1+.062*kit.np.exp(-((h-26)/32)**2)
        else:
            h-=1522
            z+=56
            x*=.96
        verts.append(basis@(Vector((x,h,z))*.001))
    mesh=bpy.data.meshes.new('Face')
    mesh.from_pydata(verts,[],triangles)
    layer=mesh.uv_layers.new()
    for loop in mesh.loops:
        u,v=uv[loop.vertex_index]
        layer.data[loop.index].uv=(u,1-v)
    for poly in mesh.polygons:
        poly.use_smooth=True
    # Small self-contained face map, only needed for these two background figures.
    src=next(i for i in actor.d['images'] if i['name'].endswith('_head_color'))
    view=actor.d['bufferViews'][src['bufferView']]
    offset=view['byteOffset']
    with TemporaryDirectory() as tmp:
        path=Path(tmp)/'portrait.webp'
        path.write_bytes(actor.bin[offset:offset+view['byteLength']])
        img=bpy.data.images.load(str(path))
        img.scale(512,512)
        img.file_format='JPEG'
        img.filepath_raw=str(Path(tmp)/'portrait.jpg')
        img.save()
        img.pack()
    face_mat=bpy.data.materials.new('Stage face')
    if not face_mat.node_tree:
        face_mat.use_nodes=True
    nt=face_mat.node_tree
    pbr=nt.nodes.get('Principled BSDF')
    pbr.inputs['Roughness'].default_value=.91
    tex=nt.nodes.new('ShaderNodeTexImage')
    tex.image=img
    nt.links.new(tex.outputs['Color'],pbr.inputs['Base Color'])
    mesh.materials.append(face_mat)
    head=bpy.data.objects.new(parent.name+'Face',mesh)
    scene.collection.objects.link(head)
    head.parent=parent


def tripod(x,h,z,r=162):
    pole((x,53,z),(x,h,z),13,steel)
    pole((x,110,z),(x,h*.5,z),17,iron)
    for i in range(3):
        a=tau*i/3
        v=(x+r*sin(a),12,z+r*cos(a))
        pole((x,185,z),v,9,steel,7)
        block(v,(29,20,28),ink)


def kit_drums(stage):
    # Kick, brushed bronze hardware and a pair of angled floor spurs.
    pole((0,307,68),(0,307,509),289,wine,32)
    for z in (65,500):
        pole((0,307,z-16),(0,307,z+22),296,iron,32)
        hoop(0,307,z+20,290,10,steel,True,32)
    pole((0,307,516),(0,307,525),278,'222B42',32)
    hoop(0,307,526,251,3,satin,True)
    for i in range(10):
        a=tau*i/10
        x,y=294*sin(a),307+294*cos(a)
        pole((x,y,72),(x,y,501),7,steel,6)
        for z in (124,440):
            block((x,y,z),(23,23,51),steel)
    for s in (-1,1):
        pole((249*s,199,393),(336*s,16,457),13,steel)
        block((334*s,11,452),(49,21,55),ink)
    # Three outlines echo the stacked layers of the map mark.
    for h,c in [(212,'2386CE'),(278,gel),(344,pearl)]:
        cord([(0,h+67,532),(139,h,532),(0,h-67,532),(-139,h,532)],
             11,c,n=8,loop=True,ref=(0,0,1))
    for x,h,z,r,depth,c in [(-233,787,336,168,185,teal),(176,859,405,161,230,coral),
                            (483,647,185,164,295,wine)]:
        if x>300:
            tripod(x,h-depth+12,z)
        else:
            pole((x*.44,447,z),(x,h-depth+21,z),15,steel)
        pole((x,h-depth,z),(x,h-12,z),r-5,c,24)
        for y in [h-depth,h-16]:
            pole((x,y,z),(x,y+12,z),r+3,steel,24)
        pole((x,h-5,z),(x,h,z),r-4,'E2E7DE',24)
        for a in kit.angles(8):
            u,v=x+r*sin(a),z+r*cos(a)
            pole((u,h-depth-3,v),(u,h-9,v),6,iron,6)
            block((u,h-31,v),(16,22,16),steel)
    # Drum stool and separate stems for the active cymbals.
    tripod(0,502,-306,193)
    pole((0,480,-306),(0,562,-306),182,ink,24)
    # Two foot pedals behind the kick and floor tom.
    for s in [-1,1]:
        block((s*252,12,-21),(92,22,254),iron)
        pole((s*252,17,-109),(s*252,17,51),8,steel)
    for x,h,z in [(-554,1019,121),(484,993,367)]:
        tripod(x,h+31,z)
        pole((x,h-45,z),(x,h+38,z),7,ink)
    bake('DrumSet',stage)
    for s,x,h,z in [('L',-554,1019,121),('R',484,993,367)]:
        ring=[(0,215),(6,214),(10,179),(14,96),(18,61),(29,42),(30,12)]
        profile([oval(0,h1,0,w,w,32) for h1,w in ring],'E9AA3D')
        hoop(0,12,0,173,2,'FEE7A0')
        pole((0,30,0),(0,45,0),13,iron)
        bake('Crash'+s,stage,(x,h,z))


def electric_piano(stage):
    # Cross-braced double X-stand, rubber stops and pedal.
    for z in (52,303):
        for s in (-1,1):
            pole((s*433,30,z),(-s*411,894,z),22,iron)
    for s in (-1,1):
        pole((s*433,24,-39),(s*433,24,377),24,ink)
        pole((s*411,888,-13),(s*411,888,337),19,steel)
    pole((0,466,13),(0,466,340),44,ink)
    pole((0,466,332),(0,466,351),21,'DAA562')
    block((113,15,39),(83,29,152),iron)
    block((113,33,58),(45,17,94),steel)
    block((0,940,168),(1323,89,380),'812635',11)
    block((0,962,99),(1307,67,231),ink)
    block((0,958,347),(1320,63,24),coral)
    block((0,903,351),(1278,7,11),satin)
    for s in (-1,1):
        block((652*s,979,167),(36,152,398),timber,8)
        for i in range(12):
            block((s*(500+i*10),1040,24),(5,5,49),steel)
    block((0,1016,17),(1268,36,88),iron)
    for i in range(12):
        x=(i-5.5)*88
        block((x,1037,18),(54,6,42),ink)
        pole((x,1038,18),(x,1055,18),12,gel if i%3 else coral,8)
    # Permanent keys and eight triads of adjacent moving white keys.
    for i in range(-21,22):
        x=i*28
        if abs(i)<4 or abs(i)>15:
            block((x,1007,192),(26,28,250),pearl)
        if i%7 not in (2,6) and i!=21:
            block((x+14,1033,131),(18,30,121),'100F19')
    for i,h in enumerate([20,33,27,46,19,39,29]):
        block((-58+i*19,954,363),(9,h,6),gel if i%2 else pearl)
    for s in [-1,1]:
        for i in range(3):
            block((s*498+i*20,954,363),(9,20,6),satin)
    bake('ElectricPiano',stage)
    for s,side in [(-1,'L'),(1,'R')]:
        for i in range(4):
            for j in (-1,0,1):
                block((j*28,-14,125),(26,28,250),pearl)
            bake('Keys'+side+str(i),stage,(s*(140+84*i),1021,67))


def performer(base,drummer):
    tag='Perc' if drummer else 'Synth'
    cloth='24405A' if drummer else 'AC294F'
    cuff='E2A34B' if drummer else '6BEADC'
    skin=umber if drummer else pale
    z=-290 if drummer else -207
    h=660 if drummer else 915
    # Relaxed concert trousers, ankle cuffs and soles, with the drummer on a stool.
    for s in (-1,1):
        if drummer:
            path=[(s*86,653,z),(s*142,630,-216),(s*201,602,-110),(s*238,565,-42),
                  (s*262,511,-29),(s*267,417,-41),(s*260,332,-52),
                  (s*255,228,-57),(s*252,153,-59),(s*252,110,-57)]
            endz=-57
        else:
            path=[(s*88,939,z),(s*94,821,z),(s*110,658,z),(s*134,525,z-11),
                  (s*147,461,z-3),(s*168,350,z-6),(s*166,291,z-11),
                  (s*169,226,z-7),(s*170,163,z-15),(s*171,101,z-21)]
            endz=z-10
        cord(path,[81,109,99,86,82,78,67,73,64,65],ink if drummer else '4B344F',
             n=14,ref=(1,0,0))
        footX=s*252 if drummer else s*171
        add=22 if drummer else 0
        shape((footX,64+add,endz+43),(65,55,127),cloth,exp=.62,n=12)
        shape((footX,20+add,endz+43),(67,20,135),pearl,exp=.39,n=12)
        for i in range(3):
            pole((footX-31,96-9*i+add,endz+101+19*i),(footX+31,96-9*i+add,endz+101+19*i),4,pearl,6)
    bake(tag+'Legs',base)

    width=1 if drummer else .91
    profile([oval(0,y,0,w*width,d,24,exp=.89) for y,w,d in [
        (-95,140,115),(-76,177,118),(53,179,125),(111,163,121),(181,150,123),
        (280,156,122),(361,181,144),(442,188,126),(487,185,119),(536,119,94),
        (557,82,77)]],cloth)
    for level in (-54,-33):
        hoop(0,level,0,146*width,5,cuff)
    # Collars above the zip and the two-tone shoulder panels.
    profile([oval(0,y,0,w,d,24) for y,w,d in [(508,79,73),(625,57,60),(638,55,56)]],skin)
    hoop(0,554,0,85,13,cuff)
    if drummer:
        for s in (-1,1):
            cord([(s*149,436,94),(s*85,403,128),(0,319,144)],(15,9),cuff,ref=(0,1,0))
            cord([(s*149,399,99),(s*85,367,139),(0,278,136)],(8,5),pearl,ref=(0,1,0))
    else:
        for s in (-1,1):
            cord([(s*70,534,42),(s*105,460,104),(0,354,151)],
                 [(14,6),(25,12),(6,5)],pearl,ref=(1,0,0))
        cord([(0,-42,123),(0,191,126),(0,357,147)],4,ink)
        for i in range(3):
            shape((0,356-61*i,149-6*i),(6,6,4),satin,exp=1,n=8)
    body=bake(tag+'Body',base,(0,h,z))
    neck=group(tag+'Neck',(0,615,13),body)
    face(neck,drummer)
    if drummer:
        # A crown of short coils above a teal sweatband and paired in-ears.
        profile([oval(0,y,16,w,d,28,lean=l) for y,w,d,l in [
            (132,90,103,32),(182,92,120,17),(222,75,98,8),(232,17,21,0)]],'211B1D')
        rng=kit.np.random.default_rng(917)
        for k in range(48):
            # Sweep the coils up from the hairline with a slight twist.
            a=tau*k/48
            bias=rng.uniform(-.08,.08)
            tilt=21*cos(a)
            crown=rng.uniform(-9,10)
            points=[(98*sin(a),157+tilt,18+119*cos(a)),
                    (102*sin(a-.04),172+tilt,crown+19+119*cos(a-.04)),
                    (95*sin(a+.04),211+tilt,17+110*cos(a+.04)),
                    (69*sin(a+.12+bias),233+crown+tilt,16+86*cos(a+.12+bias)),
                    (32*sin(a+.29+bias),238+crown,20+42*cos(a+.26+bias)),
                    (13*sin(a+.61),238+crown,20+23*cos(a+.61))]
            cord(points,[8,10,13,14,9,3],['291E1F','382524','231A1D','372321'][k%4],n=6)
        profile([oval(0,y,18,w,d,30,lean=28) for y,w,d in [
            (124,88,109),(135,94,115),(151,93,114)]],teal)
        for s in (-1,1):
            shape((86*s,62,16),(8,10,10),gel,n=8,exp=1)
            cord([(85*s,61,18),(92*s,44,0),(85*s,48,-29),(56*s,52,-59)],2,ink,n=5)
    else:
        # Off-centre part, two space buns and round enamel hair clips.
        profile([oval(0,y,-1,w,d,30,lean=l) for y,w,d,l in [
            (82,95,106,77),(112,100,117,61),(153,94,122,18),(185,75,104,6),
            (214,55,66,2),(220,18,25,0)]],'302328')
        for s in (-1,1):
            shape((s*77,201,-36),(51,52,56),'41292B',n=14,exp=1)
            for k in range(3):
                cord([(s*(50+5*k),175,90),(s*(76+5*k),145,75),(s*(85+5*k),93,49),
                     (s*(93+4*k),32,33)], [8,8,7,1],['523332','3D2225','523430'][k])
            shape((s*75,137,86),(12,12,8),gel,n=8,exp=1)
            kit.loopline(80*s,24,20,9,14,2,satin,n=14)
    bake(tag+'Hair',neck)

    for s,side in [(-1,'L'),(1,'R')]:
        origin=(s*(186 if drummer else 169),h+459,z)
        hand=(s*(211 if drummer else 224),944 if drummer else 1081,
              50 if drummer else 104)
        build_arm(base,origin,hand,tag+side,drummer,cloth,cuff,skin)


def build_arm(base,shoulder,wrist,name,drummer,cloth,cuff,skin):
    # Positive Z is the long axis of each movable link. Web playback solves
    # a two-link elbow toward each grip and rotates the whole hand with its stick.
    a=Vector(shoulder)
    hand=Vector(wrist)
    elbow=(a+hand)/2+Vector((92 if a.x>0 else -92,-139,-64))
    cord([(0,0,k) for k in (-48,-23,10,63,133,181,214,264,291)],
         [20,57,77,78,68,61,64,51,23],cloth,n=14)
    for k in (99,130):
        pole((0,0,k),(0,0,k+12),75 if k==99 else 72,cuff,14)
    upper=bake(name+'Arm',base,a)
    orient(upper,elbow-a)
    upper.scale.y=(elbow-a).length/280
    cord([(0,0,k) for k in (-38,-12,26,85,161,224,268)],
         [20,52,60,58,51,44,34],cloth,n=14)
    pole((0,0,217),(0,0,253),49,cuff,14)
    lower=bake(name+'Forearm',base,elbow)
    orient(lower,hand-elbow)
    lower.scale.y=(hand-elbow).length/267
    shape((0,0,24),(46,29,61),skin,n=12,exp=.85)
    if drummer:
        for i in range(4):
            x=(i-1.5)*17
            cord([(x,-7,34),(x,10,77),(x,30,64),(x,35,28)],10,skin)
        # The bead tip is 390 mm from the wrist pivot.
        cord([(0,22,t) for t in (-49,59,286,355,373,382)],[7,7,6,4,5,7],oak,n=10)
        shape((0,22,383),(7,7,7),pearl,n=8,exp=1)
        thumb=[(34,0,38),(22,30,20),(7,31,54)]
    else:
        sign=1 if shoulder[0]>0 else -1
        for i in [-1,0,1,2]:
            x=(i*23-11)*sign
            cord([(x*.75,-8,39),(x,3,88),(x,-8,115),(x,-47,138)],
                 [11,10,9,7],skin,n=8)
        thumb=[(-31*sign,0,25),(-50*sign,-7,51),(-47*sign,-21,80)]
    cord(thumb,[15,14,11],skin)
    bake(name+'Hand',base,hand)


for drummer,x in [(True,-1680),(False,1380)]:
    anchor=group('Percussion' if drummer else 'Keys',(x,0,-380))
    if drummer:
        kit_drums(anchor)
    else:
        electric_piano(anchor)
    performer(anchor,drummer)

out=kit.GUIDES/'campus-band.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',check_existing=False,
    export_normals=True,export_materials='EXPORT',export_vertex_color='ACTIVE',export_texcoords=True,
    export_image_format='JPEG',export_image_quality=90,export_animations=False,
    export_cameras=False,export_lights=False,
    export_copyright='Original instruments and musicians with faces adapted from Microsoft Rocketbox via Rohit Biradar. See LICENSE.txt')
print('Band',out.stat().st_size,'bytes')

# Studio for the editable scene only.
scene.render.engine='CYCLES'
scene.cycles.samples=20
scene.cycles.use_denoising=True
scene.render.resolution_x=1920
scene.render.resolution_y=940
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Warm rim light')
scene.world.color=(.59,.61,.66)
bpy.ops.object.camera_add(location=(-.15,-6,1.8))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=4.95
for pos,energy in [((-3,-3,3.2),355),((3,-1,2),106),((1,2.8,2.5),314)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    bpy.context.object.data.energy=energy
    bpy.context.object.data.size=3.7
for item in scene.objects:
    if item.type in ('CAMERA','LIGHT'):
        item.rotation_euler=(Vector((-.15,.34,.91))-item.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.select_all(action='DESELECT')
if kit.blend:
    # Optional preview track. The runtime always uses the room's own clock.
    # Key the actual local transforms, before adding Blender's camera or lights
    # to the animation. The 4-second loop includes a closing duplicate pose.
    if '--frames-stdin' in kit.args:
        frames=json.load(sys.stdin)
        scene.render.fps=24
        scene.frame_start=1
        scene.frame_end=len(frames)-1
        for tick,pose in enumerate(frames,1):
            for name,local in pose.items():
                obj=scene.objects[name]
                m=Matrix([local[k:k+4] for k in range(0,16,4)]).transposed()
                obj.rotation_mode='QUATERNION'
                obj.matrix_local=basis.to_4x4() @ m @ basis.to_4x4().inverted()
                for path in ('location','rotation_quaternion','scale'):
                    obj.keyframe_insert(data_path=path,frame=tick)
        scene.frame_set(1)
    notes=bpy.data.texts.new('Credits.txt')
    notes.write((kit.GUIDES/'LICENSE.txt').read_text(encoding='utf-8'))
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='TEXTURE'
            space.region_3d.view_perspective='CAMERA'
    kit.blend.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(kit.blend),compress=True)
