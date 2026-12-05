import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse, subprocess
SLUGS='wrench_s001 screwdriver_s002 socket_s006 ratchet_s007 hex_key_s008 hacksaw_s009 file_s010 multimeter_s012 flashlight_s013 soldering_iron_s014 grease_gun_s016'.split()
p=argparse.ArgumentParser(); p.add_argument('--asset',choices=SLUGS,action='append'); p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender'); p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024'); p.add_argument('--overwrite',action='store_true'); p.add_argument('--no-previews',action='store_true'); a=p.parse_args()
root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/{folder}/survival/{slug}{ext}') for folder,ext in [('models','.glb'),('source','.blend'),('source','.asset.json')]]
 if not a.overwrite and all(f.exists() for f in files): print('SKIP',slug); continue
 if not a.overwrite and any(f.exists() for f in files): raise SystemExit(f'Incomplete {slug}; rerun --asset {slug} --overwrite')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_tools_v2.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.overwrite: cmd.append('--overwrite')
 if a.no_previews: cmd.append('--no-previews')
 subprocess.run(cmd,check=True)
