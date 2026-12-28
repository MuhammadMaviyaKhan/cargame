"""Build the Nightjar R from the licensed ParkShift Blender intermediates."""
import json
from math import cos, exp, pi, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
FLEET = ROOT / "assets/blender/fleet"


def material(name, rgb, roughness, metalness=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metalness
    return mat


def surface(name, vertices, faces, mat, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    data = bmesh.new()
    data.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(data, faces=list(data.faces))
    data.to_mesh(mesh)
    data.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def loft(name, sections, mat, parent=None):
    size = len(sections[0])
    ends = [tuple(reversed(range(size))), tuple(range((len(sections) - 1) * size, len(sections) * size))]
    sides = [(section + i, section + (i + 1) % size, section + (i + 1) % size + size, section + i + size)
             for section in range(0, (len(sections) - 1) * size, size) for i in range(size)]
    return surface(name, [point for ring in sections for point in ring], ends + sides, mat, parent)


def sculpt_shell(source, root):
    bpy.context.view_layer.objects.active = source
    bpy.ops.object.select_all(action="DESELECT")
    source.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="MATERIAL")
    bpy.ops.object.mode_set(mode="OBJECT")
    names = {"PaintAtlas": "BodyShell", "Glass": "Glass", "HeadlampAtlas": "Headlamps", "TaillampAtlas": "TailLamps"}
    parts = {}
    for obj in bpy.context.selected_objects:
        slot = obj.data.polygons[0].material_index
        mat = obj.data.materials[slot]
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        obj.name = names[mat.name]
        obj.parent = root
        parts[mat.name] = obj
        for vertex in obj.data.vertices:
            x, y, z = vertex.co
            fender = exp(-((abs(y) - .309) / .103) ** 2)
            shoulder = exp(-((z - .48) / .22) ** 4)
            side = min(1, max(0, (abs(x) - .19) / .22))
            vertex.co.x += (.072 if y > 0 else .054) * fender * shoulder * side * (1 if x > 0 else -1)
            # Give the nose a lower, wider stance without moving the wheel centers.
            vertex.co.z -= .047 * exp(-((y + .46) / .18) ** 2) * exp(-((z - .54) / .25) ** 4)
    return parts["TaillampAtlas"]


def aero(root):
    carbon = material("SatinComposite", (.025, .033, .042), .32, .3)
    alloy = material("SatinTitanium", (.17, .19, .21), .30, .76)
    paint = material("Paint", (.08, .24, .32), .25, .36)
    for side in (-1, 1):
        loft("Sill", [[(side*x, y, z) for x, z in
             [(width-.072, .155), (width-.009, .152), (width+.003, .176), (width-.018, .207), (width-.07, .198)]]
             for y, width in [(-.236, .433), (-.194, .478), (-.11, .484), (.11, .492), (.194, .502), (.239, .474)]],
             carbon, root)
        loft("WingStay", [[(side*x, y, z) for y, z in
             [(.361, .598), (.401, .599), (.454, .741), (.417, .755), (.391, .684)]] for x in (.210, .224)],
             alloy, root)
        loft("WingEndplate", [[(side*x, y, z) for y, z in
             [(.359, .742), (.383, .711), (.484, .735), (.516, .785), (.467, .792), (.379, .778)]]
             for x in (.459, .467)], paint, root)
    foil = [(-.060, .001), (-.045, .013), (-.004, .022), (.038, .019), (.061, .009),
            (.045, .003), (.008, .001), (-.044, -.007)]
    wing = loft("RearSpoiler", [[(x, .424 + y, .723 + .034 * (abs(x)/.466) ** 2 + z)
                for y, z in foil] for x in (-.466, -.41, -.24, 0, .24, .41, .466)], carbon, root)
    for face in wing.data.polygons[2:]:
        face.use_smooth = True
    loft("FrontSplitter", [[(x, y + offset, z) for offset, z in
         [(-.035, .164), (-.043, .181), (-.019, .205), (.047, .187), (.047, .164)]]
         for x, y in [(-.459, -.388), (-.382, -.455), (-.242, -.484), (0, -.490),
                      (.242, -.484), (.382, -.455), (.459, -.388)]], carbon, root)
    loft("RearDiffuser", [[(x, y, z) for y,z in [(.455,.167),(.504,.188),(.496,.248),(.424,.205)]]
         for x in (-.363, -.308, 0, .308, .363)], carbon, root)
    for x in (-.258, -.169, .169, .258):
        loft("DiffuserFin", [[(u, y, z) for y,z in [(.448,.163),(.514,.165),(.505,.188),(.459,.207)]]
             for u in (x-.004, x+.004)], carbon, root)


def rear_optics(tail, root):
    mesh = tail.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    specs = [
        ("BrakeLens", (.65, .015, .027), .558, [.125, .156, .187, .218, .249, .28, .303]),
        ("ReverseLens", (.55, .67, .75), .542, [.154, .179, .204, .229]),
        ("IndicatorLens", (.48, .19, .031), .564, [.278, .293, .308]),
    ]
    for name, color, z, widths in specs:
        mat = material(name, color, .22)
        for side in (-1, 1):
            vertices = []
            for x in widths:
                for offset in (-.004, .004):
                    px = side*x
                    pz = z + offset + .035*(x-.20)
                    point, _, _, _ = tree.ray_cast(Vector((px, .56, pz)), Vector((0, -1, 0)), .14)
                    vertices.append((px, point.y+.0016 if point else .475, pz))
            strip = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(widths)-1)]
            surface(name + ("Left" if side < 0 else "Right"), vertices,
                    strip if side > 0 else [face[::-1] for face in strip], mat, root)


def wheels():
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "assets/blender/aurum.glb"))
    imported = bpy.context.selected_objects[:]
    wheel = next(obj for obj in imported if obj.name == "Wheel")
    for obj in imported:
        if obj != wheel:
            bpy.data.objects.remove(obj, do_unlink=True)
    for vertex in wheel.data.vertices:
        x, y, z = vertex.co
        vertex.co = (x/.258, y/.344, z/.344)
    for mat in wheel.data.materials:
        if mat.name.startswith("MetalStainless"):
            mat.name = "Rim"
    wheel.name = "Wheel_01"
    for name in ("Wheel_00", "Wheel_20", "Wheel_21"):
        copy = wheel.copy()
        copy.name = name
        if name.endswith("0"):
            copy.scale.x = -1
        bpy.context.collection.objects.link(copy)
    enamel = material("CaliperEnamel", (.64, .065, .027), .3, .35)
    profile = [(-.59,.24),(-.62,.13),(-.60,-.08),(-.52,-.25),(-.38,-.32),
               (-.32,-.25),(-.40,-.10),(-.42,.02),(-.37,.20),(-.42,.28),(-.53,.30)]
    loft("Caliper", [[(x, y, z) for y,z in profile] for x in (.12, .34, .39)], enamel)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(FLEET / "vesper.glb"))
    source = bpy.data.objects["Body"]
    for obj in tuple(bpy.context.scene.objects):
        if obj != source:
            bpy.data.objects.remove(obj, do_unlink=True)
    source.name = "Base"
    root = bpy.data.objects.new("Body", None)
    bpy.context.collection.objects.link(root)
    tail = sculpt_shell(source, root)
    aero(root)
    rear_optics(tail, root)
    wheels()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in meshes:
        obj.data.calc_loop_triangles()
    path = FLEET / "manifest.json"
    manifest = [row for row in json.loads(path.read_text(encoding="utf-8")) if row["id"] != "nightjar"]
    manifest.append({
        "id": "nightjar",
        "source": "assets/source/fleet/comrade1280/models/coupe.fbx + assets/source/vehicle.glb",
        "triangles": sum(len(obj.data.loop_triangles) for obj in meshes),
        "parts": sorted(obj.name for obj in meshes),
    })
    bpy.ops.export_scene.gltf(filepath=str(FLEET / "nightjar.glb"), export_format="GLB",
                              export_yup=True, export_animations=False)
    path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
