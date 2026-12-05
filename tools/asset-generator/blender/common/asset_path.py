"""Resolve an old assets-relative destination into the runtime/art split."""
from pathlib import Path

from common.path_roots import ART_ROOT


def asset_path(root, relative):
    parts = Path(relative).parts

    if len(parts) >= 3 and parts[0] == 'assets':
        if parts[1] == 'source':
            category = 'metadata' if parts[-1].endswith('.asset.json') else 'source'

            return ART_ROOT.joinpath(category, *parts[2:])
        if parts[1] == 'previews':
            return ART_ROOT.joinpath('previews', *parts[2:])
        if parts[1] == 'models':
            return root.joinpath(*parts)
    raise ValueError(f'Unsupported asset output path: {relative}')
