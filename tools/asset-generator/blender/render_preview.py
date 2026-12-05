"""Render one isometric view from an existing GLB, without regenerating the asset."""
from argparse import ArgumentParser
from pathlib import Path
from sys import argv, path

path.insert(0, str(Path(__file__).resolve().parent))

from common.architecture_v2_preview import render_roundtrip
from common.asset_path import asset_path
from common.path_roots import DONOR_ROOT, RUNTIME_ROOT

parser = ArgumentParser(description=__doc__)
parser.add_argument('--input', type=Path, required=True)
parser.add_argument('--output-dir', type=Path)
parser.add_argument('--overwrite', action='store_true')
args = parser.parse_args(argv[argv.index('--') + 1:] if '--' in argv else [])
glb_path = args.input.expanduser().resolve()
preview_dir = args.output_dir.expanduser().resolve() if args.output_dir is not None else asset_path(RUNTIME_ROOT, f'assets/previews/{glb_path.parent.name}')
output = preview_dir / f'{glb_path.stem}_isometric.png'

if preview_dir == DONOR_ROOT or DONOR_ROOT in preview_dir.parents:
    raise ValueError('Preview output must not be inside the donor project.')
if output.exists() and args.overwrite is False:
    raise FileExistsError(f'{output}: use a different output directory or --overwrite deliberately.')
if glb_path.is_file():
    preview_dir.mkdir(parents=True, exist_ok=True)
    render_roundtrip(glb_path, preview_dir, {}, RUNTIME_ROOT, glb_path.stem, preview_view='isometric')
else:
    raise FileNotFoundError(glb_path)
