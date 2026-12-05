from common.ensure_asset_output import ensure_asset_output
from common.texture_directory import texture_directory
from common.metadata_path import metadata_path
from common.asset_path import asset_path
"""Asset boundary: global UV atlas, texture bake, single self-contained GLB."""
from pathlib import Path
from json import dumps
from math import radians
from bpy import context, data, ops
from mathutils import Vector
from common.materials import baked_material
from common.architecture_v2_preview import render_roundtrip


def bake_export_and_preview(root, seed_value, blender_version, ports, revision=1, design_metrics=None, *, slug, asset_id, texture_size=1024, previews=True, all_previews=False):
    scene = context.scene
    source_path = asset_path(root, f'assets/source/industrial_environment/{slug}.blend')
    texture_dir = texture_directory(source_path)
    glb_path = asset_path(root, f'assets/models/industrial_environment/{slug}.glb')
    preview_dir = asset_path(root, 'assets/previews/industrial_environment')
    ensure_asset_output(root, source_path, glb_path, texture_dir, preview_dir, slug)
    source_objects = [obj for obj in scene.objects if obj.type == 'MESH']
    source_triangle_count = sum(sum(len(face.vertices)-2 for face in obj.data.polygons) for obj in source_objects)
    copies = []
    image_specs = [('basecolor', 'sRGB'), ('orm', 'Non-Color'), ('normal', 'Non-Color')]
    images = {}
    source_collection = data.collections.new('AUTHORING_parts_hidden')
    root_node = data.objects.new(slug.upper(), None)
    source_path.parent.mkdir(parents=True, exist_ok=True)
    texture_dir.mkdir(parents=True, exist_ok=True)
    glb_path.parent.mkdir(parents=True, exist_ok=True)
    scene.collection.children.link(source_collection)
    scene.collection.objects.link(root_node)
    root_node['asset_id'] = asset_id
    root_node['seed'] = seed_value
    root_node['revision'] = revision
    root_node['units'] = 'metres'
    root_node['pivot'] = 'skid ground plane, z=0 before Y-up export'
    print(asset_id + ' SOURCE', len(source_objects), 'objects;', source_triangle_count, 'triangles', flush=True)
    ops.object.select_all(action='DESELECT')
    for original in source_objects:
        obj = original.copy()
        obj.data = original.data.copy()
        scene.collection.objects.link(obj)
        obj.select_set(True)
        copies.append(obj)
        for collection in list(original.users_collection):
            collection.objects.unlink(original)
        source_collection.objects.link(original)
        original.hide_render = True
        original.hide_set(True)
    context.view_layer.objects.active = copies[0]
    ops.object.join()
    mesh = context.object
    mesh.name = slug.upper() + '_STATIC_ASSEMBLY'
    mesh.data.name = slug.upper() + '_GEOMETRY'
    mesh.parent = root_node
    ops.object.transform_apply(location=False, rotation=True, scale=True)
    # The root stays at ground level. Joined geometry uses a zero transform.
    ops.object.transform_apply(location=True, rotation=False, scale=False)
    triangles = mesh.modifiers.new('Stable_export_triangles','TRIANGULATE')
    triangles.keep_custom_normals = True
    triangles.quad_method = 'FIXED'
    ops.object.modifier_apply(modifier=triangles.name)
    ops.object.mode_set(mode='EDIT')
    ops.mesh.select_all(action='SELECT')
    ops.mesh.remove_doubles(threshold=0.000001)
    ops.mesh.dissolve_degenerate(threshold=0.000001)
    ops.mesh.normals_make_consistent(inside=False)
    ops.uv.smart_project(angle_limit=radians(66), island_margin=.012, area_weight=.25)
    ops.object.mode_set(mode='OBJECT')
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 8
    scene.cycles.seed = seed_value
    scene.render.bake.margin = 8
    scene.render.bake.use_clear = True
    for suffix, colorspace in image_specs:
        image = data.images.new((slug + '_') + suffix, width=texture_size, height=texture_size, alpha=False)
        image.colorspace_settings.name = colorspace
        image.filepath_raw = str(texture_dir / ((slug + '_') + suffix + '.png'))
        image.file_format = 'PNG'
        images[suffix] = image
    for suffix, _ in image_specs:
        for material in mesh.data.materials:
            nodes = material.node_tree.nodes
            target = nodes.get('BAKE_TARGET') or nodes.new('ShaderNodeTexImage')
            target.name = 'BAKE_TARGET'
            target.image = images[suffix]
            nodes.active = target
        if suffix == 'basecolor':
            scene.render.bake.use_pass_direct = False
            scene.render.bake.use_pass_indirect = False
            scene.render.bake.use_pass_color = True
            for material in mesh.data.materials:
                nodes = material.node_tree.nodes
                links = material.node_tree.links
                shader = nodes.get('Principled BSDF')
                emission = nodes.new('ShaderNodeEmission')
                emission.name = 'BASE_BAKE_EMISSION'
                base = shader.inputs['Base Color']
                if base.is_linked:
                    links.new(base.links[0].from_socket, emission.inputs['Color'])
                else:
                    emission.inputs['Color'].default_value = base.default_value
                links.new(emission.outputs[0], nodes.get('Material Output').inputs['Surface'])
            ops.object.bake(type='EMIT')
            for material in mesh.data.materials:
                nodes = material.node_tree.nodes
                material.node_tree.links.new(nodes.get('Principled BSDF').outputs[0], nodes.get('Material Output').inputs['Surface'])
                nodes.remove(nodes.get('BASE_BAKE_EMISSION'))
        elif suffix == 'normal':
            ops.object.bake(type='NORMAL', normal_space='TANGENT')
        else:
            for material in mesh.data.materials:
                nodes = material.node_tree.nodes
                links = material.node_tree.links
                shader = nodes.get('Principled BSDF')
                output = nodes.get('Material Output')
                emission = nodes.new('ShaderNodeEmission')
                combine = nodes.new('ShaderNodeCombineColor')
                roughness = nodes.get(material['source_roughness_node'])
                emission.name = 'ORM_BAKE_EMISSION'
                combine.name = 'ORM_BAKE_CHANNELS'
                combine.inputs['Red'].default_value = 1.0
                links.new(nodes.get(material['source_metallic_node']).outputs[0], combine.inputs['Blue'])
                links.new(roughness.outputs[0], combine.inputs['Green'])
                links.new(combine.outputs[0], emission.inputs['Color'])
                links.new(emission.outputs[0], output.inputs['Surface'])
            ops.object.bake(type='EMIT')
            for material in mesh.data.materials:
                nodes = material.node_tree.nodes
                links = material.node_tree.links
                links.new(nodes.get('Principled BSDF').outputs[0], nodes.get('Material Output').inputs['Surface'])
                nodes.remove(nodes.get('ORM_BAKE_EMISSION'))
                nodes.remove(nodes.get('ORM_BAKE_CHANNELS'))
        images[suffix].save()
        images[suffix].pack()
        print(asset_id + ' BAKED', suffix, flush=True)
    portable = baked_material(slug.upper() + '_Baked_PBR', images['basecolor'], images['orm'], images['normal'])
    mesh.data.materials.clear()
    mesh.data.materials.append(portable)
    for face in mesh.data.polygons:
        face.material_index = 0
    for name, (position, direction) in ports.items():
        point = data.objects.new(name, None)
        scene.collection.objects.link(point)
        point.parent = root_node
        point.location = position
        point.rotation_euler = Vector((0,0,1)).rotation_difference(Vector(direction)).to_euler()
        point.empty_display_type = 'ARROWS'
        point.empty_display_size = .10
        point['port_id'] = name
        point['axis'] = 'local +Z points outward'
    ops.object.select_all(action='DESELECT')
    root_node.select_set(True)
    for child in root_node.children:
        child.select_set(True)
    context.view_layer.objects.active = mesh
    context.preferences.filepaths.save_version = 0
    ops.wm.save_as_mainfile(filepath=str(source_path), check_existing=False)
    ops.export_scene.gltf(filepath=str(glb_path), export_format='GLB', use_selection=True,
        export_yup=True, export_apply=True, export_animations=False, export_extras=True,
        export_tangents=True, export_image_format='AUTO')
    stats = render_roundtrip(glb_path, preview_dir, ports, root, slug, previews, all_previews)
    stats.update({'asset_id': asset_id, 'revision': revision, 'design_metrics': design_metrics or {}, 'seed': seed_value, 'blender_version': blender_version,
        'source_objects': len(source_objects), 'source_triangles': source_triangle_count,
        'texture_size': [texture_size,texture_size], 'texture_files': [metadata_path(texture_dir / f'{slug}_{suffix}.png', root) for suffix, _ in image_specs],
        'source_file': str(metadata_path(source_path, root)), 'glb_file': str(metadata_path(glb_path, root))})
    asset_path(root, f'assets/source/{source_path.parent.name}/{slug}.asset.json').parent.mkdir(parents=True, exist_ok=True)
    asset_path(root, f'assets/source/{source_path.parent.name}/{slug}.asset.json').write_text(dumps(stats, ensure_ascii=False, indent=2)+'\n')
    print(asset_id + ' COMPLETE', dumps(stats, ensure_ascii=False), flush=True)
