import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
"""Water infrastructure pack. Run one asset per Blender process."""
import argparse, os
from math import pi, sin, cos
import bpy
from mathutils import Vector
from common.geometry import box, cylinder, ring, bolt, solid_mesh, text_label
from common.materials_v2 import source_material
from common.water_v2_export import bake_export_and_preview

SLUGS = ['tank_m002','pipe_straight_m003','pipe_elbow_m003','pipe_tee_m003','valve_m004','cabinet_m005','gauge_m008','pressure_sensor_m006','level_sensor_m007']
args=argparse.ArgumentParser(); args.add_argument('--asset',choices=SLUGS,required=True); args.add_argument('--texture-size',type=int,choices=[512,1024,2048],default=1024); args.add_argument('--no-previews',action='store_true'); args.add_argument('--all-previews',action='store_true'); args.add_argument('--overwrite',action='store_true')
a=args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
slug=a.asset; root=RUNTIME_ROOT; os.environ['OASIS_WEAR']='used'; asset_id='ART-'+slug.split('_')[-1].upper(); seed=42000+SLUGS.index(slug)
for target in [asset_path(root, f'assets/models/industrial/{slug}.glb'),asset_path(root, f'assets/source/industrial/{slug}.blend')]:
    if target.exists() and not a.overwrite: raise SystemExit(f'Exists: {target}; use --overwrite explicitly')
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.unit_settings.system='METRIC'
M={k:source_material(n,c,m,r,w,seed) for k,n,c,m,r,w in [
 ('teal','Faded turquoise paint',(.045,.20,.185),.55,.65,True),('blue','Faded blue enamel',(.045,.09,.14),.65,.6,True),('steel','Oxidised steel',(.26,.28,.27),.88,.46,False),('base','Dark frame steel',(.055,.065,.062),.8,.7,True),('rubber','Aged rubber',(.014,.019,.017),0,.85,False),('red','Faded red paint',(.38,.045,.025),.2,.65,True),('ivory','Dial ivory',(.65,.60,.44),0,.75,False)]}
ports={}; anchors=[]
def B(n,c,s,k='teal',b=.008): return box(n,c,s,M[k],b)
def C(n,c,r,d,k='teal',axis='Z',v=40,b=.003): return cylinder(n,c,r,d,M[k],axis,v,b)
def R(n,c,o,i,d,k='teal',axis='Z',v=40): return ring(n,c,o,i,d,M[k],axis,v)
def fast(n,c,axis='Z',r=.012,sign=1):
    anchors.append(c); return bolt(n,c,M['steel'],axis,r,sign)
def port(n,c,d): ports[n]=(c,d)
def flange(n,c,axis,sign=1,r=.105,bore=.072):
    R(n,c,r,bore,.026,'teal',axis); R(n+'_face',tuple(Vector(c)+Vector({'X':(1,0,0),'Y':(0,1,0),'Z':(0,0,1)}[axis])*sign*.014),r*.94,bore,.003,'steel',axis)
    u,v={'X':((0,1,0),(0,0,1)),'Y':((1,0,0),(0,0,1)),'Z':((1,0,0),(0,1,0))}[axis]; d=Vector({'X':(1,0,0),'Y':(0,1,0),'Z':(0,0,1)}[axis]);
    for j in range(6):
        t=2*pi*j/6; q=Vector(c)+.085*(Vector(u)*cos(t)+Vector(v)*sin(t))+d*sign*.022; fast(n+'_bolt',tuple(q),axis,.007,sign)
def pipe(n,c,length,axis='X',r=.08): R(n,c,r,.072,length,'teal',axis)
def label(n,t,c,size=.04,k='ivory'): text_label(n,t,c,size,M[k])
def elbow():
    verts=[]; faces=[]; N=20; S=32
    for rad in (.08,.072):
        for i in range(N+1):
            t=pi/2*i/N; center=Vector((.35*sin(t),.35*(1-cos(t)),.15)); normal=Vector((-sin(t),cos(t),0))
            for j in range(S):
                u=2*pi*j/S; verts.append(center+rad*(normal*cos(u)+Vector((0,0,1))*sin(u)))
    L=(N+1)*S
    for layer in (0,L):
        for i in range(N):
            for j in range(S):
                k=(j+1)%S; faces.append((layer+i*S+j,layer+i*S+k,layer+(i+1)*S+k,layer+(i+1)*S+j))
    for i in (0,N):
        for j in range(S):
            k=(j+1)%S; faces.append((i*S+j,i*S+k,L+i*S+k,L+i*S+j))
    solid_mesh('Swept_hollow_elbow',verts,faces,M['teal'])
if slug.startswith('tank'):
    C('Tank_shell',(0,0,1.12),.65,1.65,v=64,b=.025); C('Tank_bottom',(0,0,.28),.63,.12,b=.025); C('Tank_top',(0,0,1.98),.65,.12,b=.025)
    for z in (.38,1.82): R('Reinforcement_band',(0,0,z),.675,.64,.07,'base',v=64)
    for x in (-.43,.43):
        for y in (-.43,.43):
            B('Foot',(x,y,.15),(.16,.16,.30),'base'); B('Anchor_plate',(x,y,.025),(.25,.25,.05),'steel'); fast('Anchor',(x,y-.095,.062))
    C('Inspection_hatch',(0,0,2.08),.24,.08,'steel'); C('Hatch_cover',(0,0,2.13),.26,.035,'teal')
    for j in range(8): fast('Hatch_bolt',(.21*cos(j*pi/4),.21*sin(j*pi/4),2.16))
    for z,n in [(1.65,'IN'),(.47,'OUT')]:
        pipe('Nozzle_'+n,(0,-.70,z),.20,'Y'); flange('Flange_'+n,(0,-.81,z),'Y',-1); port('PORT_WATER_'+n,(0,-.823,z),(0,-1,0))
    B('Level_indicator_back',(.40,-.52,1.13),(.10,.055,1.05),'base'); B('Level_indicator',(.40,-.555,1.13),(.035,.025,.92),'ivory')
    for i in range(9): B('Level_tick',(.435,-.57,.72+i*.10),(.025,.008,.008),'base',0)
    B('Nameplate',(0,-.654,1.10),(.35,.015,.15),'base'); label('Tank_label','WATER',(0,-.664,1.10),.065)
    port('PORT_LEVEL_SENSOR',(0,0,2.15),(0,0,1)); port('INTERACTION_POINT',(0,-.95,1),(0,-1,0))
elif slug.startswith('pipe_straight'):
    pipe('Straight',(0,0,.15),.974); flange('A',(-.487,0,.15),'X',-1); flange('B',(.487,0,.15),'X'); port('PORT_A',(-.50,0,.15),(-1,0,0)); port('PORT_B',(.50,0,.15),(1,0,0))
elif slug.startswith('pipe_elbow'):
    elbow(); flange('A',(0,0,.15),'X',-1); flange('B',(.35,.35,.15),'Y'); port('PORT_A',(-.013,0,.15),(-1,0,0)); port('PORT_B',(.35,.363,.15),(0,1,0))
elif slug.startswith('pipe_tee'):
    # Union outer solids then bore both axes to create an actual connected passage.
    from common.geometry import boolean_solid, refine_cast
    body=C('Tee_body',(0,0,.15),.08,.60,axis='X',b=0); branch=C('Branch',(0,.15,.15),.08,.30,axis='Y',b=0); boolean_solid(body,branch,'UNION')
    boolean_solid(body,C('Bore_main',(0,0,.15),.072,.66,axis='X',b=0),'DIFFERENCE'); boolean_solid(body,C('Bore_branch',(0,.16,.15),.072,.34,axis='Y',b=0),'DIFFERENCE'); refine_cast(body,.001)
    for n,c,axis,sign,d in [('A',(-.30,0,.15),'X',-1,(-1,0,0)),('B',(.30,0,.15),'X',1,(1,0,0)),('C',(0,.30,.15),'Y',1,(0,1,0))]:
        flange(n,c,axis,sign); port('PORT_'+n,tuple(Vector(c)+Vector(d)*.013),d)
elif slug.startswith('valve'):
    C('Cast_body',(0,0,.19),.14,.20,axis='X',b=.018)
    for sign in (-1,1):
        pipe('Neck',(sign*.15,0,.19),.12); flange('Flange',(sign*.22,0,.19),'X',sign)
    C('Bonnet',(0,0,.32),.11,.12,b=.012); C('Bonnet_flange',(0,0,.38),.13,.035,'steel')
    for j in range(6): fast('Bonnet_bolt',(.105*cos(j*pi/3),.105*sin(j*pi/3),.405))
    C('Stem',(0,0,.49),.022,.20,'steel'); C('Stem_nut',(0,0,.58),.035,.04,'steel'); R('Handwheel',(0,0,.60),.145,.122,.025,'red')
    for j in range(3):
        t=j*pi/3; o=B('Wheel_spoke',(0,0,.60),(.25,.024,.021),'red',.004); o.rotation_euler.z=t
    port('PORT_A',(-.233,0,.19),(-1,0,0)); port('PORT_B',(.233,0,.19),(1,0,0)); port('INTERACTION_POINT',(0,0,.62),(0,0,1))
elif slug.startswith('cabinet'):
    B('Plinth',(0,0,.10),(.72,.42,.20),'base'); B('Enclosure',(0,0,.91),(.78,.44,1.42),'blue',.025); B('Door',(0,-.239,.91),(.74,.045,1.37),'teal',.012)
    B('Panel',(0,-.269,1.28),(.44,.024,.32),'base'); B('Display',(0,-.285,1.35),(.30,.012,.12),'rubber'); label('Display_text','P-04',(0,-.294,1.35),.055)
    for x,k in [(-.12,'red'),(0,'ivory'),(.12,'teal')]: C('Control_button',(x,-.29,1.18),.034,.035,k,'Y')
    B('Door_handle',(.27,-.29,.87),(.035,.06,.18),'steel');
    for z in (.48,1.35): B('Hinge',(-.37,-.24,z),(.045,.055,.12),'steel')
    for i in range(6): B('Vent_slot',(0,-.266,.45+i*.035),(.34,.012,.012),'base',.002)
    label('Cabinet_mark','CONTROL',(0,-.269,1.52),.06); port('PORT_POWER_IN',(0,0,.20),(0,0,-1)); port('PORT_CONTROL_OUT',(.39,0,.42),(1,0,0)); port('INTERACTION_POINT',(0,-.35,1.2),(0,-1,0))
elif slug.startswith('gauge'):
    C('Gauge_case',(0,0,.13),.10,.055,'steel','Y'); C('Dial',(0,-.031,.13),.087,.008,'ivory','Y'); R('Bezel',(0,-.038,.13),.102,.088,.014,'base','Y')
    for j in range(11):
        t=(-135+j*27)*pi/180; o=B('Dial_tick',(.073*sin(t),-.038,.13+.073*cos(t)),(.004,.003,.014),'base',0); o.rotation_euler.y=t
    o=B('Needle',(.022,-.042,.155),(.005,.004,.065),'red',.001); o.rotation_euler.y=.72
    C('Needle_hub',(0,-.046,.13),.012,.008,'base','Y'); C('Process_stem',(0,0,.02),.018,.04,'steel',v=6); port('PORT_PROCESS',(0,0,0),(0,0,-1))
elif slug.startswith('pressure'):
    C('Threaded_stem',(0,0,.025),.017,.05,'steel',v=16); C('Hex',(0,0,.06),.028,.03,'steel',v=6); C('Transmitter',(0,0,.12),.035,.10,'steel'); B('Connector',(0,0,.195),(.065,.065,.05),'base'); C('Cable_gland',(0,0,.235),.018,.03,'rubber'); port('PORT_PROCESS',(0,0,0),(0,0,-1)); port('PORT_SIGNAL',(0,0,.25),(0,0,1))
else:
    C('Probe',(0,0,.30),.014,.60,'steel'); C('Mount_hex',(0,0,.61),.043,.04,'steel',v=6); C('Sensor_head',(0,0,.69),.065,.12,'teal'); C('Cap',(0,0,.76),.07,.025,'base'); C('Cable_gland',(.075,0,.70),.022,.05,'rubber','X'); port('PORT_PROCESS',(0,0,.59),(0,0,-1)); port('PORT_SIGNAL',(.10,0,.70),(1,0,0))
# Ground pivot from actual mesh bounds, not guessed nominal dimensions.
bpy.context.view_layer.update(); zmin=min((o.matrix_world@Vector(v)).z for o in bpy.context.scene.objects if o.type=='MESH' for v in o.bound_box)
for o in bpy.context.scene.objects:
    if o.type=='MESH': o.location.z-=zmin
ports={n:((c[0],c[1],c[2]-zmin),d) for n,(c,d) in ports.items()}; anchors=[(x,y,z-zmin) for x,y,z in anchors]

bake_export_and_preview(root,seed,bpy.app.version_string,ports,slug=slug,asset_id=asset_id,texture_size=a.texture_size,previews=not a.no_previews, all_previews=a.all_previews, revision=2)
