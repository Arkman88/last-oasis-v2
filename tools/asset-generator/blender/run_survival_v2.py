import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from common.path_roots import RUNTIME_ROOT
from common.asset_path import asset_path
import argparse,subprocess
SLUGS=['steel_plate_s050', 'copper_ingot_s051', 'aluminum_ingot_s052', 'scrap_metal_s053', 'wire_bundle_s054', 'plastic_sheet_s055', 'rubber_sheet_s056', 'glass_shard_s057', 'wood_plank_s058', 'cloth_roll_s059', 'insulation_roll_s060', 'ceramic_block_s061', 'canteen_s062', 'water_bottle_s063', 'food_can_s064', 'ration_pack_s065', 'medkit_s066', 'bandage_s067', 'medicine_bottle_s068', 'backpack_s069', 'sleeping_roll_s070', 'compass_s071', 'binoculars_s072', 'radio_s073', 'respirator_s074', 'goggles_s075', 'gloves_s076', 'helmet_s077', 'rope_coil_s078', 'fuel_can_s079', 'repair_kit_s080', 'notebook_s081']
p=argparse.ArgumentParser();p.add_argument('--asset',action='append',choices=SLUGS);p.add_argument('--blender',default='/Applications/Blender.app/Contents/MacOS/Blender');p.add_argument('--texture-size',choices=['512','1024','2048'],default='512');p.add_argument('--no-previews',action='store_true');p.add_argument('--all-previews',action='store_true');p.add_argument('--overwrite',action='store_true');a=p.parse_args();root=RUNTIME_ROOT
for slug in a.asset or SLUGS:
 files=[asset_path(root, f'assets/models/survival/{slug}.glb'),asset_path(root, f'assets/source/survival/{slug}.blend'),asset_path(root, f'assets/source/survival/{slug}.asset.json')]
 if not a.overwrite:
  if all(f.exists() for f in files):print('[SKIP]',slug,flush=True);continue
  if any(f.exists() for f in files):raise SystemExit(f'Incomplete {slug}; use --overwrite --asset {slug}')
 cmd=[a.blender,'--background','--python-exit-code','1','--python',str(Path(__file__).with_name('generate_survival_v2.py').resolve()),'--','--asset',slug,'--texture-size',a.texture_size]
 if a.all_previews:cmd.append('--all-previews')
 if a.no_previews:cmd.append('--no-previews')
 if a.overwrite:cmd.append('--overwrite')
 subprocess.run(cmd,check=True)
