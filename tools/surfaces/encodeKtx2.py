"""Offline surface encoding with the project's KTX Software pipeline presets.

Run after generate.py; uses existing tools, never runs during scene loading.
"""
import json
import sys
from pathlib import Path
from shutil import which

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'assets'))

from runAssetCommand import runAssetCommand

ROOT = Path(__file__).resolve().parents[2]
REGISTRY = ROOT / 'apps/client/src/features/surfaces/surfaceMaterials.json'
PUBLIC = ROOT / 'apps/client/public'
KTX = which('ktx')

if KTX is not None:
    version = runAssetCommand([KTX, '--version'], 30, capture=True)

    if '4.4.2' in version:
        for definition in json.loads(REGISTRY.read_text()).values():
            for slot in ['baseColor', 'normalMap', 'ormTexture']:
                path = definition.get(slot)

                if path is not None:
                    target = PUBLIC / path
                    source = target.with_suffix('.png')
                    color = slot == 'baseColor'
                    codec = ['--encode', 'basis-lz', '--qlevel', '255'] if color else ['--encode', 'uastc', '--uastc-quality', '4', '--zstd', '18']
                    temporary = target.with_suffix('.tmp.ktx2')

                    try:
                        runAssetCommand([
                            KTX, 'create', '--format', 'R8G8B8A8_SRGB' if color else 'R8G8B8A8_UNORM',
                            '--assign-tf', 'srgb' if color else 'linear', '--generate-mipmap',
                            '--threads', '2', *codec, str(source), str(temporary),
                        ], 600)
                        temporary.replace(target)
                    finally:
                        temporary.unlink(missing_ok=True)
    else:
        raise RuntimeError(f'Expected KTX Software 4.4.2, got {version}')
else:
    raise RuntimeError('KTX Software 4.4.2 must be installed (existing asset pipeline).')
