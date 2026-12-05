"""Deterministic procedural source shaders and portable baked PBR material."""
from bpy import data


def source_material(name, color, metallic, roughness, weathered=True, seed_value=0):
    material = data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get('Principled BSDF')
    noise = nodes.new('ShaderNodeTexNoise')
    chips = nodes.new('ShaderNodeValToRGB')
    mix = nodes.new('ShaderNodeMixRGB')
    dust = nodes.new('ShaderNodeMixRGB')
    geometry = nodes.new('ShaderNodeNewGeometry')
    separate = nodes.new('ShaderNodeSeparateXYZ')
    upward = nodes.new('ShaderNodeMath')
    dust_strength = nodes.new('ShaderNodeMath')
    bump_noise = nodes.new('ShaderNodeTexNoise')
    bump = nodes.new('ShaderNodeBump')
    rough = nodes.new('ShaderNodeMapRange')
    edge_range = nodes.new('ShaderNodeMapRange')
    edge_noise = nodes.new('ShaderNodeMath')
    edge_mix = nodes.new('ShaderNodeMixRGB')
    edge_strength = nodes.new('ShaderNodeMath')
    metallic_range = nodes.new('ShaderNodeMapRange')
    coordinates = nodes.new('ShaderNodeTexCoord')
    scratch_scale = nodes.new('ShaderNodeVectorMath')
    scratches = nodes.new('ShaderNodeTexNoise')
    scratch_mix = nodes.new('ShaderNodeMixRGB')
    variation = nodes.new('ShaderNodeMapRange')
    paint_variation = nodes.new('ShaderNodeMixRGB')
    rust_roughness = nodes.new('ShaderNodeMath')
    roughest = nodes.new('ShaderNodeMath')
    noise.noise_dimensions = '4D'
    noise.inputs['W'].default_value = seed_value / 1000
    noise.inputs['Scale'].default_value = 13.0
    noise.inputs['Detail'].default_value = 3.0
    noise.inputs['Roughness'].default_value = 0.7
    chips.color_ramp.elements[0].position = 0.15
    chips.color_ramp.elements[1].position = 0.70
    mix.blend_type = 'MIX'
    mix.inputs[1].default_value = (*color, 1)
    mix.inputs[2].default_value = (0.13, 0.065, 0.025, 1) if weathered or metallic > .5 else (*color, 1)
    # A bolt-distance field is connected later. No random rust across broad panels.
    chips.inputs['Fac'].default_value = 0
    variation.inputs['To Min'].default_value = .86
    variation.inputs['To Max'].default_value = 1.10
    links.new(noise.outputs['Fac'], variation.inputs['Value'])
    paint_variation.blend_type = 'MULTIPLY'
    paint_variation.inputs[0].default_value = 1
    paint_variation.inputs[1].default_value = (*color,1)
    links.new(variation.outputs[0], paint_variation.inputs[2])
    links.new(paint_variation.outputs[0], mix.inputs[1])
    links.new(chips.outputs['Color'], mix.inputs[0])
    links.new(geometry.outputs['Normal'], separate.inputs[0])
    upward.operation = 'MAXIMUM'
    upward.inputs[1].default_value = 0
    links.new(separate.outputs['Z'], upward.inputs[0])
    dust_strength.operation = 'MULTIPLY'
    dust_strength.inputs[1].default_value = 0.28 if weathered else 0.09
    links.new(upward.outputs[0], dust_strength.inputs[0])
    links.new(dust_strength.outputs[0], dust.inputs[0])
    edge_range.inputs['From Min'].default_value = .50
    edge_range.inputs['From Max'].default_value = .57
    edge_range.clamp = True
    links.new(geometry.outputs['Pointiness'], edge_range.inputs['Value'])
    edge_noise.operation = 'MULTIPLY'
    links.new(edge_range.outputs[0], edge_noise.inputs[0])
    links.new(noise.outputs['Fac'], edge_noise.inputs[1])
    edge_mix.inputs[2].default_value = (.22,.21,.18,1) if weathered else (*color,1)
    edge_strength.operation = 'MULTIPLY'
    edge_strength.inputs[1].default_value = .15
    links.new(edge_noise.outputs[0], edge_strength.inputs[0])
    links.new(edge_strength.outputs[0], edge_mix.inputs[0])
    links.new(mix.outputs[0], edge_mix.inputs[1])
    links.new(edge_mix.outputs[0], dust.inputs[1])
    dust.inputs[2].default_value = (0.32, 0.25, 0.15, 1)
    links.new(dust.outputs[0], shader.inputs['Base Color'])
    shader.inputs['Metallic'].default_value = metallic
    metallic_range.inputs['To Min'].default_value = .10 if 'paint' in name or 'enamel' in name else metallic
    metallic_range.inputs['To Max'].default_value = .10 if weathered or metallic > .5 else metallic
    links.new(chips.outputs['Color'], metallic_range.inputs['Value'])
    links.new(metallic_range.outputs[0], shader.inputs['Metallic'])
    rough.inputs['From Min'].default_value = 0
    rough.inputs['From Max'].default_value = 1
    rough.inputs['To Min'].default_value = max(0, roughness - 0.12)
    rough.inputs['To Max'].default_value = min(1, roughness + 0.18)
    links.new(noise.outputs['Fac'], rough.inputs['Value'])
    rust_roughness.operation = 'MULTIPLY'
    rust_roughness.inputs[1].default_value = .93
    links.new(chips.outputs['Color'], rust_roughness.inputs[0])
    roughest.operation = 'MAXIMUM'
    links.new(rough.outputs[0], roughest.inputs[0])
    links.new(rust_roughness.outputs[0], roughest.inputs[1])
    links.new(roughest.outputs[0], shader.inputs['Roughness'])
    bump_noise.noise_dimensions = '4D'
    bump_noise.inputs['W'].default_value = seed_value / 1000 + 17.26
    bump_noise.inputs['Scale'].default_value = 170
    bump_noise.inputs['Detail'].default_value = 2
    bump.inputs['Strength'].default_value = 0.15 if weathered else 0.05
    bump.inputs['Distance'].default_value = 0.002
    scratch_scale.operation = 'MULTIPLY'
    scratch_scale.inputs[1].default_value = (8,300,300)
    scratches.inputs['Scale'].default_value = 1
    scratches.inputs['Detail'].default_value = 1
    links.new(coordinates.outputs['Generated'], scratch_scale.inputs[0])
    links.new(scratch_scale.outputs[0], scratches.inputs['Vector'])
    scratch_mix.inputs[0].default_value = .20
    links.new(bump_noise.outputs['Fac'], scratch_mix.inputs[1])
    links.new(scratches.outputs['Fac'], scratch_mix.inputs[2])
    links.new(scratch_mix.outputs[0], bump.inputs['Height'])
    links.new(bump.outputs[0], shader.inputs['Normal'])
    material['source_roughness_node'] = roughest.name
    material['rust_mask_node'] = chips.name
    material['source_metallic_node'] = metallic_range.name
    return material


def baked_material(name, base, orm, normal):
    material = data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get('Principled BSDF')
    base_node = nodes.new('ShaderNodeTexImage')
    orm_node = nodes.new('ShaderNodeTexImage')
    normal_node = nodes.new('ShaderNodeTexImage')
    channels = nodes.new('ShaderNodeSeparateColor')
    normal_map = nodes.new('ShaderNodeNormalMap')
    base_node.image = base
    orm_node.image = orm
    normal_node.image = normal
    links.new(base_node.outputs['Color'], shader.inputs['Base Color'])
    links.new(orm_node.outputs['Color'], channels.inputs['Color'])
    links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    links.new(channels.outputs['Blue'], shader.inputs['Metallic'])
    links.new(normal_node.outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], shader.inputs['Normal'])
    return material


def configure_wear_anchors(materials, anchors):
    group = data.node_groups.new('M001_fastener_corrosion_field', 'ShaderNodeTree')
    nodes = group.nodes
    links = group.links
    position = nodes.new('ShaderNodeNewGeometry')
    output = nodes.new('NodeGroupOutput')
    last = None
    group.interface.new_socket(name='Mask', in_out='OUTPUT', socket_type='NodeSocketFloat')
    for anchor in anchors:
        distance = nodes.new('ShaderNodeVectorMath')
        fade = nodes.new('ShaderNodeMapRange')
        distance.operation = 'DISTANCE'
        distance.inputs[1].default_value = anchor
        links.new(position.outputs['Position'],distance.inputs[0])
        fade.inputs['From Min'].default_value = .012
        fade.inputs['From Max'].default_value = .085
        fade.inputs['To Min'].default_value = 1
        fade.inputs['To Max'].default_value = 0
        fade.clamp = True
        links.new(distance.outputs['Value'],fade.inputs['Value'])
        if last is not None:
            maximum = nodes.new('ShaderNodeMath')
            maximum.operation = 'MAXIMUM'
            links.new(last,maximum.inputs[0])
            links.new(fade.outputs[0],maximum.inputs[1])
            last = maximum.outputs[0]
        else:
            last = fade.outputs[0]
    if last is not None:
        links.new(last,output.inputs['Mask'])
    for material in materials:
        if material.name.startswith('05_Aged_rubber') is False:
            material_nodes = material.node_tree.nodes
            material_links = material.node_tree.links
            field = material_nodes.new('ShaderNodeGroup')
            modulation = material_nodes.new('ShaderNodeMath')
            noise = material_nodes.get('Noise Texture')
            field.node_tree = group
            modulation.operation = 'MULTIPLY'
            material_links.new(field.outputs['Mask'],modulation.inputs[0])
            material_links.new(noise.outputs['Fac'],modulation.inputs[1])
            material_links.new(modulation.outputs[0],material_nodes.get(material['rust_mask_node']).inputs['Fac'])
