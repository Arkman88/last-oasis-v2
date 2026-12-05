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
from common.props_v2_export import bake_export_and_preview
SLUGS=['barrel_p001', 'jerrycan_p002', 'wood_crate_p003', 'metal_crate_p004', 'pallet_p005', 'workbench_p006', 'shelf_p007', 'locker_p008', 'toolbox_p009', 'chair_p010', 'table_p011', 'bed_p012', 'scrap_bin_p013', 'gas_cylinder_p014', 'traffic_barrier_p015', 'sandbags_p016']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=a.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=53000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/props/{slug}.glb'),asset_path(root, f'assets/source/props/{slug}.blend')]:
 if f.exists() and not a.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.32,.29,.23),0,.88,False),('edge',(.24,.22,.18),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)
from math import pi

def rod(n,a,b,r=.018,k='steel'):
 a,b=Vector(a),Vector(b); d=b-a
 o=cylinder(n,(a+b)/2,r,d.length,M[k],'Z',12,.001)
 o.rotation_euler=Vector((0,0,1)).rotation_difference(d.normalized()).to_euler()
 return o

for k,c,m,r,w in [('wood',(.28,.16,.075),0,.9,False),('red',(.34,.055,.025),.35,.75,True),('cloth',(.27,.25,.15),0,.95,False),('yellow',(.55,.32,.045),.2,.8,True)]:
 M[k]=source_material(k,c,m,r,w,seed)
M['rubber']=source_material('rubber',(.035,.035,.03),0,.83,False,seed,family='rubber')
M['blanket']=source_material('blanket_cloth',(.045,.20,.185),0,.92,False,seed,family='cloth')
M['pillow']=source_material('pillow_cloth',(.45,.40,.31),0,.92,False,seed,family='cloth')
def C(n,c,r,h,k='steel',axis='Z',v=32):return cylinder(n,c,r,h,M[k],axis,v,.004)
def legs(w,d,h,k='steel'):
 for x in (-w/2,w/2):
  for y in (-d/2,d/2):B('Leg',(x,y,h/2),(.055,.055,h),k,.004)
def plank_top(w,d,z,k='wood'):
 for i in range(5):B('Plank',(0,-d/2+(i+.5)*d/5,z),(w,d/5-.006,.045),k,.004)
if slug=='barrel_p001':
 C('Drum',(0,0,.44),.285,.88,'teal')
 for z in (.025,.29,.59,.855):C('Rolled_rim',(0,0,z),.298,.035,'steel')
 for x,r in ((-.13,.045),(.13,.027)):C('Bung',(x,0,.895),r,.025,'dark',v=12)
elif slug=='jerrycan_p002':
 B('Body',(0,0,.21),(.34,.17,.42),'red',.025)
 for x in (-.10,.10):B('Handle_support',(x,0,.44),(.045,.055,.08),'red')
 B('Handle',(0,0,.49),(.24,.055,.035),'red')
 C('Cap',(.135,0,.435),.045,.035,'dark',v=16)
 for y in (-.09,.09):
  for s in (-1,1):rod('Pressed_rib',(-.11,y,.21-s*.13),(.11,y,.21+s*.13),.012,'red')
elif slug=='wood_crate_p003':
 for y in (-.29,.29):
  for i in range(5):B('Board',(0,y,.05+i*.10),(.8,.035,.095),'wood',.004)
 for x in (-.39,.39):
  for i in range(5):B('Board',(x,0,.05+i*.10),(.035,.58,.095),'wood',.004)
 for x in (-.32,.32):
  for y in (-.27,.27):B('Corner_batten',(x,y,.25),(.065,.07,.5),'wood')
 plank_top(.8,.6,.51)
 for y in (-.315,.315):rod('Diagonal_brace',(-.32,y,.05),(.32,y,.45),.035,'wood')
 for y in (-.31,.31):
  for x in (-.32,.32):
   for z in (.07,.44):C('Nail',(x,y,z),.009,.006,'steel','Y',8)
elif slug=='metal_crate_p004':
 B('Body',(0,0,.23),(.75,.48,.46),'teal',.025);B('Lid',(0,0,.48),(.79,.52,.055),'steel')
 for x in (-.32,.32):
  for y in (-.245,.245):B('Corner_guard',(x,y,.23),(.07,.035,.44),'steel')
 for x in (-.22,.22):B('Latch',(x,-.265,.43),(.065,.035,.10),'dark')
 for x in (-.30,.30):
  B('Side grip',(x,0,.48),(.12,.08,.025),'dark',.008)
elif slug=='pallet_p005':
 for x in (-.5,0,.5):
  for y in (-.32,0,.32):B('Block',(x,y,.075),(.15,.14,.15),'wood')
 for x in (-.5,0,.5):B('Bottom_board',(x,0,.018),(.15,.8,.036),'wood')
 plank_top(1.2,.8,.17)
elif slug in ('workbench_p006','table_p011'):
 legs(1.35,.58,.85);plank_top(1.5,.75,.86)
 for y in (-.29,.29):B('Apron',(0,y,.75),(1.4,.05,.12),'steel')
 if slug=='workbench_p006':
  plank_top(1.35,.58,.22);B('Backboard',(0,.35,1.10),(1.5,.045,.43),'teal')
  B('Vise_base',(-.52,-.25,.91),(.22,.18,.07),'steel');B('Vise_jaw',(-.52,-.25,1.0),(.16,.12,.12),'dark')
  rod('Vise_handle',(-.65,-.36,.96),(-.39,-.36,.96),.012)
elif slug=='shelf_p007':
 legs(.95,.42,1.85)
 for z in (.12,.65,1.18,1.8):
  B('Shelf',(0,0,z),(1.04,.5,.045),'steel')
  B('Front_lip',(0,-.24,z+.035),(1.04,.025,.07),'teal')
 rod('Back_brace',(-.47,.22,.15),(.47,.22,1.8),.018)
elif slug=='locker_p008':
 B('Cabinet',(0,0,.92),(.85,.48,1.84),'teal')
 for x in (-.21,.21):
  B('Door',(x,-.25,.94),(.40,.035,1.75),'steel')
  for i in range(5):B('Vent',(x,-.273,1.55+i*.035),(.25,.012,.014),'dark',.001)
  B('Handle',(x+.12,-.285,.92),(.035,.045,.14),'dark')
elif slug=='toolbox_p009':
 B('Case',(0,0,.12),(.48,.25,.24),'red');B('Lid',(0,0,.25),(.49,.26,.04),'steel')
 for x in (-.1,.1):B('Handle_mount',(x,0,.30),(.035,.04,.06),'dark')
 B('Handle',(0,0,.335),(.23,.04,.03),'dark')
 for x in (-.15,.15):B('Latch',(x,-.14,.24),(.04,.025,.07),'steel')
 for x in (-.16,.16):B('Hinge',(x,.132,.24),(.065,.018,.035),'steel',.004)
elif slug=='chair_p010':
 legs(.39,.39,.46);B('Seat',(0,0,.47),(.46,.46,.055),'wood')
 for x in (-.195,.195):B('Back_post',(x,.195,.69),(.045,.045,.5),'steel')
 B('Backrest',(0,.20,.86),(.46,.055,.18),'wood')
elif slug=='bed_p012':
 legs(1.85,.75,.35);B('Frame',(0,0,.35),(2,.86,.09),'steel')
 B('Mattress',(0,0,.45),(1.94,.80,.16),'cloth',.05)
 B('Pillow',(.68,0,.56),(.43,.65,.12),'pillow',.05)
 B('Blanket',(-.35,0,.55),(1.15,.82,.06),'blanket',.025)
 for x in (-.95,.95):B('End_rail',(x,0,.57),(.045,.86,.35),'steel')
elif slug=='scrap_bin_p013':
 B('Bottom',(0,0,.04),(.9,.65,.08),'steel')
 for x in (-.43,.43):B('Side',(x,0,.32),(.045,.65,.6),'teal')
 for y in (-.31,.31):B('Side',(0,y,.32),(.9,.045,.6),'teal')
 for i in range(12):
  o=B('Scrap',(rng.uniform(-.3,.3),rng.uniform(-.20,.20),rng.uniform(.18,.48)),(.23,.09,.055),'steel');o.rotation_euler.z=rng.uniform(-3,3)
elif slug=='gas_cylinder_p014':
 C('Foot',(0,0,.035),.15,.07,'steel');C('Body',(0,0,.60),.14,1.13,'red')
 C('Neck',(0,0,1.19),.075,.09,'steel');C('Valve',(0,0,1.26),.035,.08,'steel');C('Handwheel',(0,0,1.32),.065,.025,'dark')
elif slug=='traffic_barrier_p015':
 for x in (-.65,.65):B('Foot',(x,0,.055),(.24,.65,.11),'steel');B('Post',(x,0,.48),(.07,.07,.9),'steel')
 for i in range(8):B('Stripe',(-.7+i*.2,0,.70),(.20,.08,.28),'yellow' if i%2==0 else 'dark',.004)
elif slug=='sandbags_p016':
 for j in range(3):
  for i in range(3 if j%2==0 else 2):
   x=(i-(2 if j%2==0 else 1)/2)*.48
   B('Bag',(x,0,.095+j*.18),(.49,.34,.19),'cloth',.075)
# Use actual evaluated vertices rather than rotated bounding-box corners.
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
zmin=min((o.matrix_world@v.co).z for ob in objs for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in objs:o.location.z-=zmin
bpy.context.view_layer.update()
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=a.texture_size,previews=not a.no_previews,all_previews=a.all_previews)
