"""Check physical mounting contacts before merging authored components."""
from mathutils import Vector


def verify_assembly(objects):
    bounds = {}
    contacts = []
    for obj in objects:
        if obj.type == 'MESH':
            corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
            bounds[obj.name] = (tuple(min(point[axis] for point in corners) for axis in range(3)),
                                tuple(max(point[axis] for point in corners) for axis in range(3)))
    pads = [obj for obj in objects if obj.name.startswith('Equipment_mounting_pad')]
    feet = [obj for obj in objects if obj.name.startswith(('Pump_cast_foot','Motor_cast_foot'))]
    rails = [bounds[obj.name] for obj in objects if obj.name.startswith('Skid_C_channel')]
    bridge = next(obj for obj in objects if obj.name.startswith('Guard_bridge_mounting_plate'))
    bridge_min, bridge_max = bounds[bridge.name]
    for foot in feet:
        foot_min, foot_max = bounds[foot.name]
        matching = [pad for pad in pads if all(bounds[pad.name][0][axis] <= foot_min[axis]+1e-5
            and bounds[pad.name][1][axis] >= foot_max[axis]-1e-5 for axis in (0,1))
            and abs(bounds[pad.name][1][2]-foot_min[2]) < 1e-5]
        assert len(matching) == 1, ('unsupported foot',foot.name)
        contacts.append(foot.name)
    for pad in pads:
        pad_min, pad_max = bounds[pad.name]
        assert any(abs(pad_min[2]-rail_max[2]) < 1e-5
            and all(min(pad_max[axis],rail_max[axis])-max(pad_min[axis],rail_min[axis]) > 0 for axis in (0,1))
            for rail_min,rail_max in rails), ('unsupported pad',pad.name)
    assert any(abs(bridge_min[2]-rail_max[2]) < 1e-5 for rail_min,rail_max in rails)
    for obj in objects:
        if obj.name.startswith('Guard_folded_skirt'):
            assert abs(bounds[obj.name][0][2]-bridge_max[2]) < 1e-5, obj.name
            contacts.append(obj.name)
    casing = next(obj for obj in objects if obj.name.startswith('Cast_volute_spiral'))
    gasket = next(obj for obj in objects if obj.name.startswith('Volute_cover_gasket'))
    cover = next(obj for obj in objects if obj.name.startswith('Bolted_front_cover'))
    assert abs(bounds[gasket.name][1][0]-bounds[casing.name][0][0]) < 1e-5
    assert abs(bounds[gasket.name][0][0]-bounds[cover.name][1][0]) <= .0006
    motor = next(obj for obj in objects if obj.name.startswith('Motor_stator_housing'))
    pump = next(obj for obj in objects if obj.name.startswith('Rear_bearing_neck'))
    offset = motor.matrix_world.translation-pump.matrix_world.translation
    assert offset.y*offset.y+offset.z*offset.z < 1e-12
    return {'verified_mount_contacts':contacts,'shaft_coaxial':True}
