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
from common.energy_v2_export import bake_export_and_preview
SLUGS=['solar_panel_e001', 'solar_array_e002', 'diesel_generator_e003', 'battery_e004', 'battery_rack_e005', 'inverter_e006', 'transformer_e007', 'distribution_cabinet_e008', 'power_pole_e009', 'cable_reel_e010', 'junction_box_e011', 'wind_turbine_e012']
p=argparse.ArgumentParser();p.add_argument('--asset',choices=SLUGS,required=True);p.add_argument('--texture-size',type=int,default=1024);p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');cli_args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);slug=cli_args.asset;root=RUNTIME_ROOT;os.environ['OASIS_WEAR']='used';seed=55000+SLUGS.index(slug);rng=random.Random(seed)
for f in [asset_path(root, f'assets/models/energy/{slug}.glb'),asset_path(root, f'assets/source/energy/{slug}.blend')]:
 if f.exists() and not cli_args.overwrite: raise SystemExit(f'Exists: {f}')
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(k,c,m,r,w,seed) for k,c,m,r,w in [('concrete',(.32,.29,.23),0,.88,False),('edge',(.24,.22,.18),0,.9,False),('sand',(.43,.35,.23),0,.94,False),('steel',(.10,.12,.12),.65,.72,True),('teal',(.045,.20,.185),.5,.7,True),('dark',(.035,.04,.035),.4,.8,False),('glass',(.13,.23,.24),.25,.3,False)]}
M['dark']=source_material('rubber_dark',(.035,.04,.035),0,.8,False,seed,family='rubber')
M['case']=source_material('battery_plastic',(.055,.06,.055),0,.7,False,seed,family='plastic')
ports={}
def B(n,c,s,k='concrete',b=.012):return box(n,c,s,M[k],b)
def port(n,c,d):ports[n]=(c,d)

from math import pi, sin, cos
for k,c,m,r,w in [('blue',(.025,.075,.16),.25,.32,False),('silver',(.32,.34,.33),.75,.45,True),('red',(.35,.045,.025),.3,.65,True),('yellow',(.55,.32,.045),.25,.7,True),('ivory',(.48,.45,.34),.1,.75,False),('copper',(.38,.15,.055),.65,.6,False)]:
 M[k]=source_material(k,c,m,r,w,seed,family={'blue':'glass','silver':'galvanized','ivory':'ceramic','copper':'copper','red':'paint','yellow':'paint'}[k])
def C(n,c,r,h,k='steel',axis='Z',v=24):return cylinder(n,c,r,h,M[k],axis,v,.002)
def rod(n,a,b,r=.025,k='steel'):
 a,b=Vector(a),Vector(b);delta=b-a
 o=C(n,(a+b)/2,r,delta.length,k,v=12);o.rotation_euler=Vector((0,0,1)).rotation_difference(delta.normalized()).to_euler();return o
def panel(x,y,z):
 # Tilt around X; construct cells and frame in local panel coordinates.
 angle=.42
 def part(n,u,v,w,s,k,b=.002):
  o=B(n,(x+u,y+v*cos(angle)-w*sin(angle),z+v*sin(angle)+w*cos(angle)),s,k,b);o.rotation_euler.x=angle;return o
 part('Backsheet',0,0,0,(1.05,1.75,.055),'dark')
 for i in range(6):
  for j in range(10):part('Photovoltaic cell',(i-2.5)*.16,(j-4.5)*.16,.033,(.153,.153,.008),'blue',0)
 for u in (-.515,.515):part('Aluminium edge',u,0,.015,(.035,1.78,.075),'silver')
 for v in (-.875,.875):part('Aluminium edge',0,v,.015,(1.05,.035,.075),'silver')
 for u in (-.4,.4):
  for v in (-.65,.65):
   h=z+v*sin(angle)-.035; yy=y+v*cos(angle);B('Foot',(x+u,yy,.035),(.16,.16,.07),'steel');rod('Stand',(x+u,yy,.07),(x+u,yy,h),.035)
 B('Junction box',(x,y,z-.09),(.18,.12,.09),'dark')
 for u in (-.40,.40):
  for v in (-.60,.60):part('Frame fastener',u,v,.041,(.018,.018,.006),'silver',.001)
def battery(x,y,z):
 B('Battery case',(x,y,z+.16),(.48,.32,.32),'case',.015);B('Lid',(x,y,z+.325),(.49,.33,.045),'teal')
 for u,k in [(-.16,'red'),(.16,'silver')]:C('Terminal',(x+u,y,z+.37),.028,.05,k,v=12)
 B('Battery label',(x,y-.161,z+.17),(.24,.002,.10),'ivory',0)
 for u in (-.20,.20):B('Handle',(x+u,y,z+.29),(.035,.38,.045),'steel')
def cabinet(w,d,h):
 B('Cabinet',(0,0,h/2),(w,d,h),'teal',.018);B('Door',(0,-d/2-.015,h/2),(w-.07,.045,h-.10),'ivory',.008)
 for z in (h*.2,h*.8):B('Hinge',(-w/2+.035,-d/2-.045,z),(.045,.045,.12),'steel')
 B('Nameplate',(0,-d/2-.039,h*.78),(w*.28,.003,.055),'silver',0)
 B('Handle',(w*.35,-d/2-.06,h*.55),(.035,.065,.13),'dark')
 for i in range(5):B('Vent',(0,-d/2-.041,h*.2+i*.045),(w*.55,.012,.018),'dark',.001)
if slug.startswith('solar_'):
 for x in ([0] if slug=='solar_panel_e001' else [-1.12,0,1.12]):panel(x,0,1.05)
 port('PORT_POWER_OUT',(0,.06,.96),(0,1,0))
elif slug=='diesel_generator_e003':
 for y in (-.42,.42):B('Skid',(0,y,.09),(2.15,.14,.18),'steel')
 B('Fuel tank',(0,0,.24),(1.95,.85,.20),'dark');B('Engine block',(-.38,0,.62),(.92,.64,.58),'teal',.04)
 for x in (-.68,-.42,-.16):B('Cylinder head',(x,0,.95),(.22,.55,.13),'steel')
 C('Alternator',(.55,0,.64),.31,.72,'teal','X');C('End cover',(.94,0,.64),.29,.07,'silver','X')
 for i in range(12):
  t=i*pi/6;o=B('Cooling fin',(.55,.30*cos(t),.64+.30*sin(t)),(.62,.06,.055),'teal');o.rotation_euler.x=t
 B('Radiator',(-.99,0,.67),(.14,.72,.73),'dark');B('Radiator frame',(-1.04,0,.67),(.07,.76,.77),'steel')
 for i in range(12):B('Grille',(-1.085,0,.34+i*.058),(.025,.65,.022),'dark')
 rod('Exhaust',(-.45,.23,1),(-.45,.23,1.36),.045);C('Muffler',(-.45,.23,1.30),.085,.27,'steel');B('Control box',(.62,-.36,.96),(.35,.20,.25),'ivory')
 for x,k in [(.53,'red'),(.68,'dark')]:C('Button',(x,-.47,.98),.028,.025,k,'Y',12)
 port('PORT_POWER_OUT',(.72,-.47,.88),(0,-1,0))
elif slug=='battery_e004':
 battery(0,0,0);port('PORT_POSITIVE',(-.16,0,.395),(0,0,1));port('PORT_NEGATIVE',(.16,0,.395),(0,0,1))
elif slug=='battery_rack_e005':
 for x in (-.58,.58):
  for y in (-.23,.23):B('Upright',(x,y,.68),(.055,.055,1.36),'steel')
 for z in (.12,.53,.94):
  B('Shelf',(0,0,z), (1.22,.52,.06),'steel')
  for x in (-.27,.27):battery(x,0,z+.03)
 B('Busbar housing',(0,.25,1.3),(.85,.12,.12),'teal');port('PORT_POWER',(0,.32,1.3),(0,1,0))
elif slug=='inverter_e006':
 cabinet(.58,.26,.72);B('Display',(0,-.17,.53),(.25,.025,.11),'dark')
 for x,k in [(-.09,'red'),(.09,'yellow')]:C('Indicator',(x,-.19,.42),.015,.018,k,'Y',12)
 for x in (-.19,.19):C('Cable gland',(x,0,.02),.035,.06,'dark')
 port('PORT_DC_IN',(-.19,0,-.01),(0,0,-1));port('PORT_AC_OUT',(.19,0,-.01),(0,0,-1))
elif slug=='transformer_e007':
 B('Base',(0,0,.08),(1.5,1.05,.16),'steel');B('Oil tank',(0,0,.63),(1.12,.72,.95),'teal',.035);B('Lid',(0,0,1.13),(1.24,.84,.09),'steel')
 for y in (-.43,.43):
  for i in range(11):B('Cooling fin',(-.5+i*.10,y,.65),(.035,.19,.77),'teal',.006)
 for x in (-.36,0,.36):
  C('Bushing core',(x,0,1.32),.055,.32,'ivory')
  for i in range(5):C('Insulator skirt',(x,0,1.20+i*.055),.095,.025,'ivory')
  C('Terminal',(x,0,1.50),.035,.06,'copper');port('PORT_HV_'+str(x),(x,0,1.53),(0,0,1))
 for x in (-.25,.25):C('Secondary terminal',(x,-.30,1.22),.04,.15,'ivory');port('PORT_LV_'+str(x),(x,-.30,1.30),(0,0,1))
elif slug=='distribution_cabinet_e008':
 cabinet(.95,.48,1.8);B('Meter',(0,-.28,1.4),(.28,.035,.17),'dark')
 for x,k in [(-.2,'red'),(0,'yellow'),(.2,'teal')]:C('Indicator',(x,-.29,1.18),.035,.025,k,'Y',16)
 port('PORT_POWER_IN',(-.24,0,0),(0,0,-1));port('PORT_POWER_OUT',(.24,0,0),(0,0,-1))
elif slug=='power_pole_e009':
 C('Pole',(0,0,2.5),.115,5,'concrete');B('Crossarm',(0,0,4.65),(1.8,.12,.13),'steel')
 for i,x in enumerate((-.72,0,.72)):
  C('Insulator',(x,0,4.83),.055,.28,'ivory')
  for z in (4.76,4.84,4.92):C('Skirt',(x,0,z),.10,.035,'ivory')
  port('PORT_LINE_'+str(i),(x,0,4.98),(0,1,0))
elif slug=='cable_reel_e010':
 for x in (-.28,.28):C('Reel flange',(x,0,.44),.44,.07,'steel','X',32)
 C('Drum',(0,0,.44),.24,.53,'dark','X')
 for i in range(15):
  for j in range(2):
   from common.geometry import ring
   ring('Cable winding',(-.245+i*.035,0,.44),.28+j*.035,.25+j*.035,.033,M['dark'],'X',32)
 for x in (-.33,.33):C('Hub',(x,0,.44),.085,.06,'silver','X')
elif slug=='junction_box_e011':
 B('Box',(0,0,.19),(.36,.20,.38),'teal');B('Cover',(0,-.115,.19),(.34,.045,.36),'ivory')
 for x in (-.13,.13):
  for z in (.055,.325):C('Screw',(x,-.143,z),.012,.012,'steel','Y',8)
 for i,x in enumerate((-.10,0,.10)):C('Gland',(x,0,.015),.027,.06,'dark');port('PORT_CABLE_'+str(i),(x,0,-.015),(0,0,-1))
elif slug=='wind_turbine_e012':
 C('Foundation',(0,0,.12),.65,.24,'concrete');C('Tower',(0,0,2.7),.13,5.0,'ivory');B('Nacelle',(0,0,5.25),(.45,.8,.38),'teal',.04);C('Hub',(0,-.48,5.25),.18,.24,'silver','Y')
 for i in range(3):
  t=i*2*pi/3;u=Vector((sin(t),0,cos(t)));v=Vector((cos(t),0,-sin(t)));center=Vector((0,-.57,5.25));outline=[(.12,-.09),(.45,-.20),(1.25,-.12),(1.85,-.035),(1.90,.025),(.55,.09)];verts=[tuple(center+u*r+v*w+Vector((0,y,0))) for y in (-.025,.025) for r,w in outline];n=len(outline);faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)];solid_mesh('Rotor blade',verts,faces,M['ivory'],.005)
 port('PORT_POWER_OUT',(0,.13,.35),(0,1,0))
# Normalize actual evaluated mesh bounds and move ports with geometry.
bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get();objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
zmin=min((o.matrix_world@v.co).z for ob in objs for o in [ob.evaluated_get(dg)] for v in o.data.vertices)
for o in objs:o.location.z-=zmin
ports={name:((pos[0],pos[1],pos[2]-zmin),direction) for name,(pos,direction) in ports.items()}
bpy.context.view_layer.update()
bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=slug.split('_')[-1].upper(),revision=2,texture_size=cli_args.texture_size,previews=not cli_args.no_previews,all_previews=cli_args.all_previews)
