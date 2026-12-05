"""Run with Blender --background --python importPolyhaven.py -- <source library>.

EXR numeric channels are read as Non-Color. PNG encoding has no transfer curve,
profile, resizing or green-channel inversion. Originals are never written.
"""
import hashlib
import json
from pathlib import Path
import shutil
import struct
import sys
import zlib

import bpy
import numpy as np

SOURCE = Path(sys.argv[sys.argv.index('--') + 1]).expanduser().resolve()
OUTPUT = Path(__file__).resolve().parents[2] / 'apps/client/public/assets/surfaces/polyhaven'
MATERIALS = {
    'MAT-WALL-001': 'brushed_concrete_04',
    'MAT-FLOOR-001': 'gravel_embedded_concrete_02',
}


def write_png(path, pixels):
    height, width, channels = pixels.shape
    raw = b''.join(b'\0' + row.tobytes() for row in pixels)

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))

    path.write_bytes(
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>2I5B', width, height, 8, 2 if channels == 3 else 0, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    )


OUTPUT.mkdir(parents=True, exist_ok=True)
report = {'tileMeters': 2, 'heightUsage': 'Archived only; no bump or displacement', 'materials': {}}
for material_id, prefix in MATERIALS.items():
    source_dir = SOURCE / 'textures' / material_id
    records = []

    for suffix in ('diff_1k.jpg', 'nor_gl_1k.exr', 'rough_1k.exr', 'disp_1k.png'):
        source = source_dir / f'{prefix}_{suffix}'
        destination = OUTPUT / source.name
        record = {'source': source.name, 'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest()}

        if source.suffix == '.exr':
            image = bpy.data.images.load(str(source), check_existing=False)
            image.colorspace_settings.name = 'Non-Color'
            width, height = image.size
            pixels = np.empty(width * height * 4, dtype=np.float32)
            channels = 3 if 'nor_gl' in suffix else 1

            image.pixels.foreach_get(pixels)
            # Blender's pixel buffer is bottom-up; PNG/TextureLoader use top-down images.
            pixels = pixels.reshape(height, width, 4)[::-1, :, :channels]
            quantized = np.rint(np.clip(pixels, 0, 1) * 255).astype(np.uint8)
            error = np.abs(pixels - quantized.astype(np.float32) / 255)
            destination = destination.with_suffix('.png')
            clipped = np.clip(pixels, 0, 1)
            angular_error = 0.0
            if channels == 3:
                original_vectors = pixels * 2 - 1
                converted_vectors = quantized.astype(np.float32) / 255 * 2 - 1
                original_vectors /= np.maximum(np.linalg.norm(original_vectors, axis=2, keepdims=True), 1e-8)
                converted_vectors /= np.maximum(np.linalg.norm(converted_vectors, axis=2, keepdims=True), 1e-8)
                angular_error = float(np.degrees(np.arccos(np.clip(np.sum(original_vectors * converted_vectors, axis=2), -1, 1))).max())
            if np.isfinite(pixels).all() and angular_error <= 3 and (channels == 3 or float(error.max()) <= 0.005):
                write_png(destination, quantized)
            else:
                raise ValueError(f'Unsupported values / excessive quantization error: {source}: {error.max()}')
            record.update(width=width, height=height, sourceColorSpace='Non-Color',
                          minimum=float(pixels.min()), maximum=float(pixels.max()),
                          maxAbsoluteError=float(error.max()), meanAbsoluteError=float(error.mean()),
                          clippedChannelFraction=float(np.mean(pixels != clipped)), maxNormalAngleErrorDegrees=angular_error,
                          encoding='8-bit linear PNG, no color profile or gamma transform')
            bpy.data.images.remove(image)
        else:
            shutil.copyfile(source, destination)
            record['encoding'] = 'Unmodified source copy'
        record.update(output=destination.name, outputSha256=hashlib.sha256(destination.read_bytes()).hexdigest())
        records.append(record)
    report['materials'][material_id] = records
report['sources'] = ['https://polyhaven.com/a/brushed_concrete_04', 'https://polyhaven.com/a/gravel_embedded_concrete_02']
(OUTPUT / 'provenance.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report, indent=2))
