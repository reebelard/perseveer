"""Gives an MPFB rig the same bone orientations (directions and rolls) as Aura's existing rig, so the app's
procedural posing, reactions and fists work unchanged. The body keeps its own joint positions.
Run: blender -b <id>/base.blend --python rerest.py -- <oldrig_<id>.json> <out.blend>"""
import bpy, sys
from mathutils import Matrix
argv = sys.argv[sys.argv.index('--') + 1:]; OLD, OUTF = argv
from bl_ext.user_default.mpfb.services.rigservice import RigService
new = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
import json
from mathutils import Matrix as M3
J = json.load(open(OLD)); J.pop('__heads', None)
oldrot = {k: M3(v) for k, v in J.items()}   # world rest orientation of each bone in the old rig (exported from its .blend)
bpy.context.view_layer.objects.active = new; bpy.ops.object.mode_set(mode='POSE')
inv = new.matrix_world.to_3x3().inverted()
import math, re
# 1) directions: only the arms are posed differently (MPFB rests in an A-pose, Aura's rig rests with the arms down).
#    Posing them down and applying that as the rest bends the mesh with them, as it should.
ARM = re.compile(r'^(upperarm0[12]|lowerarm0[12]|wrist)\.[LR]$')
def walk(b):
    pb = new.pose.bones[b.name]
    if ARM.match(b.name) and b.name in oldrot:
        cur = pb.matrix.to_3x3(); want = (inv @ oldrot[b.name]).col[1]
        q = cur.col[1].rotation_difference(want)
        if math.degrees(q.angle) > 1.0:
            head = pb.matrix.to_translation(); pb.matrix = Matrix.Translation(head) @ (q.to_matrix() @ cur).to_4x4(); bpy.context.view_layer.update()
    for c in b.children: walk(c)
for b in new.data.bones:
    if b.parent is None: walk(b)
bpy.ops.object.mode_set(mode='OBJECT')
RigService.apply_pose_as_rest_pose(new)
# 2) rolls: set in the rest pose, which moves no geometry, so each bone's local axes match the old rig's
bpy.context.view_layer.objects.active = new; bpy.ops.object.mode_set(mode='EDIT')
worst = 0
for eb in new.data.edit_bones:
    if eb.name in oldrot:
        o = inv @ oldrot[eb.name]
        worst = max(worst, math.degrees(eb.y_axis.angle(o.col[1])) if eb.name.startswith(('upperarm', 'lowerarm', 'wrist')) else 0)
        eb.align_roll(o.col[2])
bpy.ops.object.mode_set(mode='OBJECT')
print('arm direction mismatch after, deg', round(worst, 2))
bpy.ops.wm.save_as_mainfile(filepath=OUTF)
print('rerested', OUTF)
