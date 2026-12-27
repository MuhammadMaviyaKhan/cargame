"""Assemble all Parkshift vehicles in one editable Blender scene."""
import json
from pathlib import Path

import bpy
from mathutils import Vector


PROJECT = Path.cwd()
ART = PROJECT / "assets/blender"
ROLES = {"Playable": 0, "Traffic": 3, "Parked": 4}


def collection(name, parent):
    result = bpy.data.collections.new(name)
    parent.children.link(result)
    return result


def place(obj, target):
    target.objects.link(obj)
    for original in tuple(obj.users_collection):
        if original != target:
            original.objects.unlink(obj)


def import_vehicle(record, parent, index):
    model = record["model"]
    file = ART / "aurum.glb" if model == "aurum" else ART / "fleet" / f"{model}.glb"
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(file))
    objects = [item for item in bpy.data.objects if item not in before]
    top = {obj.name.split(".")[0]: obj for obj in objects if obj.parent is None}
    name = record["label"].replace("-", " ").title() if record["role"] != "Playable" else record["label"]
    target = collection(name, parent)
    rig = bpy.data.objects.new(name, None)
    target.objects.link(rig)
    rig.empty_display_size = .22
    rig["source"] = ("MMC Works, CC BY 4.0" if model == "aurum" else
                     "Comrade1280, CC BY 4.0 or Raphael Gonçalves, CC0 1.0. See fleet manifest.")
    for obj in objects:
        place(obj, target)
    body = top["Body"]
    body.parent = rig
    body.name = model + " · Body"
    if model != "aurum":
        body.scale = (record["width"], record["length"], record["height"])
        body.location.z = record["bodyLift"]
    else:
        top["Cockpit_Steer"].parent = rig

    for wheel_index, wheel_name in enumerate(("Wheel_00", "Wheel_01", "Wheel_20", "Wheel_21")):
        side = -1 if wheel_index % 2 == 0 else 1
        front = -1 if wheel_index < 2 else 1
        if model == "aurum":
            original = top["Wheel"]
            wheel = original if wheel_index == 0 else original.copy()
            if wheel_index:
                target.objects.link(wheel)
            wheel.scale.x = side
        else:
            wheel = top[wheel_name]
            wheel.scale = (record["tireWidth"], record["radius"], record["radius"])
        wheel.parent = rig
        wheel.location = (side * record["track"], front * record["axle"], record["radius"])
        wheel.name = model + " · " + ("Front" if front < 0 else "Rear") + (" L" if side > 0 else " R")
    rig.location = (4.8 * (index % 4), 7.2 * (ROLES[record["role"]] + index // 4), 0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    layout = json.loads((ART / "fleet/garage-layout.json").read_text(encoding="utf-8"))
    for role in ROLES:
        group = collection(role, scene.collection)
        for index, model in enumerate(row for row in layout if row["role"] == role):
            import_vehicle(model, group, index)
    readme = bpy.data.texts.new("Fleet information")
    readme.write("PARKSHIFT 3D vehicle workshop\n\n"
                 "Each car has a body and four separable wheels. Each collection is independently editable.\n"
                 "Meters, Blender -Y forward. Cars are displayed on a grid for inspection.\n"
                 "See ASSET_LICENSES.md and assets/blender/fleet/manifest.json for original artists and changes.\n")
    bpy.ops.object.select_all(action="DESELECT")
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                region = area.spaces.active.region_3d
                region.view_location = (7.2, 16.9, 0)
                region.view_distance = 42
                region.view_rotation = Vector((-.35, .55, -.74)).to_track_quat("-Z", "Y")
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(ART / "parkshift-fleet.blend"), compress=True)


if __name__ == "__main__":
    main()
