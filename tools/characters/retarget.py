"""Retargets a Mixamo clip (FBX, no skin) onto Aura's rig: for each mapped bone, the clip's world rotation is carried
over through a per-bone correction measured in a shared T-pose, then written as a local rotation relative to Aura's
rest pose (what the app multiplies onto each bone). Hips move as a root offset. Output: compact JSON.
Run: blender -b --python retarget.py -- <clip.fbx> <aura rig .blend> <out.json> [fps]"""
import bpy, sys, json, math
from mathutils import Quaternion, Matrix, Vector
argv = sys.argv[sys.argv.index('--') + 1:]; FBX, RIG, OUT = argv[:3]; FPS = int(argv[3]) if len(argv) > 3 else 30
MAP = {'Hips': 'root', 'Spine': 'spine04', 'Spine1': 'spine02', 'Spine2': 'spine01', 'Neck': 'neck01', 'Head': 'head'}
for s, S in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'{S}Shoulder': f'clavicle.{s}', f'{S}Arm': f'upperarm01.{s}', f'{S}ForeArm': f'lowerarm01.{s}', f'{S}Hand': f'wrist.{s}',
                f'{S}UpLeg': f'upperleg01.{s}', f'{S}Leg': f'lowerleg01.{s}', f'{S}Foot': f'foot.{s}', f'{S}ToeBase': f'toe1-1.{s}'})
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(RIG) as (src, dst): dst.objects = [n for n in src.objects]
ours = next(o for o in dst.objects if o and o.type == 'ARMATURE'); bpy.context.scene.collection.objects.link(ours)
bpy.ops.import_scene.fbx(filepath=FBX)
mx = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE' and o is not ours)
act = mx.animation_data.action; f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
P = lambda n: 'mixamorig:' + n
rot = lambda m: m.to_3x3().normalized().to_quaternion()
# rest (bind) orientations and directions, world space
def rest_q(arm, b): return rot(arm.matrix_world @ arm.data.bones[b].matrix_local)
def rest_dir(arm, b): bb = arm.data.bones[b]; return (arm.matrix_world.to_3x3() @ (bb.tail_local - bb.head_local)).normalized()
C = {}
for m, o in MAP.items():
    if P(m) not in mx.data.bones or o not in ours.data.bones: continue
    # our bone swung to point where the clip's bone points in its T-pose: the shared reference pose
    sw = rest_dir(ours, o).rotation_difference(rest_dir(mx, P(m))) if m != 'Hips' else Quaternion()
    WoT = sw @ rest_q(ours, o)
    C[o] = (rest_q(mx, P(m)).inverted() @ WoT, m)
# hips height ratio for the root offset
hm = (mx.matrix_world @ mx.data.bones[P('Hips')].head_local); ho = (ours.matrix_world @ ours.data.bones['root'].head_local)
k = ho.z / max(1e-6, hm.z)
order = []; 
def walk(b): order.append(b); [walk(c) for c in b.children]
for b in ours.data.bones:
    if b.parent is None: walk(b)
restW = {b.name: rest_q(ours, b.name) for b in ours.data.bones}
restL = {b.name: (restW[b.parent.name].inverted() @ restW[b.name]) if b.parent else restW[b.name] for b in ours.data.bones}
frames = {o: [] for o in C}; rootp = []
step = max(1, round(30 / FPS))
for f in range(f0, f1 + 1, step):
    bpy.context.scene.frame_set(f); W = {}
    for b in order:
        if b.name in C:
            pb = mx.pose.bones[P(C[b.name][1])]; W[b.name] = rot(mx.matrix_world @ pb.matrix) @ C[b.name][0]
        else:
            W[b.name] = (W[b.parent.name] @ restL[b.name]) if b.parent else restW[b.name]
    for o in C:
        b = ours.data.bones[o]; L = (W[b.parent.name].inverted() @ W[o]) if b.parent else W[o]
        q = restL[o].inverted() @ L; q.normalize()
        frames[o].extend(round(v, 4) for v in (q.x, q.y, q.z, q.w))
    hp = mx.matrix_world @ mx.pose.bones[P('Hips')].head
    d = (hp - hm) * k; rootp.extend(round(v, 4) for v in (d.x, d.z, -d.y))   # Blender Z-up to the app's Y-up
n = len(rootp) // 3
json.dump({'fps': 30 // step, 'frames': n, 'bones': {o.replace('.', ''): v for o, v in frames.items()}, 'root': rootp}, open(OUT, 'w'), separators=(',', ':'))
print('retargeted', FBX, n, 'frames', len(frames), 'bones')
