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
from common.underground_v1_export import bake_export_and_preview
SLUGS=['floor_u001', 'wall_u002', 'column_u003', 'beam_u004', 'ceiling_u005', 'portal_u006', 'bulkhead_frame_u007', 'bulkhead_leaf_u008', 'light_u009', 'corridor_wall_u010', 'platform_u011', 'ramp_u012']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=61000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/underground/{slug}.glb'),asset_path(root, f'assets/source/underground/{slug}.blend')]:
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


M['yellow']=source_material('warning paint',(.65,.39,.06),.1,.7,True,seed,family='paint')
M['ivory']=source_material('light diffuser',(.72,.72,.63),0,.4,False,seed)
def panel(w,h,t=.35):
 B('Concrete core',(0,0,h/2),(w,t,h),'concrete',.025)
 B('Base trim',(0,-t/2-.015,.16),(w,.06,.32),'edge')
 B('Upper seam',(0,-t/2-.012,h-.15),(w,.035,.06),'edge')
if slug==SLUGS[0]:
 B('Slab',(0,0,.10),(4,4,.20),'concrete',.008)
 for x in (-1,1):
  for y in (-1,1):B('Floor panel',(x,y,.205),(1.985,1.985,.025),'edge',.003)
elif slug==SLUGS[1]:panel(4,4)
elif slug==SLUGS[2]:
 B('Pier',(0,0,4),(.8,.8,8),'concrete',.045)
 for z in (.18,7.75):B('Collar',(0,0,z),(1.15,1.15,.36),'edge',.025)
elif slug==SLUGS[3]:B('Beam',(0,0,.4),(4,.65,.8),'concrete',.035)
elif slug==SLUGS[4]:B('Ceiling slab',(0,0,.18),(4,4,.36),'concrete',.015)
elif slug in (SLUGS[5],SLUGS[6]):
 w=4 if slug==SLUGS[5] else 6; opening=2.4 if slug==SLUGS[5] else 4; h=3 if slug==SLUGS[5] else 3.5; total=4 if slug==SLUGS[5] else 5
 for sign in (-1,1):
  B('Jamb',(sign*(w+opening)/4,0,total/2),((w-opening)/2,.55,total),'concrete',.025)
  B('Steel lining',(sign*(opening/2+.045),0,h/2),(.09,.64,h),'steel')
 B('Lintel',(0,0,(h+total)/2),(opening,.55,total-h),'concrete',.025)
 B('Header',(0,0,h+.045),(opening,.64,.09),'steel')
elif slug==SLUGS[7]:
 B('Door leaf',(0,0,1.73),(3.96,.24,3.46),'steel',.035)
 for x in (-1.65,0,1.65):B('Stiffener',(x,-.15,1.73),(.12,.08,3.3),'galvanized')
 B('Warning strip',(0,-.16,.45),(3.7,.035,.18),'yellow')
elif slug==SLUGS[8]:
 B('Housing',(0,0,.12),(1.2,.28,.24),'steel');B('Diffuser',(0,0,.035),(1.08,.20,.07),'ivory')
elif slug==SLUGS[9]:
 panel(4,4,.45)
 for z in (2.7,3.1):rod('Conduit',(-2,-.32,z),(2,-.32,z),.055,'galvanized')
elif slug==SLUGS[10]:
 B('Deck',(0,0,1.45),(4,2,.1),'steel')
 for x in (-1.8,1.8):
  for y in (-.8,.8):B('Leg',(x,y,.7),(.12,.12,1.4),'steel')
 for x in (-1.9,0,1.9):B('Rail post',(x,.95,2),(.06,.06,1),'yellow')
 for z in (1.9,2.45):rod('Rail',(-1.9,.95,z),(1.9,.95,z),.035,'yellow')
elif slug==SLUGS[11]:
 solid_mesh('Ramp',[(-2,-1,0),(2,-1,0),(2,1,0),(-2,1,0),(-2,-1,.05),(2,-1,.65),(2,1,.65),(-2,1,.05)],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],M['concrete'])
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
zmin=min((o.matrix_world@v.co).z for ob in bpy.context.scene.objects if ob.type=='MESH' for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in bpy.context.scene.objects:
 if o.type=='MESH':o.location.z-=zmin
ports={n:((c[0],c[1],c[2]-zmin),d) for n,(c,d) in ports.items()}
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=1,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
