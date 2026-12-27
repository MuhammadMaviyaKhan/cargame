"""Fit licensed vehicle meshes to Parkshift's existing wheel and body envelope."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector


ROOT = Path.cwd()
SOURCE = ROOT / "assets/source/fleet"
OUTPUT = ROOT / "assets/blender/fleet"
TEXTURES = SOURCE / "comrade1280/textures"
RGS = SOURCE / "rgs/Free Low Poly Vehicles Pack by Rgsdev"

# source, body albedo, rim atlas, nominal hub height/body height, wheelbase class
COMRADE = {
    "vesper": ("coupe", "CoupeBlue", "wheel_1_Diffuse", .345 / 1.28, .309),
    "iota": ("hatchback", "HatchbackYellow", "wheel_B_Diffuse", .345 / 1.48, .309),
    "sovereign": ("suv", "SUVBlack", "wheel_E_Diffuse", .39 / 1.79, .324),
    "timber": ("pickup", "PickupGreen", "wheel_E_Diffuse", .39 / 1.82, .324),
    "ridge": ("offroad", "OffroadGreen", "wheel_G_Diffuse", .39 / 1.92, .324),
    "meridian": ("sedan", "SedanYellow", "Wheel_A_Diffuse", .345 / 1.55, .309),
    "parked-estate": ("wagon", "WagonBlue", "Wheel_A_Diffuse", .39 / 1.82, .324),
    "parked-minivan": ("multivan", "MinivanRed", "wheel_D_Diffuse", .345 / 1.42, .309),
    "corolla-cross": ("suv", "SUVBlack", "wheel_E_Diffuse", .345 / 1.62, 1.32 / 4.46),
    "pak-suzuki-alto": ("hatchback", "HatchbackYellow", "wheel_B_Diffuse", .281 / 1.49, 1.23 / 3.395),
}
# Names in Raphael Gonçalves's original archive. Each entry uses a different FBX.
RGS_MODELS = {
    "cinder": ("Sports", .345 / 1.16, .309),
    "flux": ("Sedan", .345 / 1.42, .309),
    "havoc": ("Muscle", .345 / 1.38, .309),
    "traffic-roadster": ("Roadster", .345 / 1.28, .309),
    "traffic-hatch": ("Hatchback", .345 / 1.48, .309),
    "traffic-suv": ("SUV", .39 / 1.79, .324),
    "traffic-pickup": ("Pickup", .39 / 1.82, .324),
    "parked-taxi": ("Taxi", .345 / 1.16, .309),
    "parked-classic": ("Muscle 2", .345 / 1.42, .309),
    "parked-van": ("Van", .39 / 1.92, .324),
    "parked-patrol": ("Police SUV", .345 / 1.38, .309),
    "parked-limo": ("Limousine", .345 / 1.38, .309),
    "parked-response": ("Police Sports", .345 / 1.55, .309),
    "parked-shuttle": ("Police Sedan", .345 / 1.45, .309),
}


def material(name, color, image=None, metal=.15, roughness=.42):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    bsdf = next(node for node in result.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = roughness
    if image:
        tex = result.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(image), check_existing=True)
        result.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return result


def mesh_points(obj, transform):
    matrix = transform @ obj.matrix_world
    return [matrix @ vertex.co for vertex in obj.data.vertices]


def extent(points):
    return ([min(v[i] for v in points) for i in range(3)],
            [max(v[i] for v in points) for i in range(3)])


def center(points):
    lo, hi = extent(points)
    return Vector([(a + b) / 2 for a, b in zip(lo, hi)])


def deform(value, source, target):
    for i in range(len(source) - 1):
        if value <= source[i + 1] or i == len(source) - 2:
            fraction = (value - source[i]) / (source[i + 1] - source[i])
            return target[i] + fraction * (target[i + 1] - target[i])


def road_car_details(body, head, tail, alto):
    """Build new fascia and lights on the licensed source shells."""
    faces = []
    grille = material("Trim_grille", (.021, .026, .030), metal=.22, roughness=.51)
    inserts = material("Trim_mesh", (.068, .080, .084), metal=.58, roughness=.43)
    accent = material("Trim_satin", (.24, .29, .30), metal=.68, roughness=.32)

    def overlay(name, polygons, surface, front=True, lift=.004):
        mesh = bpy.data.meshes.new(name)
        vertices, indexes = [], []
        for polygon in polygons:
            start = len(vertices)
            for x, z in polygon:
                y = -1 if front else 1
                hit, location, _, _ = body.ray_cast(Vector((x, y, z)), Vector((0, -y, 0)))
                depth = location.y if hit else y * .46
                vertices.append((x, depth + lift * y, z))
            indexes.append(tuple(range(start, len(vertices))))
        mesh.from_pydata(vertices, [], indexes)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = body
        mesh.materials.append(surface)
        faces.append(obj)

    if alto:
        heads = [[(side*x, z) for x,z in [(.225,.510),(.357,.529),(.419,.549),(.400,.452),(.275,.449),(.225,.471)]]
                 for side in (-1,1)]
        tails = [[(side*x, z) for x,z in [(.332,.350),(.421,.387),(.430,.307),(.417,.267),(.334,.279)]]
                 for side in (-1,1)]
        overlay("Alto headlamps", heads, head, lift=.009)
        overlay("Alto bumper taillamps", tails, tail, front=False, lift=.009)
        overlay("Alto narrow upper grille", [[(-.214,.506),(.214,.506),(.205,.478),(-.205,.478)]], grille)
        overlay("Alto wide lower intake", [[(-.292,.386),(.292,.386),(.237,.258),(-.237,.258)]], grille)
        strips = [[(-.23,z),(.23,z),(.23,z+.008),(-.23,z+.008)] for z in (.28,.305,.33,.355)]
        overlay("Alto grille slats", strips, inserts, lift=.007)
        return faces

    outline = [(-.318, .472), (-.278, .342), (-.232, .305), (.232, .305), (.278, .342), (.318, .472),
               (.247, .513), (-.247, .513)]
    overlay("Cross grille", [outline], grille)
    slots = []
    for row in range(6):
        z = .33 + row * .025
        width = .229 + row * .009
        for column in range(-5, 6):
            x = column * width / 5.4
            slots.append([(x-.018,z),(x+.013,z),(x+.02,z+.010),(x-.011,z+.010)])
    overlay("Cross grille mesh", slots, inserts, lift=.006)
    overlay("Cross lower bright trim", [[(-.275,.313),(-.228,.283),(.228,.283),(.275,.313),
                                        (.226,.294),(-.226,.294)]], accent)
    lamps = [[(side*x,z) for x,z in [(.234,.526),(.345,.554),(.416,.593),(.436,.584),(.402,.541),(.271,.511)]]
             for side in (-1,1)]
    overlay("Cross slender headlights", lamps, head, lift=.007)
    lamps = [[(side*x,z) for x,z in [(.217,.543),(.412,.566),(.419,.531),(.332,.510),(.224,.516)]]
             for side in (-1,1)]
    overlay("Cross rear lights", lamps, tail, front=False, lift=.007)
    return faces


def fit(key, path, hub, axle, atlases=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(path), use_image_search=False)
    bpy.context.view_layer.update()
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    body, *wheels = sorted(meshes, key=lambda obj: len(obj.data.polygons), reverse=True)
    if len(wheels) != 4:
        raise ValueError(f"{key}: expected a body and four artist wheel meshes")

    # The FBX packs face opposite directions. Blender's -Y exports to glTF +Z.
    transform = Matrix.Diagonal((-1, -1, 1, 1)) if atlases else Matrix.Identity(4)
    source_points = {obj: mesh_points(obj, transform) for obj in meshes}
    wheel_centers = {obj: center(source_points[obj]) for obj in wheels}
    midpoint = sum(p.y for p in wheel_centers.values()) / 4
    front_y = sum(p.y for p in wheel_centers.values() if p.y < midpoint) / 2
    rear_y = sum(p.y for p in wheel_centers.values() if p.y > midpoint) / 2
    hubs_z = sum(p.z for p in wheel_centers.values()) / 4
    ground_z = min(min(point.z for point in source_points[obj]) for obj in wheels)
    body_points = source_points[body]
    used = {v for face in body.data.polygons for v in face.vertices}
    lo, hi = extent([body_points[v] for v in used])
    center_x = sum(p.x for p in wheel_centers.values()) / 4
    lateral = max(center_x - lo[0], hi[0] - center_x)

    glass = material("Glass", (.028, .052, .074), metal=.12, roughness=.15)
    head = material("Headlamp", (.68, .78, .85), metal=.28, roughness=.24)
    tail = material("Taillamp", (.49, .022, .03), metal=.13, roughness=.32)
    if atlases:
        albedo, rim = atlases
        paint = material("PaintAtlas", (1, 1, 1), TEXTURES / f"{albedo}.png", .36, .4)
        wheel_mat = material("WheelAtlas", (1, 1, 1), TEXTURES / f"{rim}.png", .22, .59)
        head = material("HeadlampAtlas", (1, 1, 1), TEXTURES / "lights.jpg", .24, .24)
        tail = material("TaillampAtlas", (1, 1, 1), TEXTURES / "lights.jpg", .18, .29)
    else:
        paint = material("Paint", (.4, .43, .48), metal=.36, roughness=.36)
        rim_mat = material("Rim", (.38, .42, .48), metal=.72, roughness=.26)
        tire = material("Tire", (.018, .021, .026), metal=.0, roughness=.88)

    generated = {}
    cross = key == "corolla-cross"
    alto = key == "pak-suzuki-alto"
    muted_lamp = material("Trim_lamp_inset", (.038, .048, .060), metal=.32) if cross or alto else None
    for obj in meshes:
        old_slots = list(obj.data.materials)
        old_rgb = {slot.name: tuple(slot.diffuse_color) for slot in old_slots}
        old_indexes = [face.material_index for face in obj.data.polygons]
        obj.data = obj.data.copy()
        if obj.data.has_custom_normals:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        original_names = [old_slots[i].name.lower().split(".")[0] for i in old_indexes]
        obj.data.materials.clear()
        new_slots = {}
        dominant = max(set(original_names), key=original_names.count)
        points = source_points[obj]
        pivot = wheel_centers.get(obj)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)

        if obj == body:
            obj.name = "Body"
            zs = [lo[1], front_y, midpoint, rear_y, hi[1]]
            for vertex, p in zip(obj.data.vertices, points):
                x = (p.x - center_x) / (2 * lateral)
                y = deform(p.y, zs, [-.5, -axle, 0, axle, .5])
                z = deform(p.z, [ground_z, hubs_z, hi[2]], [0, hub, 1])
                if cross:
                    roof = max(0, (z-.65)/.35)
                    x *= 1 - .13 * roof - .08 * max(0, (abs(y)-.34)/.16)
                    y += (.055 if y < 0 else -.035) * roof
                    z -= .041 * max(0, (-y-.28)/.22) * min(1, z/.5)
                if alto:
                    upper = max(0, (z-.55)/.45)
                    x *= 1 - .065 * upper
                    y += .038 * upper if y < 0 else .049 * upper
                    z -= .07 * max(0, (-y-.23)/.27) * min(1, z/.5)
                vertex.co = (x,y,z)
        else:
            low, high = extent(points)
            radius = (high[2] - low[2]) / 2
            if min(radius, high[0] - low[0]) <= .01:
                raise ValueError(f"{key}: invalid source wheel bounds")
            obj.name = f"Wheel_{0 if pivot.y < midpoint else 2}{0 if pivot.x < center_x else 1}"
            for vertex, p in zip(obj.data.vertices, points):
                offset = p - pivot
                vertex.co = (offset.x / (high[0] - low[0]), offset.y / radius, offset.z / radius)

        for face, source_name, slot in zip(obj.data.polygons, original_names, old_indexes):
            if obj != body:
                selected = wheel_mat if atlases else rim_mat if source_name == "wheels" else tire
            elif source_name in ("glass", "windows"):
                selected = glass
            elif source_name == "optics":
                average = sum(points[v].y for v in face.vertices) / len(face.vertices)
                selected = muted_lamp if cross or alto else head if average < midpoint else tail
            elif source_name == "headlights":
                selected = head
            elif source_name == "rear lights":
                selected = tail
            elif source_name == dominant or source_name == "body":
                selected = paint
            else:
                if source_name not in generated:
                    rgb = old_rgb[old_slots[slot].name][:3]
                    generated[source_name] = material("Trim_" + source_name, tuple(max(.017, v) for v in rgb))
                selected = generated[source_name]
            if selected.name not in new_slots:
                new_slots[selected.name] = len(obj.data.materials)
                obj.data.materials.append(selected)
            face.material_index = new_slots[selected.name]
        obj.data.update()

    for obj in tuple(bpy.context.scene.objects):
        if obj not in meshes:
            bpy.data.objects.remove(obj, do_unlink=True)
    if cross or alto:
        clean_head = material("Headlamp", (.67, .78, .84), metal=.26, roughness=.20)
        clean_tail = material("Taillamp", (.54, .022, .028), metal=.12, roughness=.26)
        meshes.extend(road_car_details(body,clean_head,clean_tail,alto))
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT / f"{key}.glb"), export_format="GLB",
                              use_selection=True, export_yup=True, export_animations=False)
    for obj in meshes:
        obj.data.calc_loop_triangles()
    return {"id": key, "source": path.relative_to(ROOT).as_posix(),
            "triangles": sum(len(obj.data.loop_triangles) for obj in meshes),
            "parts": sorted(obj.name for obj in meshes)}


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    requested = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    manifest = OUTPUT / "manifest.json"
    results = []
    for key, (source, albedo, rim, hub, axle) in COMRADE.items():
        if requested and key not in requested:
            continue
        path = SOURCE / "comrade1280/models" / f"{source}.fbx"
        results.append(fit(key, path, hub, axle, (albedo, rim)))
    for key, (source, hub, axle) in RGS_MODELS.items():
        if requested and key not in requested:
            continue
        results.append(fit(key, RGS / source / f"{source}.fbx", hub, axle))
    if requested:
        if {row["id"] for row in results} != set(requested):
            raise ValueError("Unknown vehicle requested")
        results = [row for row in json.loads(manifest.read_text(encoding="utf-8")) if row["id"] not in requested] + results
    manifest.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
