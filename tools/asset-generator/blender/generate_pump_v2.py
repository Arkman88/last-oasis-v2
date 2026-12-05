import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
"""ART-M001: deterministic authored pump, portable PBR bake, GLB round-trip previews."""
import argparse, os
from math import cos, sin, pi
from random import seed
from bpy import context, data, ops, app

from common.geometry import box, cylinder, ring, bolt, slotted_plate, extruded_profile, solid_mesh, boolean_solid, refine_cast, text_label
from common.materials_v2 import source_material
from common.water_v2_export import bake_export_and_preview
from common.verify_assembly import verify_assembly

parser=argparse.ArgumentParser(); parser.add_argument('--asset',choices=['pump_m001'],default='pump_m001'); parser.add_argument('--texture-size',type=int,choices=[512,1024,2048],default=1024); parser.add_argument('--overwrite',action='store_true'); parser.add_argument('--no-previews',action='store_true'); parser.add_argument('--all-previews',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]); os.environ['OASIS_WEAR']='used'
ROOT = RUNTIME_ROOT
for target in [asset_path(ROOT, 'assets/models/industrial/pump_m001.glb'),asset_path(ROOT, 'assets/source/industrial/pump_m001.blend')]:
    if target.exists() and not args.overwrite: raise SystemExit(f'Exists: {target}')
SEED = 41001
GROUND_OFFSET_METERS = .035
MOTOR_SHIFT_METERS = .15375
MOTOR_AXIS_CORRECTION_METERS = .035
GUARD_MIN_X = -.35
GUARD_MAX_X = .135 - MOTOR_SHIFT_METERS
seed(SEED)
ops.wm.read_factory_settings(use_empty=True)
context.scene.unit_settings.system = 'METRIC'
context.scene.unit_settings.scale_length = 1.0

materials = {
    'teal': source_material('01_Faded_turquoise_paint', (0.045, 0.20, 0.185), 0.55, 0.65, seed_value=SEED),
    'blue': source_material('02_Faded_blue_enamel', (0.045, 0.09, 0.14), 0.65, 0.60, seed_value=SEED),
    'steel': source_material('03_Exposed_oxidised_steel', (0.26, 0.28, 0.27), 0.88, 0.46, False, seed_value=SEED),
    'base': source_material('04_Dark_frame_steel', (0.055, 0.065, 0.062), 0.80, 0.70, seed_value=SEED),
    'rubber': source_material('05_Aged_rubber', (0.014, 0.019, 0.017), 0.0, 0.85, False, seed_value=SEED),
    'rust': source_material('06_Local_rust', (0.18, 0.067, 0.025), 0.18, 0.88, seed_value=SEED),
}

# Rolled C-channel skid; open channel sections and genuine anchor slots.
for side in (-1, 1):
    y = side * 0.34
    profile = [(y-.065,.035),(y+.065,.035),(y+.065,.19),(y-.065,.19),
               (y-.065,.17),(y+.042,.17),(y+.042,.055),(y-.065,.055)]
    extruded_profile('Skid_C_channel', profile, -1.47, 1.40-MOTOR_SHIFT_METERS, materials['base'])
    for x in (-1.17, 1.12-MOTOR_SHIFT_METERS):
        slotted_plate('Foundation_anchor_slot', (x, y + side*.09, .05), materials['base'])
for x in (-1.12, -.12-MOTOR_SHIFT_METERS/2, 1.08-MOTOR_SHIFT_METERS):
    box('Skid_cross_brace', (x, 0, .115), (.12, .65, .09), materials['base'], .005)
for side in (-1, 1):
    for x in (-.80, .45-MOTOR_SHIFT_METERS, .91-MOTOR_SHIFT_METERS):
        pad_center = -.71 if x < 0 else x
        pad_length = .34 if x < 0 else .24
        box('Equipment_mounting_pad', (pad_center, side*.24, .205), (pad_length,.24,.03), materials['steel'], .005)
        bolt('Mounting_bolt', (x, side*.29,.372), materials['steel'])
        if x < 0:
            bolt('Mounting_bolt_pump_rear',(-.62,side*.29,.372),materials['steel'])

# One cast scroll silhouette, not an assembly of cylinders.
outline = []
for i in range(65):
    theta = .85 + (2*pi-.85)*i/64
    radius = .265 + .145*i/64
    outline.append((radius*cos(theta), .665 + radius*sin(theta)))
# Cubic shoulders grow continuously out of the scroll into the pressure neck.
for controls in [((.410,.665),(.455,.75),(.458,.92),(.456,1.03)),
                 ((.456,1.03),(.39,1.035),(.29,1.035),(.234,1.03)),
                 ((.234,1.03),(.234,.94),(.225,.89),outline[0])]:
    for i in range(1,9):
        t=i/8
        outline.append(tuple((1-t)**3*controls[0][axis]+3*(1-t)**2*t*controls[1][axis]
            +3*(1-t)*t*t*controls[2][axis]+t**3*controls[3][axis] for axis in range(2)))
# Closing point is implicit: do not duplicate the first vertex.
outline.pop()
casting = extruded_profile('Cast_volute_spiral', outline, -.906, -.53, materials['teal'], 0)
neck = cylinder('Pressure_neck_union',(-.71,.345,1.035),.111,.27,materials['teal'],axis='Z',vertices=40,bevel=0)
boolean_solid(casting,neck,'UNION')
ops.mesh.primitive_cone_add(vertices=40,radius1=.15,radius2=.111,depth=.10,location=(-.71,.345,1.07))
transition=context.object
transition.data.materials.append(materials['teal'])
boolean_solid(casting,transition,'UNION')
flange=ring('Pressure_flange_union',(-.71,.345,1.17),.174,.075,.042,materials['teal'],axis='Z',segments=40)
boolean_solid(casting,flange,'UNION')
bore=cylinder('Pressure_bore_tool',(-.71,.345,1.05),.075,.42,materials['teal'],axis='Z',vertices=40,bevel=0)
boolean_solid(casting,bore,'DIFFERENCE')
refine_cast(casting,.022)
cylinder('Rear_bearing_neck', (-.43,0,.665), .105,.23,materials['teal'], vertices=32, bevel=.012)
ring('Volute_cover_gasket', (-.912,0,.665), .304,.10,.012,materials['rubber'],segments=48)
ring('Bolted_front_cover', (-.932,0,.665), .301,.10,.029,materials['teal'],segments=40)
ring('Front_cover_cast_lip', (-.954,0,.665), .296,.277,.015,materials['steel'],segments=40)
for i in range(8):
    angle = 2*pi*i/8+pi/8
    bolt('Cover_stud',(-.9585,.252*cos(angle),.665+.252*sin(angle)),materials['steel'],axis='X',radius=.018,outwards=-1)
# Suction bore is genuinely open up to a recessed dark impeller cavity.
ring('Suction_neck',(-1.10,0,.665),.125,.091,.31,materials['teal'])
ring('Suction_flange',(-1.28,0,.665),.195,.091,.042,materials['teal'],segments=40)
ring('Suction_flange_face',(-1.306,0,.665),.176,.092,.012,materials['steel'],segments=40)
cylinder('Recessed_impeller_shadow',(-.845,0,.665),.093,.012,materials['base'],vertices=32,bevel=0)
for i in range(6):
    angle = 2*pi*i/6
    bolt('Suction_flange_stud',(-1.324,.153*cos(angle),.665+.153*sin(angle)),materials['steel'],axis='X',radius=.013,outwards=-1)
# Tangential riser at the scroll tongue, separate gasket and service flange.
ring('Pressure_flange_machined_face',(-.71,.345,1.197),.154,.0765,.012,materials['steel'],axis='Z',segments=40)
for i in range(6):
    angle = 2*pi*i/6
    bolt('Pressure_flange_stud',(-.71+.136*cos(angle),.345+.136*sin(angle),1.215),materials['steel'],radius=.012)
for side in (-1,1):
    box('Pump_cast_foot',(-.71,side*.23,.29),(.30,.15,.14),materials['teal'],.012)
    extruded_profile('Pump_cast_gusset',[(side*.14,.34),(side*.29,.34),(side*.14,.56)],-.79,-.67,materials['teal'],.007)
for angle in (-.7,.4,1.6,2.6):
    rib=box('Volute_rear_stiffener',(-.516,.23*cos(angle),.665+.23*sin(angle)),(.027,.14,.028),materials['teal'],.004)
    rib.rotation_euler.x=angle
cylinder('Drain_service_plug',(-.70,-.035,.286),.025,.04,materials['rust'],axis='Z',vertices=6,bevel=.002)
cylinder('Priming_plug',(-.71,.02,.989),.028,.035,materials['steel'],axis='Z',vertices=6,bevel=.003)

motor_start = set(context.scene.objects)

# Motor body, integral longitudinal cooling fins and ventilated fan cowl.
cylinder('Motor_stator_housing',(.65,0,.63),.225,.76,materials['blue'],vertices=48,bevel=.018)
for i in range(22):
    angle=2*pi*i/22
    if sin(angle) < .75:
        fin=box('Motor_longitudinal_fin',(.65,.245*cos(angle),.63+.245*sin(angle)),(.68,.065,.018),materials['blue'],.004)
        fin.rotation_euler.x=angle
for x in (.24,1.055):
    cylinder('Motor_end_bell',(x,0,.63),.24,.085,materials['blue'],vertices=40,bevel=.015)
    ring('Motor_end_bell_seam',(x+(-.045 if x<.5 else .045),0,.63),.232,.215,.008,materials['rubber'],segments=32)
for side in (-1,1):
    for x in (.45,.91):
        box('Motor_cast_foot',(x,side*.215,.29),(.20,.18,.14),materials['blue'],.010)
        box('Motor_support_web',(x,side*.155,.37+MOTOR_AXIS_CORRECTION_METERS/2),(.11,.07,.14+MOTOR_AXIS_CORRECTION_METERS),materials['blue'],.008)
for i in range(4):
    angle=pi/4+i*pi/2
    bolt('Motor_end_bell_tie_rod',(.1855,.185*cos(angle),.63+.185*sin(angle)),materials['steel'],axis='X',radius=.013,outwards=-1)
ring('Fan_hood_shell',(1.18,0,.63),.255,.231,.18,materials['blue'],segments=40)
cylinder('Fan_recess_shadow',(1.11,0,.63),.229,.012,materials['base'],vertices=32,bevel=0)
for i in range(7):
    angle=2*pi*i/7
    blade=box('Cooling_fan_blade',(1.17,.126*cos(angle),.63+.126*sin(angle)),(.013,.18,.035),materials['steel'],.003)
    blade.rotation_euler.x=angle+.22
for radius in (.065,.13,.195,.235):
    ring('Fan_guard_concentric_mesh',(1.278,0,.63),radius,radius-.009,.012,materials['base'],segments=32)
for i in range(4):
    grille=box('Fan_guard_radial_bar',(1.284,0,.63),(.012,.48,.012),materials['base'],.002)
    grille.rotation_euler.x=pi*i/4
cylinder('Fan_guard_hub',(1.293,0,.63),.046,.018,materials['steel'],vertices=24,bevel=.004)
box('Terminal_box_mount',(.57,0,.86),(.24,.18,.05),materials['blue'],.008)
box('Terminal_box',(.57,0,.979),(.33,.30,.19),materials['blue'],.017)
box('Terminal_box_lid_gasket',(.57,0,1.08),(.34,.31,.009),materials['rubber'],.004)
box('Terminal_box_lid',(.57,0,1.095),(.35,.32,.022),materials['blue'],.008)
for dx in (-.13,.13):
    for dy in (-.11,.11):
        bolt('Terminal_lid_screw',(.57+dx,dy,1.118),materials['steel'],radius=.009)
cylinder('Cable_gland_hex',(.57,-.187,.97),.038,.06,materials['steel'],axis='Y',vertices=6,bevel=.003)
cylinder('Cable_gland_rubber_boot',(.57,-.245,.97),.025,.07,materials['rubber'],axis='Y',vertices=24,bevel=.004)
box('Motor_identification_plate',(.69,-.296,.64),(.24,.008,.085),materials['base'],.003)
for dx in (-.10,.10):
    cylinder('Nameplate_spacer',(.69+dx,-.269,.64),.011,.046,materials['steel'],axis='Y',vertices=12,bevel=.001)
    cylinder('Nameplate_rivet',(.69+dx,-.304,.64),.006,.008,materials['steel'],axis='Y',vertices=6,bevel=0)

text_label('Factory_plate_M001','M-001',(.69,-.3003,.64),.048,materials['rubber'])
for obj in set(context.scene.objects)-motor_start:
    obj.location.x -= MOTOR_SHIFT_METERS
    if obj.name.startswith(('Motor_cast_foot','Motor_support_web')) is False:
        obj.location.z += MOTOR_AXIS_CORRECTION_METERS

# A compact folded sheet-metal guard with actual through-slots and mounting folds.
cylinder('Drive_shaft',(-.10-MOTOR_SHIFT_METERS/2,0,.665),.032,.62-MOTOR_SHIFT_METERS,materials['steel'],vertices=24,bevel=.003)
cylinder('Coupling_pump_hub',(-.24,0,.665),.075,.09,materials['steel'],vertices=24,bevel=.005)
cylinder('Coupling_elastomer',(-.17,0,.665),.09,.05,materials['rubber'],vertices=32,bevel=.005)
cylinder('Coupling_motor_hub',(-.10,0,.665),.075,.09,materials['steel'],vertices=24,bevel=.005)
outline=[(.17*cos(pi*i/24),.665+.17*sin(pi*i/24)) for i in range(25)]
outline.extend((.162*cos(pi*i/24),.665+.162*sin(pi*i/24)) for i in range(24,-1,-1))
guard=extruded_profile('Folded_coupling_guard',outline,GUARD_MIN_X,GUARD_MAX_X,materials['teal'],0)
for angle in (.30,.70,1.10,2.04,2.44,2.84):
    cutter=box('Guard_slot_tool',((GUARD_MIN_X+GUARD_MAX_X)/2,.166*cos(angle),.665+.166*sin(angle)),
        (.21,.055,.014),materials['base'],0)
    cutter.rotation_euler.x=angle
    boolean_solid(guard,cutter,'DIFFERENCE')
refine_cast(guard,.0015)
box('Guard_bridge_mounting_plate',((GUARD_MIN_X+GUARD_MAX_X)/2,0,.1975),
    (GUARD_MAX_X-GUARD_MIN_X+.14,.78,.015),materials['base'],.003)
for side in (-1,1):
    profile=[(side*y,z) for y,z in [(.162,.667),(.170,.667),(.170,.217),(.23,.217),(.23,.205),(.162,.205)]]
    skirt=extruded_profile('Guard_folded_skirt',profile,GUARD_MIN_X,GUARD_MAX_X,materials['teal'],.002)
    for x in (GUARD_MIN_X+.04,GUARD_MAX_X-.04):
        bolt('Guard_retaining_screw',(x,side*.205,.229),materials['steel'],radius=.010)

# Permanent identification, small rotation arrow, remnants of a previous service stencil.
text_label('Pump_equipment_mark','M-001',(-.947,0,.44),.036,materials['steel'],front=True)
text_label('Old_service_stencil','P-04',(-.947,0,.867),.028,materials['steel'],front=True)
arrow=[]
for i in range(13):
    angle=.45+.55*i/12
    arrow.append((.225*cos(angle),.665+.225*sin(angle)))
arrow.extend([(.238*cos(1.0),.665+.238*sin(1.0)),(.22*cos(1.18),.665+.22*sin(1.18)),(.203*cos(1.0),.665+.203*sin(1.0))])
for i in range(12,-1,-1):
    angle=.45+.55*i/12
    arrow.append((.215*cos(angle),.665+.215*sin(angle)))
extruded_profile('Rotation_direction_arrow',arrow,-.9476,-.9469,materials['steel'],0)

for obj in list(context.scene.objects):
    if obj.type == 'MESH':
        obj.location.z -= GROUND_OFFSET_METERS

context.view_layer.update()
assembly_checks=verify_assembly(list(context.scene.objects))

rust_anchors=[tuple(obj.location) for obj in context.scene.objects if obj.type=='MESH'
    and any(obj.name.startswith(name) for name in ['Cover_stud','Suction_flange_stud','Pressure_flange_stud',
        'Mounting_bolt','Terminal_lid_screw','Guard_retaining_screw','Priming_plug','Nameplate_rivet'])
    and '_washer' not in obj.name]


ports = {
    'PORT_WATER_IN': ((-1.313,0,.665), (-1,0,0)),
    'PORT_WATER_OUT': ((-.71,.345,1.205), (0,0,1)),
    'PORT_POWER': ((.57-MOTOR_SHIFT_METERS,-.28,.97+MOTOR_AXIS_CORRECTION_METERS), (0,-1,0)),
    'INTERACTION_POINT': (((GUARD_MIN_X+GUARD_MAX_X)/2,-.55,.70), (0,-1,0)),
    'INSPECTION_POINT': ((-.71,-.45,.665), (0,-1,0)),
}
bake_export_and_preview(ROOT, SEED, app.version_string, {
    name: ((position[0], position[1], position[2] - GROUND_OFFSET_METERS), direction)
    for name, (position, direction) in ports.items()
}, revision=3, slug="pump_m001", asset_id="ART-M001", texture_size=args.texture_size, previews=not args.no_previews, all_previews=args.all_previews, design_metrics={
    'original_coupling_gap_m': .5125, 'coupling_gap_m': .5125-MOTOR_SHIFT_METERS,
    'coupling_gap_reduction_percent': 30, 'motor_shift_m': MOTOR_SHIFT_METERS,
    'shaft_axis_height_before_ground_offset_m': .665, **assembly_checks,
})
