"""Reusable metre-scale solid geometry. No scene, export or material policy."""
from math import cos, sin, pi
from bpy import context, data, ops
from mathutils import Vector, Matrix
from bmesh import new
from bmesh.ops import recalc_face_normals, remove_doubles, dissolve_degenerate


def finish_mesh(obj, name, material, bevel=0.0, segments=2):
    needs_material = obj.data.materials.find(material.name) < 0

    obj.name = name
    if needs_material:
        obj.data.materials.append(material)
    context.view_layer.objects.active = obj
    obj.select_set(True)
    ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        modifier = obj.modifiers.new('Functional_edge_radii', 'BEVEL')
        modifier.width = bevel
        modifier.segments = segments
        ops.object.modifier_apply(modifier=modifier.name)
    cleanup_solid(obj)
    obj.data.set_sharp_from_angle(angle=0.9)
    normal = obj.modifiers.new('Weighted_surface_normals', 'WEIGHTED_NORMAL')
    normal.keep_sharp = True
    ops.object.modifier_apply(modifier=normal.name)
    obj.select_set(False)
    return obj


def box(name, center, size, material, bevel=0.008):
    ops.object.select_all(action='DESELECT')
    ops.mesh.primitive_cube_add(size=1, location=center)
    obj = context.object
    obj.dimensions = size
    return finish_mesh(obj, name, material, bevel, 1 if min(size) < 0.08 else 2)


def cylinder(name, center, radius, depth, material, axis='X', vertices=32, bevel=0.004):
    ops.object.select_all(action='DESELECT')
    ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=center)
    obj = context.object
    obj.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis])).to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish_mesh(obj, name, material, bevel, 1 if radius < 0.03 else 2)


def ring(name, center, outer, inner, depth, material, axis='X', segments=24):
    vertices = []
    faces = []
    direction = Vector({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis])
    rotation = Vector((1, 0, 0)).rotation_difference(direction)
    for axial, radius in [(-depth / 2, outer), (depth / 2, outer), (-depth / 2, inner), (depth / 2, inner)]:
        for index in range(segments):
            angle = 2 * pi * index / segments
            vertices.append(Vector(center) + rotation @ Vector((axial, radius * cos(angle), radius * sin(angle))))
    for index in range(segments):
        nxt = (index + 1) % segments
        for a, b in [(0, 1), (1, 3), (3, 2), (2, 0)]:
            faces.append((a * segments + index, a * segments + nxt, b * segments + nxt, b * segments + index))
    return solid_mesh(name, vertices, faces, material)


def solid_mesh(name, vertices, faces, material, bevel=0.0):
    mesh = data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for polygon in mesh.polygons:
        polygon.use_smooth = len(polygon.vertices) == 4
    obj = data.objects.new(name, mesh)
    context.collection.objects.link(obj)
    # Recalculate arbitrary procedural winding without relying on caller ordering.
    bm = new()
    bm.from_mesh(mesh)
    recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(obj, name, material, bevel)


def extruded_profile(name, outline_yz, x_min, x_max, material, bevel=0.006):
    count = len(outline_yz)
    vertices = [(x, y, z) for x in (x_min, x_max) for y, z in outline_yz]
    faces = [tuple(reversed(range(count))), tuple(range(count, count * 2))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
    return solid_mesh(name, vertices, faces, material, bevel)


def bolt(name, center, material, axis='Z', radius=0.016, outwards=1):
    direction = Vector({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis]) * outwards
    ring(name + '_washer', Vector(center) - direction * 0.009, radius * 1.4, radius * 0.55, 0.006, material, axis, 8)
    return cylinder(name, center, radius, 0.016, material, axis, 6, 0.0015)


def slotted_plate(name, center, material):
    # Two capsule perimeters give an actual through-hole without boolean debris.
    vertices = []
    faces = []
    count = 32
    for z, radius, straight in [(-0.012, 0.065, 0.065), (0.012, 0.065, 0.065), (-0.012, 0.018, 0.035), (0.012, 0.018, 0.035)]:
        for i in range(count):
            angle = 2 * pi * i / count
            x = radius * cos(angle) + (straight if cos(angle) >= 0 else -straight)
            vertices.append((center[0] + x, center[1] + radius * sin(angle), center[2] + z))
    for i in range(count):
        nxt = (i + 1) % count
        for a, b in [(0, 1), (1, 3), (3, 2), (2, 0)]:
            faces.append((a * count + i, a * count + nxt, b * count + nxt, b * count + i))
    return solid_mesh(name, vertices, faces, material)


def boolean_solid(obj, tool, operation):
    context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('Cast_joint_' + operation, 'BOOLEAN')
    modifier.operation = operation
    modifier.solver = 'EXACT'
    modifier.object = tool
    ops.object.modifier_apply(modifier=modifier.name)
    data.objects.remove(tool, do_unlink=True)
    return obj


def refine_cast(obj, width=0.018):
    context.view_layer.objects.active = obj
    bevel = obj.modifiers.new('Cast_foundry_fillets', 'BEVEL')
    bevel.width = width
    bevel.segments = 3
    bevel.limit_method = 'ANGLE'
    bevel.angle_limit = 0.4
    ops.object.modifier_apply(modifier=bevel.name)
    cleanup_solid(obj)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.data.set_sharp_from_angle(angle=0.9)
    normal = obj.modifiers.new('Cast_weighted_normals', 'WEIGHTED_NORMAL')
    normal.keep_sharp = True
    ops.object.modifier_apply(modifier=normal.name)
    return obj


def text_label(name, text, center, size, material, front=False):
    curve = data.curves.new(name, 'FONT')
    obj = data.objects.new(name, curve)
    context.collection.objects.link(obj)
    curve.body = text
    curve.size = size
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.resolution_u = 3
    curve.extrude = 0.0003
    curve.fill_mode = 'BOTH'
    curve.materials.append(material)
    obj.location = center
    obj.rotation_euler = Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_euler() if front else (pi/2,0,0)
    ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    context.view_layer.objects.active = obj
    ops.object.convert(target='MESH')
    for polygon in context.object.data.polygons:
        polygon.material_index = 0
    return finish_mesh(context.object, name, material)


def cleanup_solid(obj):
    bm = new()
    bm.from_mesh(obj.data)
    remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
    dissolve_degenerate(bm, edges=list(bm.edges), dist=1e-6)
    recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
