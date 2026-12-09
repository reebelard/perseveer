"""Stage 3a, step 1: everything the creator needs from MPFB (MakeHuman, CC0), dumped to plain arrays.
- the raw base mesh (all vertices, helpers included, because the rig's joints are averages of helper vertices)
- the body's faces and UVs (helpers left out), the default rig's skin weights
- every macro target for a young adult (race, gender, muscle, weight, height, proportions) and every face and body
  modifier target, as sparse deltas
Run: blender -b --python extract.py -- <out dir>"""
import bpy, sys, os, glob, json
import numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
info = HumanService._create_default_human_info_dict()
for k in ('eyes', 'eyebrows', 'eyelashes', 'hair', 'teeth', 'tongue'): info[k] = ''
info['rig'] = 'default'; info['clothes'] = []
ds = HumanService.get_default_deserialization_settings(); ds['subdiv_levels'] = 0; ds['load_clothes'] = False; ds['mask_helpers'] = True
HumanService.deserialize_from_dict(info, ds)
body = next(o for o in bpy.data.objects if o.type == 'MESH')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
print('body', body.name, len(body.data.vertices), 'rig', rig.name, len(rig.data.bones))
W3 = np.array(body.matrix_world.to_3x3()); Wt = np.array(body.matrix_world.translation)
me = body.data
# raw base: the Basis shape key if there is one
sk = me.shape_keys
n = len(me.vertices); co = np.empty(n * 3, np.float32)
if sk: sk.key_blocks[0].data.foreach_get('co', co)
else: me.vertices.foreach_get('co', co)
co = co.reshape(n, 3) @ W3.T + Wt
np.save(OUT + '/co.npy', co)
# drop every shape key, so targets load against the raw base
if sk:
    bpy.context.view_layer.objects.active = body; body.shape_key_clear()
# vertex groups: joints (helper cubes), the body mask, skin weights per bone
groups = {g.index: g.name for g in body.vertex_groups}
bones = set(b.name for b in rig.data.bones)
vg = {}
for v in me.vertices:
    for e in v.groups:
        vg.setdefault(groups[e.group], []).append((v.index, e.weight))
json.dump({k: v for k, v in vg.items() if not k in bones}, open(OUT + '/groups.json', 'w'))
json.dump({k: v for k, v in vg.items() if k in bones}, open(OUT + '/weights.json', 'w'))
# faces of the body itself (helper geometry is in no 'body' group), with UVs
bodyset = set(i for i, w in vg.get('body', []) if w > 0.5)
uv = me.uv_layers.active.data
faces, fuv = [], []
for p in me.polygons:
    vs = list(p.vertices)
    if not all(v in bodyset for v in vs): continue
    faces.append(vs); fuv.append([tuple(uv[li].uv) for li in p.loop_indices])
json.dump({'faces': faces, 'uv': fuv}, open(OUT + '/faces.json', 'w'))
print('body faces', len(faces))
# the rig file MPFB built this rig from
import shutil
E = '/root/.config/blender/4.2/extensions/user_default/mpfb/data/'
shutil.copy(E + 'rigs/standard/rig.default.json', OUT + '/rig.default.json')
# targets
T = E + 'targets/'
names = []
for race in ('african', 'asian', 'caucasian'):
    for g in ('female', 'male'): names.append(f'macrodetails/{race}-{g}-young')
for g in ('female', 'male'):
    for m in ('minmuscle', 'averagemuscle', 'maxmuscle'):
        for w in ('minweight', 'averageweight', 'maxweight'):
            names.append(f'macrodetails/universal-{g}-young-{m}-{w}')
            for h in ('minheight', 'maxheight'): names.append(f'macrodetails/height/{g}-young-{m}-{w}-{h}')
            for p in ('uncommonproportions', 'idealproportions'): names.append(f'macrodetails/proportions/{g}-young-{m}-{w}-{p}')
for d in ('head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'cheek', 'chin', 'ears', 'neck', 'torso', 'hip', 'arms', 'legs', 'stomach', 'buttocks', 'pelvis', 'hands', 'feet'):
    for f in sorted(glob.glob(T + d + '/*.target.gz')): names.append(d + '/' + os.path.basename(f)[:-len('.target.gz')])
print('targets', len(names))
basis = np.empty(n * 3, np.float32)
idx_all, d_all, off = [], [], [0]
for i, nm in enumerate(names):
    path = T + nm + '.target.gz'
    if not os.path.exists(path): print('missing', nm); off.append(off[-1]); continue
    TargetService.load_target(body, path, weight=0.0, name='t')
    kb = me.shape_keys.key_blocks
    if i == 0: kb[0].data.foreach_get('co', basis)
    a = np.empty(n * 3, np.float32); kb['t'].data.foreach_get('co', a)
    d = (a - basis).reshape(n, 3) @ W3.T
    nz = np.nonzero(np.abs(d).max(1) > 1e-7)[0]
    idx_all.append(nz.astype(np.int32)); d_all.append(d[nz].astype(np.float32)); off.append(off[-1] + len(nz))
    body.shape_key_remove(kb['t'])
    if i % 50 == 0: print(i, nm, len(nz))
np.savez_compressed(OUT + '/targets.npz', idx=np.concatenate(idx_all), d=np.concatenate(d_all), off=np.array(off, np.int64), names=np.array(names))
print('done', OUT)
