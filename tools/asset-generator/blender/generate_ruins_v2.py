import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,random,math,os
import bpy
from mathutils import Vector
from common.geometry import box, cylinder, solid_mesh, ring
from common.materials_v2 import source_material
from common.ruins_v2_export import bake_export_and_preview
SLUGS=['broken_wall_r001', 'collapsed_corner_r002', 'broken_column_r003', 'collapsed_roof_r004', 'bent_truss_r005', 'broken_pole_r006', 'ruptured_pipe_r007', 'damaged_tank_r008', 'abandoned_pump_r009', 'broken_cabinet_r010', 'rusty_vent_r011', 'damaged_container_r012', 'car_wreck_r013', 'truck_wreck_r014', 'broken_barrier_r015', 'broken_sign_r016', 'damaged_gate_r017', 'scrap_heap_r018', 'torn_cables_r019', 'satellite_dish_r020']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='abandoned';seed=56000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/ruins/{slug}.glb'),asset_path(root, f'assets/source/ruins/{slug}.blend')]:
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

M['rust']=source_material('rust',(.24,.085,.035),.65,.86,True,seed)
def prism(n,outline,depth,k='concrete',y=0):
 v=[(x,y+d,z) for d in (-depth/2,depth/2) for x,z in outline]; q=len(outline)
 f=[tuple(range(q)),tuple(reversed(range(q,2*q)))]+[(i,i+q,(i+1)%q+q,(i+1)%q) for i in range(q)]
 return solid_mesh(n,v,f,M[k],0)
def wall():
 top=[(-1.4,2.1),(-1.28,2.02),(-1.12,2.08),(-.98,1.76),(-.8,1.65),(-.63,1.77),(-.45,1.48),(-.2,1.8),(-.04,1.52),(.15,1.12),(.29,1.19),(.46,.95),(.65,1.35),(.82,.92),(.95,.78),(1.15,.82),(1.4,.65)]
 prism('Fractured concrete',[(-1.4,0),(1.4,0)]+list(reversed(top)),.24)
 for x,z in top[1::3]:
  for y in (-.06,.06):bent('Exposed rebar',[(x,y,z-.12),(x+.025,y,z+.12),(x+rng.uniform(-.12,.12),y+.035,z+.27)],.012,'rust')
def bent(n,pts,r=.025,k='rust'):
 for p,q in zip(pts,pts[1:]):rod(n,p,q,r,k)
def debris(count=8):
 for i in range(count):
  x=rng.uniform(-1.2,1.2); y=rng.uniform(-.7,.7); w=rng.uniform(.13,.38); h=rng.uniform(.08,.22)
  o=prism('Broken fragment',[(x-w,0),(x+w,0),(x+w*.6,h),(x-w*.3,h*.7)],w,'edge',y);o.rotation_euler.z=rng.uniform(-.12,.12)
def pipe(n,x,z,length,r=.18):
 ring(n,(x,0,z),r,r-.035,length,M['rust'],'X',24)

for k,c,m,r in [('paint',(.07,.19,.17),0,.7),('rubber',(.025,.027,.025),0,.88),('seat',(.16,.12,.08),0,.9),('wood',(.32,.17,.065),0,.75),('lamp',(.65,.52,.29),0,.4),('fracture',(.26,.23,.19),0,.95)]:
 M[k]=source_material(k,c,m,r,True,seed,family={'seat':'cloth','lamp':'glass','fracture':'concrete'}.get(k,k))
def panel(n,pts,k='paint',th=.025):
 # Closed thin panel with thickness along its normal.
 vs=[Vector(p) for p in pts]; normal=(vs[1]-vs[0]).cross(vs[2]-vs[0]).normalized()*th; q=len(vs); vertices=vs+[v+normal for v in vs]; faces=[tuple(range(q)),tuple(reversed(range(q,2*q)))]+[(i,(i+1)%q,(i+1)%q+q,i+q) for i in range(q)]; return solid_mesh(n,vertices,faces,M[k],0)
def wheel(x,y,z,r):
 ring('Weathered tire',(x,y,z),r,r*.57,r*.62,M['rubber'],'Y',32)
 ring('Steel rim',(x,y,z),r*.59,r*.22,r*.42,M['rust'],'Y',24)
 C('Hub',(x,y,z),r*.22,r*.48,'steel','Y')
 for i in range(5):
  t=i*math.tau/5; C('Lug',(x+r*.16*math.cos(t),y+math.copysign(r*.26,y),z+r*.16*math.sin(t)),r*.035,.025,'steel','Y',6)
 for i in range(24):
  t=i*math.tau/24; o=B('Tread block',(x+(r-.008)*math.cos(t),y,z+(r-.008)*math.sin(t)),(.075,r*.54,.035),'rubber',.004); o.rotation_euler.y=math.pi/2-t

def vehicle(truck):
 L=5.4 if truck else 3.6; W=1.9 if truck else 1.55; r=.43 if truck else .32; ax=(-L*.31,L*.30); z=r+.18; y=W/2
 for side in (-1,1):
  B('Chassis rail',(0,side*W*.29,z),(L-.25,.11,.15),'rust')
 for x in (-L*.42,0,L*.42): B('Crossmember',(x,0,z),(.12,W*.65,.13),'rust')
 for x in ax:
  C('Axle',(x,0,r),.055,W,'rust','Y'); C('Differential',(x,0,r),.12,.25,'rust','Y')
  for side in (-1,1): wheel(x,side*(y-.08),r,r)
 B('Floor pan',(0,0,z+.14),(L-.3,W-.24,.09),'rust')
 front=-L/2; rear=L/2; c0=front+(.95 if truck else 1.15); c1=c0+(1.35 if truck else 1.95); sill=z+.2; belt=sill+(.62 if truck else .48); roof=belt+(.85 if truck else .58)
 # Side skins segmented around actual wheel openings.
 for side in (-1,1):
  yy=side*y
  cuts=[front]+[v for x in ax for v in (x-r*1.10,x+r*1.10)]+[rear]
  for j in (0,2,4):
   a,b=cuts[j:j+2]; panel('Lower quarter skin',[(a,yy,sill),(b,yy,sill),(b,yy,belt),(a,yy,belt)])
  for x in ax:
   for i in range(10):
    t0=i*math.pi/10;t1=(i+1)*math.pi/10; rr=r*1.10
    p0=(x+rr*math.cos(t0),yy,r+rr*math.sin(t0));p1=(x+rr*math.cos(t1),yy,r+rr*math.sin(t1)); top=max(belt,r+rr+.07)
    panel('Wheel arch skin',[p0,p1,(p1[0],yy,top),(p0[0],yy,top)])
  # Window frames, open glazing and damaged door.
  for x,xt in [(c0,c0+.25),(c1,c1-.18)]: rod('Window pillar',(x,yy,belt),(xt,side*(y-.13),roof),.035,'paint')
  if not truck: rod('B pillar',((c0+c1)/2,yy,belt),((c0+c1)/2,side*(y-.13),roof),.035,'paint')
  rod('Roof rail',(c0+.25,side*(y-.13),roof),(c1-.18,side*(y-.13),roof),.04,'paint')
  for x in [c0+.55] + ([] if truck else [c1-.38]): B('Door handle',(x,yy+side*.025,belt-.12),(.14,.045,.035),'steel',.005)
  B('Mirror',(c0+.12,side*(y+.12),belt+.16),(.15,.12,.10),'rust')
 panel('Dented roof',[(c0+.25,-y+.13,roof),(c1-.18,-y+.13,roof-.035),(c1-.18,y-.13,roof),(c0+.25,y-.13,roof+.025)],'paint',.045)
 for x in (c0,c1): rod('Window lower crossbar',(x,-y,belt),(x,y,belt),.035,'rust')
 for x in (c0+.25,c1-.18): rod('Roof crossbar',(x,-y+.13,roof),(x,y-.13,roof),.035,'paint')
 B('Engine block',(front+.55,0,sill+.18),(.65,.63,.43),'rust')
 for i in range(4): B('Engine rib',(front+.33+i*.13,0,sill+.42),(.07,.52,.06),'steel',.004)
 panel('Bent hood',[(front,-y,belt),(c0-.08,-y,belt+.12),(c0-.08,.15,belt+.21),(front,.15,belt+.08)],'paint',.04)
 B('Front fascia',(front,0,belt-.17),(.10,W-.12,.32),'rust')
 for i in range(9): B('Grille slat',(front-.065,-.44+i*.11,belt-.14),(.04,.045,.19),'steel',.003)
 for side in (-1,1): B('Headlamp housing',(front-.06,side*(y-.22),belt-.08),(.10,.25,.17),'rust'); B('Lamp remnant',(front-.12,side*(y-.22),belt-.08),(.035,.17,.11),'lamp',.008)
 for x in (front-.04,rear+.04): B('Bumper',(x,0,sill-.04),(.14,W,.12),'rust')
 for side in (-1,1):
  B('Seat cushion',(c0+.62,side*.37,sill+.14),(.43,.43,.14),'seat',.035); o=B('Seat back',(c0+.85,side*.37,sill+.42),(.13,.43,.52),'seat',.035);o.rotation_euler.y=-.12
 B('Dashboard',(c0+.12,0,belt-.09),(.24,W-.3,.16),'rubber'); ring('Steering wheel',(c0+.32,-.38,belt+.02),.17,.135,.035,M['rubber'],'X',24)
 if truck:
  for i in range(9): B('Bed plank',( (c1+rear)/2,-y+.12+i*(W-.24)/8,sill+.09),(rear-c1,.18,.075),'wood',.008)
  for side in (-1,1):
   for i in range(3): B('Bed side panel',(c1+(i+.5)*(rear-c1)/3,side*y,sill+.38),((rear-c1)/3-.035,.065,.48),'paint')
   for x in (c1,rear): B('Bed stake',(x,side*y,sill+.38),(.07,.09,.65),'rust')
 else:
  panel('Trunk lid',[(c1,-y,belt),(rear,-y,belt-.07),(rear,y,belt-.07),(c1,y,belt)],'paint',.035)
  B('Rear bench',(c1-.38,0,sill+.17),(.45,W-.35,.17),'seat',.035)
 for side in (-1,1): B('Tail lamp',(rear+.015,side*(y-.17),belt-.13),(.05,.19,.12),'rust')

idx=SLUGS.index(slug)+1
if idx==1:wall();debris(12)
elif idx==2:
 wall();o=prism('Return wall',[(0,0),(1.6,0),(1.6,.5),(.9,1.3),(0,2.0)],.24);o.rotation_euler.z=pi/2;o.location.x=-1.35;debris()
elif idx==3:
 prism('Column stump',[(-.24,0),(.24,0),(.24,1.2),(.05,1.42),(-.24,1.15)],.48)
 for x in (-.16,.16):
  for y in (-.16,.16):bent('Rebar',[(x,y,1.0),(x,y,1.48),(x+.15,y+.08,1.8)],.018)
 debris(4)
elif idx==4:
 for i in range(4):
  o=B('Fallen slab',(i*.48-.7,0,.3+i*.15),(.52,2,.18),'concrete');o.rotation_euler.y=.32+i*.12
 for i in range(5):bent('Rebar',[(-1, -.8+i*.4,.25),(0,-.8+i*.4,.5),(1.4,-.8+i*.4,.8)],.016)
elif idx==5:
 for y in (-.18,.18):
  bent('Buckled chord',[(-1.6,y,.1),(-.4,y,.35),(.4,y,.12),(1.6,y,.6)],.065)
  bent('Upper chord',[(-1.6,y,.7),(-.4,y,1.05),(.4,y,.62),(1.6,y,1.1)],.05)
  for i in range(4):rod('Diagonal',(-1.6+i*.8,y,.25),(-.8+i*.8,y,.8),.035,'rust')
elif idx==6:
 C('Pole stump',(0,0,.55),.14,1.1,'concrete');rod('Fallen pole',(.2,0,.18),(3.5,.5,.35),.13,'concrete');B('Crossarm',(3.1,.5,.35),(.15,1.5,.13),'rust');bent('Wire',[(3.1,1,.4),(2.5,1.4,.1),(1.8,1.6,.04)],.018)
elif idx==7:
 pipe('Left pipe',-.8,.24,1.3);pipe('Right pipe',.9,.31,1.1)
 for x in (-1.42,1.43):ring('Flange',(x,0,.24 if x<0 else .31),.25,.15,.07,M['rust'],'X',24)
 for i in range(8):
  t=i*pi/4;rod('Torn lip',(-.15,.16*cos(t),.24+.16*sin(t)),(-.02,.19*cos(t),.24+.19*sin(t)),.022,'rust')
elif idx==8:
 ring('Open tank',(0,0,.9),.72,.67,1.65,M['rust'],'Z',32);C('Bottom',(0,0,.08),.72,.16,'steel');o=B('Fallen lid',(.8,.3,.18),(1.2,1.1,.08),'teal');o.rotation_euler.y=.2
 for z in (.35,1.3):ring('Band',(0,0,z),.75,.70,.07,M['steel'],'Z',32)
elif idx==9:
 B('Skid',(0,0,.08),(1.8,.8,.16),'rust');C('Pump casing',(-.45,0,.48),.38,.32,'teal','X');ring('Open suction',(-.66,0,.48),.22,.13,.12,M['rust'],'X',24);C('Motor',(.48,0,.45),.24,.65,'rust','X');rod('Bare shaft',(-.25,0,.45),(.16,0,.45),.05);C('Outlet',(-.45,0,.87),.13,.32,'rust')
elif idx==10:
 for x in (-.43,.43):B('Side',(x,0,.9),(.07,.45,1.8),'teal')
 for z in (.04,1.76):B('Cap',(0,0,z),(.9,.45,.08),'rust')
 B('Back',(0,.21,.9),(.9,.05,1.8),'steel');o=B('Hanging door',(.7,-.42,.85),(.8,.06,1.65),'teal');o.rotation_euler.z=.7
 for i in range(5):B('Breaker',(-.28+i*.14,.1,1.1),(.10,.15,.24),'dark');bent('Wire',[(-.28+i*.14,.02,1),(-.2+i*.1,-.1,.65),(.1+i*.08,-.2,.3)],.012,'copper')
elif idx==11:
 B('Vent housing',(0,0,.48),(1.2,.75,.96),'rust');ring('Fan rim',(0,-.4,.5),.4,.32,.08,M['steel'],'Y',32);C('Hub',(0,-.46,.5),.09,.12,'dark','Y')
 for i in range(4):
  t=i*pi/2;o=B('Bent blade',(.18*cos(t),-.47,.5+.18*sin(t)),(.32,.05,.09),'rust');o.rotation_euler.y=-t+.3
elif idx==12:
 B('Floor',(0,0,.1),(3,1.5,.2),'rust');B('Roof',(0,0,1.8),(3,1.5,.1),'teal');B('Back',(-1.48,0,.95),(.08,1.5,1.7),'teal')
 for y in (-.72,.72):
  for i in range(16):
   if y<0 and 6<=i<=10:continue
   B('Corrugation',(-1.4+i*.18,y,.95),(.16,.08,1.7),'teal')
 o=B('Bent door',(1.5,.35,.9),(.07,.7,1.6),'rust');o.rotation_euler.z=.55
elif idx in (13,14):
 vehicle(idx==14)
elif idx==15:
 for x in (-1.4,1.4):B('Post',(x,0,.42),(.12,.12,.84),'rust')
 bent('Bent rail',[(-1.5,0,.7),(-.5,.1,.6),(.2,.5,.24),(1.5,0,.7)],.075)
elif idx==16:
 rod('Bent post',(0,0,0),(.4,.1,1.4),.035,'rust');o=B('Damaged sign',(.4,.1,1.4),(.65,.045,.55),'yellow');o.rotation_euler.y=.28
elif idx==17:
 for x in (-1.25,1.25):B('Post',(x,0,.95),(.13,.13,1.9),'rust')
 for i in range(9):rod('Bent picket',(-1.1+i*.24,0,.12),(-1.0+i*.24,.12*(i%3),1.5-.07*i),.025,'rust')
 bent('Rail',[(-1.15,0,.3),(0,.15,.5),(1.1,0,.2)],.04)
elif idx==18:
 for i in range(15):
  x=rng.uniform(-.8,.8);y=rng.uniform(-.6,.6);z=rng.uniform(.1,.45);o=B('Scrap',(x,y,z),(rng.uniform(.2,.8),.12,.06),'rust');o.rotation_euler=(rng.uniform(-.5,.5),rng.uniform(-.5,.5),rng.uniform(0,pi))
elif idx==19:
 for j in range(5):
  pts=[(.48*cos(i*.3+j),.36*sin(i*.3+j),.04+j*.035+.018*i) for i in range(20)];bent('Cable',pts,.022,'dark');rod('Exposed copper',pts[-1],(pts[-1][0]+.12,pts[-1][1],pts[-1][2]+.03),.009,'copper')
elif idx==20:
 B('Base',(0,0,.12),(.8,.8,.24),'concrete');rod('Bent mast',(0,0,.24),(.3,0,1.25),.08,'rust')
 # Closed shallow parabolic shell with two concentric surfaces.
 n=24;verts=[]
 for d in (0,.035):
  for r in (.04,.35,.72):
   for i in range(n):
    t=i*2*pi/n;verts.append((.3+r*cos(t),-.25+r*r*.5+d,1.25+r*sin(t)))
 faces=[]
 for layer in (0,1):
  off=layer*3*n
  for j in range(2):
   for i in range(n):
    q=(i+1)%n;f=(off+j*n+i,off+j*n+q,off+(j+1)*n+q,off+(j+1)*n+i);faces.append(f if layer==0 else f[::-1])
 for j in (0,2):
  for i in range(n):
   q=(i+1)%n;f=(j*n+i,j*n+q,(3+j)*n+q,(3+j)*n+i);faces.append(f if j==2 else f[::-1])
 solid_mesh('Dish shell',verts,faces,M['rust'],0);rod('Feed arm',(.3,-.25,1.25),(.3,-.85,1.25),.035,'steel')
# Normalize actual evaluated mesh bounds and move ports with geometry.
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
zmin=min((o.matrix_world@v.co).z for ob in objs for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in objs:o.location.z-=zmin
ports={name:((pos[0],pos[1],pos[2]-zmin),direction) for name,(pos,direction) in ports.items()}
bpy.context.view_layer.update()
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
