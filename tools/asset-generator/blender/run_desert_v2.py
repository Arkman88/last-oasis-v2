import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['rock_small_d001', 'rock_flat_d002', 'rock_angular_d003', 'boulder_d004', 'sandstone_d005', 'rock_cluster_d006', 'gravel_d007', 'dry_bush_d008', 'dry_grass_d009', 'dead_tree_d010', 'dead_branch_d011', 'sand_drift_d012', 'rubble_d013', 'broken_slab_d014', 'concrete_chunks_d015', 'rock_arch_d016']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='512');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/desert/{slug}.glb'),asset_path(root, f'assets/source/desert/{slug}.blend'),asset_path(root, f'assets/source/desert/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_desert_v2.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
