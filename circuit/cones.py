"""Run with Blender 2.93 in background on freedrive.blend."""
import bpy
from pathlib import Path
from math import sin, cos, pi

root = Path(__file__).resolve().parents[1]
parents = sorted((o for o in bpy.context.scene.objects if o.name.startswith('Pembatas_Dinamis_Arena_')), key=lambda o:o.name)
assert len(parents) == 6
assert all(len(o.children)==2 and all('Kerucut' in c.name for c in o.children) for o in parents)

def material(name, color, roughness):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*color,1)
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = roughness
    return m

orange = material('Slalom Cone Orange', (1,.105,.006), .43)
white = material('Slalom Cone White', (.94,.96,1), .28)
rubber = material('Slalom Base Rubber', (.023,.028,.036), .83)
verts, faces, slots = [], [], []

def ring(points, slot):
    start = len(verts)
    count = len(points)
    verts.extend(points)
    if slot is None:
        return
    for i in range(count):
        a,b = start+i,start+(i+1)%count
        faces.append((a-count,b-count,b,a))
        slots.append(slot)

# Rounded, weighted square foot with a narrow bevel.
for z,r,slot in [(0,.073,None),(.014,.087,2),(.067,.087,2),(.083,.071,2)]:
    points = []
    for j in range(4):
        a = j*pi/2
        for k in range(5):
            t = a + k*pi/8
            points.append((.29*(cos(a)-sin(a))+r*cos(t),.29*(sin(a)+cos(a))+r*sin(t),z))
    ring(points,slot)
faces.extend([tuple(reversed(range(20))),tuple(range(60,80))])
slots.extend([2,2])
profile = [(.318,.082,None),(.318,.105,0),(.302,.125,0),(.283,.14,0)]
for z,slot in [(.35,0),(.48,1),(.645,0),(.76,1),(.985,0)]:
    profile.append((.283-(z-.14)*.246,z,slot))
profile += [(.079,1,0),(.079,1.03,0),(.071,1.04,0),(.047,1.04,0),(.043,1.03,0),(.043,.91,2)]
for r,z,slot in profile:
    ring([(r*cos(i*pi/16),r*sin(i*pi/16),z) for i in range(32)],slot)
faces.append(tuple(range(len(verts)-32,len(verts))))
slots.append(2)
mesh = bpy.data.meshes.new('Slalom_Cone')
mesh.from_pydata(verts,[],faces)
for m in (orange,white,rubber):
    mesh.materials.append(m)
for poly,slot in zip(mesh.polygons,slots):
    poly.material_index = slot
    poly.use_smooth = 82 <= poly.index < 82+8*32
mesh.update()
for i,parent in enumerate(parents,1):
    for child in list(parent.children):
        bpy.data.objects.remove(child,do_unlink=True)
    cone = bpy.data.objects.new('Kerucut_Slalom_%02d'%i,mesh)
    parent.users_collection[0].objects.link(cone)
    cone.parent = parent
    parent.empty_display_size = .12
    parent['slalomCone'] = True
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(root/'circuit'/'freedrive.blend'),copy=True)
bpy.ops.export_scene.gltf(filepath=str(root/'public'/'assets'/'ArenaDrift.glb'),
    export_format='GLB', export_extras=True, export_yup=True, export_animations=False)
