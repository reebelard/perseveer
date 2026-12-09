"""Stage 3a, step 2: one low-poly body for every look. The high-poly MakeHuman body is decimated once, keeping the
face densest and the hands next, then every low-poly vertex is tied to a point on the high-poly surface (a triangle and
barycentric weights), so any target or slider moves it exactly as it moves the high-poly body.
Run: blender -b --python lowpoly.py -- <ex dir> <tris>"""
import bpy, bmesh, sys, json, re
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
argv = sys.argv[sys.argv.index('--') + 1:]; EX = argv[0]; TRIS = int(argv[1]); PS = float(argv[2]) if len(argv) > 2 else 0.2
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
co = np.load(EX + '/co.npy'); F = json.load(open(EX + '/faces.json')); Wt = json.load(open(EX + '/weights.json'))
faces, fuv = F['faces'], F['uv']
used = sorted(set(v for f in faces for v in f)); remap = {v: i for i, v in enumerate(used)}
me = bpy.data.meshes.new('hp'); me.from_pydata([tuple(co[v]) for v in used], [], [[remap[v] for v in f] for f in faces])
uvl = me.uv_layers.new(name='UVMap')
li = 0
for p, uvs in zip(me.polygons, fuv):
    for k, l in enumerate(p.loop_indices): uvl.data[l].uv = uvs[k]
ob = bpy.data.objects.new('hp', me); bpy.context.scene.collection.objects.link(ob)
# protection: the face most, the hands next
pw = np.zeros(len(co))
FACE = re.compile(r'^(head|jaw|neck0\d|eye|ear|lip|levator|oris|orbicularis|oculi|risorius|special0|tongue|temporalis|masseter|nose|cheek|brow)')
HAND = re.compile(r'^(wrist|finger|metacarpal)')
for b, lst in Wt.items():
    k = 1.0 if FACE.match(b) else 0.45 if HAND.match(b) else 0.0
    if not k: continue
    for vi, w in lst: pw[vi] = max(pw[vi], min(1.0, w * 1.6) * k)
g = ob.vertex_groups.new(name='protect')
for v in used:
    if pw[v] > 0: g.add([remap[v]], float(pw[v]) * PS, 'REPLACE')
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
hp_tris = sum(len(p.vertices) - 2 for p in me.polygons)
# keep a high-poly copy for the surface lookup
hp = ob.copy(); hp.data = me.copy(); bpy.context.scene.collection.objects.link(hp)
m = ob.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = TRIS / hp_tris
m.use_symmetry = True; m.symmetry_axis = 'X'; m.vertex_group = 'protect'; m.vertex_group_factor = 1.0
m.invert_vertex_group = True
bpy.ops.object.modifier_apply(modifier='dec')
tm = ob.modifiers.new('tri', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tri')
lme = ob.data
L = len(lme.vertices); lv = np.array([tuple(v.co) for v in lme.vertices], np.float32)
tri = np.array([tuple(p.vertices) for p in lme.polygons], np.int32)
uvd = lme.uv_layers['UVMap'].data
tuv = np.array([[tuple(uvd[l].uv) for l in p.loop_indices] for p in lme.polygons], np.float32)
print('low poly tris', len(tri), 'verts', L)
# where each low-poly vertex sits on the high-poly surface
bm = bmesh.new(); bm.from_mesh(hp.data); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
bvh = BVHTree.FromBMesh(bm)
mt = np.zeros((L, 3), np.int32); mb = np.zeros((L, 3), np.float32); dist = np.zeros(L)
for i in range(L):
    p = Vector(lv[i]); loc, nrm, fi, d = bvh.find_nearest(p); dist[i] = d
    f = bm.faces[fi]; a, b, c = (v.co for v in f.verts)
    # barycentric of loc in (a, b, c)
    v0, v1, v2 = b - a, c - a, loc - a
    d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1)
    den = d00 * d11 - d01 * d01; y = (d11 * d20 - d01 * d21) / den; z = (d00 * d21 - d01 * d20) / den
    mt[i] = [used[v.index] for v in f.verts]; mb[i] = [1 - y - z, y, z]
print('surface distance mm: mean', round(dist.mean() * 1000, 2), 'max', round(dist.max() * 1000, 2))
# face density check
headish = np.array([pw[mt[i]].max() > 0.5 for i in range(L)])
zt = lv[:, 2].max(); cz = lv[tri].mean(1)[:, 2]
print('tris on the head', int((cz > zt - 0.25).sum()), 'hands', int((np.abs(lv[tri].mean(1)[:, 0]) > 0.3).sum()), 'total', len(tri))
np.savez(EX + '/lp.npz', tri=tri, tuv=tuv, mt=mt, mb=mb, lv=lv, pw=pw, used=np.array(used))
