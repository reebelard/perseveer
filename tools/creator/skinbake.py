"""Stage 3b: bakes, on the default human in MakeHuman's own UV layout (the creator body's layout), the soft light and
occlusion painted into every skin base, and two masks: where a short scalp of hair shows, and where stubble grows.
Run: blender -b def/base_r.blend --python skinbake.py -- <out dir>"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name == 'Human')
for o in bpy.data.objects:
    if o.type == 'MESH' and o is not body: o.hide_render = True
me = body.data; W = body.matrix_world
def wt(v, g):
    for e in v.groups:
        if e.group == g: return e.weight
    return 0.0
# ---------------------------------------------------------------- masks (as in the look test): scalp hair, stubble
hg = body.vertex_groups['head'].index; jg = body.vertex_groups['jaw'].index
head = [W @ v.co for v in me.vertices if wt(v, hg) + wt(v, jg) > 0.5]
fwd = lambda p: -p.y
fmin, fmax = min(fwd(p) for p in head), max(fwd(p) for p in head)
zmin, zmax = min(p.z for p in head), max(p.z for p in head)
xc = sum(p.x for p in head) / len(head); half = max(abs(p.x - xc) for p in head)
ss = lambda a, b, x: 0.0 if x <= a else 1.0 if x >= b else ((x - a) / (b - a)) ** 2 * (3 - 2 * (x - a) / (b - a))
def lerp_table(t, pts):
    if t <= pts[0][0]: return pts[0][1]
    for (a, va), (b, vb) in zip(pts, pts[1:]):
        if t <= b: k = (t - a) / (b - a); return va + (vb - va) * (k * k * (3 - 2 * k))
    return pts[-1][1]
HAIRLINE = [(0.06, 0.24), (0.16, 0.30), (0.24, 0.52), (0.34, 0.60), (0.43, 0.46), (0.52, 0.48), (0.60, 0.57), (0.70, 0.70), (0.80, 0.745)]
BEARDTOP = [(0.28, 0.12), (0.40, 0.47), (0.55, 0.40), (0.72, 0.33), (0.86, 0.31)]
ng = [body.vertex_groups[n].index for n in ('neck01', 'neck02') if n in body.vertex_groups]
col = me.color_attributes.new('mask', 'FLOAT_COLOR', 'POINT')
def coords(p): return (fwd(p) - fmin) / (fmax - fmin), (p.z - zmin) / (zmax - zmin), abs(p.x - xc) / half
for v in me.vertices:
    p = W @ v.co; w = wt(v, hg) + wt(v, jg) + sum(wt(v, g) for g in ng)
    if w < 0.25: col.data[v.index].color = (0, 0, 0, 1); continue
    u, h, lat = coords(p)
    T = lerp_table(u, HAIRLINE)
    T = T + (0.22 - T) * (1 - ss(0.30, 0.36, u)) * (1 - ss(0.45, 0.75, lat))
    ear = ss(0.80, 0.86, lat) * ss(0.16, 0.22, u) * (1 - ss(0.40, 0.46, u)) * ss(0.32, 0.38, h) * (1 - ss(0.62, 0.67, h))
    hair = ss(T, T + 0.04, h) * (1 - ear)
    lip = (1 - ss(0.017, 0.027, abs(p.x - xc))) * (1 - ss(0.02, 0.04, abs(h - 0.20))) * ss(0.8, 0.92, u)
    bt = lerp_table(u, BEARDTOP); low = -0.10 + 0.12 * (1 - ss(0.45, 0.6, u))
    beard = ss(0.25, 0.31, u) * (1 - ear) * ss(low - 0.04, low, h) * (1 - ss(bt - 0.03, bt + 0.02, h)) * (1 - lip)
    col.data[v.index].color = (hair, beard * (1 - hair), 0, 1)
# ---------------------------------------------------------------- bakes
for m in list(body.modifiers):
    if m.type == 'MASK': m.show_render = True
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.device = 'CPU'
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.64, 0.72, 1); world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 2.2; sun.data.angle = math.radians(50)
D = Vector((0.2, -0.5, 1.0)).normalized(); sun.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler()
def mat(emit_attr=None):
    m = bpy.data.materials.new('b'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links
    n['Principled BSDF'].inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1); n['Principled BSDF'].inputs['Roughness'].default_value = 1
    if emit_attr:
        a = n.new('ShaderNodeAttribute'); a.attribute_name = emit_attr; e = n.new('ShaderNodeEmission')
        l.new(a.outputs['Color'], e.inputs['Color']); l.new(e.outputs['Emission'], n['Material Output'].inputs['Surface'])
    return m
def bake(kind, size, tag, m, pf=None):
    me.materials.clear(); me.materials.append(m)
    img = bpy.data.images.new(tag, size, size, float_buffer=True)
    t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img; m.node_tree.nodes.active = t
    for x in bpy.data.objects: x.select_set(False)
    body.select_set(True); bpy.context.view_layer.objects.active = body
    kw = {'type': kind, 'margin': 8, 'use_clear': True}
    if pf: kw['pass_filter'] = pf
    bpy.ops.object.bake(**kw)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); np.save(f'{OUT}/{tag}.npy', np.flipud(a.reshape(size, size, 4)))
    print('baked', tag)
bake('DIFFUSE', 1024, 'light', mat(), {'DIRECT', 'INDIRECT'})
bake('EMIT', 1024, 'mask', mat('mask'))
