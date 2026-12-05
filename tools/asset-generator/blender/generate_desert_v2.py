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
from common.desert_v2_export import bake_export_and_preview
SLUGS=['rock_small_d001', 'rock_flat_d002', 'rock_angular_d003', 'boulder_d004', 'sandstone_d005', 'rock_cluster_d006', 'gravel_d007', 'dry_bush_d008', 'dry_grass_d009', 'dead_tree_d010', 'dead_branch_d011', 'sand_drift_d012', 'rubble_d013', 'broken_slab_d014', 'concrete_chunks_d015', 'rock_arch_d016']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=512);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=54000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/desert/{slug}.glb'),asset_path(root, f'assets/source/desert/{slug}.blend')]:
 if f.exists() and not args.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.32,.29,.23),0,.88,False),('edge',(.24,.22,.18),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)

from math import pi, sin, cos
for k,c in [('rock',(.34,.24,.15)),('ochre',(.47,.32,.18)),('layer',(.25,.17,.11)),('twig',(.20,.14,.08)),('grass',(.43,.33,.13))]:
 M[k]=source_material(k,c,0,.94,False,seed,family={'twig':'wood','grass':'wood'}.get(k,'stone'))

def rod(n,a,b,r=.018,k='twig'):
 a,b=Vector(a),Vector(b); d=b-a
 if d.length<.0001:return
 o=cylinder(n,(a+b)/2,r,d.length,M[k],'Z',8,0)
 o.rotation_euler=Vector((0,0,1)).rotation_difference(d.normalized()).to_euler()
 return o

def rock(n,c,s,k='rock',rings=4,segments=9):
 # Closed irregular ring mesh, with distinct silhouette and flat facets.
 x,y,z=c; sx,sy,sz=s; verts=[(x,y,z-sz/2)]; faces=[]
 angles=[2*pi*i/segments+rng.uniform(-.13,.13) for i in range(segments)]
 for j in range(rings):
  t=(j+1)/(rings+1); radius=sin(pi*t)**.48
  dx=rng.uniform(-.12,.12)*sx; dy=rng.uniform(-.12,.12)*sy
  for angle in angles:
   q=radius*rng.uniform(.78,1.12)
   verts.append((x+dx+cos(angle)*sx*.5*q,y+dy+sin(angle)*sy*.5*q,z+sz*(t-.5)+rng.uniform(-.045,.045)*sz))
 top=len(verts);verts.append((x+sx*.08,y,z+sz*.5))
 for i in range(segments):
  ni=(i+1)%segments;faces.append((0,1+ni,1+i))
  for j in range(rings-1):
   a=1+j*segments+i;b=1+j*segments+ni;d=a+segments;e=b+segments
   faces.extend([(a,b,e),(a,e,d)])
  faces.append((top,1+(rings-1)*segments+i,1+(rings-1)*segments+ni))
 return solid_mesh(n,verts,faces,M[k],0)

def branch(a,b,r,depth):
 rod('Branch',a,b,r)
 if depth<=0:return
 a,b=Vector(a),Vector(b); d=b-a
 for i in range(2):
  end=b+Vector((rng.uniform(-.65,.65),rng.uniform(-.65,.65),rng.uniform(.25,.85)))*d.length
  branch(b,end,r*.58,depth-1)

if slug.startswith('rock_small'):rock('Pebble',(0,0,.13),(.48,.35,.26))
elif slug.startswith('rock_flat'):rock('Flat stone',(0,0,.12),(.95,.66,.24),'ochre',3,10)
elif slug.startswith('rock_angular'):rock('Angular stone',(0,0,.38),(.85,.65,.76),'rock',3,6)
elif slug.startswith('boulder'):rock('Boulder',(0,0,.85),(2.2,1.65,1.7),'ochre',5,11)
elif slug.startswith('sandstone'):
 for i in range(5):
  w=2.2-i*.23;rock('Sedimentary layer',(i*.045,0,.22+i*.36),(w,w*.68,.47),'ochre' if i%2==0 else 'rock',3,10)
elif slug.startswith('rock_cluster') or slug.startswith('gravel') or slug.startswith('rubble') or slug.startswith('concrete_chunks'):
 count=18 if slug.startswith('gravel') else 7
 for i in range(count):
  a=2*pi*i/count;dist=rng.uniform(.25,.8);s=rng.uniform(.10,.23) if count==18 else rng.uniform(.25,.65)
  rock('Fragment',(cos(a)*dist,sin(a)*dist,s*.35),(s*1.3,s,s*.7),'concrete' if slug.startswith(('rubble','concrete_chunks')) else 'rock',3,7)
elif slug.startswith('dry_bush'):
 for i in range(9):
  a=2*pi*i/9;branch((0,0,.015),(cos(a)*rng.uniform(.18,.4),sin(a)*rng.uniform(.18,.4),rng.uniform(.3,.65)),.016,2)
elif slug.startswith('dry_grass'):
 for i in range(23):
  a=rng.uniform(0,2*pi);r=rng.uniform(.04,.22);h=rng.uniform(.14,.43)
  p=Vector((cos(a)*r*.35,sin(a)*r*.35,0));q=Vector((cos(a)*r,sin(a)*r,h*.65));t=Vector((cos(a)*r*1.7,sin(a)*r*1.7,h))
  rod('Blade',p,q,.006,'grass');rod('Tip',q,t,.003,'grass')
elif slug.startswith('dead_tree'):
 branch((0,0,0),(.10,.04,1.35),.095,3)
 for i in range(3):
  a=i*2*pi/3;branch((.06,0,.8),(cos(a)*.65,sin(a)*.65,1.25),.045,2)
elif slug.startswith('dead_branch'):
 rod('Fallen trunk',(-.65,0,.09),(.65,.1,.13),.07)
 for i in range(4):rod('Broken branch',(-.45+i*.28,.04,.12),(-.35+i*.28,(-1)**i*.28,.26),.027)
elif slug.startswith('sand_drift'):
 # Closed mound with a shallow feathered perimeter, not a terrain tile.
 rock('Sand mound',(0,0,.13),(3.1,1.7,.26),'sand',5,24)
elif slug.startswith('broken_slab'):
 outline=[(-.65,-.4),(.48,-.4),(.65,-.12),(.35,.03),(.55,.4),(-.4,.38),(-.65,.15)]
 n=len(outline);v=[(x,y,z) for z in (0,.16) for x,y in outline];f=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 solid_mesh('Broken concrete slab',v,f,M['concrete'],0)
 for y in (-.08,.13):rod('Exposed rebar',(.25,y,.075),(.85,y+.04,.11),.012,'steel')
elif slug.startswith('rock_arch'):
 for side in (-1,1):
  for i in range(4):rock('Rock pier',(side*(.85-i*.12),0,.24+i*.40),(.8,.72,.56),'ochre',3,9)
 rock('Rock lintel',(0,0,1.83),(1.55,.8,.60),'rock',4,10)

# Use actual evaluated vertices rather than rotated bounding-box corners.
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
zmin=min((o.matrix_world@v.co).z for ob in objs for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in objs:o.location.z-=zmin
bpy.context.view_layer.update()
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=args.texture_size,previews=not args.no_previews,all_previews=args.all_previews)
