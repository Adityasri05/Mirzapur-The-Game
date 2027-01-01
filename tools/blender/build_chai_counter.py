"""Original, procedural Blender art for Mirzapur's chai counter.

Run from repo root: blender -b -t 4 --python tools/blender/build_chai_counter.py
Creates a source .blend and a web-ready GLB. No third-party downloads.
Coordinates are Blender Z-up, +Y points toward the front (-Z in Three.js).
"""
import bpy
import math
from mathutils import Vector
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/models/chai_counter.glb"
MASTER = ROOT / "art/blender/chai_counter.blend"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1

def material(name, rgb, metal=0, rough=.55):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb,1)
    mat.use_nodes=True
    bs=mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(*rgb,1)
    bs.inputs["Metallic"].default_value=metal
    bs.inputs["Roughness"].default_value=rough
    return mat

brass=material("Warm hammered brass",(.43,.24,.065),.8,.35)
darkbrass=material("Patina seams",(.22,.115,.033),.68,.50)
steel=material("Brushed steel",(.47,.53,.55),.86,.35)
darksteel=material("Oxidized steel",(.10,.12,.13),.70,.52)
wood=material("Blackened wooden handle",(.055,.038,.025),0,.76)
clay=material("Terracotta unglazed kulhad",(.47,.22,.105),0,.85)
clay2=material("Terracotta warm rim",(.61,.31,.155),0,.82)
tea=material("Chai",(.41,.25,.13),0,.38)
cream=material("Cream enamel",(.73,.68,.49),.08,.60)
blue=material("Faded teal enamel",(.035,.22,.19),.2,.45)
pieces=[]
def add(obj,name,mat,smooth=False):
    obj.name=name
    obj.data.materials.append(mat)
    if smooth:
        for face in obj.data.polygons: face.use_smooth=True
    pieces.append(obj);return obj
def revolve(name, profile, loc, mat, n=28):
    # Includes all interior rings when a hollow vessel is desired.
    vs=[(r*math.cos(2*math.pi*i/n)+loc[0],r*math.sin(2*math.pi*i/n)+loc[1],z+loc[2]) for r,z in profile for i in range(n)]
    faces=[]
    for j in range(len(profile)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n;c=(j+1)*n+(i+1)%n;d=(j+1)*n+i
            faces.append((a,b,c,d))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
    return add(obj,name,mat,True)
def bezier(name, points, radius, mat, resolution=5):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.resolution_u=resolution
    curve.bevel_depth=radius;curve.bevel_resolution=2
    spl=curve.splines.new('BEZIER');spl.bezier_points.add(len(points)-1)
    for bp,co in zip(spl.bezier_points,points):
        bp.co=co;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
    obj=bpy.data.objects.new(name,curve);scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')
    return add(bpy.context.object,name,mat,True)
def cylinder(name, r, depth, p, mat, n=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=depth,location=p)
    return add(bpy.context.object,name,mat,True)
def box(name,p,scale,mat,bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p);obj=bpy.context.object;obj.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=obj.modifiers.new('Rounded edge','BEVEL');mod.width=bevel;mod.segments=2
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return add(obj,name,mat)

# Counter's stove is at X=-0.95; its top is 0.24m above this
# local origin (the existing flame stays in the runtime scene).
kx=-.95; ky=0; base=.25
revolve("Kettle pressed body",[(.001,0),(.135,0),(.165,.025),(.177,.085),(.179,.16),(.155,.23),(.11,.259),(.10,.268),(.001,.268)],(kx,ky,base),brass,32)
revolve("Kettle foot seam",[(.13,.008),(.16,.013),(.164,.019),(.145,.024)],(kx,ky,base),darkbrass,32)
revolve("Kettle lid",[(.001,.267),(.111,.267),(.122,.277),(.102,.288),(.06,.297),(.001,.300)],(kx,ky,base),brass,32)
revolve("Kettle knob",[(.01,.30),(.023,.306),(.025,.322),(.014,.334),(.001,.334)],(kx,ky,base),wood,20)
bezier("Curved pouring spout",[(kx+.13,ky,.34),(kx+.23,ky,.38),(kx+.30,ky,.46),(kx+.34,ky,.54)],.035,brass,8)
# Dark narrow mouth at the tip makes the spout read as a vessel, not a solid rod.
mouth=cylinder("Spout lip",.040,.012,(kx+.34,ky,.54),darkbrass,24)
mouth.rotation_euler[1]=math.radians(24)
bezier("Handle metal frame",[(kx-.155,ky,.41),(kx-.20,ky,.55),(kx-.14,ky,.66),(kx,ky,.69),(kx+.13,ky,.65),(kx+.16,ky,.50)],.015,darkbrass,7)
bezier("Wooden handle grip",[(kx-.115,ky,.665),(kx,ky,.69),(kx+.105,ky,.666)],.025,wood,5)
# Rivets and tightening brackets.
for px in [-.147,.145]:
    cylinder("Handle fastener",.021,.015,(kx+px,ky,.475),darksteel,16)

# Steel milk vessel with a deep hollow, rolled rim and practical bail.
px=-.18; py=-.05
revolve("Milk pot hollow",[(.001,0),(.115,0),(.13,.015),(.132,.20),(.142,.23),(.142,.242),(.128,.242),(.119,.222),(.11,.025),(.001,.025)],(px,py,.01),steel,28)
bezier("Milk pot bail",[(px-.13,py,.20),(px-.145,py,.33),(px,py,.39),(px+.145,py,.33),(px+.13,py,.20)],.010,darksteel,6)

# Serving tray and three terracotta cups, one enamel cup, all modeled hollow.
box("Rolled steel tea serving tray",(1.04,-.1,.025),(.92,.37,.04),steel,.018)
for sx in [.58,1.50]:
    box("Tray long rim",(sx,-.1,.055),(.018,.37,.05),steel,.006)
for sy in [-.28,.08]:
    box("Tray short rim",(1.04,sy,.055),(.90,.016,.05),steel,.006)
for index,(x,y) in enumerate([(.76,-.1),(1.04,-.10),(1.31,-.1)]):
    z=.05
    revolve("Kulhad %d hollow"%index,[(.001,0),(.045,0),(.049,.02),(.055,.05),(.063,.13),(.068,.145),(.068,.151),(.061,.151),(.057,.14),(.048,.025),(.001,.025)],(x,y,z),clay if index%2==0 else clay2,24)
    for h,r in [(.025,.050),(.061,.057),(.102,.063)]:
        revolve("Kulhad wheel throwing ridge",[(r-.001,h),(r+.0015,h+.002),(r,h+.004)],(x,y,z),clay2,24)
    if index==1:
        cylinder("Chai inside kulhad",.057,.002,(x,y,z+.126),tea,24)
# A small worn enamel cup and open steel spoon, placed clear of the tray.
revolve("Enamel cup",[(.001,0),(.068,0),(.073,.015),(.073,.139),(.077,.143),(.077,.149),(.068,.149),(.066,.11),(.062,.008),(.001,.008)],(1.83,-.10,.008),cream,24)
bezier("Enamel handle",[(1.90,-.1,.12),(1.97,-.1,.12),(1.99,-.1,.075),(1.94,-.1,.04),(1.90,-.1,.04)],.009,blue,5)

# Save one joined mesh per material (few draw calls, all source geometry still
# reproducible by this script). Remove degenerate end-ring averaging artifacts.
groups={}
for obj in pieces:
    key=obj.data.materials[0].name
    groups.setdefault(key,[]).append(obj)
for key,objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join()
    o=bpy.context.object;o.name=key
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.00005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
scene.camera=None
MASTER.parent.mkdir(parents=True,exist_ok=True)
OUT.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(MASTER))
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
stats={"objects":sum(o.type=='MESH' for o in scene.objects),"triangles":sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in scene.objects if o.type=='MESH'),"bytes":OUT.stat().st_size}
print("MIRZAPUR_ASSET",json.dumps(stats))
assert stats["triangles"] < 20000,stats
assert stats["bytes"] < 650000,stats
