"""Author the original Afterglow buildings and landmarks at meter scale."""
from collections import defaultdict
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/blender/afterglow-city.glb"

PALETTE = {
    "Brickwork": ((.40,.24,.16), .88, 0),
    "Concrete": ((.38,.39,.35), .82, 0),
    "Limestone": ((.61,.55,.43), .75, 0),
    "Charcoal": ((.042,.061,.069), .47, .38),
    "Steel": ((.24,.30,.31), .49, .55),
    "Copper": ((.40,.16,.063), .51, .38),
    "SeaGreen": ((.046,.29,.26), .41, .35),
    "SignalRed": ((.51,.116,.079), .51, .24),
    "Yellow": ((.74,.42,.055), .48, .22),
    "Glass": ((.071,.19,.26), .16, .57),
    "BlueGlass": ((.112,.29,.39), .22, .46),
    "WarmWindow": ((.48,.29,.117), .35, .18),
    "Fixture": ((.80,.77,.60), .29, .17),
}


def materials():
    result = {}
    for name,(color,roughness,metalness) in PALETTE.items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*color,1)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metalness
        if name in ("WarmWindow","Fixture"):
            bsdf.inputs["Emission Color"].default_value = (1,.55,.24,1)
            bsdf.inputs["Emission Strength"].default_value = .33 if name == "WarmWindow" else 1.6
        result[name] = mat
    return result


class Mesh:
    def __init__(self):
        self.parts = defaultdict(lambda: ([], []))

    def faces(self, mat, points, faces):
        vertices, polygons = self.parts[mat]
        offset = len(vertices)
        vertices.extend((x,-z,y) for x,y,z in points)
        polygons.extend(tuple(i+offset for i in face) for face in faces)

    def loft(self, mat, bottom, top):
        n = len(bottom)
        faces = [tuple(range(n)), tuple(reversed(range(n,n*2)))]
        for i in range(n):
            j = (i+1)%n
            faces.append((j,i,i+n,j+n))
        self.faces(mat, bottom+top, faces)

    def prism(self, mat, outline, low, high):
        self.loft(mat,[(x,low,z) for x,z in outline],[(x,high,z) for x,z in outline])

    def box(self, mat, x,y,z,w,h,d):
        a,b,c,e = x-w/2,x+w/2,z-d/2,z+d/2
        self.prism(mat,[(a,c),(b,c),(b,e),(a,e)],y-h/2,y+h/2)

    def chamfer(self, mat, w,d,corner,y0,y1):
        a,b = w/2,d/2
        self.prism(mat,[(-a+corner,-b),(a-corner,-b),(a,-b+corner),(a,b-corner),
                        (a-corner,b),(-a+corner,b),(-a,b-corner),(-a,-b+corner)],y0,y1)

    def beam(self, mat, start, end, width, sides=4):
        a,b = Vector(start),Vector(end)
        vector = (b-a).normalized()
        u = vector.cross(Vector((0,0,1)))
        if u.length < .01:
            u = vector.cross(Vector((1,0,0)))
        u.normalize()
        v = u.cross(vector)
        offsets = [width/2*(cos(2*pi*i/sides)*u + sin(2*pi*i/sides)*v) for i in range(sides)]
        self.loft(mat,[tuple(a+p) for p in offsets],[tuple(b+p) for p in offsets])

    def export(self, name, library):
        root = bpy.data.objects.new(name,None)
        bpy.context.collection.objects.link(root)
        for kind,(points,faces) in self.parts.items():
            data = bpy.data.meshes.new(name+"_"+kind)
            data.from_pydata(points,[],faces)
            data.materials.append(library[kind])
            uv = data.uv_layers.new()
            for face in data.polygons:
                axis = max(range(3),key=lambda i:abs(face.normal[i]))
                plane = ((1,2),(0,2),(0,1))[axis]
                for index in face.loop_indices:
                    pos = data.vertices[data.loops[index].vertex_index].co
                    uv.data[index].uv = tuple(pos[d]/3 for d in plane)
            obj = bpy.data.objects.new(kind,data)
            bpy.context.collection.objects.link(obj)
            obj.parent = root


def curtain(w,d,floors,step,detail,spire=False):
    mesh=Mesh()
    height=floors*step
    mesh.chamfer("Charcoal",w*.89,d*.89,.9,.05,height)
    for sign in (-1,1):
        mesh.box("BlueGlass",0,height/2,sign*d*.475,w*.88,height-.6,.17)
        mesh.box("Glass",sign*w*.475,height/2,0,.17,height-.6,d*.90)
    for x in (-w*.48,w*.48):
        for z in (-d*.48,d*.48):
            mesh.box("Steel",x,height/2,z,.49,height,.49)
    if not detail:
        for offset in (-.32,-.16,0,.16,.32):
            for side in (-1,1):
                mesh.box("Steel",offset*w,height/2,side*d*.487,.09,height-.4,.21)
                mesh.box("Steel",side*w*.486,height/2,offset*d,.21,height-.4,.09)
    every=1 if detail else 3
    for floor in range(1,floors,every):
        level=floor*step
        mesh.chamfer("Steel",w,d,.45,level-.12,level+.10)
        if not detail:
            continue
        for bay in range(-3,4):
            x=bay*w/8
            for side in (-1,1):
                mesh.box("Steel",x,level-step*.45,side*d*.487,.085,step-.23,.22)
                mesh.box("Steel",side*w*.486,level-step*.45,x*d/w,.22,step-.23,.085)
            if (floor*3+bay*5)%9 in (0,1):
                mesh.box("WarmWindow",x+w/16,level-step*.47,-d*.482,w/8-.16,step*.63,.085)
    mesh.chamfer("Limestone",w*1.045,d*1.045,.69,height-.22,height+.35)
    mesh.chamfer("Charcoal",w*.66,d*.70,.67,height+.32,height+1.15)
    mesh.box("Steel",0,height+1.55,d*.075,w*.37,.96,d*.30)
    mesh.chamfer("Limestone",w*1.065,d*1.05,.65,0,.48)
    for x in (-w*.36,-w*.15,w*.15,w*.36):
        mesh.box("Limestone",x,1.8,-d*.509,.32,3.32,.64)
    mesh.box("Limestone",0,3.3,-d*.51,w*.92,.32,1.02)
    if spire:
        mesh.chamfer("BlueGlass",w*.71,d*.74,1.85,height+.85,height+4.3)
        mesh.chamfer("SeaGreen",w*.48,d*.52,1.21,height+4.21,height+5.05)
        mesh.beam("Steel",(0,height+4.96,0),(0,height+12.3,0),.42,8)
        for x in (-w*.26,w*.26):
            mesh.beam("Limestone",(x,height+4.9,0),(0,height+10.1,0),.24)
        mesh.beam("Fixture",(0,height+11.55,0),(0,height+12.6,0),.25,8)
    return mesh


def shops(detail):
    mesh=Mesh()
    mesh.box("Brickwork",0,3.36,.25,19.7,6.72,9.2)
    for side in (-1,1):
        mesh.box("Limestone",side*9.78,3.48,-4.53,.48,6.96,.45)
    for col in range(3):
        x=(col-1)*6.51
        accent=("SeaGreen","Copper","Charcoal")[col]
        mesh.box("Charcoal",x,1.58,-4.45,5.8,2.88,.24)
        mesh.box("WarmWindow",x-.79,1.59,-4.59,3.64,2.52,.10)
        mesh.box("Glass",x+2.01,1.40,-4.56,1.44,2.63,.15)
        mesh.box(accent,x,3.20,-4.70,6.08,.50,.37)
        mesh.box("Limestone",x,2.86,-4.28,6.48,.18,2.3)
        mesh.box(accent,x,2.64,-5.36,6.15,.38,.19)
        mesh.box("Limestone",x,4.05,-4.54,3.8,.15,.26)
        for offset in (-1.22,1.22):
            mesh.box("Charcoal",x+offset,5.05,-4.47,1.60,1.84,.21)
            mesh.box("Glass",x+offset,5.05,-4.59,1.36,1.64,.10)
            if detail:
                mesh.box("Limestone",x+offset,5.05,-4.66,.095,1.65,.07)
        if detail:
            for xoff in (-2.9,-1.63,-.2,1.05,2.78):
                mesh.box(accent,x+xoff,1.57,-4.70,.09,2.61,.17)
            mesh.box("Limestone",x+1.88,1.23,-4.71,.045,.34,.13)
            for stripe in (-2.15,-.75,.75,2.15):
                mesh.box("Limestone",x+stripe,2.64,-5.46,.25,.39,.024)
    mesh.box("Limestone",0,6.70,0,20.16,.30,10.11)
    mesh.box("Brickwork",0,7.01,4.80,19.72,.64,.28)
    for x in (-5.8,5.9):
        mesh.box("Charcoal",x,7.2,1.25,2.18,.80,2.07)
        mesh.box("Steel",x,7.64,1.25,2.29,.10,2.13)
    return mesh


def warehouse(detail):
    mesh=Mesh()
    mesh.box("Brickwork",0,2.7,.55,24,5.4,15.4)
    for bay in range(4):
        x=(bay-1.5)*5.9
        mesh.box("Charcoal",x,1.95,-7.24,4.75,3.85,.34)
        mesh.box("Steel",x,1.95,-7.45,4.33,3.45,.13)
        mesh.box("Copper",x,3.92,-7.62,4.84,.23,.34)
        mesh.box("Glass",x,4.8,-7.29,4.62,.76,.14)
        if detail:
            for slat in range(9):
                mesh.box("Charcoal",x,.43+slat*.375,-7.53,4.29,.045,.06)
            for col in (-1,0,1):
                mesh.box("Steel",x+col*1.1,4.80,-7.39,.085,.76,.095)
            for offset in (-2.25,2.25):
                mesh.box("Yellow",x+offset,.47,-7.80,.13,.94,.19)
    for x in (-12,-6,0,6,12):
        mesh.box("Limestone",x,2.70,-7.41,.34,5.4,.40)
    for end in (-7.68,8.22):
        mesh.faces("Brickwork",[(-12,5.34,end),(12,5.34,end),(0,8.36,end)],
                   [(0,1,2)] if end>0 else [(2,1,0)])
    for side in (-1,1):
        a,b=(0,8.45,-8.05),(side*12.35,5.38,-8.05)
        edge=[a,b,(b[0],b[1]-.16,b[2]),(0,8.29,-8.05)]
        if side<0:
            edge.reverse()
        mesh.loft("Charcoal",edge,[(x,y,8.77) for x,y,_ in edge])
        mesh.beam("Steel",a,b,.33)
    mesh.box("Copper",0,8.53,0,.36,.22,16.6)
    mesh.box("Charcoal",7.6,7.2,3.0,2.6,1.24,3.7)
    return mesh


def garage(detail):
    mesh=Mesh()
    for story in range(4):
        y=story*3.0
        mesh.box("Concrete",0,y+.13,0,24,.26,14)
        if story:
            for side in (-1,1):
                mesh.box("Steel",0,y+.69,side*6.94,23.7,.54,.18)
                if detail:
                    for x in range(-11,12):
                        mesh.box("Charcoal",x,y+.9,side*6.95,.09,.54,.15)
    for x in (-11.65,-5.8,0,5.8,11.65):
        for z in (-6.78,6.78):
            mesh.box("Limestone",x,4.97,z,.58,9.94,.6)
    mesh.box("Concrete",10,5.11,5.1,4.2,10.22,3.8)
    mesh.box("Glass",9.1,5.82,3.13,1.18,6.97,.10)
    mesh.box("Steel",0,3.25,-7.05,24.1,.44,.33)
    mesh.box("Yellow",0,2.85,-7.20,23,.095,.24)
    return mesh


def station(detail):
    mesh=Mesh()
    mesh.box("Concrete",0,.06,0,23,.12,18)
    mesh.chamfer("SeaGreen",23,13,.9,4.02,4.58)
    mesh.chamfer("Limestone",22.82,12.85,.9,3.99,4.20)
    mesh.chamfer("SeaGreen",21.8,12.4,.88,4.65,4.79)
    for x in (-8.5,0,8.5):
        mesh.box("Concrete",x,.13,0,2.64,.25,4.32)
        mesh.box("Steel",x,2.13,0,.36,4.19,.51)
        mesh.box("Fixture",x,4.02,0,3.24,.07,.32)
        for z in (-1.1,1.1):
            mesh.box("SeaGreen",x,.93,z,.9,1.57,.58)
            mesh.box("Charcoal",x,1.36,z-.31,.71,.44,.081)
            mesh.box("WarmWindow",x,1.40,z-.355,.41,.18,.021)
            if detail:
                for offset in (-.63,.63):
                    mesh.beam("Yellow",(x+offset,.12,z),(x+offset,.85,z),.12,8)
    return mesh


def crane(detail):
    mesh=Mesh()
    for x in (-4.5,4.5):
        for z in (-4.2,4.2):
            mesh.box("Charcoal",x,.62,z,1.43,1.24,1.82)
            mesh.beam("SignalRed",(x,.82,z),(x*.92,18,z*.93),1.42)
        for y in (6,12.8,18):
            mesh.beam("SignalRed",(x,y,-4.1),(x,y,4.1),.67)
        mesh.beam("SignalRed",(x,6,-4.1),(x,12.8,4.1),.51)
        mesh.beam("SignalRed",(x,12.8,-4.1),(x,18,4.1),.45)
    for z in (-3.3,3.3):
        mesh.beam("SignalRed",(-7,18.5,z),(19,18.5,z),1.33)
        mesh.beam("Limestone",(-7,20.1,z),(19,20.1,z),.54)
        mesh.beam("Limestone",(0,18.2,z),(0,24.7,z),.81)
        mesh.beam("Steel",(0,24.6,z),(18,20.12,z),.20)
        mesh.beam("Steel",(0,24.6,z),(-6,20.12,z),.20)
        for x in range(-4,19,3 if detail else 7):
            mesh.beam("SignalRed",(x,18.1,z),(x+1.65,20.05,z),.35)
    mesh.box("Glass",5.0,16.64,-3.4,2.65,1.97,2.23)
    mesh.box("Limestone",5,17.74,-3.4,3.10,.27,2.74)
    mesh.box("Yellow",11.0,18,0,2.45,1.09,6.05)
    for z in (-.98,.98):
        mesh.beam("Charcoal",(11,17.58,z),(11,9.66,z),.10)
    mesh.box("Yellow",11,9.68,0,2.49,.34,5.1)
    if detail:
        for rung in range(25):
            mesh.box("Yellow",-4.4,rung*.59+.9,-4.94,.56,.07,.095)
    return mesh


def container(detail):
    mesh=Mesh()
    mesh.box("SeaGreen",0,1.25,0,2.46,2.5,6.05)
    for side in (-1,1):
        for y in (.09,2.42):
            mesh.box("Steel",side*1.23,y,0,.12,.16,6.12)
        if detail:
            for i in range(17):
                mesh.box("SeaGreen",side*1.26,1.25,(i-8)*.33,.07,2.19,.09)
    for x in (-1.17,0,1.17):
        mesh.box("Steel",x,1.25,-3.04,.085,2.44,.16)
    return mesh


def bridge_tower(detail):
    mesh=Mesh()
    for x in (-10.5,10.5):
        mesh.box("Concrete",x,-1.7,0,3.94,3.4,4.48)
        mesh.beam("Limestone",(x,0,0),(x*.89,15.8,0),2.66)
        mesh.beam("Concrete",(x*.89,15.8,0),(x*.86,22.1,0),2.23)
        mesh.box("SignalRed",x*.86,22.11,0,2.06,.68,2.42)
        mesh.box("Fixture",x*.86,22.52,0,.36,.19,.42)
    mesh.beam("Limestone",(-9.65,14.45,0),(9.65,14.45,0),1.86)
    mesh.beam("Concrete",(-9.32,18.15,0),(9.32,18.15,0),1.29)
    if detail:
        for x in (-7.2,-4.8,-2.4,0,2.4,4.8,7.2):
            mesh.beam("Steel",(x,14.4,0),(x+1.16,18.15,0),.42)
    return mesh


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    library=materials()
    assets={
        "Tower": lambda detail:curtain(17.5,14.8,8,2.8,detail),
        "Spire": lambda detail:curtain(20,16.5,11,2.8,detail,True),
        "Shops": shops, "Warehouse": warehouse, "Garage": garage, "Station": station,
        "Crane": crane, "Container": container, "BridgeTower": bridge_tower,
    }
    for name,build in assets.items():
        for tier in ("Detail","Lite"):
            build(tier=="Detail").export(name+tier,library)
    bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format="GLB",export_animations=False)


if __name__=="__main__":
    main()
