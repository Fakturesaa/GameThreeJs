"""Blender background: --python scripts/prepare-venturi.py -- source.glb output.glb.
Source: Element / Venturi 400GT, 3D Warehouse (see public/assets/VENTURI-CREDITS.md).
"""
import bpy, bmesh, math, sys
from pathlib import Path
from mathutils import Vector

source, output = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(source).resolve()))
keep = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.parent and o.parent.name == ':HB']
assert len(keep) == 5, 'Unexpected source hierarchy'
for o in keep:
    matrix = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = matrix
for o in list(bpy.context.scene.objects):
    if o not in keep:
        bpy.data.objects.remove(o, do_unlink=True)

def material(name, color, metal=0, rough=.4, coat=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .12
    return m

paint = material('Venturi_Paint', (.36,.009,.016), .45, .26, 1)
glass = material('Venturi_Glass', (.012,.022,.032), .32, .12, 1)
trim = material('Venturi_Trim', (.012,.014,.016), .05, .55)
lamp = material('Venturi_Headlight', (.65,.7,.72), .45, .16)
tail = material('Venturi_Tail', (.38,.003,.006), .15, .24, .7)
rubber = material('Venturi_Tire', (.018,.02,.022), 0, .82)
alloy = material('Venturi_Rim', (.5,.53,.57), .92, .24)
rotor = material('Venturi_Disc', (.22,.24,.26), .85, .43)
caliper = material('Venturi_Caliper', (.14,.016,.012), .4, .35)

for o in keep:
    old = o.data.materials[0].name
    o.data.transform(o.matrix_world)
    o.matrix_world.identity()
    for v in o.data.vertices:
        v.co = Vector(((v.co.x-.01928389)*4.16, (v.co.y+.4328678)*4.16, (v.co.z+.12233317)*4.16+.085))
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.0003)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle() < math.radians(42)
    bm.to_mesh(o.data); bm.free()
    mat = glass if 'Window' in old else paint if 'Car' in old else lamp if 'Glass' in old else tail if 'Red' in old else trim
    o.name = mat.name
    o.data.materials.clear(); o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    if mat == paint:
        bevel = o.modifiers.new('Panel edge highlights', 'BEVEL'); bevel.width=.003; bevel.segments=2
        bevel.limit_method='ANGLE'; bevel.angle_limit=.6
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.modifier_apply(modifier=bevel.name)
    normal = o.modifiers.new('Area weighted normals', 'WEIGHTED_NORMAL'); normal.keep_sharp=True; normal.weight=30
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.modifier_apply(modifier=normal.name)

def finish(o, name, mat):
    o.name=name; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth=True
    return o

def torus(name, loc, major, minor, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=80, minor_segments=16, location=loc, rotation=(0,math.pi/2,0))
    return finish(bpy.context.object,name,mat)

def cylinder(name, loc, radius, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=depth, location=loc, rotation=(0,math.pi/2,0))
    return finish(bpy.context.object,name,mat)

def box(name, loc, size, mat, bevel=.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.scale=size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(o,name,mat)
    mod=o.modifiers.new('Rounded edges','BEVEL'); mod.width=bevel;mod.segments=3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

for y, x, width, axle in [(-1.326,.82,.235,'Front'), (1.582,.88,.275,'Rear')]:
    for side in [-1,1]:
        cx=side*x; z=.345
        # Revolved tire profile: rounded shoulders and a wide tread, one mesh per tire.
        profile=[(-width/2,.24),(-width/2,.285),(-width*.4,.33),(-width*.28,.345),(width*.28,.345),(width*.4,.33),(width/2,.285),(width/2,.24)]
        verts=[]; faces=[]
        for offset,r in profile:
            for i in range(96):
                a=i*math.tau/96; verts.append((cx+offset,y+r*math.sin(a),z+r*math.cos(a)))
        for j in range(len(profile)):
            for i in range(96): faces.append((j*96+i,j*96+(i+1)%96,((j+1)%len(profile))*96+(i+1)%96,((j+1)%len(profile))*96+i))
        mesh=bpy.data.meshes.new('Tire profile');mesh.from_pydata(verts,[],faces);mesh.update()
        o=bpy.data.objects.new('Tire',mesh);bpy.context.collection.objects.link(o);finish(o,f'Tire_{axle}_{side}',rubber)
        face=cx+side*(width/2+.002)
        cylinder('Rim_Barrel',(cx,y,z),.242,width*.94,trim)
        torus('Rim_PolishedLip',(face,y,z),.235,.012,alloy)
        cylinder('Disc_Rotor',(face-side*.045,y,z),.195,.014,rotor)
        cylinder('Rim_Hub',(face,y,z),.052,.035,alloy)
        for i in range(5):
            a=i*math.tau/5
            spoke=box('Rim_Spoke',(face,y+.133*math.sin(a),z+.133*math.cos(a)),(.028,.052,.175),alloy,.009)
            spoke.rotation_euler.x=-a
            cylinder('Bolt_Lug',(face+side*.021,y+.035*math.sin(a),z+.035*math.cos(a)),.007,.009,alloy)
        box('Caliper',(face-side*.027,y+.155,z+.035),(.055,.065,.145),caliper)
        for offset in [-.055,0,.055]:
            torus('Tire_Tread',(cx+offset,y,z),.342,.0025,trim)

# Four real wheel assemblies; merge by semantic name/material to keep draw calls low.
groups={}
for o in list(bpy.context.scene.objects):
    if o.type=='MESH':
        name = o.data.materials[0].name
        if o.name.startswith('Rim_Barrel'): name='Rim_Barrel'
        if o.name.startswith('Tire_Tread'): name='Tire_Tread'
        groups.setdefault(name,[]).append(o)
for name, objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join(); objects[0].name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(Path(output).resolve()),export_format='GLB',use_selection=True,export_extras=True)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(output).resolve().with_suffix('.blend')))
