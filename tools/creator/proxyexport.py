"""Writes each fitted, re-rested piece in fit_r.blend as <out>/<id>.npz: positions (app axes), UVs, triangles, its
diffuse texture path and the base-mesh vertices it hides (its .mhclo delete_verts).
Run: blender -b px/fit_r.blend --python proxyexport.py -- <items.json> <out dir>"""
import bpy, bmesh, sys, os, json, re
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]; ITEMS = json.load(open(argv[0])); OUT = argv[1]
D = '/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/'
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], np.float64)
KD = {'eyes': 'eyes', 'eyebrows': 'eyebrows', 'eyelashes': 'eyelashes', 'hair': 'hair', 'clothes': 'clothes'}
def mhclo_deletes(path):
    out, on = [], False
    for line in open(path):
        s = line.strip()
        if s.startswith('delete_verts'): on = True; continue
        if on:
            if not s or not re.match(r'^[\d\s\-]+$', s): break
            toks = s.split(); i = 0
            while i < len(toks):
                if i + 2 < len(toks) and toks[i + 1] == '-': out += list(range(int(toks[i]), int(toks[i + 2]) + 1)); i += 3
                else: out.append(int(toks[i])); i += 1
    return out
for it in ITEMS:
    ob = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.endswith(it['asset']))
    for m in list(ob.modifiers):
        if m.type in ('MASK', 'SUBSURF'): ob.modifiers.remove(m)
    bpy.context.view_layer.objects.active = ob
    for x in bpy.data.objects: x.select_set(x is ob)
    tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if it.get('tris') and tris0 > it['tris']:
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = it['tris'] / tris0; m.use_symmetry = True; m.symmetry_axis = 'X'
        while ob.modifiers[0] != m: bpy.ops.object.modifier_move_up(modifier='dec')
        bpy.ops.object.modifier_apply(modifier='dec')
    # read the mesh with everything but the armature applied, triangulated
    arm = [m for m in ob.modifiers if m.type == 'ARMATURE']
    for m in arm: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); me = ob.evaluated_get(dg).to_mesh()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.ensure_lookup_table()
    uvl = bm.loops.layers.uv.active
    W = np.array(ob.matrix_world)
    P = np.array([tuple(v.co) for v in bm.verts]); P = (P @ W[:3, :3].T + W[:3, 3]) @ C.T
    tri = np.array([[v.index for v in f.verts] for f in bm.faces], np.int32)
    uv = np.array([[tuple(l[uvl].uv) for l in f.loops] for f in bm.faces], np.float32)
    tex = ''
    for s in ob.material_slots:
        if s.material and s.material.use_nodes:
            for nd in s.material.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image and not re.search(r'normal|bump|spec|rough|ao', nd.image.name, re.I): tex = bpy.path.abspath(nd.image.filepath); break
    clo = f"{D}{KD[it['kind']]}/{it['asset']}/{it['asset']}.mhclo"
    dele = mhclo_deletes(clo) if os.path.exists(clo) else []
    np.savez(f"{OUT}/{it['id']}.npz", P=P.astype(np.float32), tri=tri, uv=uv, tex=np.array(tex), dele=np.array(dele, np.int32))
    print('piece', it['id'], 'tris', tris0, '->', len(tri), 'tex', os.path.basename(tex), 'hides', len(dele))
