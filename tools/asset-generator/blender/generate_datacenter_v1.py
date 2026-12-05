import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,random,os
import bpy
from mathutils import Vector
from common.geometry import box, cylinder, solid_mesh, ring
from common.materials_v2 import source_material
from common.datacenter_v1_export import bake_export_and_preview
SLUGS=['server_rack_dc001', 'empty_rack_dc002', 'server_module_dc003', 'network_switch_dc004', 'terminal_dc005', 'operator_desk_dc006', 'monitor_dc007', 'ups_dc008', 'cooling_cabinet_dc009', 'outdoor_cooling_dc010', 'raised_floor_dc011', 'damaged_rack_dc012', 'fire_door_dc013', 'access_panel_dc014', 'emergency_light_dc015']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=61000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/datacenter/{slug}.glb'),asset_path(root, f'assets/source/datacenter/{slug}.blend')]:
 if f.exists() and not cli_args.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.32,.29,.23),0,.88,False),('edge',(.24,.22,.18),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
M['galvanized']=source_material('galvanized',(.34,.37,.36),.75,.58,True,seed,family='galvanized')
M['rubber']=source_material('rubber',(.035,.035,.03),0,.83,True,seed,family='rubber')
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)
from math import pi

def rod(n,a,b,r=.018,k='steel'):
 a,b=Vector(a),Vector(b); d=b-a
 o=cylinder(n,(a+b)/2,r,d.length,M[k],'Z',12,.001)
 o.rotation_euler=Vector((0,0,1)).rotation_difference(d.normalized()).to_euler()
 return o

def foot(x,y):
 B('Anchor_plate',(x,y,.025),(.24,.24,.05),'steel',.004)
 for dx in (-.08,.08):
  for dy in (-.08,.08):cylinder('Anchor',(x+dx,y+dy,.06),.014,.025,M['dark'],'Z',6,.001)

def post(x,y,h):
 foot(x,y);B('Post',(x,y,h/2),(.075,.075,h),'steel',.004)

def rails(x0,x1,y,z):
 for x in (x0,x1):B('Rail_post',(x,y,z+.5),(.045,.045,1),'steel',.004)
 for h in (.5,1):rod('Handrail',(x0,y,z+h),(x1,y,z+h),.025)

def tray(length=2):
 for y in (-.15,.15):B('Tray_side',(0,y,.065),(length,.035,.13),'galvanized',.003)
 for i in range(10):B('Cross_rung',(-length/2+(i+.5)*length/10,0,.025),(.045,.30,.035),'galvanized',.003)
 port('SNAP_LEFT',(-length/2,0,.065),(-1,0,0));port('SNAP_RIGHT',(length/2,0,.065),(1,0,0))

M['ivory']=source_material('ivory paint',(.48,.46,.39),.35,.72,True,seed,family='paint')
M['blue']=source_material('blue plastic',(.035,.12,.17),0,.55,True,seed,family='plastic')
M['amber']=source_material('amber plastic',(.65,.24,.045),0,.5,False,seed,family='plastic')
def grille(x,y,z,w,h,rows=8):
 B('Recess',(x,y+.012,z),(w,.025,h),'dark',.002)
 for i in range(rows):B('Louvre',(x,y-.012,z-h/2+(i+.5)*h/rows),(w,.025,h/rows*.32),'galvanized',.001)
def module(z,w=.48,depth=.65,h=.085,y=0,switch=False):
 B('Chassis',(0,y,z),(w,depth,h),'galvanized',.003)
 B('Face',(0,y-depth/2-.012,z),(w+.025,.025,h),'dark',.003)
 for x in (-w*.44,w*.44):B('Handle',(x,y-depth/2-.035,z),(.025,.035,h*.7),'steel',.003)
 for i in range(8 if switch else 4):
  x=-.15+i*(.04 if switch else .07)
  B('Socket' if switch else 'Drive',(x,y-depth/2-.028,z),(.027 if switch else .052,.012,h*.46),'blue' if switch else 'steel',.001)
 B('Status lens',(w*.35,y-depth/2-.035,z+.018),(.012,.008,.012),'amber',.001)
def rack(kind):
 for x in (-.285,.285):
  for y in (-.43,.43):B('Upright',(x,y,1.04),(.045,.045,2.08),'steel',.003)
 for z in (.055,2.045):B('Cap',(0,0,z),(.62,.92,.07),'ivory')
 for x in (-.30,.30):
  if kind!='empty':B('Side skin',(x,0,1.05),(.025,.86,1.92),'ivory',.004)
  for z in (.28,1.02,1.80):B('Rail',(x,0,z),(.035,.84,.04),'galvanized',.002)
 if kind!='empty':
  for i in range(13):
   if kind=='damaged' and i in (2,3,7,8,9):continue
   module(.22+i*.13,depth=.73,h=.10,switch=i==10)
  grille(0,-.45,1.94,.48,.12,4)
 if kind=='damaged':
  o=B('Loose panel',(.40,-.20,.66),(.035,.72,1.25),'ivory');o.rotation_euler.y=.30
  rod('Loose cable',(-.15,-.43,1.4),(.18,-.62,.8),.012,'rubber')
  rod('Loose cable',(.18,-.62,.8),(.25,-.49,.35),.012,'rubber')
 port('POWER_IN',(0,.46,.18),(0,1,0));port('DATA',(0,.46,1.7),(0,1,0))
def screen(z,y=0,w=.48,h=.31):
 B('Screen housing',(0,y,z),(w,.075,h),'dark',.018)
 B('Display',(0,y-.043,z),(w-.055,.012,h-.055),'glass',.008)
 B('Stand',(0,y,z-h/2-.07),(.065,.065,.15),'steel')
 B('Foot',(0,y-.025,z-h/2-.15),(.25,.19,.025),'dark')
if slug in (SLUGS[0],SLUGS[1],SLUGS[11]):rack({SLUGS[0]:'full',SLUGS[1]:'empty',SLUGS[11]:'damaged'}[slug])
elif slug in (SLUGS[2],SLUGS[3]):module(.055,depth=.65 if slug==SLUGS[2] else .30,h=.09,switch=slug==SLUGS[3])
elif slug==SLUGS[4]:
 B('Terminal base',(0,0,.47),(.48,.45,.94),'ivory');B('Console',(0,-.06,.96),(.58,.53,.12),'steel');screen(1.29,.08,.48,.32)
 for i in range(8):B('Key',(-.16+i*.045,-.24,1.03),(.033,.035,.014),'dark',.002)
 port('INTERACT',(0,-.36,1.0),(0,-1,0))
elif slug==SLUGS[5]:
 B('Desktop',(0,0,.76),(1.6,.78,.065),'ivory')
 for x in (-.70,.70):
  for y in (-.29,.29):B('Leg',(x,y,.36),(.06,.06,.72),'steel')
 B('Cable tray',(0,.28,.65),(1.25,.14,.10),'galvanized');B('Rear brace',(0,.29,.24),(1.4,.05,.08),'steel')
elif slug==SLUGS[6]:screen(.32)
elif slug==SLUGS[7]:
 B('UPS housing',(0,0,.8),(.65,.82,1.6),'ivory');B('Front panel',(0,-.42,1.35),(.53,.035,.32),'dark');B('Display',(0,-.445,1.4),(.24,.015,.12),'glass');grille(0,-.43,.57,.48,.8,12)
 for x in (-.14,0,.14):B('Button',(x,-.45,1.24),(.035,.02,.035),'amber')
 port('POWER_IN',(0,.42,.22),(0,1,0));port('POWER_OUT',(0,.42,1.35),(0,1,0))
elif slug==SLUGS[8]:
 B('Cooling cabinet',(0,0,1.0),(.85,.85,2),'ivory');grille(0,-.44,1.24,.70,1.18,15);B('Service door',(0,-.44,.36),(.70,.035,.52),'steel');B('Controller',(.23,-.47,1.86),(.20,.035,.13),'glass')
 for x in (-.22,.22):port('COOLANT_'+str(x),(x,.43,.18),(0,1,0))
elif slug==SLUGS[9]:
 B('Condenser housing',(0,0,.65),(1.45,.72,1.2),'ivory');grille(0,.38,.66,1.30,.94,16)
 for x in (-.37,.37):
  cylinder('Fan recess',(x,-.37,.69),.29,.035,M['dark'],'Y',32,.002)
  for i in range(6):
   from math import sin,cos
   t=i*pi/3;o=B('Fan blade',(x+.13*sin(t),-.40,.69+.13*cos(t)),(.09,.025,.22),'steel',.004);o.rotation_euler.y=t
  cylinder('Hub',(x,-.43,.69),.065,.06,M['galvanized'],'Y',16,.003)
  for j in range(7):B('Guard',(x,-.46,.45+j*.08),(.50,.02,.012),'galvanized',.001)
 for x in (-.55,.55):B('Foot',(x,0,.055),(.15,.80,.11),'steel')
elif slug==SLUGS[10]:
 for x in (-.9,0,.9):
  for y in (-.9,0,.9):B('Pedestal',(x,y,.12),(.07,.07,.24),'steel');B('Pad',(x,y,.02),(.14,.14,.04),'galvanized')
 for i in range(4):
  for j in range(4):B('Floor tile',(-.75+i*.5,-.75+j*.5,.27),(.494,.494,.06),'ivory',.002)
 for n,c,d in [('LEFT',(-1,0,.3),(-1,0,0)),('RIGHT',(1,0,.3),(1,0,0)),('FRONT',(0,-1,.3),(0,-1,0)),('BACK',(0,1,.3),(0,1,0))]:port(n,c,d)
elif slug==SLUGS[12]:
 for x in (-.55,.55):B('Jamb',(x,0,1.1),(.10,.18,2.2),'steel')
 B('Lintel',(0,0,2.16),(1.2,.18,.10),'steel');B('Door leaf',(0,0,1.07),(1.0,.085,2.12),'ivory');B('Push bar',(0,-.07,1.05),(.75,.07,.055),'steel');B('Warning plate',(0,-.052,1.65),(.20,.012,.13),'amber')
 for z in (.28,1.8):cylinder('Hinge',(-.51,-.06,z),.025,.15,M['steel'],'Z',12,.002)
 port('DOOR_HINGE',(-.51,0,0),(0,0,1))
elif slug==SLUGS[13]:
 B('Backplate',(0,0,.14),(.19,.06,.28),'steel');B('Reader',(0,-.045,.15),(.16,.05,.24),'dark');B('Display',(0,-.075,.21),(.11,.012,.06),'glass')
 for i in range(12):B('Key',(-.045+i%3*.045,-.078,.045+i//3*.032),(.027,.012,.022),'ivory',.001)
 port('WALL_MOUNT',(0,.03,.14),(0,1,0))
elif slug==SLUGS[14]:
 B('Mount',(0,.035,.09),(.36,.07,.18),'steel');B('Housing',(0,-.04,.09),(.34,.09,.16),'ivory');B('Diffuser',(0,-.095,.09),(.29,.035,.11),'amber')
 port('WALL_MOUNT',(0,.07,.09),(0,1,0))

bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
zmin=min((o.matrix_world@v.co).z for ob in bpy.context.scene.objects if ob.type=='MESH' for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in bpy.context.scene.objects:
 if o.type=='MESH':o.location.z-=zmin
ports={n:((c[0],c[1],c[2]-zmin),d) for n,(c,d) in ports.items()}
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=1,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
