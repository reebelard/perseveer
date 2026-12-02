"""Finishes an MPFB character for Aura: names materials the way the app expects, puts the CC0 fabric textures on,
builds the extra garments (hood, hand wraps) from the body itself so they move with it, and exports glTF.
Run: blender -b underdog/base.blend --python finish.py -- <id> <out-dir> [preview]"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; ID, OUT = argv[0], argv[1]; PREVIEW = 'preview' in argv
TEX = f'/home/claude/chars2/{ID}/tex/'
obs = {o.name: o for o in bpy.data.objects}
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = obs['Human']

def img(path, nonColor=False):
    im = bpy.data.images.load(path, check_existing=True)
    if nonColor: im.colorspace_settings.name = 'Non-Color'
    return im

def fabric(name, key, scale, rough=0.85, normal=0.8):
    """A PBR fabric: tiled colour, normal and roughness (exported as glTF with a texture transform)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links
    bsdf = n['Principled BSDF']; bsdf.inputs['Roughness'].default_value = rough
    uv = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale, scale, 1)
    l.new(uv.outputs['UV'], mp.inputs['Vector'])
    c = n.new('ShaderNodeTexImage'); c.image = img(TEX + f'{key}_col.jpg'); l.new(mp.outputs['Vector'], c.inputs['Vector']); l.new(c.outputs['Color'], bsdf.inputs['Base Color'])
    r = n.new('ShaderNodeTexImage'); r.image = img(TEX + f'{key}_rough.jpg', True); l.new(mp.outputs['Vector'], r.inputs['Vector']); l.new(r.outputs['Color'], bsdf.inputs['Roughness'])
    nm = n.new('ShaderNodeTexImage'); nm.image = img(TEX + f'{key}_nrm.jpg', True); l.new(mp.outputs['Vector'], nm.inputs['Vector'])
    nn = n.new('ShaderNodeNormalMap'); nn.inputs['Strength'].default_value = normal; l.new(nm.outputs['Color'], nn.inputs['Color']); l.new(nn.outputs['Normal'], bsdf.inputs['Normal'])
    return m

def plain(name, path=None, rough=0.6, color=None, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; bsdf = n['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    if path:
        t = n.new('ShaderNodeTexImage'); t.image = img(path); l.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        if alpha: l.new(t.outputs['Alpha'], bsdf.inputs['Alpha']); m.blend_method = 'HASHED'
    if color: bsdf.inputs['Base Color'].default_value = (*color, 1)
    return m

def first_image(o):
    for s in o.material_slots:
        if s.material and s.material.use_nodes:
            for nd in s.material.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image and 'normal' not in nd.image.name.lower() and 'nm' not in nd.image.name.lower(): return bpy.path.abspath(nd.image.filepath)

def dark_hair(path): return TEX + 'hair_col.png'  # made beforehand (Blender's Python has no PIL)

def setmat(o, m):
    o.data.materials.clear(); o.data.materials.append(m)

# --- the body and its parts: names the app looks for (Skin, Iris, Hair...)
skin_img = TEX + 'skin_col.png' if os.path.exists(TEX + 'skin_col.png') else first_image(body); setmat(body, plain('Skin', skin_img, rough=0.62))
for name, o in obs.items():
    if o.type != 'MESH' or o is body: continue
    if 'high-poly' in name: setmat(o, plain('Iris', first_image(o), rough=0.15))
    elif 'eyebrow' in name: setmat(o, plain('Brows', first_image(o), rough=0.8, alpha=True))
    elif 'eyelash' in name: setmat(o, plain('Lashes', first_image(o), rough=0.8, alpha=True))
    elif 'teeth' in name: setmat(o, plain('Teeth', first_image(o), rough=0.4))
    elif 'short' in name or 'hair' in name.lower(): setmat(o, plain('Hair', dark_hair(first_image(o)), rough=0.55, alpha=True))
    elif 'sweater' in name: setmat(o, fabric('Hoodie', 'hoodie', 6, 0.9, 1.0))
    elif 'pants' in name: setmat(o, fabric('Pants', 'joggers', 7, 0.9, 0.9))
    elif 'shoes' in name: setmat(o, plain('Sneaker', TEX + 'sneaker_col.jpg', rough=0.55))
    elif 'shorts' in name: setmat(o, fabric('Shorts', 'shorts', 6, 0.8, 0.7))

# --- garments grown from the body (so they share its skin weights and move with every pose)
dg = bpy.context.evaluated_depsgraph_get()
def body_faces(keep, push, name, mat, smooth=0, solid=0.004, push_fn=None):
    """Copy the body faces where keep(face) is true, push them out along the normals, smooth, thicken."""
    be = body.evaluated_get(dg); me = bpy.data.meshes.new_from_object(be, preserve_all_data_layers=True, depsgraph=dg)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    dl = bm.verts.layers.deform.active; gidx = {g.name: g.index for g in body.vertex_groups}
    def w(v, names): return sum(v[dl].get(gidx[n], 0) for n in names if n in gidx)
    kill = [f for f in bm.faces if not keep(f, w, dl)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.normal_update()
    for v in bm.verts: v.co += v.normal * (push_fn(v) if push_fn else push)
    for _ in range(smooth): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.parent = rig
    for g in body.vertex_groups: o.vertex_groups.new(name=g.name)  # weights came with the copied deform layer
    me.materials.clear(); me.materials.append(mat)
    # drop shape keys and the helper modifiers: it's a plain skinned mesh now
    if solid: s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = solid; s.offset = 1
    a = o.modifiers.new('rig', 'ARMATURE'); a.object = rig
    return o

from mathutils.bvhtree import BVHTree
def bone_head(n): return rig.matrix_world @ rig.data.bones[n].head_local
def bone_tail(n): return rig.matrix_world @ rig.data.bones[n].tail_local
be = body.evaluated_get(dg); bvh = BVHTree.FromObject(be, dg)

def hood(mat):
    """A hood, up: a shell around the skull with an oval opening for the face, falling onto the neck and upper back."""
    hc = (bone_head('head') + bone_tail('head')) * 0.5
    c = Vector((0, hc.y + 0.012, hc.z + 0.004))
    sw = next(o for o in bpy.data.objects if 'sweater' in o.name); swv = [sw.matrix_world @ v.co for v in sw.evaluated_get(dg).data.vertices]
    collar = max(p.z for p in swv if abs(p.x) < 0.06 and p.y > 0) - 0.012   # the back of the neckline
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0, calc_uvs=True)
    kill = []
    for v in bm.verts:
        n = v.co.copy()
        opening = n.y < -0.02 and (n.x / 0.6) ** 2 + ((n.z + 0.08) / 0.9) ** 2 < 1   # frames the face, open down to the throat
        if opening or n.z < -0.93: kill.append(v)
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    import random; random.seed(7)
    for v in bm.verts:
        n = v.co.copy(); low = max(0.0, -n.z); back = max(0.0, n.y)
        x, y, z = n.x * 0.104, n.y * 0.118 + 0.004 * back, n.z * 0.118
        z -= (c.z - 0.118 - collar) * low ** 1.4   # the lower edge falls to the collar
        r = math.hypot(x, y); want = 0.085 + 0.02 * back
        if low > 0.3 and r < want: k = (want / max(r, 1e-4) - 1) * min(1, (low - 0.3) / 0.5); x *= 1 + k; y *= 1 + k   # rests on the shoulders
        # soft fabric: a few broad folds, no two the same
        f = 0.004 * math.sin(n.x * 9 + n.z * 4) + 0.003 * math.sin(n.y * 11 - n.z * 7 + 1.3) + 0.002 * math.sin(n.x * 23 + n.y * 5)
        v.co = c + Vector((x, y, z)) + n * f
    # never inside the head: anything closer than 1.4 cm to the skin is pushed out along it
    for v in bm.verts:
        hit = bvh.find_nearest(v.co)
        if hit[0] is None: continue
        p, nrm, _, d = hit
        if (v.co - p).dot(nrm) < 0.011: v.co = p + nrm * 0.011
    for _ in range(3): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    me = bpy.data.meshes.new('Hood'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('Hood', me); bpy.context.collection.objects.link(o); o.parent = rig
    me.materials.append(mat)
    for poly in me.polygons: poly.use_smooth = True
    gh, g2, g1 = o.vertex_groups.new(name='head'), o.vertex_groups.new(name='neck02'), o.vertex_groups.new(name='spine01')
    nz = bone_head('neck01').z
    for v in me.vertices:
        t = max(0.0, min(1.0, (v.co.z - (nz + 0.02)) / 0.1))
        gh.add([v.index], t, 'REPLACE'); g2.add([v.index], (1 - t) * 0.7, 'REPLACE'); g1.add([v.index], (1 - t) * 0.3, 'REPLACE')
    s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = 0.007; s.offset = 1; s.use_rim = True
    sd = o.modifiers.new('sub', 'SUBSURF'); sd.levels = 1; sd.render_levels = 1
    a = o.modifiers.new('rig', 'ARMATURE'); a.object = rig
    return o

def hood_down(up):
    """The same hood, pulled back: rotated off the head about the nape and lying on the upper back.
    The app swaps it in at the beat of the selfie celebration, under the arms that pull it back."""
    me = up.data.copy(); o = bpy.data.objects.new('HoodDown', me); bpy.context.collection.objects.link(o); o.parent = rig
    nape = Vector((0, bone_head('neck01').y + 0.06, bone_head('neck01').z - 0.02))
    from mathutils import Matrix
    R = Matrix.Rotation(math.radians(-140), 3, 'X')
    for v in me.vertices:
        p = R @ (v.co - nape); p.z *= 0.6; p.y *= 0.55; p.x *= 1.05; v.co = nape + p
    for v in me.vertices:   # lie on the back, never inside it
        hit = bvh.find_nearest(v.co)
        if hit[0] is None: continue
        d = (v.co - hit[0]).dot(hit[1])
        if d < 0.012 or d > 0.05: v.co = hit[0] + hit[1] * min(max(d, 0.012), 0.05)   # bunched, but on the back
    for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    g1, g2 = o.vertex_groups.new(name='spine01'), o.vertex_groups.new(name='neck01')
    idx = [v.index for v in me.vertices]; g1.add(idx, 0.7, 'REPLACE'); g2.add(idx, 0.3, 'REPLACE')
    for m in up.modifiers:
        if m.type == 'SOLIDIFY': s = o.modifiers.new('solid', 'SOLIDIFY'); s.thickness = m.thickness; s.offset = 1; s.use_rim = True
    sd = o.modifiers.new('sub', 'SUBSURF'); sd.levels = 1
    a = o.modifiers.new('rig', 'ARMATURE'); a.object = rig
    return o

if ID == 'underdog':
    hood_down(hood(bpy.data.materials['Hoodie']))
    WR = ('wrist.L', 'wrist.R', 'metacarpal1.L', 'metacarpal2.L', 'metacarpal3.L', 'metacarpal4.L', 'metacarpal1.R', 'metacarpal2.R', 'metacarpal3.R', 'metacarpal4.R', 'lowerarm02.L', 'lowerarm02.R')
    def wrap_keep(f, w, dl): return min(w(v, WR) for v in f.verts) > 0.55
    body_faces(wrap_keep, 0.003, 'Wraps', fabric('Wraps', 'wraps', 9, 0.85, 0.8), smooth=2, solid=0.002)
    # the sweatshirt hangs over the waistband: trim the trousers that sit under it, so they can't show through
    sw = next(o for o in bpy.data.objects if 'sweater' in o.name); pa = next(o for o in bpy.data.objects if 'pants' in o.name)
    sev = sw.evaluated_get(dg); hem = min((sw.matrix_world @ v.co).z for v in sev.data.vertices if abs((sw.matrix_world @ v.co).x) < 0.12)
    bm = bmesh.new(); bm.from_mesh(pa.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (pa.matrix_world @ v.co).z > hem - 0.004], context='VERTS'); bm.to_mesh(pa.data); bm.free()
    print('hem', round(hem, 3))

def hide_under(keep):
    """Removes the skin a fitted garment covers completely, so it can never poke through when a joint bends."""
    bm = bmesh.new(); bm.from_mesh(body.data); dl = bm.verts.layers.deform.active; gidx = {g.name: g.index for g in body.vertex_groups}
    def w(v, names): return sum(v[dl].get(gidx[n], 0) for n in names if n in gidx)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if keep(f, w, dl)], context='FACES'); bm.to_mesh(body.data); bm.free()

S = ('L', 'R')
HAND = tuple(f'{b}.{s}' for s in S for b in ('wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4', 'finger1-1', 'finger1-2', 'finger1-3', 'finger2-1', 'finger2-2', 'finger2-3', 'finger3-1', 'finger3-2', 'finger3-3', 'finger4-1', 'finger4-2', 'finger4-3', 'finger5-1', 'finger5-2', 'finger5-3'))
def subtree(n): b = rig.data.bones[n]; return (n,) + tuple(c.name for c in b.children_recursive)
HEAD = subtree('neck02')   # the head and every face bone (lips, lids, cheeks) under it
LEGS = tuple(f'{b}.{s}' for s in S for b in ('upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'pelvis'))
FEET = tuple(f'{b}.{s}' for s in S for b in ('foot', 'toe1-1', 'toe1-2', 'toe2-1', 'toe3-1', 'toe4-1', 'toe5-1'))

if ID == 'underdog':
    # the skin under the sweatshirt (well inside its cuffs, collar and hem) goes, so a raised arm can't poke through it
    hide_under(lambda f, w, dl: all(w(v, HAND) < 0.01 and w(v, HEAD) < 0.02 and w(v, ('neck01',)) < 0.3 and w(v, LEGS) < 0.25 and w(v, FEET) < 0.01 and w(v, tuple(f'lowerarm02.{s}' for s in S)) < 0.35 for v in f.verts))

if ID == 'firstlight':
    # a fitted long-sleeve top: everything from the waist up but the head, the upper neck and the hands
    def top_keep(f, w, dl): return all(w(v, HAND) < 0.25 and w(v, HEAD) < 0.35 and w(v, LEGS) < 0.8 and w(v, FEET) < 0.1 for v in f.verts)
    # tights: the legs down to just above the shoes
    def tights_keep(f, w, dl): return all(w(v, LEGS + ('root',)) > 0.45 and w(v, FEET) < 0.2 for v in f.verts)
    body_faces(top_keep, 0.0035, 'Top', fabric('Top', 'top', 7, 0.8, 0.8), smooth=2, solid=0.002)
    body_faces(tights_keep, 0.0025, 'Tights', fabric('Tights', 'tights', 8, 0.55, 0.6), smooth=1, solid=0.0015)
    # a plain sports watch on the left wrist: a band where forearm meets hand
    def watch_keep(f, w, dl): return all(0.3 < w(v, ('wrist.L',)) < 0.65 for v in f.verts)
    body_faces(watch_keep, 0.006, 'Watch', plain('Watch', rough=0.45, color=(0.025, 0.025, 0.028)), smooth=2, solid=0.006)
    hide_under(lambda f, w, dl: top_keep(f, w, dl) or tights_keep(f, w, dl))
    # loose running shorts over the tights and the hem of the top: hips to mid-thigh, cut a little looser
    UPPER = ('root', 'spine05') + tuple(f'{b}.{s}' for s in S for b in ('pelvis', 'upperleg01'))
    def shorts_keep(f, w, dl): return all(w(v, UPPER + tuple(f'upperleg02.{s}' for s in S)) > 0.3 and w(v, ('spine03', 'spine02')) < 0.2 and w(v, tuple(f'{b}.{s}' for s in S for b in ('lowerleg01', 'lowerleg02'))) < 0.05 and w(v, tuple(f'upperleg02.{s}' for s in S)) < 0.55 for v in f.verts)
    body_faces(shorts_keep, 0.0, 'Shorts', fabric('Shorts', 'shorts', 6, 0.8, 0.7), smooth=3, solid=0.003,
               push_fn=lambda v: 0.012 + 0.01 * max(0.0, min(1.0, (bone_head('root').z - v.co.z) / 0.25)))
    # over-ear headphones resting around the neck: a band behind the neck, the cups low on the collarbones
    nk = bone_head('neck01'); nt = bone_tail('neck01'); cz = nk.z + 0.005
    bm = bmesh.new()
    for sg in (1, -1):
        m = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.036, radius2=0.034, depth=0.026)
        from mathutils import Matrix
        T = Matrix.Translation((sg * 0.08, nk.y - 0.02, cz - 0.01)) @ Matrix.Rotation(math.radians(sg * 70), 4, 'Z') @ Matrix.Rotation(math.radians(80), 4, 'Y') @ Matrix.Rotation(math.radians(-20), 4, 'X')
        bmesh.ops.transform(bm, matrix=T, verts=m['verts'])
    pts = [Vector((0.085 * math.cos(a), nk.y + 0.02 + 0.07 * math.sin(a), cz + 0.03 * math.sin(a))) for a in [math.radians(x) for x in range(0, 181, 12)]]
    prev = None
    for i, p in enumerate(pts):
        ring = bmesh.ops.create_circle(bm, cap_ends=False, segments=8, radius=0.008)['verts']
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        bmesh.ops.transform(bm, matrix=Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), verts=ring)
        if prev: bmesh.ops.bridge_loops(bm, edges=[e for e in bm.edges if e.verts[0] in ring + prev and e.verts[1] in ring + prev and (e.verts[0] in ring) == (e.verts[1] in ring)])
        prev = ring
    for v in bm.verts:   # sit on the top, never inside the body
        hit = bvh.find_nearest(v.co)
        if hit[0] is not None and (v.co - hit[0]).dot(hit[1]) < 0.012: v.co = hit[0] + hit[1] * 0.012
    me = bpy.data.meshes.new('Phones'); bm.to_mesh(me); bm.free(); ph = bpy.data.objects.new('Phones', me); bpy.context.collection.objects.link(ph); ph.parent = rig
    me.materials.append(plain('Phones', rough=0.5, color=(0.03, 0.03, 0.034)))
    for poly in me.polygons: poly.use_smooth = True
    ga, gb = ph.vertex_groups.new(name='neck01'), ph.vertex_groups.new(name='spine01'); idx = [v.index for v in me.vertices]; ga.add(idx, 0.4, 'REPLACE'); gb.add(idx, 0.6, 'REPLACE')
    a = ph.modifiers.new('rig', 'ARMATURE'); a.object = rig

bpy.ops.wm.save_as_mainfile(filepath=OUT + '/full.blend')

if PREVIEW:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 640, 900; sc.render.film_transparent = False
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.02, 0.022, 0.03)
    sc.view_settings.view_transform = 'AgX'
    def light(kind, loc, energy, col=(1, 1, 1), size=1.0):
        d = bpy.data.lights.new(kind, kind); d.energy = energy; d.color = col
        if kind == 'AREA': d.size = size
        o = bpy.data.objects.new(kind, d); o.location = loc; sc.collection.objects.link(o)
        o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
    light('AREA', (-1.8, -2.2, 2.4), 260, (1, 0.95, 0.9), 1.2); light('AREA', (2.0, -1.5, 1.4), 60, (0.7, 0.8, 1.0), 2); light('AREA', (0.8, 2.2, 2.4), 220, (0.4, 0.95, 0.9), 0.8)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
    for tag, az, zc, dist, lens in (('full', -25, 0.88, 3.8, 50), ('face', -20, 1.5, 1.0, 60)):
        a = math.radians(az); cam.location = (dist * math.sin(a), -dist * math.cos(a), zc + 0.05); cam.data.lens = lens
        cam.rotation_euler = (Vector((0, 0, zc)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{OUT}/preview_{tag}.png'; bpy.ops.render.render(write_still=True)
print('finished', ID)

# ---- export for the app: glTF + WebP textures (the loader reads <id>.json)
for im in bpy.data.images:
    if im.size[0] > 2048 or (im.name not in ('Skin',) and im.size[0] > 1024 and 'skin' not in im.name.lower() and 'diffuse' not in im.name.lower()):
        lim = 2048 if ('skin' in im.name.lower() or 'young' in im.name.lower()) else 1024
        if im.size[0] > lim: im.scale(lim, lim * im.size[1] // im.size[0])
for o in bpy.data.objects: o.select_set(o.type in ('MESH', 'ARMATURE') and not o.hide_render and o.name not in ('cam',))
os.makedirs(OUT + '/web', exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT + '/web/' + ID + '.gltf', export_format='GLTF_SEPARATE', use_selection=True, export_apply=True, export_morph=False,
                          export_image_format='WEBP', export_image_quality=86, export_animations=False, export_skins=True, export_texture_dir='tex', export_yup=True)
os.replace(OUT + '/web/' + ID + '.gltf', OUT + '/web/' + ID + '.json')
print('exported', ID)
