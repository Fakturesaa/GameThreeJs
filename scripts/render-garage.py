"""Render the actual GLB assets as garage thumbnails with Blender background mode."""
import bpy, math
from pathlib import Path
from mathutils import Vector
root = Path(__file__).resolve().parent.parent
for id, filename in [('180sx','car1.glb'),('venturi','venturi-400-gt.glb')]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(root/'public/assets'/filename))
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    points = [o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
    lo = Vector([min(p[i] for p in points) for i in range(3)])
    hi = Vector([max(p[i] for p in points) for i in range(3)])
    center = (lo+hi)/2
    scale = 4.6/max(hi.x-lo.x, hi.y-lo.y)
    for o in objects:
        matrix=o.matrix_world.copy();o.parent=None;o.matrix_world=matrix
        o.data=o.data.copy();o.data.transform(o.matrix_world);o.matrix_world.identity()
        for v in o.data.vertices: v.co=Vector(((v.co.x-center.x)*scale,(v.co.y-center.y)*scale,(v.co.z-lo.z)*scale))
    bpy.ops.mesh.primitive_plane_add(size=200)
    floor=bpy.context.object
    mat=bpy.data.materials.new('Studio floor');mat.diffuse_color=(.025,.035,.05,1);floor.data.materials.append(mat)
    bpy.ops.object.camera_add(location=(5.8,-7.5,4.1))
    cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,.6))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=6.4
    scene=bpy.context.scene;scene.camera=cam
    scene.world=bpy.data.worlds.new('Garage studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.12,.16,.22,1)
    for loc,power,size in [((1,-4,7),1100,6),((-4,-1,3),700,5),((0,4,5),1500,4)]:
        bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
    scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
    scene.render.resolution_x=768;scene.render.resolution_y=432;scene.render.resolution_percentage=100
    scene.render.filepath=str(root/'public/assets'/f'{id}-garage.png')
    bpy.ops.render.render(write_still=True)
