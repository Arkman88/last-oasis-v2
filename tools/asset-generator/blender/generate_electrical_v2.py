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
from common.electrical_v2_export import bake_export_and_preview
SLUGS=['fuse_s034', 'relay_s035', 'contactor_s036', 'circuit_breaker_s037', 'terminal_block_s038', 'capacitor_s039', 'resistor_s040', 'diode_s041', 'transistor_s042', 'circuit_board_s043', 'microchip_s044', 'sensor_s045', 'connector_s046', 'cable_coil_s047', 'electric_motor_s048', 'battery_cell_s049']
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

M['plastic']=source_material('plastic',(.12,.15,.14),0,.55,False,seed,family='plastic')
M['pcb']=source_material('pcb',(.035,.22,.10),0,.6,False,seed,family='plastic')
M['ceramic']=source_material('ceramic',(.64,.57,.42),0,.5,False,seed,family='ceramic')
def block(n,c,s,k='plastic',b=.001):return B(n,c,s,k,b)
def lead(a,b):return rod('Lead',a,b,.0015,'silver')
def terminals(count,y,z,spacing=.014):
 for i in range(count):
  x=(i-(count-1)/2)*spacing;block('Terminal',(x,y,z),(.009,.012,.004),'brass',.0005);C('Screw',(x,y,z+.003),.003,.002,'silver',v=16)
if name=='fuse':
 C('Ceramic cartridge',(0,0,.009),.009,.036,'ceramic','Y');
 for y in (-.022,.022):C('Metal cap',(0,y,.009),.010,.009,'silver','Y')
elif name=='relay':
 block('Base',(0,0,.005),(.035,.045,.01),'dark');block('Cover',(0,0,.025),(.032,.042,.035),'blue',.002)
 for x in (-.011,.011):
  for y in (-.014,0,.014):block('Pin',(x,y,-.004),(.003,.006,.012),'silver',.0003)
 block('Label',(0,0,.043),(.022,.028,.001),'ivory',0)
elif name in ('contactor','circuit_breaker','terminal_block'):
 w,l,h={'contactor':(.06,.08,.06),'circuit_breaker':(.035,.08,.055),'terminal_block':(.075,.035,.025)}[name];block('Housing',(0,0,h/2),(w,l,h),'plastic',.002)
 for y in (-l*.34,l*.34):terminals(3 if name!='circuit_breaker' else 2,y,h,.014)
 if name=='contactor':block('Actuator',(0,0,h+.003),(.03,.025,.008),'dark')
 if name=='circuit_breaker':block('Toggle',(0,0,h+.005),(.018,.018,.012),'red',.002)
 if name=='terminal_block':
  for x in (-.025,0,.025):block('Divider',(x,0,h+.004),(.003,l,.012),'dark')
elif name=='capacitor':
 C('Can',(0,0,.023),.014,.046,'blue');C('Top',(0,0,.047),.013,.002,'silver');block('Polarity stripe',(.014,0,.023),(.001,.007,.038),'ivory',0)
 for x in (-.005,.005):lead((x,0,0),(x,0,-.012))
elif name in ('resistor','diode'):
 r=.004 if name=='resistor' else .003; C('Body',(0,0,r),r,.018,'ceramic' if name=='resistor' else 'dark','Y')
 for y in (-1,1):lead((0,y*.009,r),(0,y*.027,r))
 for y,k in ([(-.005,'red'),(-.001,'dark'),(.003,'yellow'),(.006,'brass')] if name=='resistor' else [(.006,'silver')]):C('Band',(0,y,r),r+.00015,.0015,k,'Y')
elif name in ('transistor','microchip'):
 w,l,h=(.012,.017,.005) if name=='transistor' else (.022,.04,.004);block('Package',(0,0,h/2),(w,l,h),'dark',.0007)
 if name=='transistor':
  for x in (-.004,0,.004):lead((x,-l/2,.002),(x,-l/2-.014,.002))
 else:
  for side in (-1,1):
   for i in range(8):
    y=(i-3.5)*.004;block('Leg',(side*(w/2+.003),y,.001),(.007,.0018,.0015),'silver',.0002)
 C('Index',(-w*.25,l*.32,h+.0002),.0015,.0004,'ivory',v=12)
elif name=='circuit_board':
 block('PCB',(0,0,.002),(.10,.075,.004),'pcb',.001)
 for x in (-.043,.043):
  for y in (-.030,.030):R('Mount pad',(x,y,.0045),.004,.002,.001,'brass')
 for x,y in [(-.02,.012),(.022,-.012)]:
  block('IC',(x,y,.008),(.021,.026,.008),'dark')
  for side in (-1,1):
   for i in range(6):block('IC pin',(x+side*.013,y+(i-2.5)*.004,.005),(.006,.0015,.002),'silver',.0002)
 for i in range(8):
  x=-.035+i*.01;block('Trace',(x,-.025,.0043),(.001,.018,.0005),'copper',0);block('SMD',(x,.029,.006),(.006,.004,.003),'ceramic',.0003)
 C('Capacitor',(.032,.019,.013),.007,.018,'blue')
elif name=='sensor':
 C('Probe',(0,0,.035),.009,.07,'silver');hexring('Locknut',(0,0,.025),.014,.009,.009,'steel');C('Sensing face',(0,0,.071),.008,.003,'blue');C('Connector',(0,0,-.008),.007,.016,'dark')
 for z in (.013,.018,.032,.037,.042,.047):R('Thread',(0,0,z),.0097,.0088,.0015,'silver')
elif name=='connector':
 R('Shell',(0,0,.018),.017,.013,.036,'silver');C('Insulator',(0,0,.012),.012,.024,'dark')
 for i in range(5):a=2*pi*i/5;C('Contact',(.007*cos(a),.007*sin(a),.027),.0016,.009,'brass',v=12)
 R('Lock ring',(0,0,.009),.019,.016,.008,'steel')
elif name=='cable_coil':
 pts=[(.065*cos(i*2*pi/64),.065*sin(i*2*pi/64),.006+i*.00019) for i in range(257)];tube('Cable',pts,.005,'rubber',10)
 for p,q in [(pts[0],pts[1]),(pts[-1],pts[-2])]:
  p,q=Vector(p),Vector(q);rod('Exposed conductor',p,p+(p-q).normalized()*.012,.002,'copper')
elif name=='electric_motor':
 C('Stator',(0,0,.045),.043,.09,'teal','Y');
 for i in range(12):
  a=2*pi*i/12;o=block('Cooling fin',(.044*cos(a),0,.045+.044*sin(a)),(.012,.07,.004),'teal',.001);o.rotation_euler.y=-a
 for y in (-.049,.049):C('End bell',(0,y,.045),.046,.012,'steel','Y')
 C('Shaft',(0,.071,.045),.009,.035,'silver','Y');block('Terminal box',(0,0,.095),(.04,.04,.022),'teal');block('Foot',(0,0,.005),(.11,.075,.01),'steel')
elif name=='battery_cell':
 C('Cell',(0,0,.0325),.009,.065,'blue');C('Positive cap',(0,0,.066),.004,.003,'silver');C('Negative cap',(0,0,.001),.008,.002,'silver');block('Label',(.009,0,.032),(.0005,.006,.034),'ivory',0)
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
