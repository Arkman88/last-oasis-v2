"""Production PNGs live in art; game GLBs keep their embedded PBR images."""
from common.path_roots import ART_ROOT


def texture_directory(source_path):
    return ART_ROOT / 'textures' / source_path.parent.name / source_path.stem
