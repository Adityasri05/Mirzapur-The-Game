"""Validate the game skeleton on a GLB, optionally reimport it in cloud Blender."""
from pathlib import Path
import json
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = ROOT / "public/assets/models/walker.glb"


def rig(path):
    with path.open("rb") as stream:
        magic, version, size, count, kind = struct.unpack("<4sIII4s", stream.read(20))
        if (magic, version, size, kind) != (b"glTF", 2, path.stat().st_size, b"JSON"):
            raise ValueError(f"{path} has an invalid GLB header")
        data = json.loads(stream.read(count))
    nodes = data["nodes"]
    skin, = data["skins"]
    parents = {child: i for i, node in enumerate(nodes) for child in node.get("children", [])}
    joints = set(skin["joints"])
    links = {nodes[i]["name"]: nodes[parents[i]]["name"] if parents.get(i) in joints else None
             for i in joints}
    if len(links) != 55 or len(joints) != len(links):
        raise ValueError(f"{path} needs 55 distinct named bones")
    clips = {a["name"] for a in data["animations"] if a["channels"]}
    if not {"idle", "look_around", "walk", "wave"} <= clips:
        raise ValueError(f"{path} lacks the base clips")
    return links


def reimport(path, expected):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    objects = bpy.context.scene.objects
    armature, = [obj for obj in objects if obj.type == "ARMATURE"]
    bones = {bone.name: bone.parent.name if bone.parent else None for bone in armature.data.bones}
    bodies = [obj for obj in objects if obj.type == "MESH" and obj.find_armature() == armature]
    if bones != expected or not bodies or any(not mesh.data.vertices for mesh in bodies):
        raise ValueError(f"{path} failed Blender skin or hierarchy validation")


if __name__ == "__main__":
    expected = rig(REFERENCE)
    cloud = "bpy" in sys.modules
    paths = sys.argv[sys.argv.index("--") + 1:] if cloud else sys.argv[1:]
    if not paths:
        raise SystemExit("Supply one or more GLBs")
    for name in paths:
        path = Path(name).resolve()
        if rig(path) != expected:
            raise ValueError(f"{path} differs from the walker joint hierarchy")
        if cloud:
            reimport(path, expected)
        print(path.name, "hierarchy and clips OK", "Blender reimport OK" if cloud else "metadata only")
