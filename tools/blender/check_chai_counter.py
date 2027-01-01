"""Re-import the authored GLB into a clean Blender scene to check size and form.
Run from repository root with blender -b -t 4 --python tools/blender/check_chai_counter.py.
"""
from pathlib import Path
from mathutils import Vector
import bpy,json
root=Path(__file__).resolve().parents[2]
file=root/'public/assets/models/chai_counter.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(file))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
assert len(meshes)<=10 and len(meshes)>=7, len(meshes)
triangles=sum(sum(len(poly.vertices)-2 for poly in o.data.polygons) for o in meshes)
assert 0<triangles<20000, triangles
bounds=[o.matrix_world @ Vector(corner) for o in meshes for corner in o.bound_box]
lo=[min(v[i] for v in bounds) for i in range(3)]
hi=[max(v[i] for v in bounds) for i in range(3)]
# Chai-counter origin is the top of the existing counter, not ground.
assert -2.16<lo[0]<-.9 and 1.5<hi[0]<2.16,(lo,hi)
assert -.59<lo[1] and hi[1]<.59,(lo,hi)
assert -.015<lo[2]<.08 and .4<hi[2]<.8,(lo,hi)
assert file.stat().st_size<650000
print('MIRZAPUR_ROUNDTRIP_PASS',json.dumps({'meshes':len(meshes),'triangles':triangles,'bounds_min':lo,'bounds_max':hi,'bytes':file.stat().st_size}))
