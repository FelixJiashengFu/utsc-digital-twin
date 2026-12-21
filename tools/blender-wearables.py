"""Five original campus accessories, modelled in Blender 5.2.

blender --background --factory-startup --python tools/blender-wearables.py
Use -- --blend path/to/new-file.blend for an editable accessory display.
The origin is midway between the ears, level with the eyes. All dimensions
below are millimetres for one standard fit, with +Y up and +Z forward.
"""
from collections import defaultdict
from importlib.util import module_from_spec, spec_from_file_location
from math import cos,sin,pi,tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix,Vector

sys.dont_write_bytecode=True
spec=spec_from_file_location('people',Path(__file__).with_name('blender-people.py'))
kit=module_from_spec(spec)
spec.loader.exec_module(kit)
scene=kit.scene
basis=Matrix.Rotation(pi/2,3,'X')
parts=kit.cast=type('Components',(),{'batches':defaultdict(list)})()
profile,shape,cord,oval=kit.profile,kit.shape,kit.cord,kit.oval
ink,navy,petrol,blue='111825','122C52','116069','276DB0'
silver,mint,cream,sky='B7CAD1','58EFDD','FDF0D5','7EBEEE'
rust,pumpkin,tomato,red='A62F25','F67A32','F4482F','A11C28'
brass,gold,sun='B67520','E7AE3F','FFD779'


def line(path,w,tint,n=6,loop=False,ref=None):
    cord(path,w,tint,n=n,loop=loop,ref=ref)


def ring(y,w,d,lean=0,x=0,z=0,n=44):
    return oval(x,y,z,w,d,n,lean=lean)


def grad():
    # Pleated skull cap, woven band and piping, with double mortarboard edges.
    profile([ring(y,w,d,l) for y,w,d,l in [(17,87,106,22),(18,94,114,22),
        (33,96,116,19),(65,97,117,10),(104,84,100,3),(126,73,85,0)]],navy)
    profile([ring(y,w,d,l) for y,w,d,l in [(17,93,113,22),(20,96,116,22),
        (35,98,118,21),(39,95,115,21)]],ink)
    line(ring(34,98,118,21),1.6,brass,loop=True,ref=(0,1,0))
    for i in range(12):
        a=i*tau/12
        line([(w*sin(a),h+l*cos(a),d*cos(a)) for w,d,h,l in
              [(97,117,36,21),(97,117,65,10),(84,100,104,3),(73,85,126,0)]],1,ink)
    for level,tone,half,h in [(124,ink,191,3),(127.4,blue,192,1.4),(131,navy,193,3.2)]:
        profile([[(0,y,d),(d,y,0),(0,y,-d),(-d,y,0)] for y,d in
                 [(level-h,half-2),(level-h+1,half),(level+h-1,half),(level+h,half-2)]],tone)
    shape((0,136,0),(11,5,11),brass,n=14,exp=1)
    for i in (-1,1):
        line([(0,136,0),(33,137,27+i*1.7),(87,137,62+i*1.6),(115,136,80+i*1.6),
              (123+i*1.5,130,84),(125+i*1.5,119,85),(126+i*1.5,86,85)],
             1.65,gold if i>0 else sun)
    shape((126,82,85),(6,9,6),gold,exp=.65,n=10)
    for i,a in enumerate(kit.angles(14)):
        line([(126+w*sin(a),h,85+w*cos(a)) for h,w in
              [(80,3),(68,5),(55,5),(10+2*sin(a*4),9)]],
             [1.1,2,2,2.4],(brass,gold,sun)[i%3],n=5)
    for h in (75,71):
        line([(126,h-1.4,85),(126,h+1.4,85)],7.8,brass,n=12)


def knit():
    # Alternating cables, folded cuff, two-tone pom and mountain label.
    courses=[(14,94,117,22,-3),(46,100,122,20,-4),(71,101,121,10,-8),
             (104,92,112,4,-13),(127,73,90,0,-19),(145,45,62,0,-23),
             (153,20,31,0,-25)]
    profile([ring(h,w,d,l,z=z) for h,w,d,l,z in courses],petrol)
    for i,t in enumerate(kit.angles(32)):
        line([(w*sin(t+.025*sin(j*2)),h+l*cos(t),z+d*cos(t+.025*sin(j*2)))
              for j,(h,w,d,l,z) in enumerate(courses[1:])],
             [2,3,3,3,2,1.2],'2B8784' if i%2 else '1B7474',n=5)
    profile([ring(h,w,d,l,z=-3) for h,w,d,l in [(12,95,116,22),
             (13,99,119,22),(20,103,124,22),(48,105,127,20),(54,100,122,20)]],rust)
    for h,w,d,col in [(18,102,123,pumpkin),(24,103,124,cream),(30,104,125,cream),
                      (46,105,127,pumpkin)]:
        line(ring(h,w,d,21,z=-3),2,col,loop=True,ref=(0,1,0))
    shape((0,55,123),(24,17,3),ink,n=12)
    line([(-16,46,127),(-4,64,127),(8,46,127)],1.7,cream)
    line([(0,54,127),(6,61,127),(15,47,127)],1.7,pumpkin)
    shape((0,166,-26),(30,28,31),cream,n=20,exp=1)
    for i,a in enumerate(kit.angles(12)):
        line([(25*sin(a),151,25*cos(a)-26),(29*sin(a),167,29*cos(a)-26),
              (17*sin(a+.25),185,17*cos(a+.25)-26),(0,192,-26)],
             [3,4,4,2],('FEDDAE','FFF5E9')[i%2],n=6)


def arch(tint,w=13,h=140):
    line([(103*sin(t),h*cos(t),-9+9*cos(t)) for t in
          kit.np.linspace(-1.57,1.57,33)],(w,6),tint,n=12,ref=(0,0,1))


def audio():
    arch(ink,18,142)
    for s in (-1,1):
        line([(108*sin(t),148*cos(t),s*10-9+9*cos(t)) for t in
              kit.np.linspace(-1.39,1.39,28)],2.8,mint)
        def disc(a,b,r,color):
            line([(s*a,-21,-9),(s*b,-21,-9)],(r*1.12,r),color,n=24,ref=(0,1,0))
        shape((s*89,-21,-9),(25,60,48),ink,exp=.73,n=18)
        disc(97,110,46,silver)
        disc(109,120,47,petrol)
        disc(119,124,39,mint)
        disc(123,128,33,navy)
        for i,d in enumerate((8,17,27,19,11)):
            z=-25+i*8
            line([(129*s,-21-d,z),(129*s,-21+d,z)],2.5,sun,n=6)
        line([(118*s,-8,32),(123*s,21,20),(113*s,38,-2),(101*s,49,-9)],
             (6,4),silver,ref=(0,0,1))
        shape((119*s,-8,32),(5,8,7),ink,n=10,exp=1)
        line([(108*s,9,-8),(104*s,27,-8)],(14,9),pumpkin,n=12,ref=(0,0,1))


def shades():
    # Swept frames and bevelled solid lenses, with asymmetrical sun reflections.
    for s in (-1,1):
        def outline(rx,ry,d):
            row=[]
            for t in kit.angles(32):
                x=33+rx*kit.powers(sin(t),.72)
                h=ry*kit.powers(cos(t),.72)+.09*(x-33)-2
                row.append((x*s,h,122-.235*(x-8)+d))
            return row
        profile([outline(27,18,d) for d in (-2,1)],'0E293E')
        line(outline(28,19,0),3.5,ink,n=8,loop=True,ref=(0,0,1))
        line(outline(25.6,17.2,1.8),.85,'287593',loop=True,ref=(0,0,1))
        line([(25*s,12,121),(14*s,-3,124)],1.6,sky)
        line([(32*s,10,120),(24*s,-2,122)],.75,'8DB9B6')
        line([(59*s,7,110),(69*s,7,103),(79*s,6,70),(84*s,3,7),(80*s,-10,-14)],
             [3,4,3,2.6,2],ink)
        shape((62*s,7,111),(4,3,2),gold,n=8,exp=.6)
    line([(-7,6,122),(0,9,124),(7,6,122)],2,brass,n=8)
    line([(-21,14,119),(-11,17,122),(0,19,125),(11,17,122),(21,14,119)],1.8,gold,n=6)


def maple():
    arch(red,9,139)
    line([(103*sin(a),144*cos(a),4) for a in kit.np.linspace(-1.53,1.53,31)],
         1.8,brass)
    # Pairs of lacquered autumn leaves, cut as real silhouettes.
    outline=[(0,39),(7,23),(13,29),(11,10),(23,19),(24,10),(35,11),
             (30,1),(36,-2),(16,-16),(20,-23),(2,-20),(1,-29)]
    leaf=outline+[(-x,y) for x,y in reversed(outline[1:])]
    for s in [-1,1]:
        base=Vector((s*82,113,8))
        rot=Matrix.Rotation(-s*.46,3,'Z')
        def pt(x,y,d):
            return base+rot@Vector((x,y,d))
        line([(67*s,100,1),base],4.4,gold)
        profile([[pt(x,y,z) for x,y in leaf] for z in (-2,2)],tomato if s==1 else red)
        line([pt(0,-27,2),pt(0,29,2)],1.2,sun)
        for i in [-1,1]:
            line([pt(0,-10,2),pt(23*i,5,2)],1,sun,n=5)
        shape((s*76,93,15),(6,6,6),gold,n=8,exp=1)
    line([(0,136,-3),(0,155,2)],5,gold,n=8)
    shape((0,161,2),(11,10,9),sun,n=12,exp=1)

# One draw per accessory. The flat base colour respects the same lighting and
# shadows as the campus rigs. No separate textures or fonts need to be loaded.
palette=bpy.data.materials.new('Campus accessories')
if not palette.node_tree:
    palette.use_nodes=True
nt=palette.node_tree
colour=nt.nodes.new('ShaderNodeVertexColor')
colour.layer_name='Finish'
bs=nt.nodes.get('Principled BSDF')
bs.inputs['Roughness'].default_value=.65
nt.links.new(colour.outputs['Color'],bs.inputs['Base Color'])
models=[]
for design in (grad,knit,audio,shades,maple):
    design()
    verts,faces,finishes=[],[],[]
    for src,_,shade in parts.batches.pop('CampusDetails'):
        offset=len(verts)
        verts.extend(basis@(v.co*.001) for v in src.vertices)
        faces.extend(tuple(j+offset for j in p.vertices) for p in src.polygons)
        finishes.extend([kit.linear(shade)]*len(src.vertices))
        bpy.data.meshes.remove(src)
    mesh=bpy.data.meshes.new(design.__name__)
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(palette)
    mesh.update()
    field=mesh.color_attributes.new(name='Finish',type='BYTE_COLOR',domain='POINT')
    for p,rgba in zip(field.data,finishes):
        p.color=rgba
    for poly in mesh.polygons:
        poly.use_smooth=True
    obj=bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(obj)
    models.append(obj)

out=kit.GUIDES/'campus-wearables.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',check_existing=False,
    export_vertex_color='ACTIVE',export_materials='EXPORT',export_normals=True,
    export_animations=False,export_texcoords=False,export_lights=False,export_cameras=False,
    export_copyright='Original accessories for UTSC Digital Twin')
print(out,out.stat().st_size,'bytes')

# Separate studio positions in the editable scene only.
for obj,(x,h) in zip(models,[(-.36,.06),(.025,.06),(.343,.063),(-.222,-.125),(.18,-.174)]):
    obj.location.x=x
    obj.location.z=h
    obj.rotation_euler.z=.24
scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.render.resolution_x=2000
scene.render.resolution_y=960
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Overcast studio')
scene.world.color=(.64,.7,.79)
bpy.ops.object.camera_add(location=(0,-2,.5))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=1.19
for pt,power in [((-.7,-1,1.15),25),((.75,-.4,.24),9),((.3,.6,.8),19)]:
    bpy.ops.object.light_add(type='AREA',location=pt)
    bpy.context.object.data.energy=power
    bpy.context.object.data.size=.85
for ob in scene.objects:
    if ob.type in {'CAMERA','LIGHT'}:
        ob.rotation_euler=(Vector((0,0,.03))-ob.location).to_track_quat('-Z','Y').to_euler()
if kit.blend:
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='VERTEX'
            view.region_3d.view_perspective='CAMERA'
    kit.blend.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(kit.blend),compress=True)
