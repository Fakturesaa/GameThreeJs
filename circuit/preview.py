import bpy
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=str(root/'mandalika_circuit.blend'))
s=bpy.context.scene
cam=s.camera
for name,eye,target,lens in [('overview',(0,0,1350),(0,0,0),0),('grid',(-14,-258,5),(88,-256,3),34),('paddock',(192,-155,94),(24,-246,0),31),('coast',(-540,-335,230),(15,10,0),32)]:
 cam.location=eye
 cam.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
 if lens:
  cam.data.type='PERSP';cam.data.lens=lens
  s.render.resolution_x=1200;s.render.resolution_y=750
 s.render.filepath=str(root/(name+'.png'))
 bpy.ops.render.render(write_still=True)
