from common.metadata_path import metadata_path
"""Verify and photograph only the imported portable asset, never source shaders."""
from math import isfinite
from json import loads
from struct import unpack_from
from bpy import context, data, ops
from mathutils import Vector
from bmesh import new
from bmesh.ops import remove_doubles


def render_roundtrip(glb_path, preview_dir, ports, root, slug, previews=True, all_previews=False, *, preview_view=None):
    payload = glb_path.read_bytes()
    length, chunk_type = unpack_from('<II', payload, 12)
    document = loads(payload[20:20+length])
    triangle_count = sum(document['accessors'][primitive['indices']]['count']//3
        for mesh in document['meshes'] for primitive in mesh['primitives'])
    binary_start = 20 + length + 8
    invalid_normals = 0
    invalid_tangents = 0
    external = [entry.get('uri') for key in ('buffers','images') for entry in document.get(key,[]) if 'uri' in entry]
    for mesh in document['meshes']:
        for primitive in mesh['primitives']:
            assert all(name in primitive['attributes'] for name in ('NORMAL','TANGENT','TEXCOORD_0'))
            for attribute, components in [('NORMAL',3),('TANGENT',4)]:
                accessor = document['accessors'][primitive['attributes'][attribute]]
                view = document['bufferViews'][accessor['bufferView']]
                start = binary_start + view.get('byteOffset',0) + accessor.get('byteOffset',0)
                stride = view.get('byteStride',components*4)
                for index in range(accessor['count']):
                    value = unpack_from('<'+'f'*components,payload,start+index*stride)
                    valid = all(isfinite(number) for number in value) and abs(sum(number*number for number in value[:3])-1) < .002
                    if attribute == 'NORMAL':
                        invalid_normals += int(valid is False)
                    else:
                        invalid_tangents += int(valid is False or abs(abs(value[3])-1) > .001)
    assert invalid_normals == 0 and invalid_tangents == 0, (invalid_normals,invalid_tangents)
    ops.wm.read_factory_settings(use_empty=True)
    ops.import_scene.gltf(filepath=str(glb_path))
    scene = context.scene
    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    asset_objects = list(scene.objects)
    corners = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    minimum = Vector(tuple(min(point[axis] for point in corners) for axis in range(3)))
    maximum = Vector(tuple(max(point[axis] for point in corners) for axis in range(3)))
    dimensions = maximum - minimum
    target = (minimum + maximum)*.5
    non_manifold = 0
    seam_boundary_edges = 0
    zero_area = 0
    finite_coordinates = True
    missing_uvs = []
    port_errors = {}
    directions = {}
    assert payload[:4] == b'glTF' and chunk_type == 0x4E4F534A
    assert not external, external
    for obj in meshes:
        bm = new()
        bm.from_mesh(obj.data)
        zero_area += sum(1 for face in bm.faces if face.calc_area() < 1e-10)
        seam_boundary_edges += sum(1 for edge in bm.edges if not edge.is_manifold)
        # glTF splits UV and normal seams into distinct indexed vertices.
        # Weld a diagnostic copy only; preserve exported UVs and hard normals.
        remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
        non_manifold += sum(1 for edge in bm.edges if not edge.is_manifold)
        finite_coordinates = finite_coordinates and all(isfinite(coordinate) for vertex in bm.verts for coordinate in vertex.co)
        if len(obj.data.uv_layers) == 0:
            missing_uvs.append(obj.name)
        bm.free()
    for name, (position, direction) in ports.items():
        point = data.objects.get(name)
        assert point is not None, name
        error = (point.matrix_world.translation - Vector(position)).length
        port_errors[name] = error
        directions[name] = (point.matrix_world.to_quaternion() @ Vector((0,0,1))).dot(Vector(direction))
        assert error < 1e-5 and directions[name] > .9999, name
    assert finite_coordinates and zero_area == 0 and not missing_uvs
    # Report welded contact seams; individual closed parts can share edges.
    assert abs(minimum.z) < 1e-3, list(minimum)
    preview_dir.mkdir(parents=True, exist_ok=True)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.seed = int(data.objects[slug.upper()].get('seed', 0))
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1000
    scene.render.resolution_y = 750
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.world = data.worlds.new('Neutral_studio_world')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.16,.18,.20,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .55
    scene.view_settings.view_transform = 'AgX'
    ops.mesh.primitive_plane_add(size=200, location=(0,0,-.002))
    ground = context.object
    ground.name = 'PREVIEW_ONLY_ground'
    ground_material = data.materials.new('PREVIEW_ONLY_ground_material')
    ground_material.diffuse_color = (.19,.20,.20,1)
    ground.data.materials.append(ground_material)
    for name, position, power, size in [
        ('Studio_key',(-3,-4,6),950,4.0),('Studio_fill',(2,4,3),750,3.0),('Studio_rim',(3,-1,5),1100,3.0)]:
        light = data.lights.new(name, 'AREA')
        light.energy = power
        light.shape = 'DISK'
        light.size = size
        obj = data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (target-obj.location).to_track_quat('-Z','Y').to_euler()
    camera_data = data.cameras.new('Preview_camera')
    camera = data.objects.new('Preview_camera', camera_data)
    scene.collection.objects.link(camera)
    camera_data.type = 'ORTHO'
    scene.camera = camera
    camera_data.lens = 50
    views = [
        ('front',(-5,-.001,target.z),2.35),
        ('side',(.0,-6,target.z),3.6),
        ('isometric',(-4,-6,3.7),3.65),
        ('game_view',(14,-14,20),3.65),
        ('desert',(-4,-6,3.0),3.45),
    ]
    image_paths = []
    selected_views = [view for view in views if view[0] == preview_view] if preview_view is not None else views if all_previews else [view for view in views if view[0] == 'desert']
    for name, position, scale in selected_views if previews else []:
        camera.location = target + Vector(position).normalized() * max(dimensions.length * 3, 1)
        camera.rotation_euler = (target-camera.location).to_track_quat('-Z','Y').to_euler()
        camera_data.ortho_scale = max(dimensions.length * 1.25, .15)
        if name == 'game_view':
            data.lights['Studio_key'].color = (1.0,.79,.56)
            ground_material.diffuse_color = (.32,.25,.16,1)
            scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.24,.20,.15,1)
        if name == 'desert':
            sun = data.lights.new('PREVIEW_ONLY_desert_sun','SUN')
            sun.energy = 2.8
            sun.angle = .10
            sun.color = (1,.68,.36)
            sun_object = data.objects.new('PREVIEW_ONLY_desert_sun',sun)
            scene.collection.objects.link(sun_object)
            sun_object.rotation_euler = (Vector((0,0,0))-Vector((-3,-4,6))).to_track_quat('-Z','Y').to_euler()
            data.lights['Studio_key'].energy = 450
            data.lights['Studio_key'].color = (1,.72,.43)
            data.lights['Studio_fill'].energy = 250
            data.lights['Studio_fill'].color = (.58,.70,1)
            data.lights['Studio_rim'].energy = 500
            ground_material.use_nodes = True
            ground_shader = ground_material.node_tree.nodes.get('Principled BSDF')
            ground_shader.inputs['Base Color'].default_value = (.34,.23,.12,1)
            ground_shader.inputs['Roughness'].default_value = .95
            scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.24,.18,.11,1)
            scene.world.node_tree.nodes['Background'].inputs[1].default_value = .35
            scene.view_settings.exposure = -.35
        scene.render.filepath = str(preview_dir / (slug+'_'+name+'.png'))
        ops.render.render(write_still=True)
        image_paths.append(metadata_path(preview_dir / f'{slug}_{name}.png', root))
        print(slug+' PREVIEW',name,flush=True)
    return {'glb_bytes': len(payload), 'glb_meshes': len(document['meshes']),
        'glb_objects': len(document['nodes']), 'glb_materials': len(document.get('materials',[])),
        'glb_triangles': triangle_count, 'glb_images': len(document.get('images',[])),
        'embedded_resources_only': len(external)==0, 'imported_meshes': len(meshes),
        'dimensions_blender_xyz_m': list(dimensions),
        'dimensions_three_xyz_m': [dimensions.x,dimensions.z,dimensions.y],
        'bounds_blender_min_m': list(minimum), 'bounds_blender_max_m': list(maximum),
        'non_manifold_edges_after_seam_weld': non_manifold, 'raw_uv_normal_seam_edges': seam_boundary_edges, 'zero_area_faces': zero_area,
        'finite_coordinates': finite_coordinates, 'invalid_normal_vectors': invalid_normals, 'invalid_tangent_vectors': invalid_tangents, 'meshes_without_uv': missing_uvs,
        'port_roundtrip_errors_m': port_errors, 'port_direction_dot_products': directions,
        'ports_blender_z_up_m': {name:list(position) for name,(position,_) in ports.items()},
        'previews': image_paths, 'preview_source': 'GLB reimport into factory-empty Blender scene'}
