import copy
import json
import math
import struct
from imageDimensions import imageDimensions
from pathlib import Path


class GlbDocument:
    """Preserves original JSON and binary views; replaces only embedded images."""

    def __init__(self, path):
        self.bytes = Path(path).read_bytes()
        magic, version, length = struct.unpack_from('<III', self.bytes)
        if (magic, version, length) != (0x46546C67, 2, len(self.bytes)):
            raise ValueError(f'{path}: expected GLB v2')
        json_length, json_type = struct.unpack_from('<II', self.bytes, 12)
        if json_type != 0x4E4F534A:
            raise ValueError('Missing JSON chunk')
        binary_offset = 20 + json_length
        binary_length, binary_type = struct.unpack_from('<II', self.bytes, binary_offset)
        if binary_type != 0x004E4942 or binary_offset + 8 + binary_length != length:
            raise ValueError('Expected one embedded BIN chunk, no extra chunks')
        self.document = json.loads(self.bytes[20:binary_offset])
        self.binary = self.bytes[binary_offset + 8:]
        if len(self.document.get('buffers', [])) != 1 or 'uri' in self.document['buffers'][0]:
            raise ValueError('Only a single embedded buffer is supported')

    def view_bytes(self, index):
        view = self.document['bufferViews'][index]
        start = view.get('byteOffset', 0)
        if view.get('buffer', 0) != 0 or start + view['byteLength'] > len(self.binary):
            raise ValueError('Invalid bufferView')
        return self.binary[start:start + view['byteLength']]

    def transplant_images(self, encoded):
        output = copy.deepcopy(self.document)
        encoded_images = {}
        replacements = {}
        image_views = set()
        roles = {}
        original_names = [image.get('name') for image in output['images']]
        new_binary = bytearray()

        if None in original_names or len(set(original_names)) != len(original_names):
            raise ValueError('Input images must have unique names')
        for material in output.get('materials', []):
            pbr = material.get('pbrMetallicRoughness', {})
            for role, reference in [('srgb', pbr.get('baseColorTexture')), ('linear', material.get('normalTexture')), ('linear', material.get('occlusionTexture')), ('linear', pbr.get('metallicRoughnessTexture'))]:
                if reference is not None:
                    texture = output['textures'][reference['index']]
                    source = texture['source']
                    roles.setdefault(source, set()).add(role)
        for image in encoded.document['images']:
            name = image.get('name')
            if name is None or name in encoded_images:
                raise ValueError('Encoded image names must be present and unique')
            encoded_images[name] = image
        for index, image in enumerate(output['images']):
            converted = encoded_images.get(image.get('name'))
            view = image.get('bufferView')
            if converted is None or converted.get('mimeType') != 'image/ktx2' or view is None or view in image_views:
                raise ValueError('Every input image must have a unique embedded view and matching KTX2 image name')
            original_bytes = self.view_bytes(view)
            payload = encoded.view_bytes(converted['bufferView'])
            if payload[:12] != b'\xabKTX 20\xbb\r\n\x1a\n':
                raise ValueError('This pipeline requires KTX2 outputs')
            width, height = imageDimensions(original_bytes)
            new_width, new_height = struct.unpack_from('<II', payload, 20)
            levels = struct.unpack_from('<I', payload, 40)[0]
            dfd_offset = struct.unpack_from('<I', payload, 48)[0]
            transfer = payload[dfd_offset + 14]
            color_model = payload[dfd_offset + 12]
            expected_roles = roles.get(index)
            if expected_roles not in ({'srgb'}, {'linear'}):
                raise ValueError('Unsupported/unreferenced image or shared color/data image')
            expected_transfer = 2 if expected_roles == {'srgb'} else 1
            expected_model = 163 if expected_roles == {'srgb'} else 166
            if (width, height) != (new_width, new_height) or levels != math.floor(math.log2(max(width, height))) + 1:
                raise ValueError('Encoder changed resolution or omitted mipmaps')
            if transfer != expected_transfer or color_model != expected_model:
                raise ValueError('Unexpected color space or Basis mode (expected ETC1S color / UASTC data)')
            image_views.add(view)
            replacements[view] = payload
            image['mimeType'] = 'image/ktx2'
        for index, view in enumerate(output['bufferViews']):
            payload = replacements[index] if index in replacements else self.view_bytes(index)
            padding = (-len(new_binary)) % 4
            new_binary.extend(bytes(padding))
            view['byteOffset'] = len(new_binary)
            view['byteLength'] = len(payload)
            new_binary.extend(payload)
        for texture in output['textures']:
            source = texture.pop('source')
            texture.setdefault('extensions', {})['KHR_texture_basisu'] = {'source': source}
        for key in ['extensionsUsed', 'extensionsRequired']:
            extensions = output.setdefault(key, [])
            if 'KHR_texture_basisu' not in extensions:
                extensions.append('KHR_texture_basisu')
        output['buffers'][0]['byteLength'] = len(new_binary)
        json_bytes = json.dumps(output, ensure_ascii=False, separators=(',', ':')).encode()
        json_bytes += b' ' * ((-len(json_bytes)) % 4)
        new_binary.extend(bytes((-len(new_binary)) % 4))
        return struct.pack('<III', 0x46546C67, 2, 28 + len(json_bytes) + len(new_binary)) + struct.pack('<II', len(json_bytes), 0x4E4F534A) + json_bytes + struct.pack('<II', len(new_binary), 0x004E4942) + new_binary
