"""Check every artifact before baking; replacing output requires an explicit flag."""
from pathlib import Path
from sys import argv

from common.asset_path import asset_path


def ensure_asset_output(root, source_path, glb_path, texture_dir, preview_dir, slug):
    script_names = {Path(argument).name for argument in argv}
    superseded = {'hammer_s003', 'pliers_s004', 'adjustable_wrench_s005', 'caliper_s011', 'drill_s015'}
    metadata = asset_path(root, f'assets/source/{source_path.parent.name}/{slug}.asset.json')
    existing = [path for path in (source_path, glb_path, metadata) if path.exists()]
    texture_files = list(texture_dir.iterdir()) if texture_dir.is_dir() else []
    preview_files = list(preview_dir.glob(f'{slug}_*.png'))
    generator_args = argv[argv.index('--') + 1:] if '--' in argv else []

    existing.extend(texture_files)
    existing.extend(preview_files)
    if 'generate_tools_v2.py' in script_names and slug in superseded:
        raise FileExistsError(f'{slug}: use tools_v21 or hammer_v3; tools_v2 cannot replace the current revision.')
    if existing and '--overwrite' not in generator_args:
        raise FileExistsError(f'Existing asset output: {existing[0]}. Use a new slug, or --overwrite deliberately.')
