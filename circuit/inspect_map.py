import bpy, numpy as np, bmesh
from pathlib import Path
folder=Path(__file__).resolve().parent.parent/'public'/'assets'
for filename,name in [('mandalika_circuit','Main_Asphalt'),('track_collision','COLLISION_TRACK')]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(folder/(filename+'.glb')))
 ob=bpy.data.objects[name]
 m=ob.data
 pts=np.array([tuple(ob.matrix_world@v.co) for v in m.vertices])
 print('CHECK',filename,len(bpy.data.objects),len(bpy.data.images),pts.min(0),pts.max(0),min(f.normal.z for f in m.polygons),flush=True)
 assert np.max(abs(pts[:,2]))<.0001 and min(f.normal.z for f in m.polygons)>.999
 bm=bmesh.new();bm.from_mesh(m);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001)
 assert len(bm.verts)==4000 and sum(e.is_boundary for e in bm.edges)==4000
 assert all(len(e.link_faces) in (1,2) for e in bm.edges)
 assert abs(sum(f.calc_area() for f in bm.faces)/14-4000)<1
 assert all(i.size[0]>0 for i in bpy.data.images)
 bm.free()
 print('CHECK OK',filename)
