"""Dumps a re-rested MPFB human: each bone's rest frame and head (world, Blender axes), and the evaluated body."""
import bpy, sys, json, numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = next(o for o in bpy.data.objects if o.type == 'MESH')
M = rig.matrix_world
out = {}
for b in rig.data.bones:
    m = M @ b.matrix_local
    out[b.name] = {'R': [list(r) for r in m.to_3x3()], 'head': list(M @ b.head_local), 'tail': list(M @ b.tail_local), 'parent': b.parent.name if b.parent else None}
json.dump(out, open(OUT + '/rest.json', 'w'))
dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = ev.to_mesh()
co = np.array([tuple(body.matrix_world @ v.co) for v in me.vertices], np.float32); np.save(OUT + '/evaluated.npy', co)
print('dumped', len(out), co.shape, [(k.name, round(k.value, 3)) for k in (body.data.shape_keys.key_blocks if body.data.shape_keys else [])][:12])
