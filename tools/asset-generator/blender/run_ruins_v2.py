import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['broken_wall_r001', 'collapsed_corner_r002', 'broken_column_r003', 'collapsed_roof_r004', 'bent_truss_r005', 'broken_pole_r006', 'ruptured_pipe_r007', 'damaged_tank_r008', 'abandoned_pump_r009', 'broken_cabinet_r010', 'rusty_vent_r011', 'damaged_container_r012', 'car_wreck_r013', 'truck_wreck_r014', 'broken_barrier_r015', 'broken_sign_r016', 'damaged_gate_r017', 'scrap_heap_r018', 'torn_cables_r019', 'satellite_dish_r020']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/ruins/{slug}.glb'),asset_path(root, f'assets/source/ruins/{slug}.blend'),asset_path(root, f'assets/source/ruins/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_ruins_v2.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
