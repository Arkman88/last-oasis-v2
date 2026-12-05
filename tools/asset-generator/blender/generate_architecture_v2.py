import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,random
import bpy
from mathutils import Vector
from common.geometry import box, cylinder, solid_mesh
from common.materials_v2 import source_material
from common.architecture_v2_export import bake_export_and_preview
SLUGS=['floor_a001','wall_a002','wall_door_a003','wall_window_a004','column_a005','roof_a006','door_a007','window_a008','wall_ruined_a009','foundation_a010','beam_a011','steps_a012']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=a.asset;root=RUNTIME_ROOT;seed=52000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/architecture/{slug}.glb'),asset_path(root, f'assets/source/architecture/{slug}.blend')]:
 if f.exists() and not a.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.39,.36,.30),0,.88,False),('edge',(.30,.27,.22),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)
def wall(x,z,w,h):
 B('Concrete_panel',(x,0,z+h/2),(w,.22,h));B('Plinth',(x,0,z+.10),(w,.26,.20),'edge')
def frame(w,h,z):
 for x in (-w/2+.035,w/2-.035):B('Jamb',(x,0,z+h/2),(.07,.26,h),'steel')
 for zz in (z+.035,z+h-.035):B('Lintel',(0,0,zz),(w,.26,.07),'steel')
if slug.startswith('floor'):
 for x in (-.5,.5):
  for y in (-.5,.5):B('Slab',(x,y,.08),(.988,.988,.16),'concrete',.009)
elif slug.startswith('wall_door'):
 for x in (-.775,.775):wall(x,0,.45,2.6)
 B('Lintel',(0,0,2.375),(1.10,.22,.45),'concrete',.012);port('OPENING_DOOR',(0,0,0),(0,-1,0))
elif slug.startswith('wall_window'):
 for x in (-.75,.75):wall(x,0,.5,2.6)
 wall(0,0,1,1.0);B('Lintel',(0,0,2.3),(1,.22,.6),'concrete',.012);port('OPENING_WINDOW',(0,0,1),(0,-1,0))
elif slug.startswith('wall_ruined'):
 top=[(-1,2.6),(-.91,2.57),(-.82,2.43),(-.73,2.55),(-.65,2.12),(-.55,1.9),(-.42,1.96),(-.32,1.65),(-.22,1.72),(-.09,1.31),(.05,1.05),(.18,1.14),(.27,.96),(.38,1.22),(.49,.83),(.65,.62),(.79,.71),(.88,.49),(1,.48)]
 poly=[(-1,0),(1,0)]+list(reversed(top));N=len(poly);verts=[(x,y,z) for y in (-.11,.11) for x,z in poly];faces=[tuple(range(N)),tuple(range(N,2*N))]+[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)];solid_mesh('Broken_concrete',verts,faces,M['concrete'],.008)
 for x,z in [(-.55,1.9),(.05,1.05),(.65,.62),(-.32,1.65),(.49,.83)]:
  o=cylinder('Exposed_rebar',(x,0,z+.10),.012,.28,M['steel'],'Z',8,.001);o.rotation_euler.y=rng.uniform(-.32,.32)
elif slug.startswith('wall'):wall(0,0,2,2.6)
elif slug.startswith('column'):
 B('Column',(0,0,1.3),(.32,.32,2.6));B('Foot',(0,0,.09),(.48,.48,.18),'edge');B('Cap',(0,0,2.52),(.42,.42,.16),'edge')
elif slug.startswith('roof'):
 for i in range(20):
  x=-.95+i*.10;B('Roof_flat',(x,0,.045),(.10,2,.025),'steel',.003);B('Roof_rib',(x-.035,0,.075),(.025,2,.045),'steel',.004)
 for y in (-.75,.75):B('Purlin',(0,y,.02),(2,.08,.04),'dark')
elif slug.startswith('door'):
 frame(1.10,2.15,0);B('Door_leaf',(0,0,1.075),(.94,.065,2.0),'teal');B('Kick_plate',(0,-.045,.27),(.88,.025,.38),'steel');B('Handle',(.33,-.085,1.05),(.16,.07,.035),'steel',.008);B('Lock_plate',(.39,-.043,.98),(.055,.014,.19),'dark',.004)
 for z in (.35,1.8):B('Hinge',(-.48,-.04,z),(.055,.08,.16),'steel')
elif slug.startswith('window'):
 frame(1,1,0);B('Opaque_tinted_pane',(0,0,.5),(.85,.025,.85),'glass');B('Mullion',(0,-.03,.5),(.045,.06,.86),'steel');B('Crossbar',(0,-.03,.5),(.86,.06,.045),'steel');
 for x in (-.43,.43):B('Gasket',(x,-.024,.5),(.012,.012,.86),'dark',.002)
elif slug.startswith('foundation'):
 B('Equipment_foundation',(0,0,.125),(2,1,.25),'concrete',.025)
 for x in (-.85,.85):
  for y in (-.35,.35):cylinder('Anchor',(x,y,.265),.025,.035,M['steel'],'Z',6,.002)
elif slug.startswith('beam'):
 for z in (.025,.275):B('Flange',(0,0,z),(2,.20,.05),'steel',.004)
 B('Web',(0,0,.15),(2,.035,.22),'steel',.003)
else:
 for i in range(3):B('Step',(0,-.45+i*.30,.075*(i+1)),(1.2,.30,.15*(i+1)),'concrete')
if slug.startswith('wall'):
 port('SNAP_LEFT',(-1,0,0),(-1,0,0));port('SNAP_RIGHT',(1,0,0),(1,0,0))
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();zmin=min((o.matrix_world@v.co).z for ob in bpy.context.scene.objects if ob.type=='MESH' for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in bpy.context.scene.objects:
 if o.type=='MESH':o.location.z-=zmin
ports={n:((c[0],c[1],c[2]-zmin),d) for n,(c,d) in ports.items()}
bake_export_and_preview(root,seed,bpy.app.version_string,ports,revision=2,slug=slug,asset_id=slug.split('_')[-1].upper(),texture_size=a.texture_size,previews=not a.no_previews,all_previews=a.all_previews)
