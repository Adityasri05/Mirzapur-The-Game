"""Run in a new, empty UE5 editor level with Python Editor Script Plugin enabled."""
import json
from pathlib import Path
import unreal

rows = json.loads(Path(__file__).with_name("layout.json").read_text(encoding="utf8"))
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
cube = unreal.load_asset("/Engine/BasicShapes/Cube.Cube")
if not cube:
    raise RuntimeError("Engine cube unavailable")
if any(a.get_actor_label().startswith("MZ_") for a in actors.get_all_level_actors()):
    raise RuntimeError("Use a fresh level to avoid duplicating an existing layout")
with unreal.ScopedEditorTransaction("Import Mirzapur blockout"):
    for row in rows:
        obj = actors.spawn_actor_from_object(cube, unreal.Vector(*row["location"]))
        obj.set_actor_label("MZ_" + row["id"])
        obj.set_actor_scale3d(unreal.Vector(*row["scale"]))
        obj.set_folder_path("Mirzapur/" + row["id"].split("_")[0])
