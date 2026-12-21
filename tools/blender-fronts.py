"""Original illustrative entry bays for UTSC Digital Twin, in metres.

blender --background --factory-startup --python tools/blender-fronts.py
Append -- --blend path/to/new-file.blend for the editable studio scene.
All modules meet a wall along Y=0, with their front towards Blender -Y.
The placement code uses the existing footprints. No surveyed entrances,
real service locations or changes to the routing graph are implied.
"""
from math import sin, cos, tau, pi
from pathlib import Path
import sys

import bpy
import bmesh
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError('Use a separate background Blender process.')
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
blend=Path(args[args.index('--blend')+1]).resolve() if '--blend' in args else None
if blend and blend.exists():
    raise FileExistsError(blend)
out=Path(__file__).resolve().parents[1]/'src'/'guides'/'campus-fronts.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.render.resolution_x=2000
scene.render.resolution_y=1150
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Soft daylight')
scene.world.color=(.46,.51,.58)

swatches={
    'night':'122A3C','blue':'154267','trim':'203845','stainless':'B9CBD2',
    'spruce':'0E676C','mint':'45DEC9','stone':'A6A299','step':'C4C5B9',
    'cream':'FFF6DD','lamp':'FFE29C','brass':'D79546','bronze':'925231',
    'cedar':'BB6B40','oak':'E1A15D','wood':'6B422E','clay':'B54C34',
    'water':'285775','sky':'5389A0','ice':'80B7C4','sea':'296C74',
    'glass':'356781','glint':'8DB4C1','lobby':'BC7E45','sun':'FFBC71',
    'soil':'503A30','fern':'447545','leaf':'7AA149','shade':'175852',
    'yellow':'FFB438','poppy':'EA4D2A','page':'ECD7AB',
}
materials={}
for key,code in swatches.items():
    mat=bpy.data.materials.new(key)
    mat.diffuse_color=tuple(((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1,)
    if not mat.node_tree:
        mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=mat.diffuse_color
    bs.inputs['Roughness'].default_value=.71
    if key in ['cream','lamp','sun','mint']:
        bs.inputs['Emission Color'].default_value=mat.diffuse_color
        bs.inputs['Emission Strength'].default_value=.35
    materials[key]=mat
modules=[]


class Bay:
    def __init__(self,name,x,h=0):
        self.name=name
        self.origin=Vector((x,0,h))
        self.group=bpy.data.collections.new(name)
        scene.collection.children.link(self.group)
        modules.append(self)
        self.vertices,self.faces,self.colours=[],[],[]

    def part(self,title):
        mesh=bpy.data.meshes.new(title)
        mesh.from_pydata(self.vertices,[],self.faces)
        palette=list(dict.fromkeys(self.colours))
        for key in palette:
            mesh.materials.append(materials[key])
        for face,tint in zip(mesh.polygons,self.colours):
            face.material_index=palette.index(tint)
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj=bpy.data.objects.new(title,mesh)
        self.group.objects.link(obj)
        obj.location=self.origin
        self.vertices,self.faces,self.colours=[],[],[]

    def solid(self,front,back,tint):
        n,start=len(front),len(self.vertices)
        self.vertices.extend(front)
        self.vertices.extend(back)
        for i in range(n):
            a,b=start+i,start+(i+1)%n
            self.faces.append((a,b,b+n,a+n))
        self.faces.extend([tuple(range(start,start+n)),tuple(range(start+n,start+2*n))])
        self.colours.extend([tint]*(n+2))

    def panel(self,poly,d,depth,tint):
        self.solid(*[[(x,-z,y) for x,y in poly] for z in (d-depth/2,d+depth/2)],tint)

    def box(self,x,d,h,width,depth,height,tint):
        self.panel([(x+i*width/2,h+j*height/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],
                   d,depth,tint)

    def bar(self,a,b,r,tint,n=8):
        x,d,h=a
        origin=Vector((x,-d,h))
        x,d,h=b
        end=Vector((x,-d,h))
        direction=(end-origin).normalized()
        u=direction.orthogonal().normalized()
        v=direction.cross(u)
        ring=[(u*cos(tau*j/n)+v*sin(tau*j/n))*r for j in range(n)]
        self.solid([origin+p for p in ring],[end+p for p in ring],tint)

    def letters(self,word,x,d,h,w,height,tint):
        font=bpy.data.curves.new(word,'FONT')
        font.body=word
        font.align_x=font.align_y='CENTER'
        font.extrude=.012
        font.resolution_u=3
        font.offset=.005
        font.space_character=1.08
        font.materials.append(materials[tint])
        label=bpy.data.objects.new(word,font)
        self.group.objects.link(label)
        bpy.context.view_layer.update()
        lo,hi=([op(p[i] for p in label.bound_box) for i in (0,1)] for op in (min,max))
        sx,sz=w/(hi[0]-lo[0]),height/(hi[1]-lo[1])
        label.scale=(sx,sz,1)
        label.rotation_euler.x=pi/2
        label.location=self.origin+Vector((x-sx*(hi[0]+lo[0])/2,-d,h-sz*(hi[1]+lo[1])/2))


def entrance():
    b=Bay('Portico',0)
    b.box(0,.036,1.39,4.02,.11,4.48,'trim')
    b.box(0,.165,-.31,4.06,.36,.84,'stone')
    b.box(0,.193,.084,4.09,.422,.065,'step')
    # Cedar piers, stone shoes and frosted wall lights.
    for s in (-1,1):
        x=s*1.736
        b.box(x,.167,1.612,.49,.296,3.08,'wood')
        b.box(x,.213,.279,.524,.36,.358,'stone')
        for i in range(5):
            b.box(x+(i-2)*.087,.327,1.74,.072,.048,2.57,['oak','cedar'][i%2])
        b.box(x,.383,1.984,.197,.112,.704,'night')
        b.box(x,.442,1.984,.129,.068,.602,'lamp')
        for h in [1.731,2.237]:
            b.box(x,.456,h,.18,.052,.027,'bronze')
    b.part('Cedar pilasters, stone sill and sconces')

    # Warm inner lobby, tall panes and cold reflections of the sky.
    for s in (-1,1):
        b.box(.525*s,.113,1.321,.996,.032,2.428,'lobby')
        b.box(.525*s,.143,1.33,.88,.032,2.214,'glass')
        b.box(.525*s,.164,.87,.871,.008,1.28,'water')
        b.box(.525*s,.163,1.967,.871,.012,.906,'sun')
        b.box(.525*s,.187,2.17,.82,.02,.08,'lamp')
        b.box(1.266*s,.134,1.451,.368,.083,2.63,'sky')
        for x in (.087,.952,1.052,1.474):
            b.box(x*s,.19,1.353,.045,.088,2.52,'night')
        a=.525*s-.423
        for t,color in [(0,'sky'),(.26,'glint')]:
            b.panel([(a,.84+t),(a+.845,1.25+t),(a+.845,1.42+t),(a,1.01+t)],.177,.007,color)
        for x in (.265,.476,.696,.805):
            b.box(x*s,.188,1.006,.104,.014,.026,'cream')
        b.box(.521*s,.19,.234,.835,.05,.154,'stainless')
        b.box(.525*s,.19,1.505,.909,.064,.059,'night')
        b.box(.525*s,.19,2.439,.891,.067,.054,'night')
        x=.209*s
        b.bar((x,.36,.77),(x,.36,1.428),.024,'brass',12)
        for h in (.855,1.341):
            b.bar((x,.192,h),(x,.36,h),.02,'stainless')
        b.box(.592*s,.133,2.717,1.102,.071,.273,'sky')
        b.box(1.32*s,.14,2.717,.267,.056,.273,'water')
    b.box(0,.19,1.501,.083,.114,2.777,'night')
    b.box(0,.184,2.524,2.98,.11,.08,'night')
    b.part('Glazed double doors, sunlit transoms, brass pull bars')

    # Cantilevered canopy supported by steel struts. Lettering is an
    # independent mesh to instance this entrance with every building code.
    b.box(0,.387,2.946,4.188,.832,.136,'trim')
    b.box(0,.81,2.94,4.193,.035,.068,'brass')
    for x in (-1.68,1.68):
        b.bar((x,.347,2.482),(x,.764,2.892),.034,'stainless')
    for x in (-.79,.79):
        b.box(x,.65,2.869,1.413,.11,.036,'lamp')
    b.box(0,.105,3.384,4.04,.244,.80,'night')
    b.box(0,.136,3.813,4.08,.329,.078,'trim')
    b.box(0,.313,3.809,4.02,.04,.034,'mint')
    for x in (-1.91,1.91):
        b.box(x,.232,3.397,.079,.046,.617,'oak')
    b.part('Braced canopy, valance and warm strip lights')


def plaques():
    for i,(code,label,colour) in enumerate([
        ('SL','STUDENT CENTRE','spruce'),('BV','BLADEN WING','blue'),
        ('HL','HIGHLAND HALL','spruce'),('AC','ACADEMIC RESOURCE CENTRE','clay'),
        ('HW','HUMANITIES WING','bronze'),('SW','SCIENCE WING','blue')]):
        x=-4.38 if i%2==0 else 4.38
        b=Bay('Letters'+code,x,3.021+1.032*(i//2))
        b.box(-1.313,.24,.379,.896,.057,.645,colour)
        b.box(-.73,.25,.379,.02,.03,.51,'brass')
        b.box(.554,.241,.188,2.332,.028,.022,'mint')
        b.part('Enamel mount '+code)
        b.letters(code,-1.313,.292,.382,.681,.358,'cream')
        b.letters(label,.554,.25,.426,2.304,.184 if len(label)>17 else .234,'cream')

def upper():
    b=Bay('Sunshade',0,4.38)
    b.box(0,.039,.816,3.148,.112,1.68,'night')
    for j in range(4):
        x=.748*(j-1.5)
        b.box(x,.097,.815,.701,.025,1.482,['sky','water','sea','sea'][j])
        b.box(x,.125,1.404,.689,.031,.161,'lamp' if j==2 else 'glint')
        b.panel([(x-.342,.26),(x+.342,.65),(x+.342,.913),(x-.342,.513)],
                .132,.012,'glass' if j==2 else 'sky')
    b.box(0,.136,1.283,3.101,.074,.05,'night')
    for h in [.084,1.614]:
        b.box(0,.16,h,3.18,.328,.094,'stone')
    for i in [-1,0,1]:
        b.box(i*.747,.169,.803,.054,.157,1.497,'trim')
    for s in [-1,1]:
        b.box(s*1.504,.194,.803,.091,.308,1.497,'cedar')
        b.box(s*1.504,.347,.803,.092,.046,1.497,'oak')
    b.part('Sun fins, clerestory glass and precast lintels')


def gallery():
    b=Bay('ReadingBay',-4.38)
    b.box(0,.041,1.577,3.16,.124,2.784,'night')
    for i in range(3):
        x=(i-1)*1.006
        b.box(x,.111,1.652,.94,.025,2.276,['sea','sky','lobby'][i])
        b.box(x,.142,2.384,.93,.033,.647,['glint','water','glass'][i])
        b.box(x,.172,2.152,.73,.026,.085,'lamp')
        b.box(x,.175,2.015,1.035,.052,.052,'night')
        b.panel([(x-.464,1.38),(x+.463,1.73),(x+.463,1.874),(x-.464,1.524)],
                .154,.021,'glint')
    for x in (-1.53,-.503,.503,1.53):
        b.box(x,.167,1.58,.075,.169,2.696,'trim')
        b.box(x,.26,1.58,.026,.026,2.66,'stainless')
    for h in [.33,2.814]:
        b.box(0,.117,h,3.176,.269,.181,'stone')
    b.box(0,.194,2.756,3.165,.397,.068,'bronze')
    b.box(0,.327,2.72,2.99,.05,.026,'lamp')
    b.part('Tall display windows and fine metal mullions')
    for h in (.762,1.15):
        b.box(1.005,.163,h,.924,.122,.037,'wood')
        for i in range(7):
            height=.19+.043*((i+int(h*10))%4)
            x=.635+.118*i
            b.box(x,.18,h+height/2,.084,.056,height,['clay','blue','page','spruce'][i%4])
            b.box(x,.211,h+.066,.078,.012,.026,'lamp')
    b.part('Books on walnut shelves')
    # A shallow suspended flower box stays close to the wall.
    b.box(-.52,.261,.582,1.89,.289,.334,'bronze')
    b.box(-.52,.269,.754,1.945,.332,.053,'oak')
    b.box(-.52,.278,.787,1.793,.26,.033,'soil')
    for h in (.49,.56,.63):
        b.box(-.52,.413,h,1.84,.022,.044,'cedar')
    for i in range(11):
        x=-1.314+.156*i
        h=.828+.088*(i%3)
        b.panel([(x-.095,.793),(x-.079,h+.048),(x+.024,.826),(x+.068,h+.068),
                 (x+.119,h+.016),(x+.077,.793)],.32,.083,'fern' if i%2 else 'leaf')
        b.bar((x,.358,.78),(x,.358,h+.099),.009,'shade',5)
        b.bar((x,.35,h+.101),(x,.409,h+.101),.057,'poppy' if i%3 else 'yellow',6)
    b.part('Window box with autumn flowers')


entrance()
plaques()
upper()
gallery()
# Studio copy of one interchangeable sign in position over the entrance.
label=next(m for m in modules if m.name=='LettersSL')
for source in list(label.group.objects):
    obj=source.copy()
    obj.location-=label.origin
    obj.location.z+=3.021
    scene.collection.objects.link(obj)
bpy.ops.object.camera_add(location=(4.6,-19,5.3))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=13.65
for pos,power in [((-5,-6,8),775),((6,-5,3),425)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    bpy.context.object.data.energy=power
    bpy.context.object.data.size=6
for obj in scene.objects:
    if obj.type in ('LIGHT','CAMERA'):
        obj.rotation_euler=(Vector((0,0,2.73))-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.select_all(action='DESELECT')
if blend:
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.region_3d.view_perspective='CAMERA'
    blend.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

# One vertex-coloured draw per module, including all lettering. Keep the
# editable objects, live typography and studio lighting out of the web file.
mat=bpy.data.materials.new('Campus facade palette')
if not mat.node_tree:
    mat.use_nodes=True
tint=mat.node_tree.nodes.new('ShaderNodeVertexColor')
tint.layer_name='Finish'
bs=mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.71
mat.node_tree.links.new(tint.outputs['Color'],bs.inputs['Base Color'])
graph=bpy.context.evaluated_depsgraph_get()
for b in modules:
    verts,faces,colours=[],[],[]
    for obj in b.group.objects:
        ob=obj.evaluated_get(graph)
        m=ob.to_mesh()
        start=len(verts)
        # Letter inserts and their door share an origin for camera occlusion.
        at=Vector((0,0,3.021 if b.name.startswith('Letters') else 0))
        verts.extend([(ob.matrix_world@p.co)-b.origin+at for p in m.vertices])
        for poly in m.polygons:
            faces.append([start+i for i in poly.vertices])
            colours.append(tuple(m.materials[poly.material_index].diffuse_color))
        ob.to_mesh_clear()
    mesh=bpy.data.meshes.new(b.name)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(mat)
    mesh.update()
    layer=mesh.color_attributes.new(name='Finish',type='BYTE_COLOR',domain='CORNER')
    for poly,colour in zip(mesh.polygons,colours):
        for i in poly.loop_indices:
            layer.data[i].color=colour
    obj=bpy.data.objects.new(b.name,mesh)
    scene.collection.objects.link(obj)
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',check_existing=False,
    use_selection=True,export_vertex_color='ACTIVE',export_materials='EXPORT',export_normals=True,
    export_animations=False,export_texcoords=False,export_lights=False,export_cameras=False,
    export_copyright='Original, illustrative campus frontages for UTSC Digital Twin')
print('Saved',out,out.stat().st_size,'bytes')
