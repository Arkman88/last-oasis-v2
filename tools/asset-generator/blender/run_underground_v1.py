import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['floor_u001', 'wall_u002', 'column_u003', 'beam_u004', 'ceiling_u005', 'portal_u006', 'bulkhead_frame_u007', 'bulkhead_leaf_u008', 'light_u009', 'corridor_wall_u010', 'platform_u011', 'ramp_u012']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/underground/{slug}.glb'),asset_path(root, f'assets/source/underground/{slug}.blend'),asset_path(root, f'assets/source/underground/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_underground_v1.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
