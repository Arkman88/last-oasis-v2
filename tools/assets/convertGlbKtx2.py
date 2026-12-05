#!/usr/bin/env python3
"""Texture-only GLB pipeline: glTF Transform 4.2.1 + KTX Software 4.4.2.

Examples:
  python3 tools/assets/convertGlbKtx2.py --pilot
  python3 tools/assets/convertGlbKtx2.py --input assets/models/architecture/floor_a001.glb
  python3 tools/assets/convertGlbKtx2.py --input-dir assets/models/architecture

No geometry transforms. Only encoded images are transplanted, so glTF Transform
cannot rewrite the source scene/material/animation JSON or vertex data.
"""
import argparse
import hashlib
import json
import platform
import shutil
import sys
import tempfile
from pathlib import Path
from os import environ
from math import isfinite
from signal import SIGTERM, signal

sys.dont_write_bytecode = True

from GlbDocument import GlbDocument
from assetStage import assetStage
from runAssetCommand import runAssetCommand


def interrupt_conversion(signum, frame):
    raise KeyboardInterrupt


signal(SIGTERM, interrupt_conversion)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
ROOT = Path(environ.get('LAST_OASIS_ROOT', PROJECT_ROOT)).expanduser().resolve()
if ROOT != PROJECT_ROOT:
    raise ValueError('LAST_OASIS_ROOT must point to this last-oasis-v2 checkout.')
MODELS = ROOT / 'assets/models'
PILOT = ['architecture/floor_a001.glb', 'architecture/wall_a002.glb', 'architecture/column_a005.glb', 'datacenter/server_rack_dc001.glb', 'props/metal_crate_p004.glb']
CODECS = [
    ['uastc', '--slots', '{normalTexture,occlusionTexture,metallicRoughnessTexture}', '--level', '4', '--zstd', '18', '--jobs', '2'],
    ['etc1s', '--slots', 'baseColorTexture', '--quality', '255', '--jobs', '2'],
]
parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
group = parser.add_mutually_exclusive_group(required=True)
group.add_argument('--pilot', action='store_true')
group.add_argument('--input', type=Path)
group.add_argument('--input-dir', type=Path)
parser.add_argument('--timeout', type=float, default=600, help='Timeout in seconds per codec (default: 600).')
parser.add_argument('--input-root', type=Path, default=MODELS, help='Root for staged inputs; output preserves paths relative to it.')
parser.add_argument('--overwrite', action='store_true', help='Explicitly replace an existing converted GLB when its cache is stale.')
parser.add_argument('--output-dir', type=Path, default=ROOT / 'assets/models-ktx2')
args = parser.parse_args()
if isfinite(args.timeout) is False or args.timeout <= 0:
    parser.exit(1, '--timeout must be finite and positive.\n')
output_dir = args.output_dir.resolve()
input_root = args.input_root.resolve()
executable = shutil.which('gltf-transform')
ktx = shutil.which('ktx')
architecture = 'arm64' if platform.machine() == 'arm64' else 'x86_64'
package_url = f'https://github.com/KhronosGroup/KTX-Software/releases/download/v4.4.2/KTX-Software-4.4.2-Darwin-{architecture}.pkg'

if executable is None or ktx is None:
    parser.exit(1, 'Required tools missing from PATH. Install:\n'
                'npm install --global @gltf-transform/cli@4.2.1\n'
                f'curl -fL {package_url} -o /tmp/last-oasis-ktx.pkg\n'
                'sudo installer -pkg /tmp/last-oasis-ktx.pkg -target /\n'
                'export PATH="/usr/local/bin:$PATH"\n')
with assetStage('Подготовка текстур: проверка инструментов'):
    versions = [runAssetCommand([tool, '--version'], min(args.timeout, 30), capture=True).strip() for tool in [executable, ktx]]
if '4.2.1' not in versions[0] or '4.4.2' not in versions[1]:
    parser.exit(1, f'Expected glTF Transform 4.2.1 and ktx 4.4.2, got {versions}\n')
if output_dir == MODELS.resolve() or MODELS.resolve() in output_dir.parents or output_dir == input_root or input_root in output_dir.parents:
    parser.exit(1, 'Output must be outside assets/models; original GLB files must not be overwritten.\n')
donor_root = (PROJECT_ROOT.parent / 'last-oasis').resolve()
if output_dir == donor_root or donor_root in output_dir.parents:
    parser.exit(1, 'Output must not be inside the donor project.\n')
inputs = [MODELS / relative for relative in PILOT] if args.pilot else [args.input.resolve()] if args.input is not None else sorted(args.input_dir.resolve().rglob('*.glb'))
manifest_path = output_dir / '.ktx2-cache.json'
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
script_hash = hashlib.sha256(Path(__file__).read_bytes() + (Path(__file__).parent / 'GlbDocument.py').read_bytes() + (Path(__file__).parent / 'imageDimensions.py').read_bytes()).hexdigest()

for source_path in inputs:
    source_path = source_path.resolve()
    relative = source_path.relative_to(input_root)
    output_path = output_dir / relative
    source_bytes = source_path.read_bytes()
    fingerprint = hashlib.sha256(source_bytes + json.dumps([CODECS, versions, script_hash]).encode()).hexdigest()
    previous = manifest.get(relative.as_posix(), {})
    unchanged = previous.get('fingerprint') == fingerprint and output_path.is_file() and previous.get('outputSha256') == hashlib.sha256(output_path.read_bytes()).hexdigest()

    if unchanged:
        print(f'SKIP {relative} ({len(source_bytes)} -> {output_path.stat().st_size} bytes)')
    else:
        if output_path.exists() and args.overwrite is False:
            parser.exit(1, f'{output_path}: existing output has a stale or missing cache; use --overwrite deliberately.\n')
        with assetStage('Подготовка текстур: чтение GLB'):
            original = GlbDocument(source_path)
        with tempfile.TemporaryDirectory(prefix='last-oasis-ktx2-') as temporary:
            input_path = source_path
            for index, codec in enumerate(CODECS):
                result_path = Path(temporary) / f'encoded-{index}.glb'
                with assetStage(codec[0].upper()):
                    runAssetCommand([executable, codec[0], str(input_path), str(result_path), *codec[1:], '--verbose'], args.timeout)
                input_path = result_path
            with assetStage('Сборка GLB: замена только изображений'):
                result = original.transplant_images(GlbDocument(input_path))
        output_path.parent.mkdir(parents=True, exist_ok=True)
        temporary_output = output_path.with_suffix('.glb.tmp')
        temporary_output.write_bytes(result)
        temporary_output.replace(output_path)
        manifest[relative.as_posix()] = {'fingerprint': fingerprint, 'outputSha256': hashlib.sha256(result).hexdigest(), 'originalBytes': len(source_bytes), 'ktx2Bytes': len(result), 'tools': versions}
        print(f'CONVERT {relative}: {len(source_bytes)} -> {len(result)} bytes')
output_dir.mkdir(parents=True, exist_ok=True)
temporary_manifest = manifest_path.with_suffix('.tmp')
temporary_manifest.write_text(json.dumps(manifest, indent=2) + '\n')
temporary_manifest.replace(manifest_path)
