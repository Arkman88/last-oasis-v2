import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['server_rack_dc001', 'empty_rack_dc002', 'server_module_dc003', 'network_switch_dc004', 'terminal_dc005', 'operator_desk_dc006', 'monitor_dc007', 'ups_dc008', 'cooling_cabinet_dc009', 'outdoor_cooling_dc010', 'raised_floor_dc011', 'damaged_rack_dc012', 'fire_door_dc013', 'access_panel_dc014', 'emergency_light_dc015']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/datacenter/{slug}.glb'),asset_path(root, f'assets/source/datacenter/{slug}.blend'),asset_path(root, f'assets/source/datacenter/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_datacenter_v1.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
