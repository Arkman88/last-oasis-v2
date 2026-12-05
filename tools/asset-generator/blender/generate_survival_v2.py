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
from common.survival_v2_export import bake_export_and_preview
SLUGS=['steel_plate_s050', 'copper_ingot_s051', 'aluminum_ingot_s052', 'scrap_metal_s053', 'wire_bundle_s054', 'plastic_sheet_s055', 'rubber_sheet_s056', 'glass_shard_s057', 'wood_plank_s058', 'cloth_roll_s059', 'insulation_roll_s060', 'ceramic_block_s061', 'canteen_s062', 'water_bottle_s063', 'food_can_s064', 'ration_pack_s065', 'medkit_s066', 'bandage_s067', 'medicine_bottle_s068', 'backpack_s069', 'sleeping_roll_s070', 'compass_s071', 'binoculars_s072', 'radio_s073', 'respirator_s074', 'goggles_s075', 'gloves_s076', 'helmet_s077', 'rope_coil_s078', 'fuel_can_s079', 'repair_kit_s080', 'notebook_s081']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=512);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;seed=57049+SLUGS.index(slug);rng=random.Random(seed)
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

M['canvas']=source_material('canvas',(.20,.23,.15),0,.92,False,seed,family='cloth')
M['fabric']=source_material('fabric',(.42,.39,.30),0,.94,False,seed,family='cloth')
M['rubber']=source_material('rubber',(.035,.04,.035),0,.88,False,seed,family='rubber')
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
if name in ('wire_bundle','rope_coil'):coil('copper' if name=='wire_bundle' else 'fabric')
elif name in ('steel_plate','plastic_sheet','rubber_sheet','glass_shard','wood_plank','ceramic_block','copper_ingot','aluminum_ingot','scrap_metal'):
 k={'steel_plate':'steel','plastic_sheet':'teal','rubber_sheet':'dark','glass_shard':'glass','wood_plank':'wood','ceramic_block':'ivory','copper_ingot':'copper','aluminum_ingot':'silver','scrap_metal':'steel'}[name];plate('Stock',.12,.30 if name=='wood_plank' else .18,.04 if 'ingot' in name or name=='ceramic_block' else .012,k)
 if name=='scrap_metal':
  for i in range(4):o=B('Offcut',(rng.uniform(-.06,.06),rng.uniform(-.06,.06),.02+i*.013),(.10,.035,.012),'steel');o.rotation_euler.z=rng.uniform(0,pi)
elif name in ('cloth_roll','insulation_roll','sleeping_roll','bandage'):R('Rolled fabric',(0,0,.05),.05,.018,.12,'fabric','X')
elif name in ('canteen','water_bottle','medicine_bottle','fuel_can'):
 if name=='fuel_can':plate('Can',.16,.09,.24,'red');C('Cap',(.045,0,.25),.022,.025,'dark');B('Handle',(0,0,.27),(.075,.025,.025),'red')
 else:bottle('glass' if name=='water_bottle' else 'ivory' if name=='medicine_bottle' else 'teal',.025 if name=='medicine_bottle' else .045,.075 if name=='medicine_bottle' else .19)
elif name=='food_can':C('Tin',(0,0,.055),.045,.11,'silver');C('Label',(0,0,.055),.046,.075,'yellow')
elif name in ('medkit','repair_kit','ration_pack','notebook','multimeter','radio','drill'):
 plate('Case',.12,.18,.055,'red' if name=='medkit' else 'yellow' if name in ('multimeter','drill') else 'dark');
 if name=='medkit':B('Cross A',(0,0,.058),(.065,.02,.006),'ivory');B('Cross B',(0,0,.062),(.02,.065,.006),'ivory')
 elif name in ('radio','multimeter'):B('Screen',(0,.045,.06),(.075,.045,.009),'glass');C('Knob',(0,-.025,.063),.019,.014,'steel')
 if name=='notebook':
  B('Page block',(0,0,.027),(.112,.172,.043),'ivory',.002);B('Cover',(0,0,.054),(.12,.18,.008),'canvas',.002)
 if name=='repair_kit':
  for x in (-.04,.04):B('Latch',(x,-.091,.032),(.018,.012,.024),'silver',.002)
 if name=='radio':rod('Antenna',(.04,.08,.04),(.04,.22,.04),.005,'dark')
 if name=='drill':C('Chuck',(0,.105,.035),.025,.05,'steel','Y');rod('Bit',(0,.13,.035),(0,.21,.035),.005,'silver');B('Grip',(0,-.05,.08),(.045,.06,.11),'dark')
elif name=='backpack':
 plate('Main pack',.32,.19,.42,'canvas');B('Pocket',(0,-.11,.13),(.24,.08,.19),'dark');B('Top flap',(0,0,.42),(.33,.20,.055),'canvas')
 for x in (-.10,.10):B('Strap',(x,.115,.23),(.045,.035,.32),'fabric');B('Buckle',(x,.139,.19),(.05,.012,.035),'steel',.003)
elif name=='compass':C('Case',(0,0,.012),.045,.024,'steel');C('Dial',(0,0,.026),.038,.005,'ivory');B('Needle',(0,.012,.031),(.004,.045,.004),'red')
elif name in ('binoculars','goggles','respirator'):
 for x in (-.045,.045):
  C('Housing',(x,0,.04),.038,.12 if name=='binoculars' else .035,'dark','Y');C('Lens or filter',(x,-.065 if name=='binoculars' else -.023,.04),.03,.008,'glass' if name!='respirator' else 'ivory','Y')
 B('Bridge',(0,0,.04),(.055,.035,.025),'dark')
elif name=='gloves':
 for x in (-.06,.06):
  B('Palm',(x,0,.018),(.075,.09,.035),'ivory')
  for i in range(4):rod('Finger',(x+(i-1.5)*.018,.04,.018),(x+(i-1.5)*.018,.09,.018),.009,'fabric')
  rod('Thumb',(x+.03,0,.018),(x+.052,.045,.018),.011,'fabric')
elif name=='helmet':
 # Closed shell made from a capped dome with a lower brim.
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=1,location=(0,0,.09));o=bpy.context.object;o.name='Helmet dome';o.scale=(.14,.17,.10);o.data.materials.append(M['yellow']);B('Brim',(0,-.08,.045),(.27,.23,.018),'yellow')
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
