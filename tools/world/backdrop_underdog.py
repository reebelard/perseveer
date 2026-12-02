"""The underdog's backdrop: the city seen from his rooftop, rendered once in Blender (Cycles) as a wide panorama.
Procedural towers with lit windows, aviation lights, water tanks, haze and a sky lit from below by the city.
Writes <out>/<state>.exr with the image and its emission pass (the windows), so Aura can brighten the windows
with the music. States: night, dusk.
Run: blender -b --python backdrop_underdog.py -- <out-dir> <state> <width> <samples>"""
import bpy, math, random, sys, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; OUT, STATE, W, SPP = argv[0], argv[1], int(argv[2]), int(argv[3]); os.makedirs(OUT, exist_ok=True)
LON = (-100, 100); LAT = (-14, 36)   # the part of the view the app ever shows (degrees)
H = int(W * (LAT[1] - LAT[0]) / (LON[1] - LON[0]))
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene; random.seed(51)
night = STATE == 'night'

# --- materials
def tower_mat(name, lit_frac, warm):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links
    out = n['Material Output']; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.02, 0.021, 0.024, 1); b.inputs['Roughness'].default_value = 0.8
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
    pane2 = n.new('ShaderNodeMath'); pane2.operation = 'MULTIPLY'; l.new(pane.outputs[0], pane2.inputs[0]); l.new(bz, pane2.inputs[1])
    on = n.new('ShaderNodeMath'); on.operation = 'GREATER_THAN'; on.inputs[1].default_value = 1 - lit_frac; l.new(wn.outputs['Value'], on.inputs[0])
    lit = n.new('ShaderNodeMath'); lit.operation = 'MULTIPLY'; l.new(on.outputs[0], lit.inputs[0]); l.new(pane2.outputs[0], lit.inputs[1])
    ramp = n.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (1.0, 0.68, 0.42, 1); ramp.color_ramp.elements[1].color = (0.7, 0.82, 1.0, 1)
    ramp.color_ramp.elements[0].position = warm; ramp.color_ramp.elements[1].position = min(0.99, warm + 0.08)
    wn2 = n.new('ShaderNodeTexWhiteNoise'); wn2.noise_dimensions = '3D'; l.new(snap.outputs['Vector'], wn2.inputs['W'] if 'W' in wn2.inputs else wn2.inputs['Vector']); l.new(wn2.outputs['Value'], ramp.inputs['Fac'])
    strength = n.new('ShaderNodeMath'); strength.operation = 'MULTIPLY'; strength.inputs[1].default_value = 0.85 if night else 0.45; l.new(lit.outputs[0], strength.inputs[0])
    # some panes dimmer than others (curtains, a TV, a lamp at the back of the room)
    dim = n.new('ShaderNodeMath'); dim.operation = 'MULTIPLY'; l.new(strength.outputs[0], dim.inputs[0]); l.new(wn.outputs['Value'], dim.inputs[1])
    l.new(ramp.outputs['Color'], b.inputs['Emission Color']); l.new(dim.outputs[0], b.inputs['Emission Strength'])
    # glass where unlit: a little reflective
    gl = n.new('ShaderNodeMath'); gl.operation = 'SUBTRACT'; gl.inputs[0].default_value = 0.8; l.new(pane2.outputs[0], gl.inputs[1]); l.new(gl.outputs[0], b.inputs['Roughness'])
    return m

towers = [tower_mat('Tower%d' % i, (0.24 if night else 0.12) * (0.5 + 1.0 * random.random()), 0.6 + 0.3 * random.random()) for i in range(6)]
roofm = bpy.data.materials.new('roofs'); roofm.use_nodes = True; roofm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.012, 0.012, 0.014, 1)
def emit(col, s):
    m = bpy.data.materials.new('e'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = s; return m
red = emit((1, 0.08, 0.05), 25); sign_cols = [(1, 0.2, 0.6), (0.2, 0.9, 1), (1, 0.75, 0.3), (0.6, 0.3, 1)]
streetm = emit((1.0, 0.55, 0.22), 3.0)

# --- the city: blocks on a street grid, a taller downtown ahead, nothing inside 22 m (that's his own building)
# everything goes into a few big meshes (one bmesh each): thousands of separate objects would take an hour to build
import bmesh
from mathutils import Matrix
ROOF = 52.0   # his roof is 52 m above the street: he looks over the near blocks to the towers
B = {k: bmesh.new() for k in ('towers', 'tanks', 'red', 'signs', 'streets')}
mat_of_face = []
def cube(bm, x, y, z, sx, sy, sz, mi=0):
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)))
    for f in {f for v in r['verts'] for f in v.link_faces}: f.material_index = mi
def cylinder(bm, x, y, z, rad, h):
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=rad, radius2=rad, depth=h, matrix=Matrix.Translation((x, y, z)))
nb = 0
for gx in range(-40, 41):
    for gy in range(-12, 60):
        x0, y0 = gx * 34.0, gy * 34.0
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = x0 + sx * 7.5 + random.uniform(-2, 2), y0 + sy * 7.5 + random.uniform(-2, 2)
                r = math.hypot(x, y)
                if r < 40 or r > 1900: continue
                if abs(math.degrees(math.atan2(x, y))) > 112: continue
                if random.random() < 0.35 and r > 300: continue
                down = math.exp(-((x - 90) ** 2 + (y - 1150) ** 2) / (2 * 320 ** 2))   # downtown, far ahead and a little right
                h = max(9, min(random.lognormvariate(math.log(20 + 120 * down), 0.42), 260))
                if r < 220: h = min(h, ROOF * (0.45 + 0.4 * r / 220))   # the near blocks stay below his eye line
                w, d = random.uniform(9, 14), random.uniform(9, 14)
                cube(B['towers'], x, y, h / 2 - ROOF, w, d, h, random.randrange(6)); nb += 1
                if h > 90 and random.random() < 0.7: cube(B['red'], x, y, h - ROOF + 1, 1 + h / 200, 1 + h / 200, 1 + h / 200)
                if h < 50 and r < 500 and random.random() < 0.25: cylinder(B['tanks'], x + 2, y - 2, h - ROOF + 3.2, 1.6, 3.2)
                if r < 260 and random.random() < 0.06: cube(B['signs'], x, y - d / 2 - 0.3, h - ROOF + 4, 8, 0.2, 3.2, random.randrange(4))
for gx in range(-40, 41): cube(B['streets'], gx * 34 + 17, 900, -ROOF + 0.05, 4.0, 3800, 0.1)
for gy in range(-12, 60): cube(B['streets'], 0, gy * 34 + 17, -ROOF + 0.05, 5600, 4.0, 0.1)
def to_obj(k, mats):
    me = bpy.data.meshes.new(k); B[k].to_mesh(me); B[k].free(); o = bpy.data.objects.new(k, me); sc.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    return o
to_obj('towers', towers); to_obj('tanks', [roofm]); to_obj('red', [red]); to_obj('signs', [emit(c, 3.0) for c in sign_cols]); to_obj('streets', [streetm])
bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, -ROOF)); g = bpy.context.object; g.data.materials.append(roofm)
print('buildings', nb)

# --- the sky: dark above, lit from below by the city (sodium haze), soft clouds catching it
wo = bpy.data.worlds.new('sky'); sc.world = wo; wo.use_nodes = True; n = wo.node_tree.nodes; l = wo.node_tree.links
bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'], sep.inputs['Vector'])
ramp = n.new('ShaderNodeValToRGB'); l.new(sep.outputs['Z'], ramp.inputs['Fac'])
if night:
    cols = [(0.0, (0.06, 0.035, 0.045)), (0.08, (0.022, 0.016, 0.03)), (0.3, (0.006, 0.007, 0.016)), (1.0, (0.002, 0.002, 0.006))]
else:
    cols = [(0.0, (0.55, 0.22, 0.12)), (0.06, (0.28, 0.12, 0.16)), (0.25, (0.06, 0.07, 0.16)), (1.0, (0.012, 0.018, 0.05))]
el = ramp.color_ramp.elements; el[0].position, el[0].color = cols[0][0], (*cols[0][1], 1); el[1].position, el[1].color = cols[-1][0], (*cols[-1][1], 1)
for p, c in cols[1:-1]: e = el.new(p); e.color = (*c, 1)
noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 3.0; noise.inputs['Detail'].default_value = 6
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 4); l.new(tc.outputs['Generated'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], noise.inputs['Vector'])
cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.5; cr.color_ramp.elements[1].position = 0.72; l.new(noise.outputs['Fac'], cr.inputs['Fac'])
cl = n.new('ShaderNodeMix'); cl.data_type = 'RGBA'; cl.blend_type = 'SCREEN'
l.new(cr.outputs['Color'], cl.inputs['Factor']); l.new(ramp.outputs['Color'], cl.inputs[6]); cl.inputs[7].default_value = (0.09, 0.05, 0.06, 1) if night else (0.5, 0.25, 0.22, 1)
l.new(cl.outputs[2], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
mist = wo.mist_settings; mist.start = 40; mist.depth = 1300; mist.falloff = 'QUADRATIC'

# --- camera: a panorama from his eye line on the roof, only the slice the app shows
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, 0, 1.6); cam.rotation_euler = (math.radians(90), 0, 0)
c = cam.data; c.type = 'PANO'
try:
    c.panorama_type = 'EQUIRECTANGULAR'
    c.longitude_min, c.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.latitude_min, c.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
except AttributeError:
    c.cycles.panorama_type = 'EQUIRECTANGULAR'
    c.cycles.longitude_min, c.cycles.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.cycles.latitude_min, c.cycles.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
c.clip_end = 6000
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'None'
vl = sc.view_layers[0]; vl.use_pass_mist = True; vl.use_pass_emit = True; vl.use_pass_z = True
# compositor: haze = the image mixed toward the horizon glow by distance; the emission pass saved alongside
sc.use_nodes = True; t = sc.node_tree; [t.nodes.remove(x) for x in list(t.nodes)]
rl = t.nodes.new('CompositorNodeRLayers'); mix = t.nodes.new('CompositorNodeMixRGB'); mix.inputs[2].default_value = (0.085, 0.055, 0.065, 1) if night else (0.42, 0.22, 0.2, 1)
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
