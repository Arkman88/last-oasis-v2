"""Offline, deterministic seamless blockout PBR assets; standard library only."""
import math
import struct
import zlib
from pathlib import Path

SIZE = 512
ROOT = Path(__file__).resolve().parents[2] / 'apps/client/public/assets/surfaces'

def png(path, pixels):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    raw = b''.join(b'\0' + bytes(pixels[y * SIZE * 3:(y + 1) * SIZE * 3]) for y in range(SIZE))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>2I5B', SIZE, SIZE, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

for index, (name, color) in enumerate([
    ('concrete_wall_aged', (154, 151, 139)),
    ('concrete_floor_worn', (124, 127, 121)),
    ('concrete_ceiling_aged', (91, 96, 94)),
]):
    heights = []
    for y in range(SIZE):
        for x in range(SIZE):
            u, v = x / SIZE * math.tau, y / SIZE * math.tau
            grain = math.sin(37 * u + 19 * v + index) * math.sin(23 * v - 13 * u)
            wear = math.sin(7 * u + 3 * v) * math.sin(5 * v - 2 * u)
            pores = max(0, math.sin(61 * u + 41 * v) * math.sin(47 * v - 29 * u) - .82)
            heights.append(wear * .45 + grain * .2 - pores * 3)
    base, normal, orm = [], [], []
    for y in range(SIZE):
        for x in range(SIZE):
            h = heights[y * SIZE + x]
            dx = heights[y * SIZE + (x + 1) % SIZE] - heights[y * SIZE + (x - 1) % SIZE]
            dy = heights[((y + 1) % SIZE) * SIZE + x] - heights[((y - 1) % SIZE) * SIZE + x]
            base.extend(max(0, min(255, round(c + h * 13))) for c in color)
            normal.extend((round(128 - dx * 12), round(128 + dy * 12), 254))
            orm.extend((round(249 + min(0, h) * 8), round(224 + h * 12), 0))
    for suffix, pixels in [('base', base), ('normal', normal), ('orm', orm)]:
        png(ROOT / f'{name}_{suffix}.png', pixels)
