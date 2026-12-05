import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import argparse, subprocess
p=argparse.ArgumentParser(); p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender'); p.add_argument('--texture-size',choices=['512','1024','2048'],default='1024'); p.add_argument('--overwrite',action='store_true'); p.add_argument('--no-previews',action='store_true'); a=p.parse_args(); cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_hammer_v3.py').resolve()),'--','--texture-size',a.texture_size]; cmd+=['--overwrite'] if a.overwrite else []; cmd+=['--no-previews'] if a.no_previews else []; subprocess.run(cmd,check=True)
