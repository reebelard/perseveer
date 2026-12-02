"""First Light's near set: a Bengaluru terrace before dawn, built in Blender from CC0 assets (ambientCG textures,
Poly Haven models), with ambient occlusion baked into the roof so props sit on it. Exports set.gltf for Aura.
Blender is Z-up; Aura's world is Y-up with the city at -Z, so 'behind him' here is +Y.
Run: blender -b --python nearset_firstlight.py -- <out-dir>"""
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

# --- the terrace: weathered concrete, 16 x 13 m, AO baked into its own texture
ao_img = bpy.data.images.new('roof_ao', 1024, 1024); ao_img.colorspace_settings.name = 'Non-Color'
roofM = pbr('Roof', 'Concrete047A', (8, 6.5), ao_image=ao_img)
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.5, 0)); roof = bpy.context.object; roof.name = 'Roof'; roof.scale = (16, 13, 1); bpy.ops.object.transform_apply(scale=True)
roof.data.materials.append(roofM)
# --- a plastered parapet, chest high behind him and at the sides
plaster = pbr('Parapet', 'Concrete036', (1, 1))
box('Parapet', (0, 6.5, 0.48), (16, 0.23, 0.96), plaster, 0.012); box('Coping', (0, 6.5, 0.99), (16.1, 0.3, 0.06), plaster, 0.01)
box('ParapetL', (-7.9, 1.5, 0.48), (0.23, 10, 0.96), plaster, 0.012); box('ParapetR', (7.9, 1.5, 0.48), (0.23, 10, 0.96), plaster, 0.012)
# --- the stair room (the "mumty") with the black water tank on top, as on every Bengaluru roof
box('Mumty', (-5.4, 4.3, 1.35), (2.7, 2.7, 2.7), plaster, 0.02); box('MumtyCap', (-5.4, 4.3, 2.74), (2.9, 2.9, 0.1), plaster, 0.01)
door = pbr('Door', 'PaintedMetal006', (1, 1)); box('Door', (-4.04, 4.0, 1.05), (0.05, 0.95, 2.1), door, 0.005)
tankM = bpy.data.materials.new('Tank'); tankM.use_nodes = True; b = tankM.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.012, 0.012, 0.013, 1); b.inputs['Roughness'].default_value = 0.55
bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.62, depth=1.25, location=(-5.6, 4.5, 2.79 + 0.625)); tank = bpy.context.object; tank.name = 'Tank'
bm = bmesh.new(); bm.from_mesh(tank.data)
for v in bm.verts:   # moulded ribs and a domed lid
    z = v.co.z; r = math.hypot(v.co.x, v.co.y)
    if r > 0.3: k = 1 + 0.018 * math.cos(z * 2 * math.pi / 0.25); v.co.x *= k; v.co.y *= k
bm.to_mesh(tank.data); bm.free(); tank.data.materials.append(tankM)
for p in tank.data.polygons: p.use_smooth = True
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=12, radius=0.62, location=(-5.6, 4.5, 2.79 + 1.25)); lid = bpy.context.object; lid.name = 'TankLid'; lid.scale = (1, 1, 0.22); lid.data.materials.append(tankM)
for p in lid.data.polygons: p.use_smooth = True
pipe = pbr('Pipe', 'PaintedMetal006', (1, 1))
cyl('Pipe1', (-5.0, 4.5, 2.95), (-4.0, 4.5, 2.95), 0.025, pipe, 10); cyl('Pipe2', (-4.0, 4.5, 2.95), (-4.0, 4.5, 0.05), 0.025, pipe, 10)
# a TV antenna on the stair room and a dish on the parapet
cyl('Mast', (-6.4, 3.5, 2.79), (-6.4, 3.5, 5.1), 0.02, pipe, 8)
for i in range(6): cyl(f'Yagi{i}', (-6.4 - 0.35 + 0.04 * i, 3.5 - 0.5 + 0.2 * i, 4.9), (-6.4 + 0.35 - 0.04 * i, 3.5 - 0.5 + 0.2 * i, 4.9), 0.006, pipe, 6)
cyl('YagiBoom', (-6.4, 2.9, 4.9), (-6.4, 4.2, 4.9), 0.01, pipe, 6)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.3, location=(6.2, 6.3, 1.35)); dish = bpy.context.object; dish.name = 'Dish'; dish.scale = (1, 0.35, 1); dish.rotation_euler = (math.radians(-25), 0, math.radians(20)); dish.data.materials.append(door)
cyl('DishArm', (6.2, 6.4, 1.0), (6.2, 6.25, 1.32), 0.015, pipe, 6)
# --- his pull-up bar: two steel posts and a bar at 2.3 m (his hands reach it from the floor in the muscle-up)
steel = pbr('Steel', 'PaintedMetal006', (1, 1))
BX, BY, BH = 3.2, 1.6, 2.3
for sx in (-0.75, 0.75): cyl(f'BarPost{sx}', (BX + sx, BY, 0), (BX + sx, BY, BH + 0.25), 0.03, steel, 12); box(f'BarFoot{sx}', (BX + sx, BY, 0.02), (0.3, 0.3, 0.04), steel, 0.004)
cyl('Bar', (BX - 0.8, BY, BH), (BX + 0.8, BY, BH), 0.017, steel, 12)
# --- overhead wires: the street's cables sag across the corner of the roof
wire = bpy.data.materials.new('Wire'); wire.use_nodes = True; wire.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.01, 0.01, 0.01, 1)
def sag(name, a, b, drop, r=0.007):
    a, b = Vector(a), Vector(b); pts = [a.lerp(b, t / 24) - Vector((0, 0, drop * 4 * (t / 24) * (1 - t / 24))) for t in range(25)]
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); cu.materials.append(wire); return o
cyl('Pole', (7.6, 7.4, 0), (7.6, 7.4, 6.8), 0.09, pipe, 12); cyl('PoleArm', (7.0, 7.4, 6.4), (8.2, 7.4, 6.4), 0.03, pipe, 8)
for k, (x, z) in enumerate(((7.0, 6.4), (7.4, 6.4), (7.8, 6.4), (8.2, 6.4))):
    sag(f'Wire{k}', (x, 7.4, z), (-12 + k * 0.6, 14, 7.5 + 0.2 * k), 1.1 + 0.15 * k)
sag('WireRoof', (-4.05, 3.2, 2.5), (7.6, 7.4, 5.2), 0.5, 0.005); sag('WireRoof2', (-6.4, 3.5, 4.6), (7.6, 7.4, 5.8), 0.6, 0.004)
for o in [x for x in bpy.data.objects if x.type == 'CURVE']:
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)
# --- the props: an aircon unit by the stair room, a crate with his bottle by the bar, the building's meter box
place('exterior_aircon_unit', (-7.3, 1.2, 0), 90, 1.0, 'AC1', keep=lambda n: n == 'exterior_aircon_unit')
place('plastic_crate_02', (4.6, 2.4, 0), -18, 1.0, 'Crate')
place('power_box_01', (-4.0, 5.0, 1.4), -90, 1.0, 'Power')

# --- bake ambient occlusion into the terrace (the stair room, tank and bar darken it where they stand)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.device = 'CPU'
for n in roofM.node_tree.nodes: n.select = False
roofM.node_tree.nodes.active = roofM.node_tree.nodes['AO']
bpy.ops.object.select_all(action='DESELECT'); roof.select_set(True); bpy.context.view_layer.objects.active = roof
sc.render.bake.margin = 8
bpy.ops.object.bake(type='AO')
ao_img.filepath_raw = OUT + '/roof_ao.png'; ao_img.file_format = 'PNG'; ao_img.save()
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/set.blend')
print('nearset done')
