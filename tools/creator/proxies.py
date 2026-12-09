"""Stage 3b: pieces that fit any body (eyes, brows, lashes, clothes, hair) from MPFB's CC0 assets.
Each piece is fitted by MPFB onto the default human, re-rested into Aura's rig with the body (arms down), reduced to
a PS2-era triangle count, and written out with its UVs, its texture and the body vertices it hides. bind.py then
ties every vertex to the body so the piece follows any shape.
Run: blender -b --python proxies.py -- <items.json> <out dir>
items.json: [{"id": "tunic", "kind": "clothes", "asset": "male_casualsuit02", "tris": 1900}, ...] (kind: eyes,
eyebrows, eyelashes, hair, clothes)"""
import bpy, sys, os, json, re, math
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]; ITEMS = json.load(open(argv[0])); OUT = argv[1]; os.makedirs(OUT, exist_ok=True)
D = '/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/'
from bl_ext.user_default.mpfb.services.humanservice import HumanService
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
info = HumanService._create_default_human_info_dict()
for k in ('eyes', 'eyebrows', 'eyelashes', 'hair', 'teeth', 'tongue'): info[k] = ''
info['rig'] = 'default'; info['clothes'] = []; info['skin_material_type'] = 'MAKESKIN'; info['eyes_material_type'] = 'MAKESKIN'
for it in ITEMS:
    path = f"{it['asset']}/{it['asset']}.mhclo"
    if it['kind'] == 'clothes': info['clothes'].append(path)
    else: info[it['kind']] = path
ds = HumanService.get_default_deserialization_settings(); ds['subdiv_levels'] = 0; ds['load_clothes'] = True; ds['mask_helpers'] = True
HumanService.deserialize_from_dict(info, ds)
objs = [o for o in bpy.data.objects if o.type == 'MESH']
print('objects', [o.name for o in objs])
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/fit.blend')
EOF_MARK = True
