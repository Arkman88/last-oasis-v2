import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,random
import bpy
from mathutils import Vector
from common.geometry import box, cylinder, solid_mesh, ring
from common.materials_v2 import source_material
from common.mechanical_v2_export import bake_export_and_preview
SLUGS=['bearing_s017', 'bolt_s018', 'nut_s019', 'washer_s020', 'spring_s021', 'gear_s022', 'shaft_s023', 'coupling_s024', 'gasket_s025', 'seal_s026', 'o_ring_s027', 'filter_element_s028', 'impeller_s029', 'hose_fitting_s030', 'ball_valve_s031', 'pressure_gauge_s032', 'hydraulic_hose_s033']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=512);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;seed=57016+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/survival/{slug}.glb'),asset_path(root, f'assets/source/survival/{slug}.blend')]:
 if f.exists() and not cli_args.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.32,.29,.23),0,.88,False),('edge',(.24,.22,.18),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)

from math import pi, sin, cos
for k,c,m,r,w in [('blue',(.025,.075,.16),.25,.32,False),('silver',(.32,.34,.33),.75,.45,True),('red',(.35,.045,.025),.3,.65,True),('yellow',(.55,.32,.045),.25,.7,True),('ivory',(.48,.45,.34),.1,.75,False),('copper',(.38,.15,.055),.65,.6,False)]:
 M[k]=source_material(k,c,m,r,w,seed)
def C(n,c,r,h,k='steel',axis='Z',v=24):return cylinder(n,c,r,h,M[k],axis,v,.002)
def rod(n,a,b,r=.025,k='steel'):
 a,b=Vector(a),Vector(b);delta=b-a
 o=C(n,(a+b)/2,r,delta.length,k,v=12);o.rotation_euler=Vector((0,0,1)).rotation_difference(delta.normalized()).to_euler();return o


M['wood']=source_material('wood',(.26,.15,.07),0,.85,False,seed)

name=slug.rsplit('_s',1)[0]
def plate(n,w,l,h,k='steel',z=None):return B(n,(0,0,h/2 if z is None else z),(w,l,h),k,min(.004,h/5))
def R(n,c,outer,inner,h,k='steel',axis='Z'):return ring(n,c,outer,inner,h,M[k],axis,32)
def handle(k='dark',length=.16):B('Handle',(0,-length/2,.025),(.035,length,.04),k,.006)
def pins(count=4,y=.045):
 for i in range(count):B('Pin',((i-(count-1)/2)*.018,y,.012),(.009,.04,.008),'silver',.001)
def bottle(k='teal',r=.045,h=.19):
 C('Body',(0,0,h/2),r,h,k);C('Neck',(0,0,h+.012),r*.48,.025,k);C('Cap',(0,0,h+.031),r*.55,.025,'dark')
def coil(k='dark',r=.10,t=.009):
 for j in range(3):R('Coiled turn',(0,0,t*(j*2+1)),r+j*.002,r-2*t+j*.002,2*t,k)

M['rubber']=source_material('rubber',(.035,.035,.03),0,.83,False,seed,family='rubber')
M['paper']=source_material('filter paper',(.48,.37,.20),0,.85,False,seed,family='cloth')
M['brass']=source_material('brass',(.48,.32,.12),.75,.48,False,seed,family='copper')
def tube(n,pts,r,k='steel',segments=10):
 vs=[]; fs=[]
 for i,p in enumerate(pts):
  p=Vector(p); t=(Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(0,i-1)])).normalized(); u=t.cross(Vector((0,0,1)))
  if u.length<1e-6:u=t.cross(Vector((1,0,0)))
  u.normalize(); v=t.cross(u).normalized()
  for j in range(segments):
   a=2*pi*j/segments;vs.append(tuple(p+r*(cos(a)*u+sin(a)*v)))
 for i in range(len(pts)-1):
  for j in range(segments):
   a=i*segments+j;b=i*segments+(j+1)%segments;fs.append((a,b,b+segments,a+segments))
 fs.extend([tuple(reversed(range(segments))),tuple(range(len(vs)-segments,len(vs)))])
 return solid_mesh(n,vs,fs,M[k],0)
def hexring(n,c,outer,inner,h,k='steel',count=6):
 x,y,z=c;vs=[];fs=[]
 for zz,rr in [(z-h/2,outer),(z-h/2,inner),(z+h/2,outer),(z+h/2,inner)]:
  for i in range(count):a=2*pi*i/count;vs.append((x+rr*cos(a),y+rr*sin(a),zz))
 for i in range(count):
  j=(i+1)%count;fs.extend([(i,j,j+2*count,i+2*count),(i+count,i+3*count,j+3*count,j+count),(i+2*count,j+2*count,j+3*count,i+3*count),(i,i+count,j+count,j)])
 return solid_mesh(n,vs,fs,M[k],0)
if name=='bearing':
 R('Outer race',(0,0,.0125),.05,.041,.025,'silver');R('Inner race',(0,0,.0125),.026,.017,.025,'silver')
 for i in range(12):
  a=i*pi/6;bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=8,radius=.007,location=(.0335*cos(a),.0335*sin(a),.0125));bpy.context.object.data.materials.append(M['steel'])
elif name=='bolt':
 C('Shank',(0,0,.045),.008,.09,'silver');C('Hex head',(0,0,.095),.017,.016,'steel',v=6)
 tube('Thread',[(.0085*cos(i*pi/12),.0085*sin(i*pi/12),.004+i*.00012) for i in range(361)],.001,'silver',6)
elif name=='nut':hexring('Hex nut',(0,0,.008),.018,.009,.016,'silver',12 if False else 6)
elif name=='washer':R('Washer',(0,0,.002),.024,.012,.004,'silver')
elif name=='spring':tube('Spring',[(.025*cos(i*pi/12),.025*sin(i*pi/12),.004+i*.0012) for i in range(121)],.003,'steel')
elif name=='gear':
 R('Gear body',(0,0,.018),.047,.018,.036,'steel')
 for i in range(16):
  a=i*pi/8;o=B('Tooth',(.05*cos(a),.05*sin(a),.018),(.018,.012,.035),'silver',.001);o.rotation_euler.z=a
elif name=='shaft':
 C('Shaft',(0,0,.12),.023,.24,'silver');C('Shoulder',(0,0,.05),.034,.045,'steel');B('Key',(.023,0,.18),(.008,.009,.055),'steel',.001)
elif name=='coupling':
 for z in (.009,.027):R('Coupling half',(0,0,z),.055,.018,.017,'steel')
 R('Flexible insert',(0,0,.018),.052,.019,.006,'rubber')
 for i in range(6):a=i*pi/3;C('Fastener',(.042*cos(a),.042*sin(a),.038),.005,.006,'silver',v=6)
elif name=='gasket':
 R('Flange gasket',(0,0,.002),.06,.035,.004,'rubber')
elif name=='seal':
 R('Seal body',(0,0,.006),.035,.021,.012,'rubber');R('Retaining shell',(0,0,.006),.0355,.033,.012,'steel');R('Lip',(0,0,.01),.025,.019,.004,'rubber')
elif name=='o_ring':
 bpy.ops.mesh.primitive_torus_add(major_segments=48,minor_segments=12,location=(0,0,.0025),major_radius=.0225,minor_radius=.0025);bpy.context.object.data.materials.append(M['rubber'])
elif name=='filter_element':
 R('Lower cap',(0,0,.006),.045,.022,.012,'steel');R('Upper cap',(0,0,.154),.045,.022,.012,'steel');R('Core',(0,0,.08),.025,.022,.148,'steel')
 for i in range(32):a=i*pi/16;o=B('Pleat',(.033*cos(a),.033*sin(a),.08),(.019,.003,.142),'paper',.0005);o.rotation_euler.z=a
elif name=='impeller':
 R('Back plate',(0,0,.004),.065,.018,.008,'silver');R('Hub',(0,0,.018),.025,.018,.036,'steel')
 for i in range(6):
  a=i*pi/3;pts=[(.025*cos(a+t*.7)+t*.035*cos(a+t*.7),.025*sin(a+t*.7)+t*.035*sin(a+t*.7),.017) for t in [j/8 for j in range(9)]]
  for p,q in zip(pts,pts[1:]):
   p,q=Vector(p),Vector(q);v=q-p;o=B('Vane',(p+q)/2,(v.length+.001,.004,.026),'silver',.0005);o.rotation_euler.z=__import__('math').atan2(v.y,v.x)
elif name=='hose_fitting':
 R('Bore',(0,0,.0375),.013,.007,.075,'silver');hexring('Hex collar',(0,0,.035),.023,.012,.022,'steel')
 for z in (.008,.016,.024,.055,.063,.071):R('Barb or thread',(0,0,z),.016,.012,.004,'silver')
elif name=='ball_valve':
 R('Valve body',(0,0,.05),.045,.019,.055,'brass');R('Lower union',(0,0,.013),.028,.019,.026,'steel');R('Upper union',(0,0,.087),.028,.019,.026,'steel');C('Stem',(.043,0,.05),.009,.025,'steel','X');B('Lever',(.06,.045,.05),(.012,.12,.016),'red',.003)
elif name=='pressure_gauge':
 C('Case',(0,0,.0175),.05,.035,'steel');C('Dial',(0,0,.036),.044,.003,'ivory');R('Bezel',(0,0,.039),.05,.044,.006,'silver')
 for i in range(25):a=-pi*.75+i*pi*1.5/24;o=B('Tick',(.038*sin(a),.038*cos(a),.038),(.0015,.006 if i%4==0 else .003,.001),'dark',0);o.rotation_euler.z=-a
 B('Needle',(0,.014,.04),(.002,.03,.0015),'red',0);C('Pivot',(0,0,.041),.004,.003,'steel');C('Process connection',(0,-.058,.017),.009,.025,'brass','Y',6)
elif name=='hydraulic_hose':
 pts=[(.083*cos(i*2*pi/96),.083*sin(i*2*pi/96),.012+i*.00016) for i in range(193)];tube('Hose',pts,.009,'rubber',12)
 for p,q in [(pts[0],pts[1]),(pts[-1],pts[-2])]:
  p,q=Vector(p),Vector(q);v=(p-q).normalized();rod('Crimp fitting',p,p+v*.035,.014,'silver')
else:raise RuntimeError(name)
# Clean local geometry before baking; retain strict roundtrip validation.
import bmesh
for obj in list(bpy.context.scene.objects):
 if obj.type!='MESH':continue
 bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-7);bmesh.ops.triangulate(bm,faces=list(bm.faces));bad=[f for f in bm.faces if f.calc_area()<=1e-12]
 if bad:bmesh.ops.delete(bm,geom=bad,context='FACES')
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(obj.data);bm.free();obj.data.update()
# Normalize actual evaluated mesh bounds and move ports with geometry.
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
zmin=min((o.matrix_world@v.co).z for ob in objs for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in objs:o.location.z-=zmin
ports={name:((pos[0],pos[1],pos[2]-zmin),direction) for name,(pos,direction) in ports.items()}
bpy.context.view_layer.update()
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
