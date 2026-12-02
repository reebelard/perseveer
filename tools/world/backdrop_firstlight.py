"""First Light's backdrop: Bengaluru from a four-storey terrace before dawn, rendered once in Blender (Cycles) as a
wide panorama. Dense low houses with black water tanks on their roofs, coconut palms, a few apartment towers in
the haze, sodium street lights, and the sky going from indigo to sunrise. Writes the image and its emission pass
(the windows), so Aura can brighten them with the music. States: night (pre-dawn indigo), dusk (sunrise).
Run: blender -b --python backdrop_firstlight.py -- <out-dir> <state> <width> <samples>"""
import bpy, math, random, sys, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; OUT, STATE, W, SPP = argv[0], argv[1], int(argv[2]), int(argv[3]); os.makedirs(OUT, exist_ok=True)
LON = (-100, 100); LAT = (-14, 36)   # the part of the view the app ever shows (degrees)
H = int(W * (LAT[1] - LAT[0]) / (LON[1] - LON[0]))
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene; random.seed(71)
night = STATE == 'night'

# --- materials
def tower_mat(name, lit_frac, warm):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links
    out = n['Material Output']; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.05, 0.045, 0.042, 1); b.inputs['Roughness'].default_value = 0.8
    tc = n.new('ShaderNodeTexCoord'); snap = n.new('ShaderNodeVectorMath'); snap.operation = 'SNAP'; snap.inputs[1].default_value = (2.6, 2.6, 3.3)
    l.new(tc.outputs['Object'], snap.inputs[0])
    wn = n.new('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '3D'; l.new(snap.outputs['Vector'], wn.inputs['Vector'])
    # inside each cell: the window pane (a margin of wall around it)
    fr = n.new('ShaderNodeVectorMath'); fr.operation = 'WRAP'; fr.inputs[1].default_value = (2.6, 2.6, 3.3); fr.inputs[2].default_value = (0, 0, 0); l.new(tc.outputs['Object'], fr.inputs[0])
    sx = n.new('ShaderNodeSeparateXYZ'); l.new(fr.outputs['Vector'], sx.inputs['Vector'])
    def band(src, lo, hi):
        a = n.new('ShaderNodeMath'); a.operation = 'GREATER_THAN'; a.inputs[1].default_value = lo; l.new(src, a.inputs[0])
        c = n.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = hi; l.new(src, c.inputs[0])
        m2 = n.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; l.new(a.outputs[0], m2.inputs[0]); l.new(c.outputs[0], m2.inputs[1]); return m2.outputs[0]
    bx = band(sx.outputs['X'], 0.45, 2.15); by = band(sx.outputs['Y'], 0.45, 2.15); bz = band(sx.outputs['Z'], 0.9, 2.6)
    pane = n.new('ShaderNodeMath'); pane.operation = 'MAXIMUM'; l.new(bx, pane.inputs[0]); l.new(by, pane.inputs[1])
    pane1 = n.new('ShaderNodeMath'); pane1.operation = 'MULTIPLY'; l.new(pane.outputs[0], pane1.inputs[0]); l.new(bz, pane1.inputs[1])
    # windows only on walls, never on the flat roofs
    geo = n.new('ShaderNodeNewGeometry'); gs = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'], gs.inputs['Vector'])
    ab = n.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; l.new(gs.outputs['Z'], ab.inputs[0])
    wall = n.new('ShaderNodeMath'); wall.operation = 'LESS_THAN'; wall.inputs[1].default_value = 0.5; l.new(ab.outputs[0], wall.inputs[0])
    pane2 = n.new('ShaderNodeMath'); pane2.operation = 'MULTIPLY'; l.new(pane1.outputs[0], pane2.inputs[0]); l.new(wall.outputs[0], pane2.inputs[1])
    on = n.new('ShaderNodeMath'); on.operation = 'GREATER_THAN'; on.inputs[1].default_value = 1 - lit_frac; l.new(wn.outputs['Value'], on.inputs[0])
    lit = n.new('ShaderNodeMath'); lit.operation = 'MULTIPLY'; l.new(on.outputs[0], lit.inputs[0]); l.new(pane2.outputs[0], lit.inputs[1])
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (1.0, 0.68, 0.42, 1); ramp.color_ramp.elements[1].color = (0.7, 0.82, 1.0, 1)
    ramp.color_ramp.elements[0].position = warm; ramp.color_ramp.elements[1].position = min(0.99, warm + 0.08)
    wn2 = n.new('ShaderNodeTexWhiteNoise'); wn2.noise_dimensions = '3D'; l.new(snap.outputs['Vector'], wn2.inputs['W'] if 'W' in wn2.inputs else wn2.inputs['Vector']); l.new(wn2.outputs['Value'], ramp.inputs['Fac'])
    strength = n.new('ShaderNodeMath'); strength.operation = 'MULTIPLY'; strength.inputs[1].default_value = 0.5 if night else 0.25; l.new(lit.outputs[0], strength.inputs[0])
    # some panes dimmer than others (curtains, a TV, a lamp at the back of the room)
    dim = n.new('ShaderNodeMath'); dim.operation = 'MULTIPLY'; l.new(strength.outputs[0], dim.inputs[0]); l.new(wn.outputs['Value'], dim.inputs[1])
    l.new(ramp.outputs['Color'], b.inputs['Emission Color']); l.new(dim.outputs[0], b.inputs['Emission Strength'])
    # glass where unlit: a little reflective
    gl = n.new('ShaderNodeMath'); gl.operation = 'SUBTRACT'; gl.inputs[0].default_value = 0.8; l.new(pane2.outputs[0], gl.inputs[1]); l.new(gl.outputs[0], b.inputs['Roughness'])
    return m

towers = [tower_mat('Tower%d' % i, (0.07 if night else 0.035) * (0.5 + 1.0 * random.random()), 0.5 + 0.3 * random.random()) for i in range(6)]
roofm = bpy.data.materials.new('roofs'); roofm.use_nodes = True; roofm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1)
def emit(col, s):
    m = bpy.data.materials.new('e'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = s; return m
red = emit((1, 0.08, 0.05), 25); sign_cols = [(1, 0.2, 0.6), (0.2, 0.9, 1), (1, 0.75, 0.3), (0.6, 0.3, 1)]
streetm = emit((1.0, 0.55, 0.22), 2.2 if night else 0.6)

# --- the city: blocks on a street grid, a taller downtown ahead, nothing inside 22 m (that's his own building)
# everything goes into a few big meshes (one bmesh each): thousands of separate objects would take an hour to build
import bmesh
from mathutils import Matrix
ROOF = 13.0   # a four-storey house: he looks across the roofs of the neighbourhood to the towers in the haze
# bmesh operators slow down as a mesh grows, so each kind is built in chunks of a few thousand faces
class Chunks:
    def __init__(self): self.done = []; self.cur = bmesh.new()
    def get(self):
        if len(self.cur.faces) > 12000: self.done.append(self.cur); self.cur = bmesh.new()
        return self.cur
B = {k: Chunks() for k in ('towers', 'tanks', 'red', 'signs', 'streets', 'palms')}
def cube(bm, x, y, z, sx, sy, sz, mi=0):
    bm = bm.get()
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)))
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = mi
def cylinder(bm, x, y, z, rad, h, seg=10):
    bm = bm.get()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rad, radius2=rad, depth=h, matrix=Matrix.Translation((x, y, z)))
def palm(bm, x, y, z0, h):
    """A coconut palm: a leaning trunk and a crown of drooping fronds (flat wedges)."""
    bm = bm.get()
    lean = random.uniform(-0.12, 0.12)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.22, radius2=0.15, depth=h, matrix=Matrix.Translation((x + lean * h / 2, y, z0 + h / 2)) @ Matrix.Rotation(lean, 4, 'Y'))
    cx, cz = x + lean * h, z0 + h
    for k in range(9):
        a = k * 2 * math.pi / 9 + random.uniform(-0.2, 0.2); L = random.uniform(3.2, 4.2)
        dx, dy = math.cos(a), math.sin(a)
        v = [bm.verts.new((cx, cy, cz)) for cx, cy, cz in ((cx, y, cz), (cx + dx * L * 0.5 - dy * 0.45, y + dy * L * 0.5 + dx * 0.45, cz + 0.6), (cx + dx * L, y + dy * L, cz - 1.4), (cx + dx * L * 0.5 + dy * 0.45, y + dy * L * 0.5 - dx * 0.45, cz + 0.6))]
        bm.faces.new(v)
nb = 0
for gx in range(-60, 61):
    for gy in range(-15, 90):
        x0, y0 = gx * 24.0, gy * 24.0
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = x0 + sx * 5.5 + random.uniform(-1.5, 1.5), y0 + sy * 5.5 + random.uniform(-1.5, 1.5)
                r = math.hypot(x, y)
                if r < 16 or r > 2000: continue
                if abs(math.degrees(math.atan2(x, y))) > 112: continue
                if random.random() < 0.12: continue
                # mostly two to five storeys; apartment towers in a few clusters; a business district far ahead
                clus = max(math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * 140 ** 2)) for cx, cy in ((-420, 600), (380, 900), (-60, 1400), (700, 420)))
                down = math.exp(-((x + 120) ** 2 + (y - 1500) ** 2) / (2 * 260 ** 2))
                h = random.choice((6.5, 9.5, 12.5, 12.5, 15.5)) + random.uniform(-0.4, 0.4)
                if random.random() < 0.14 * clus or random.random() < 0.3 * down: h = random.uniform(30, 60) + 45 * down
                if r < 60: h = min(h, ROOF - 1.5 + r * 0.02)
                w, d = random.uniform(7, 11), random.uniform(7, 11)
                cube(B['towers'], x, y, h / 2 - ROOF, w, d, h, random.randrange(6)); nb += 1
                if h > 55 and random.random() < 0.6: cube(B['red'], x, y, h - ROOF + 1, 0.8, 0.8, 0.8)
                if h < 20 and random.random() < 0.7:   # the black water tank (and sometimes a stair room) on the roof
                    cylinder(B['tanks'], x + random.uniform(-2, 2), y + random.uniform(-2, 2), h - ROOF + 0.7, 0.6, 1.3, 12)
                    if random.random() < 0.5: cube(B['towers'], x - 2, y + 2, h - ROOF + 1.2, 2.5, 2.5, 2.4, random.randrange(6))
                if random.random() < 0.18 and r < 900: palm(B['palms'], x + w / 2 + 1.5, y - d / 2 - 1.5, -ROOF, random.uniform(9, 17))
for gx in range(-60, 61): cube(B['streets'], gx * 24 + 12, 900, -ROOF + 0.05, 3.0, 3800, 0.1)
for gy in range(-15, 90): cube(B['streets'], 0, gy * 24 + 12, -ROOF + 0.05, 5600, 3.0, 0.1)
def to_obj(k, mats):
    for i, bm in enumerate(B[k].done + [B[k].cur]):
        me = bpy.data.meshes.new(f'{k}{i}'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(f'{k}{i}', me); sc.collection.objects.link(o)
        for m in mats: me.materials.append(m)
to_obj('towers', towers); to_obj('tanks', [roofm]); to_obj('red', [red]); to_obj('signs', [emit(c, 3.0) for c in sign_cols]); to_obj('streets', [streetm]); to_obj('palms', [roofm])
bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, -ROOF)); g = bpy.context.object; g.data.materials.append(roofm)
print('buildings', nb)

# --- the sky: dark above, lit from below by the city (sodium haze), soft clouds catching it
wo = bpy.data.worlds.new('sky'); sc.world = wo; wo.use_nodes = True; n = wo.node_tree.nodes; l = wo.node_tree.links
bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'], sep.inputs['Vector'])
ramp = n.new('ShaderNodeValToRGB'); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
if night:   # pre-dawn: deep indigo, a faint violet at the horizon where the sun will come
    cols = [(0.0, (0.07, 0.06, 0.13)), (0.06, (0.04, 0.04, 0.11)), (0.25, (0.012, 0.014, 0.05)), (1.0, (0.003, 0.004, 0.016))]
else:       # sunrise: orange at the horizon through pink to a clean morning blue
    cols = [(0.0, (1.0, 0.46, 0.16)), (0.1, (0.95, 0.4, 0.2)), (0.22, (0.55, 0.25, 0.3)), (0.45, (0.14, 0.14, 0.32)), (1.0, (0.03, 0.05, 0.16))]
el = ramp.color_ramp.elements; el[0].position, el[0].color = cols[0][0], (*cols[0][1], 1); el[1].position, el[1].color = cols[-1][0], (*cols[-1][1], 1)
for p, c in cols[1:-1]: e = el.new(p); e.color = (*c, 1)
noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 3.0; noise.inputs['Detail'].default_value = 6
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 4); l.new(tc.outputs['Generated'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], noise.inputs['Vector'])
cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.5; cr.color_ramp.elements[1].position = 0.72; l.new(noise.outputs['Fac'], cr.inputs['Fac'])
cl = n.new('ShaderNodeMix'); cl.data_type = 'RGBA'; cl.blend_type = 'SCREEN'
l.new(cr.outputs['Color'], cl.inputs['Factor']); l.new(ramp.outputs['Color'], cl.inputs[6]); cl.inputs[7].default_value = (0.06, 0.05, 0.1, 1) if night else (0.85, 0.36, 0.2, 1)
l.new(cl.outputs[2], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
mist = wo.mist_settings; mist.start = 25; mist.depth = 900; mist.falloff = 'QUADRATIC'

# --- camera: a panorama from his eye line on the roof, only the slice the app shows
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, 0, 1.6)
if not night:   # the sun, just clearing the haze, a little right of where he looks
    sd = Vector((math.sin(math.radians(8)), math.cos(math.radians(8)), math.sin(math.radians(3.2)))) * 5600   # beyond the haze (which stops at 5 km), so it burns through
    bpy.ops.mesh.primitive_uv_sphere_add(radius=80, location=sd); sun = bpy.context.object; sun.data.materials.append(emit((1.0, 0.7, 0.38), 40))
cam.rotation_euler = (math.radians(90), 0, 0)
c = cam.data; c.type = 'PANO'
try:
    c.panorama_type = 'EQUIRECTANGULAR'
    c.longitude_min, c.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.latitude_min, c.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
except AttributeError:
    c.cycles.panorama_type = 'EQUIRECTANGULAR'
    c.cycles.longitude_min, c.cycles.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.cycles.latitude_min, c.cycles.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
c.clip_end = 7000
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'None'
vl = sc.view_layers[0]; vl.use_pass_mist = True; vl.use_pass_emit = True; vl.use_pass_z = True
# compositor: haze = the image mixed toward the horizon glow by distance; the emission pass saved alongside
sc.use_nodes = True; t = sc.node_tree; [t.nodes.remove(x) for x in list(t.nodes)]
rl = t.nodes.new('CompositorNodeRLayers'); mix = t.nodes.new('CompositorNodeMixRGB'); mix.inputs[2].default_value = (0.05, 0.05, 0.1, 1) if night else (0.62, 0.36, 0.26, 1)
gam = t.nodes.new('CompositorNodeMath'); gam.operation = 'MULTIPLY'; gam.inputs[1].default_value = 0.92
# haze only on the city, never on the sky (the sky is at infinite depth, and has its own glow)
geo = t.nodes.new('CompositorNodeMath'); geo.operation = 'LESS_THAN'; geo.inputs[1].default_value = 5000; t.links.new(rl.outputs['Depth'], geo.inputs[0])
mm = t.nodes.new('CompositorNodeMath'); mm.operation = 'MULTIPLY'; t.links.new(rl.outputs['Mist'], mm.inputs[0]); t.links.new(geo.outputs[0], mm.inputs[1])
t.links.new(mm.outputs[0], gam.inputs[0]); t.links.new(gam.outputs[0], mix.inputs[0]); t.links.new(rl.outputs['Image'], mix.inputs[1])
fo = t.nodes.new('CompositorNodeOutputFile'); fo.base_path = OUT; fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '16'
fo.file_slots.clear(); fo.file_slots.new(f'{STATE}_img_'); fo.file_slots.new(f'{STATE}_emit_')
t.links.new(mix.outputs[0], fo.inputs[0])
em = t.nodes.new('CompositorNodeMixRGB'); em.inputs[2].default_value = (0, 0, 0, 1); t.links.new(gam.outputs[0], em.inputs[0]); t.links.new(rl.outputs['Emit'], em.inputs[1]); t.links.new(em.outputs[0], fo.inputs[1])
comp = t.nodes.new('CompositorNodeComposite'); t.links.new(mix.outputs[0], comp.inputs[0])
sc.render.filepath = f'{OUT}/{STATE}_preview.png'
print('objects', len(bpy.data.objects), 'size', W, H)
bpy.ops.render.render(write_still=True)
print('backdrop done', STATE)
