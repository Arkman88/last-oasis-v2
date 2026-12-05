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
from common.industrial_v2_export import bake_export_and_preview
SLUGS=['pipe_support_i001', 'pipe_rack_i002', 'ladder_i003', 'stairs_i004', 'platform_i005', 'railing_i006', 'cable_tray_i007', 'vent_duct_i008', 'vent_grille_i009', 'fence_i010', 'gate_i011', 'wall_light_i012', 'junction_box_i013', 'drain_grate_i014']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=52000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/industrial_environment/{slug}.glb'),asset_path(root, f'assets/source/industrial_environment/{slug}.blend')]:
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

if slug=='pipe_support_i001':
 foot(0,0);B('Pedestal',(0,0,.40),(.10,.10,.75),'steel');B('Saddle_plate',(0,0,.79),(.28,.22,.045),'steel')
 for x in (-.11,.11):B('Clamp_ear',(x,0,.86),(.035,.12,.12),'steel')
 port('PIPE_CENTER',(0,0,.94),(1,0,0))
elif slug=='pipe_rack_i002':
 for y in (-.65,.65):post(0,y,1.6)
 for z in (.85,1.55):B('Crossbeam',(0,0,z),(.12,1.5,.12),'steel')
 for y in (-.65,.65):
  for z in (.85,1.55):B('Joint plate',(0,y,z),(.14,.15,.16),'steel',.003)
 for y in (-.65,.65):rod('Brace',(0,y,.55),(0,y*.45,.85),.025)
elif slug=='ladder_i003':
 for x in (-.25,.25):
  B('Stile',(x,0,1.3),(.045,.065,2.6),'steel')
  for z in (.25,2.35):B('Wall_bracket',(x,.12,z),(.06,.24,.06),'steel')
 for i in range(9):rod('Rung',(-.25,0,.15+i*.28),(.25,0,.15+i*.28),.018)
elif slug=='stairs_i004':
 for x in (-.46,.46):rod('Stringer',(x,-.9,.08),(x,.9,1.25),.065)
 for i in range(7):
  y=-.78+i*.26;z=.18+i*.18
  B('Tread',(0,y,z),(.9,.25,.045),'steel',.004)
  for x in (-.3,0,.3):B('Grip',(x,y-.09,z+.027),(.22,.025,.012),'dark',.001)
 for x in (-.46,.46):
  for y,z in ((-.78,.18),(.78,1.26)):rod('Rail_post',(x,y,z),(x,y,z+.9),.025)
  rod('Handrail',(x,-.78,1.08),(x,.78,2.16),.03)
elif slug=='platform_i005':
 for x in (-.85,.85):
  for y in (-.4,.4):post(x,y,1.2)
 for y in (-.45,.45):B('Edge_beam',(0,y,1.15),(2,.10,.12),'steel')
 for i in range(20):B('Grating_bar',(-.95+i*.10,0,1.23),(.045,.9,.06),'steel',.002)
 for y in (-.3,0,.3):B('Crossbar',(0,y,1.21),(2,.025,.04),'steel',.002)
 rails(-.95,.95,.45,1.26)
elif slug=='railing_i006':
 rails(-1,1,0,.04)
 for x in (-1,1):foot(x,0)
 B('Toe_board',(0,0,.10),(2,.035,.14),'steel')
 port('SNAP_LEFT',(-1,0,0),(-1,0,0));port('SNAP_RIGHT',(1,0,0),(1,0,0))
elif slug=='cable_tray_i007':tray()
elif slug=='vent_duct_i008':
 for y in (-.24,.24):B('Duct_side',(0,y,.25),(1.5,.025,.5),'steel',.003)
 for z in (.0125,.4875):B('Duct_skin',(0,0,z),(1.5,.48,.025),'steel',.003)
 for x in (-.73,.73):
  for y in (-.26,.26):B('Flange_side',(x,y,.25),(.04,.04,.56),'steel')
  for z in (.0,.5):B('Flange_edge',(x,0,z),(.04,.56,.04),'steel')
 for x,d in ((-.75,-1),(.75,1)):port('DUCT_'+str(d),(x,0,.25),(d,0,0))
elif slug=='vent_grille_i009':
 B('Recess',(0,.035,.35),(.66,.05,.66),'dark')
 for x in (-.35,.35):B('Frame',(x,0,.35),(.05,.08,.70),'steel')
 for z in (.025,.675):B('Frame',(0,0,z),(.7,.08,.05),'steel')
 for i in range(8):
  o=B('Louvre',(0,-.02,.09+i*.075),(.65,.075,.035),'steel',.003);o.rotation_euler.x=.45
elif slug in ('fence_i010','gate_i011'):
 w=2 if slug=='fence_i010' else 1.2
 for x in (-w/2,w/2):post(x,0,2)
 for z in (.12,1.9):rod('Frame',(-w/2,0,z),(w/2,0,z),.025)
 # Clipped diagonal wires, both directions, with no geometry outside frame.
 for sign in (-1,1):
  for i in range(-20,21):
   c=i*.15;lo=max(-w/2,min((.12-c)/sign,(1.9-c)/sign));hi=min(w/2,max((.12-c)/sign,(1.9-c)/sign))
   if hi-lo>.015:rod('Mesh_wire',(lo,sign*.008,sign*lo+c),(hi,sign*.008,sign*hi+c),.007)
 if slug=='gate_i011':
  B('Latch',(w/2-.09,-.06,1.05),(.16,.07,.08),'steel')
  for z in (.35,1.65):cylinder('Hinge',(-w/2+.045,0,z),.035,.14,M['galvanized'],'Z',12,.003)
 port('SNAP_LEFT',(-w/2,0,0),(-1,0,0));port('SNAP_RIGHT',(w/2,0,0),(1,0,0))
elif slug=='wall_light_i012':
 B('Mount',(0,.06,.13),(.24,.06,.26),'steel');B('Housing',(0,-.035,.13),(.21,.16,.22),'teal');B('Lens',(0,-.125,.13),(.16,.025,.17),'glass')
 for z in (.07,.13,.19):rod('Guard',(-.10,-.15,z),(.10,-.15,z),.009)
 port('WALL_MOUNT',(0,.09,.13),(0,1,0))
elif slug=='junction_box_i013':
 B('Enclosure',(0,0,.22),(.36,.19,.44),'teal');B('Lid',(0,-.11,.22),(.37,.035,.45),'steel')
 for x in (-.14,.14):
  for z in (.045,.395):cylinder('Screw',(x,-.135,z),.012,.012,M['dark'],'Y',8,.001)
 for x in (-.10,.10):cylinder('Cable_gland',(x,0,.02),.035,.08,M['galvanized'],'Z',12,.002)
 port('WALL_MOUNT',(0,.095,.22),(0,1,0))
elif slug=='drain_grate_i014':
 for x in (-.47,.47):B('Frame',(x,0,.035),(.06,.5,.07),'steel')
 for y in (-.22,.22):B('Frame',(0,y,.035),(.94,.06,.07),'steel')
 for i in range(15):B('Grate_bar',(-.42+i*.06,0,.04),(.025,.44,.05),'steel',.002)

bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
zmin=min((o.matrix_world@v.co).z for ob in bpy.context.scene.objects if ob.type=='MESH' for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in bpy.context.scene.objects:
 if o.type=='MESH':o.location.z-=zmin
ports={n:((c[0],c[1],c[2]-zmin),d) for n,(c,d) in ports.items()}
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
