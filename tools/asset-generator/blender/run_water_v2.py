import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['pump_m001', 'tank_m002', 'pipe_straight_m003', 'pipe_elbow_m003', 'pipe_tee_m003', 'valve_m004', 'cabinet_m005', 'gauge_m008', 'pressure_sensor_m006', 'level_sensor_m007']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/industrial/{slug}.glb'),asset_path(root, f'assets/source/industrial/{slug}.blend'),asset_path(root, f'assets/source/industrial/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_pump_v2.py' if slug=='pump_m001' else 'generate_water_v2.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
