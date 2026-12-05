"""Validate the embedded GLB boundary and collect metadata without changing it."""
from math import isfinite

from GlbDocument import GlbDocument
from imageDimensions import imageDimensions


def inspectGlb(path):
    glb = GlbDocument(path)
    document = glb.document
    resolutions = []
    triangles = 0
    accessors = document.get('accessors', [])
    views = document.get('bufferViews', [])
    component_sizes = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    element_sizes = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
    references = []
    pending = [document]

    for view in views:
        references.append(('buffers', view.get('buffer', 0)))
    for accessor in accessors:
        if 'bufferView' in accessor:
            references.append(('bufferViews', accessor['bufferView']))
        if 'sparse' in accessor:
            references.extend(('bufferViews', accessor['sparse'][key]['bufferView']) for key in ('indices', 'values'))
    for mesh in document.get('meshes', []):
        for primitive in mesh['primitives']:
            references.extend(('accessors', index) for index in primitive['attributes'].values())
            for target in primitive.get('targets', []):
                references.extend(('accessors', index) for index in target.values())
            for key, collection in [('indices', 'accessors'), ('material', 'materials')]:
                if key in primitive:
                    references.append((collection, primitive[key]))
    for node in document.get('nodes', []):
        for key, collection in [('mesh', 'meshes'), ('skin', 'skins'), ('camera', 'cameras')]:
            if key in node:
                references.append((collection, node[key]))
        references.extend(('nodes', index) for index in node.get('children', []))
    for scene in document.get('scenes', []):
        references.extend(('nodes', index) for index in scene.get('nodes', []))
    if 'scene' in document:
        references.append(('scenes', document['scene']))
    for skin in document.get('skins', []):
        references.extend(('nodes', index) for index in skin['joints'])
        for key, collection in [('skeleton', 'nodes'), ('inverseBindMatrices', 'accessors')]:
            if key in skin:
                references.append((collection, skin[key]))
    for animation in document.get('animations', []):
        for sampler in animation['samplers']:
            references.extend(('accessors', sampler[key]) for key in ('input', 'output'))
        for channel in animation['channels']:
            sampler_index = channel['sampler']

            if type(sampler_index) is not int or sampler_index < 0 or sampler_index >= len(animation['samplers']):
                raise ValueError('Invalid animation sampler index')
            if 'node' in channel['target']:
                references.append(('nodes', channel['target']['node']))
    for image in document.get('images', []):
        references.append(('bufferViews', image['bufferView']))
    for texture in document.get('textures', []):
        if 'sampler' in texture:
            references.append(('samplers', texture['sampler']))
    while pending:
        item = pending.pop()

        if isinstance(item, dict):
            for key, value in item.items():
                if key.endswith('Texture') and isinstance(value, dict) and 'index' in value:
                    references.append(('textures', value['index']))
                pending.append(value)
        elif isinstance(item, list):
            pending.extend(item)
    for collection, index in references:
        if type(index) is int and 0 <= index < len(document.get(collection, [])):
            document[collection][index]
        else:
            raise ValueError(f'Invalid {collection} reference: {index}')

    if document.get('asset', {}).get('version') != '2.0':
        raise ValueError('Expected glTF asset.version 2.0')
    if document['buffers'][0].get('byteLength') not in range(max(0, len(glb.binary) - 3), len(glb.binary) + 1):
        raise ValueError('Invalid embedded buffer length')
    for index, view in enumerate(views):
        if view.get('byteOffset', 0) < 0 or view.get('byteLength', 0) <= 0:
            raise ValueError('Invalid bufferView range')
        glb.view_bytes(index)
    for accessor in accessors:
        count = accessor['count']
        component = component_sizes[accessor['componentType']]
        size = element_sizes[accessor['type']] * component
        offset = accessor.get('byteOffset', 0)

        if isinstance(count, int) and count > 0 and offset >= 0:
            if 'bufferView' in accessor:
                view = views[accessor['bufferView']]
                stride = view.get('byteStride', size)

                if stride < size or offset + (count - 1) * stride + size > view['byteLength']:
                    raise ValueError('Accessor exceeds its bufferView')
        else:
            raise ValueError('Invalid accessor count/offset')
        for key in ('min', 'max'):
            if key in accessor and all(isinstance(value, (int, float)) and isfinite(value) for value in accessor[key]) is False:
                raise ValueError('Non-finite accessor bounds')
    for mesh in document.get('meshes', []):
        for primitive in mesh['primitives']:
            attributes = primitive['attributes']
            mode = primitive.get('mode', 4)
            count = accessors[primitive.get('indices', attributes['POSITION'])]['count']

            for index in attributes.values():
                if isinstance(index, int) and 0 <= index < len(accessors):
                    accessors[index]
                else:
                    raise ValueError('Invalid attribute accessor')
            if 'material' in primitive:
                document['materials'][primitive['material']]
            if mode == 4:
                if count % 3 != 0:
                    raise ValueError('Triangle index count must be divisible by three')
                triangles += count // 3
            elif mode in (5, 6):
                triangles += max(0, count - 2)
            elif mode not in (0, 1, 2, 3):
                raise ValueError('Invalid primitive mode')
    for texture in document.get('textures', []):
        source = texture.get('extensions', {}).get('KHR_texture_basisu', {}).get('source', texture.get('source'))

        if isinstance(source, int) and 0 <= source < len(document.get('images', [])):
            document['images'][source]
        else:
            raise ValueError('Texture must reference an embedded image')
    for image in document.get('images', []):
        if 'uri' in image:
            raise ValueError('External images are unsupported; publish a self-contained GLB')
        payload = glb.view_bytes(image['bufferView'])

        width, height = imageDimensions(payload)
        if width > 0 and height > 0:
            resolutions.append([width, height])
        else:
            raise ValueError('Invalid image dimensions')
    return glb, {'triangles': triangles, 'textureCount': len(document.get('textures', [])), 'textureResolutions': resolutions}
