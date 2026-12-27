"""Prepare licensed Parkshift source assets in Blender's background mode."""
import argparse
import json
import re
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


PROPS = {
    "barrier": ("concrete_road_barrier_02", 2400),
    "lamp": ("street_lamp_01", 1500),
    "bench": ("painted_wooden_bench", 1200),
    "apartments": ("modular_urban_apartments_facade", 6500),
    "broadleaf": ("tree_small_02", 14500),
    "flowers": ("flower_empodium", 3800),
    "boulder": ("boulder_01", 4800),
    "moss-rocks": ("rock_moss_set_01", 1000),
}


def paths():
    tail = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--asset", choices=("all", "aurum", *PROPS), default="all")
    parser.add_argument("--inspect", action="store_true")
    return parser.parse_args(tail)


def clean_import(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.ops.import_scene.gltf(filepath=str(source), merge_vertices=False)
    bpy.context.view_layer.update()
    return [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def bounds(objects):
    points = [obj.matrix_world @ Vector(p) for obj in objects for p in obj.bound_box]
    lower = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    upper = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    return lower, upper


def lod_parts(objects):
    tagged = [(obj, re.search(r"lod[_ .-]?(\d+)", obj.name, re.I)) for obj in objects]
    levels = [int(match.group(1)) for _, match in tagged if match]
    if not levels:
        return objects
    coarsest = max(levels)
    return [obj for obj, match in tagged if match and int(match.group(1)) == coarsest]


def isolate(objects):
    for obj in objects:
        transform = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = transform
    for obj in tuple(bpy.context.scene.objects):
        if obj not in objects:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()


def budget(objects, target):
    total = sum(triangles(obj) for obj in objects)
    if total <= target:
        return
    ratio = target / total
    for obj in objects:
        count = triangles(obj)
        if count < 80:
            continue
        modifier = obj.modifiers.new("Web mesh reduction", "DECIMATE")
        modifier.ratio = min(1, max(48 / count, ratio))
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def ground_origin(objects):
    lower, upper = bounds(objects)
    center = (lower + upper) * .5
    offset = Matrix.Translation((-center.x, -center.y, -lower.z))
    for obj in objects:
        obj.matrix_world = offset @ obj.matrix_world
    bpy.context.view_layer.update()


def weld_scan(obj):
    # The exported photogrammetry mesh duplicates vertices along seams.
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=.0001)
    mesh.to_mesh(obj.data)
    mesh.free()


def show_inventory(name, objects):
    for obj in objects[:100]:
        lower, upper = bounds([obj])
        midpoint = (lower + upper) * .5
        print(name, obj.name, triangles(obj),
              tuple(round(v, 3) for v in midpoint),
              tuple(round(v, 3) for v in upper - lower))


def component(name):
    parent = bpy.data.objects.get(name)
    if parent is None:
        raise RuntimeError(f"Missing licensed module {name}")
    return [obj for obj in (parent, *parent.children_recursive) if obj.type == "MESH"]


def facade_parts(target):
    options = {
        "ApartmentEntry": "wall_door_centered_large_01",
        "ApartmentWindow": "wall_window_centered_double_03",
        "ApartmentCornice": "cornice_standard_standard_01",
    }
    groups = [(name, component(source)) for name, source in options.items()]
    objects = list(dict.fromkeys(obj for _, members in groups for obj in members))
    isolate(objects)
    budget(objects, target)
    for name, members in groups:
        ground_origin(members)
        anchor = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(anchor)
        for obj in members:
            transform = obj.matrix_world.copy()
            obj.parent = anchor
            obj.matrix_world = transform
    bpy.context.view_layer.update()
    return objects


def tree_parts(objects):
    isolate(objects)
    for obj in objects:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.separate(type="MATERIAL")
        bpy.ops.object.mode_set(mode="OBJECT")
    parts = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    roles = {"trunk": [], "branches": [], "leaves": []}
    for part in parts:
        material = part.material_slots[part.data.polygons[0].material_index].material.name
        for role, members in roles.items():
            if role in material:
                members.append(part)
                break
    if not all(roles.values()):
        raise RuntimeError("Tree Small 02 should have bark, branches, and leaves")
    for role, count in (("trunk", 3400), ("branches", 5600), ("leaves", 42000)):
        budget(roles[role], count)
    ground_origin(parts)
    return parts


def prepare(name, root, output, inspect):
    if name == "aurum":
        source = root / "assets/source/vehicle.glb"
    else:
        identifier, _ = PROPS[name]
        source = root / "assets/source/polyhaven" / identifier / f"{identifier}_1k.gltf"
    objects = clean_import(source)
    if not objects:
        raise RuntimeError(f"{name} imported without any meshes")
    if inspect:
        show_inventory(name, objects)
        return None
    if name == "aurum":
        missing = {"Body", "Wheel", "Cockpit_Steer"} - set(bpy.data.objects.keys())
        if missing:
            raise RuntimeError(f"Missing original sedan anchors: {sorted(missing)}")
    elif name == "apartments":
        objects = facade_parts(PROPS[name][1])
    elif name == "broadleaf":
        objects = tree_parts(objects)
    elif name == "moss-rocks":
        objects = [bpy.data.objects[f"rock_moss_set_01_rock{i:02}"] for i in (1, 3, 6)]
        isolate(objects)
        budget(objects, PROPS[name][1] * len(objects))
        for index, obj in enumerate(objects, 1):
            obj.name = f"MossRock{index}"
    else:
        objects = component("flower_empodium_a_LOD0") if name == "flowers" else lod_parts(objects)
        isolate(objects)
        if name == "boulder":
            for obj in objects:
                weld_scan(obj)
        budget(objects, PROPS[name][1])
        ground_origin(objects)
    for obj in objects:
        obj.data.validate(verbose=False, clean_customdata=False)
        obj.data.update(calc_edges=True)
    result = output / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(result), export_format="GLB", export_yup=True,
        export_texcoords=True, export_normals=True, export_materials="EXPORT",
        export_animations=False, export_cameras=False, export_lights=False,
    )
    minimum, maximum = bounds(objects)
    return {
        "asset": name,
        "source": str(source.relative_to(root)).replace("\\", "/"),
        "output": str(result.relative_to(root)).replace("\\", "/"),
        "triangles": sum(triangles(o) for o in objects),
        "dimensions_m_blender_axes": [round(value, 4) for value in maximum - minimum],
        "meshes": [{"name": o.name, "polygons": len(o.data.polygons),
                    "uv_layers": len(o.data.uv_layers), "materials": len(o.material_slots)} for o in objects],
    }


def main():
    args = paths()
    root = args.root.resolve()
    output = root / "assets/blender"
    output.mkdir(parents=True, exist_ok=True)
    names = ("aurum", *PROPS) if args.asset == "all" else (args.asset,)
    result = [prepare(name, root, output, args.inspect) for name in names]
    if args.inspect:
        return
    manifest = output / "manifest.json"
    previous = json.loads(manifest.read_text("utf-8"))["assets"] if manifest.exists() and args.asset != "all" else []
    rows = {row["asset"]: row for row in previous}
    rows.update({row["asset"]: row for row in result})
    manifest.write_text(json.dumps({"blender": bpy.app.version_string, "assets": list(rows.values())}, indent=2) + "\n", "utf-8")
    for row in result:
        print(f"Parkshift asset {row['asset']}: {row['triangles']} triangles, {row['output']}")


if __name__ == "__main__":
    main()
