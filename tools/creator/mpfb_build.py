"""Builds a character from the MPFB2 (MakeHuman, CC0) base in Blender: body, skin, eyes, brows, lashes, hair,
clothes from the CC0 asset packs, retextured with ambientCG (CC0) fabrics. Saves <out>/base.blend.
Run: blender -b --python mpfb_build.py -- <recipe.json> <out-dir>"""
import bpy, sys, json, os
argv = sys.argv[sys.argv.index('--') + 1:]
R = json.load(open(argv[0])); OUT = argv[1]; os.makedirs(OUT, exist_ok=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.objectservice import ObjectService
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
info = HumanService._create_default_human_info_dict()
info['phenotype'].update(R['phenotype'])
for k in ('rig', 'eyes', 'eyebrows', 'eyelashes', 'hair', 'teeth', 'tongue', 'skin_mhmat'): info[k] = R.get(k, '')
info['clothes'] = R.get('clothes', []); info['skin_material_type'] = 'MAKESKIN'; info['eyes_material_type'] = 'MAKESKIN'
info['alternative_materials'] = R.get('alternative_materials', {})
ds = HumanService.get_default_deserialization_settings(); ds['subdiv_levels'] = 0; ds['load_clothes'] = True; ds['mask_helpers'] = True
base = HumanService.deserialize_from_dict(info, ds)
for o in bpy.data.objects: print('OBJ', o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else '', [m.name for m in o.material_slots] if o.type == 'MESH' else '')
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/base.blend')
print('saved', OUT)
