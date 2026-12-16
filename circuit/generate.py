# Run in an isolated Blender 2.93 background process with --factory-startup
import bpy, math, random, os, numpy as np
from math import sin,cos,pi
from mathutils import Vector
from pathlib import Path
from collections import defaultdict
root=Path(__file__).resolve().parent
assets=root.parent/'public'/'assets'
os.chdir(str(root))
random.seed(73)
rnd=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
sc.name='Teluk Selatan'
def collection(name,parent):
 c=bpy.data.collections.new(name); parent.children.link(c);return c
master=collection('RACING_CIRCUIT',sc.collection)
groups=[collection(n,master) for n in ['01_TRACK','02_TERRAIN','03_SAFETY','04_BUILDINGS','05_VEGETATION','06_ENVIRONMENT','07_LOD','08_COLLISION','09_DESIGN']]
# Cubic Bezier centre line, counterclockwise from pit straight
segments=[
((-415,-330),(-165,-330),(165,-330),(415,-330)),
((415,-330),(575,-330),(562,-166),(462,-166)),
((462,-166),(353,-166),(325,-80),(437,-37)),
((437,-37),(585,20),(620,196),(482,280)),
((482,280),(324,376),(192,341),(196,239)),
((196,239),(200,137),(352,174),(330,79)),
((330,79),(308,-16),(207,9),(127,-67)),
((127,-67),(47,-143),(-47,-157),(-88,-71)),
((-88,-71),(-129,15),(29,63),(35,177)),
((35,177),(41,291),(-84,372),(-223,292)),
((-223,292),(-362,212),(-288,74),(-398,103)),
((-398,103),(-508,132),(-482,303),(-591,245)),
((-591,245),(-700,187),(-594,42),(-516,-20)),
((-516,-20),(-438,-82),(-284,3),(-258,-103)),
((-258,-103),(-232,-209),(-449,-147),(-501,-202)),
((-501,-202),(-553,-257),(-520,-330),(-415,-330))]
t=np.linspace(0,1,501)[:,None]
raw=np.vstack([((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d)[:-1] for a,b,c,d in np.array(segments)])
raw=np.vstack([raw,raw[0]])
def lengths(p):return np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
ds=lengths(raw); scale=4000/ds[-1]; N=2000
p=np.array([np.interp(np.arange(N)*ds[-1]/N,ds,x)*scale for x in raw.T]).T
length=lengths(np.vstack([p,p[0]]))[-1]
v=np.roll(p,-1,axis=0)-np.roll(p,1,axis=0)
v/=np.linalg.norm(v,axis=1)[:,None]
n=np.column_stack([-v[:,1],v[:,0]])
curv=np.linalg.norm(np.roll(v,-1,axis=0)-v,axis=1)/2
print('ROAD',length,scale,'min radius',1/max(curv),flush=True)
Y=-330*scale
def Q(i,w,z=0):
 x,y=p[i%N]+n[i%N]*w
 return (x,y,z)
curve=bpy.data.curves.new('Centreline | 4000 m','CURVE');curve.dimensions='3D'
sp=curve.splines.new('BEZIER');sp.bezier_points.add(len(segments)-1);sp.use_cyclic_u=True
for i,b in enumerate(sp.bezier_points):
 b.co=(*np.multiply(segments[i][0],scale),0)
 b.handle_left=(*np.multiply(segments[i-1][2],scale),0)
 b.handle_right=(*np.multiply(segments[i][1],scale),0)
guide=bpy.data.objects.new('Route • editable spline',curve);groups[8].objects.link(guide);guide.hide_render=True;guide.hide_set(True)
mats={}
rng=np.random.default_rng(4)
def material(name,h,noise=0,rough=.79):
 m=bpy.data.materials.new(name);m.use_nodes=True
 rgb=np.array(list(bytes.fromhex(h)))/255
 col=tuple(((rgb+.055)/1.055)**2.4)+(1,)
 m.diffuse_color=col;bs=m.node_tree.nodes.get('Principled BSDF')
 bs.inputs['Base Color'].default_value=col;bs.inputs['Roughness'].default_value=rough
 if noise:
  size=512
  tex=bpy.data.images.new(name,size,size,alpha=False)
  a=np.zeros((size,size,4),dtype=np.float32);a[:,:,3]=1
  f=rng.normal(0,noise,(size,size))
  for k in [8,32,96]:
   j=np.arange(size)*k*2*pi/size
   f+=noise*.24*np.outer(np.sin(j),np.cos(j+1))
  a[:,:,:3]=np.clip(rgb+f[:,:,None],0,1)
  tex.pixels.foreach_set(a.ravel());tex.pack()
  node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=tex
  m.node_tree.links.new(node.outputs[0],bs.inputs[0])
 mats[name]=m
for key,color,s in [('bitumen','393c41',.041),('turf','929751',.052),('gravel','c8af89',.077),('surf','338d99',.014)]:material(key,color,s)
for key,c in dict(chalk='f4efe1',red='b33c31',clay='a85744',jade='187e78',sand='ddc694',sea='226887',foam='98d4cb',olive='758243',hill='536e48',ridge='607d7b',palm='416331',leaf='719142',bark='735139',rubber='20242a',steel='9fa8a7',slate='34404a',glass='275162',cement='aaaba1',ochre='e6a438').items():material(key,c,rough=.24 if key=='glass' else .76)
buf=defaultdict(lambda:[[],[],[],[]])
def face(k,m,pts,uv=None):
 V,F,M,U=buf[k];j=len(V);V.extend(pts);F.append(tuple(range(j,j+len(pts))));M.append(m)
 if uv is not None:U.extend(uv)
def box(k,m,x,y,z,w,d,h,r=0):
 a=cos(r)*w/2;b=sin(r)*w/2;c=-sin(r)*d/2;e=cos(r)*d/2
 pts=[(x+i*a+j*c,y+i*b+j*e,z+l*h) for l in (0,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
 for ids in [(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(3,2,1,0)]:face(k,m,[pts[i] for i in ids])
def strip(k,m,i,a,b,z=0,hi=None):
 h=z if hi is None else hi
 face(k,m,[Q(i,a,z),Q(i+1,a,z),Q(i+1,b,h),Q(i,b,h)],[(i/7,a/14),((i+1)/7,a/14),((i+1)/7,b/14),(i/7,b/14)])
def trackbox(k,m,i,w,z,l,d,h):
 box(k,m,*Q(i,w,z),l,d,h,math.atan2(v[i,1],v[i,0]))
def pit(i):
 x,y=p[i%N];return abs(y-Y)<.01 and abs(x)<231
for i in range(N):
 strip((0,'Main_Asphalt'),'bitumen',i,-7,7)
 strip((7,'COLLISION_TRACK'),'slate',i,-7,7)
 for side,name in [(1,'Left'),(-1,'Right')]:
  def band(k,m,a,b,z):strip((0,k),m,i,*sorted((side*a,side*b)),z)
  band('Track_Markings','chalk',6.64,6.86,.012)
  entry=side==1 and pit(i)
  if entry:
   band('Pit_Lane','bitumen',7,23,0)
   band('Pit_Lines','chalk',19,19.18,.012)
   if abs(p[i,0])<170:band('Pit_Lines','jade',8,12,.009)
  else:
   band('Curbs_'+name,'red' if i%2 else 'chalk',7,8.3,0)
   band('Runoff_Areas','clay' if curv[i]>.006 else 'jade',8.3,11,0)
   band('Gravel_Traps','gravel',11,21,-.02)
  if entry:continue
  for z in [.25,.6]:
   strip((2,'Guardrails_'+name),'steel',i,side*20,side*20,z,z+.28)
  strip((7,'COLLISION_BARRIERS'),'steel',i,side*20,side*20,-.12,1.2)
  if i%3==0:trackbox((2,'Rail_posts'),'slate',i,side*20.13,-.12,.15,.16,1.05)
  if curv[i]>.009 and i%2==0:trackbox((2,'Tire_Barriers'),'rubber' if i%8 else 'red',i,side*19,.0,3.96,1.2,1)
  if i%4==0 and (curv[i]>.006 or abs(p[i,1]-Y)<1):
   trackbox((2,'Safety_Fences'),'slate',i,side*20,-.1,.1,.1,3.5)
   for z in (1.4,2.3,3.3):
    for j in range(i,i+4):strip((2,'Fence_Wires'),'slate',j,side*20,side*20,z,z+.035)

# Start grid and pit complex
def B(name,m,x,y,z,w,d,h,g=3):box((g,name),m,x,Y+y,z,w,d,h)
for j in range(26):
 x=74-j*7;y=2.9*(-1)**j
 for dy in [-1,1]:B('Grid','chalk',x,y+dy,.012,2,.12,.003,0)
 B('Grid','chalk',x+1,y,.012,.12,2,.003,0)
for j in range(32):
 for r in range(3):B('Finish','chalk' if (j+r)%2 else 'rubber',88+r*.4,j*.4-6.2,.013,.4,.4,.004,0)
for g,name in [(2,'Track_Walls'),(7,'COLLISION_WALLS')]:B(name,'cement',0,8.6,0,344,.55,1.1,g)
for y in [-9,9]:B('Gantry','slate',88,y,0,1,.65,7.4)
B('Gantry','jade',88,0,5.4,1,19,2.1)
for j in range(5):
 B('Starting_Lights','rubber',87.6,(j-2)*.74,4.5,.6,.67,.95)
 B('Starting_Lights','red',87.27,(j-2)*.74,4.95,.06,.38,.38)
def label(text,x,y,z,size,angle):
 f=bpy.data.curves.new(text,'FONT');f.body=text;f.align_x='CENTER';f.align_y='CENTER';f.size=size;f.extrude=.012
 ob=bpy.data.objects.new('Sign_'+text,f);groups[2].objects.link(ob);ob.location=(x,Y+y,z);ob.rotation_euler=(pi/2,0,angle);f.materials.append(mats['chalk'])
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.convert(target='MESH');ob.select_set(False)
label('T E L U K    S E L A T A N',87.45,0,6.45,1.4,-pi/2)
for d in [150,100,50]:
 x=415*scale-d
 B('Braking_Markers','slate',x,-11,0,.12,2.8,1.7,2);label(str(d),x-.08,-11,1,1.14,-pi/2)
B('Pit_Base','cement',0,34,-.16,216,22,5)
B('Pit_Suites','glass',0,34,4.84,215,21,4)
for z in [4.6,8.8]:B('Pit_Canopy','chalk',0,33,z,220,25,.55)
for j in range(36):
 x=j*6-105
 B('Garage_Doors','slate',x,22.9,0,5.45,.25,4.2)
 B('Garage_Fascia','red' if j%6<3 else 'jade',x,22.7,3.75,5.45,.3,.56)
 B('Pit_Mullions','steel',x,23.4,5,.18,.25,3.8)
 B('Roof_Fins','steel',x,34,9.35,.15,22,.16)
B('Paddock','cement',0,58,-.09,288,72,.06)
for x in range(-120,121,40):
 B('Service_Buildings','cement',x,74,-.05,32,14,5)
 B('Service_Roofs','chalk',x,74,4.9,34,16,.5)
for z,w in [(0,11),(10,14),(15,17)]:
 B('Race_Control','glass' if z else 'chalk',126,31,z,w,w,5 if z else 10)
 B('Tower_Eaves','slate',126,31,z+(5 if z else 10),w+2,w+2,.55)
B('Tower_Mast','steel',126,31,20,.14,.14,8)
for x in [-98,-32,34,100]:
 for j in range(15):
  y=-25-j*1.05
  B('Main_Grandstand','cement',x,y,-.16,64,1.06,1+j*.56)
  for l in range(8):
   B('Seat_Banks',['jade','jade','chalk','red'][(l+j//5)%4],x-28+l*8,y,.84+j*.56,7.25,.52,.46)
 for dx in [-30,-10,10,30]:
  B('Roof_Truss','slate',x+dx,-40,0,.48,.48,15)
  B('Roof_Truss','slate',x+dx,-32,13,.35,22,.55)
 for j in range(8):
  B('Canopy','chalk',x,-42+j*2.75,13.6+.12*abs(j-4),65,2.8,.35)
 B('Stand_Fascia','jade',x,-21,13.4,65,.32,.84)
# Coast and open mountain ribbons
def ground(key,m,x1,x2,y1,y2,z,u):
 face(key,m,[(x1,y1,z),(x2,y1,z),(x2,y2,z),(x1,y2,z)],[(x/u,y/u) for x,y in [(x1,y1),(x2,y1),(x2,y2),(x1,y2)]])
ground((1,'Main_Terrain'),'turf',-1100,1100,Y-90,1000,-.12,55)
ground((7,'COLLISION_TERRAIN'),'olive',-1100,1100,Y-115,1000,-.12,55)
ground((1,'Ocean'),'surf',-1600,1600,-1800,Y-140,-1.1,140)
def coast(i,j):
 x=-1100+i*10
 return x,Y-[90,109,142,145,176,227][j]-((sin(i*.14)+.5*sin(i*.33))*10 if j else 0),[-.12,-.17,-.95,-.98,-1,-1.1][j]
for i in range(220):
 for j,m in enumerate(['turf','sand','foam','jade','sea']):
  face((1,'Coastline'),m,[coast(i,j+1),coast(i+1,j+1),coast(i+1,j),coast(i,j)],[(i/6,0),((i+1)/6,0),((i+1)/6,1),(i/6,1)])
for j in range(380):
 x=rnd(-800,800);y=Y-rnd(235,720)
 face((5,'Ocean_Details'),'foam',[(x,y,-1.03),(x+rnd(4,24),y,-1.03),(x+2,y+.36,-1.03)])
for r,name,m in [(0,'Near_Hills','olive'),(1,'Far_Hills','hill'),(2,'Distant_Mountains','ridge')]:
 prev=None
 for i in range(121):
  a=-.49+i*(pi+.98)/120
  h=(.65+.25*sin(7*a+r)+.13*cos(16*a)+rnd(-.08,.08))*(98+95*r)
  h*=min(1,i/12,(120-i)/12)
  row=[(cos(a)*(580+145*r+dx),sin(a)*(390+137*r+dx),z) for dx,z in [(-18,-2),(60,h*.53),(142,h)]]
  if prev:
   for j in [0,1]:
    for tri in [(prev[j],row[j],row[j+1]),(prev[j],row[j+1],prev[j+1])]:face((1,name),m,tri[::-1])
  prev=row
# Palm groves, broadleaf crowns and grasses
def crown(k,x,y,z,r,m):
 ring=[(x+r*cos(j*pi/3),y+r*sin(j*pi/3),z) for j in range(6)]
 for j in range(6):
  face(k,m,[ring[j-1],ring[j],(x,y,z+r)])
  face(k,m,[ring[j],ring[j-1],(x,y,z-r*.7)])
def palm(k,x,y,h,level):
 box(k,'bark',x,y,-.13,.29,.29,h)
 for j in range([10,6,4][level]):
  a=j*2.4;L=h*rnd(.28,.46)
  def leaf(d,w,z):return (x+L*(cos(a)*d-sin(a)*w),y+L*(sin(a)*d+cos(a)*w),h+L*z)
  m='leaf' if j%2 else 'palm'
  face(k,m,[leaf(0,0,-.05),leaf(.45,-.14,.18),leaf(1,0,rnd(-.48,.03)),leaf(.45,.14,.18)])
for mat in mats.values():mat.use_backface_culling=False
for i in range(610):
 x=rnd(-590,590);y=rnd(Y-87,344)
 if min(np.sum((p-[x,y])**2,axis=1))<32**2 or (abs(x)<255 and Y-52<y<Y+102):continue
 level=2 if abs(x)>490 or y>290 else 1 if i%3 else 0
 k=(4,'Palm_Trees_LOD'+str(level))
 if i%3==0 or y<Y-45:palm(k,x,y,rnd(6,13),level)
 else:
  h=rnd(2.5,6);k=(4,'Tropical_Trees_LOD'+str(level));box(k,'bark',x,y,-.14,.46,.46,h)
  for j in range(3-level):crown(k,x+j*1.45,y,h+2,rnd(2.5,4),'palm' if j%2 else 'hill')
 crown((4,'Bushes'),x-3,y,.6,1.3,'olive')
 for j in range(4):face((4,'Grass_Clusters'),'leaf',[(x+j,y+2,-.13),(x+j+.38,y+2,-.13),(x+j+.4,y+2.15,.55)])
for level in range(3):palm((6,'LOD%d_Palm'%level),0,0,9,level)

for (g,name),(V,F,M,U) in buf.items():
 mesh=bpy.data.meshes.new(name)
 ids={pt:j for j,pt in enumerate(dict.fromkeys(V))}
 mesh.from_pydata(list(ids),[],[tuple(ids[V[j]] for j in f) for f in F]);mesh.update()
 materials=list(dict.fromkeys(M))
 for m in materials:mesh.materials.append(mats[m])
 for poly,m in zip(mesh.polygons,M):poly.material_index=materials.index(m)
 if U:mesh.uv_layers.new().data.foreach_set('uv',np.asarray(U,dtype=np.float32).ravel())
 obj=bpy.data.objects.new(name,mesh);groups[g].objects.link(obj)
 if name=='Main_Asphalt':obj['width_m']=14;obj['length_m']=length
bpy.context.view_layer.update()
def export(name,groupids):
 bpy.ops.object.select_all(action='DESELECT')
 tris=0
 for i in groupids:
  for o in groups[i].objects:
   o.select_set(True);tris+=sum(len(f.vertices)-2 for f in o.data.polygons)
 print('EXPORT',name,tris,flush=True)
 bpy.ops.export_scene.gltf(filepath=str(assets/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_extras=True,export_cameras=False,export_lights=False)
 bpy.ops.object.select_all(action='DESELECT')
 return tris
count=export('mandalika_circuit',range(6));coll=export('track_collision',[7])
for g in groups[6:8]:g.hide_render=True;g.hide_viewport=True
sun=bpy.data.lights.new('Afternoon','SUN');sun.energy=3.4;sun.angle=.055
light=bpy.data.objects.new('Afternoon',sun);groups[5].objects.link(light);light.rotation_euler=(.48,-.56,-.4)
sc.world=bpy.data.worlds.new('Coastal sky');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.55,.73,.91,1)
cam=bpy.data.cameras.new('Preview');cam.clip_end=5000
ob=bpy.data.objects.new('Preview',cam);groups[5].objects.link(ob);sc.camera=ob
ob.location=(0,0,1350);cam.type='ORTHO';cam.ortho_scale=1240
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  s=area.spaces.active;s.clip_end=6500;s.region_3d.view_distance=945;s.region_3d.view_rotation=(1,0,0,0);s.region_3d.view_perspective='ORTHO';s.overlay.show_overlays=False;s.shading.color_type='MATERIAL'
sc.render.resolution_x=1600;sc.render.resolution_y=1000;sc.render.resolution_percentage=100
sc.render.engine='CYCLES';sc.cycles.samples=4;sc.cycles.max_bounces=1
sc['length_m']=length;sc['visual_triangles']=count;sc['collision_triangles']=coll
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'mandalika_circuit.blend'))
