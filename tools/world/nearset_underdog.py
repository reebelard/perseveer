"""The underdog's near set: the rooftop he trains on, built in Blender from CC0 assets (ambientCG textures,
Poly Haven models), with ambient occlusion baked into the roof so props sit on it. Exports set.gltf for Aura.
Blender is Z-up; Aura's world is Y-up with the city at -Z, so 'behind him' here is +Y.
Run: blender -b --python nearset_underdog.py -- <out-dir>"""
import bpy, bmesh, math, os, sys
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
A = '/home/claude/assets/acg/'; P = '/home/claude/assets/ph/'
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene

def img(p, data=False):
    i = bpy.data.images.load(p, check_existing=True)
    if data: i.colorspace_settings.name = 'Non-Color'
    return i

def occlusion_output(nt):
    """glTF reads ambient occlusion from a node group named 'glTF Material Output' with an 'Occlusion' input."""
    g = bpy.data.node_groups.get('glTF Material Output')
    if not g:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    n = nt.nodes.new('ShaderNodeGroup'); n.node_tree = g; return n

def pbr(name, key, scale, size='2K', tint=None, rough_mul=1.0, ao_image=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links; b = n['Principled BSDF']
    uv = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale[0], scale[1], 1); l.new(uv.outputs['UV'], mp.inputs['Vector'])
    base = f'{A}{key}/{key}_{size}-JPG_'
    c = n.new('ShaderNodeTexImage'); c.image = img(base + 'Color.jpg'); l.new(mp.outputs['Vector'], c.inputs['Vector']); l.new(c.outputs['Color'], b.inputs['Base Color'])
    r = n.new('ShaderNodeTexImage'); r.image = img(base + 'Roughness.jpg', True); l.new(mp.outputs['Vector'], r.inputs['Vector']); l.new(r.outputs['Color'], b.inputs['Roughness'])
    nm = n.new('ShaderNodeTexImage'); nm.image = img(base + 'NormalGL.jpg', True); l.new(mp.outputs['Vector'], nm.inputs['Vector'])
    nn = n.new('ShaderNodeNormalMap'); l.new(nm.outputs['Color'], nn.inputs['Color']); l.new(nn.outputs['Normal'], b.inputs['Normal'])
    if ao_image is not None:
        a = n.new('ShaderNodeTexImage'); a.image = ao_image; a.name = 'AO'; uv2 = n.new('ShaderNodeUVMap'); uv2.uv_map = 'UVMap'; l.new(uv2.outputs['UV'], a.inputs['Vector'])
        sep = n.new('ShaderNodeSeparateColor'); l.new(a.outputs['Color'], sep.inputs['Color']); g = occlusion_output(nt); l.new(sep.outputs['Red'], g.inputs['Occlusion'])
    return m

def box(name, loc, size, mat, bevel=0.01):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.name = name; o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(scale=True)
    if bevel: bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES'); bm.to_mesh(o.data); bm.free()
    o.data.materials.append(mat); box_uv(o); return o

def box_uv(o):
    """Real-size UVs (1 unit = 1 m), so tiled textures keep their scale on every face."""
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=1.0, scale_to_bounds=False, correct_aspect=True); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)

def cyl(name, a, b, r, mat, verts=16):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(a + b) / 2); o = bpy.context.object; o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); bpy.ops.object.transform_apply(rotation=True); o.data.materials.append(mat); box_uv(o); return o

def place(id, loc, rot=0, scale=1.0, name=None, keep=None):
    """Import a Poly Haven model. Kits hold every variant side by side: keep= picks one, centred on the spot."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{P}{id}/{id}.gltf'); new = [o for o in bpy.data.objects if o not in before]
    if keep:
        tops = [o for o in new if o.parent is None]; kept = [o for o in tops if keep(o.name)]
        def tree(o): return [o] + [c for ch in o.children for c in tree(ch)]
        for o in tops:
            if o not in kept:
                for x in tree(o): bpy.data.objects.remove(x, do_unlink=True)
        new = [x for o in kept for x in tree(o)]
        if kept:
            cx = sum(o.location.x for o in kept) / len(kept); cy = sum(o.location.y for o in kept) / len(kept)
            for o in kept: o.location.x -= cx; o.location.y -= cy
    root = bpy.data.objects.new(name or id, None); sc.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, math.radians(rot)); root.scale = (scale,) * 3; return root, new

# --- the roof: wet asphalt membrane, 22 x 16 m, AO baked into its own texture
ao_img = bpy.data.images.new('roof_ao', 1024, 1024); ao_img.colorspace_settings.name = 'Non-Color'
roofM = pbr('Roof', 'Asphalt025C', (11, 8), ao_image=ao_img)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 2.5, 0)); roof = bpy.context.object; roof.name = 'Roof'; roof.scale = (22, 16, 1); bpy.ops.object.transform_apply(scale=True)
roof.data.materials.append(roofM)
# --- the parapet behind him, and the low wall at the sides, in weathered concrete
conc = pbr('Parapet', 'Concrete036', (1, 1))
box('Parapet', (0, 7.0, 0.5), (22, 0.32, 1.0), conc, 0.015); box('Coping', (0, 7.0, 1.03), (22.2, 0.42, 0.08), conc, 0.01)
box('ParapetL', (-11, 2.5, 0.5), (0.32, 9.2, 1.0), conc, 0.015)
# a railing on the parapet (the old one stood alone on the roof)
steel = pbr('Steel', 'PaintedMetal006', (1, 1))
for i in range(12): cyl(f'Post{i}', (-10 + i * 1.8, 7.0, 1.07), (-10 + i * 1.8, 7.0, 1.95), 0.025, steel, 10)
cyl('Rail', (-10.6, 7.0, 1.95), (10.6, 7.0, 1.95), 0.03, steel, 12); cyl('Rail2', (-10.6, 7.0, 1.5), (10.6, 7.0, 1.5), 0.022, steel, 12)
# --- the bag's frame: an I-beam gallows bolted to the roof
frame = pbr('Frame', 'PaintedMetal006', (1, 1))
box('FramePost', (-4.7, 2.2, 1.85), (0.16, 0.16, 3.7), frame, 0.008); box('FrameBeam', (-4.05, 2.2, 3.62), (1.5, 0.14, 0.16), frame, 0.008)
box('FrameFoot', (-4.7, 2.2, 0.03), (0.7, 0.7, 0.06), frame, 0.005)
# the bag and its chain hang from (-3.4, 2.2, 3.4): exported as their own nodes so the music can swing them
leather = pbr('Leather', 'Leather037', (2, 2))
bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.33, depth=1.2, location=(-3.4, 2.2, 1.4)); bag = bpy.context.object; bag.name = 'Bag'
bm = bmesh.new(); bm.from_mesh(bag.data); bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4], offset=0.09, segments=4, affect='EDGES'); bm.to_mesh(bag.data); bm.free()
bag.data.materials.append(leather); box_uv(bag)
for p in bag.data.polygons: p.use_smooth = True
chainM = pbr('Chain', 'PaintedMetal006', (1, 1))
links = []
for k in range(14):
    z = 3.38 - k * 0.095
    bpy.ops.mesh.primitive_torus_add(major_radius=0.03, minor_radius=0.008, major_segments=12, minor_segments=6, location=(-3.4, 2.2, z), rotation=(math.pi / 2, 0, (k % 2) * math.pi / 2))
    o = bpy.context.object; o.data.materials.append(chainM); links.append(o)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in links]; bpy.context.view_layer.objects.active = links[0]; bpy.ops.object.join(); links[0].name = 'Chain'
for o in (bag, links[0]):
    bpy.context.view_layer.objects.active = o; sc.cursor.location = (-3.4, 2.2, 3.4); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
# --- the props: an old tyre to flip, a boombox on a crate, the building's plant at the sides
place('old_tyre', (2.6, 1.2, 0), 20, 1.0, 'Tyre')
t2, _ = place('old_tyre', (3.3, 3.4, 0.0), -35, 1.0, 'Tyre2'); t2.rotation_euler = (math.radians(78), 0, math.radians(-35)); t2.location.z = 0.45
place('plastic_crate_02', (4.9, 1.6, 0), 12, 1.0, 'Crate'); place('boombox', (4.9, 1.6, 0.3), -150, 1.0, 'Boombox')
place('exterior_aircon_unit', (-8.2, 4.8, 0), 90, 1.0, 'AC1', keep=lambda n: n == 'exterior_aircon_unit'); place('exterior_aircon_unit', (-8.2, 3.0, 0), 90, 1.0, 'AC2', keep=lambda n: n == 'exterior_aircon_unit_rusted')
place('power_box_01', (8.5, 6.55, 0.9), 180, 1.0, 'Power'); place('metal_trash_can', (7.4, 5.8, 0), 30, 1.0, 'Bin', keep=lambda n: 'rust' not in n)

# --- bake ambient occlusion into the roof (props, frame and walls darken it where they stand)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.device = 'CPU'
for n in roofM.node_tree.nodes: n.select = False
roofM.node_tree.nodes.active = roofM.node_tree.nodes['AO']
bpy.ops.object.select_all(action='DESELECT'); roof.select_set(True); bpy.context.view_layer.objects.active = roof
sc.render.bake.margin = 8
bpy.ops.object.bake(type='AO')
ao_img.filepath_raw = OUT + '/roof_ao.png'; ao_img.file_format = 'PNG'; ao_img.save()
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/set.blend')
print('nearset done')
