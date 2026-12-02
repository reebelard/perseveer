"""Backdrops for the hero, silent warrior, machine and monk (direction C): each world's far view rendered once in
Blender (Cycles) as a wide panorama slice, in two states the app mixes live. Procedural geometry only (terrain from
noise, columns, bamboo, girders), so it needs no downloads.
  hero     storm ruins on a coast: cliffs, the sea, ruined columns; night = the storm, dusk = gold breaking through
  warrior  moonlit bamboo: groves in layers on misty hills, the moon; night = deep night, dusk = blue hour
  machine  the forge hangar: girders and bays down a long hall; night = work lights low, dusk = everything lit
  monk     the bell temple's mountains: ridges in mist; night = blue before dawn, dusk = sunrise
Writes <out>/<state>_preview.png and <state>_emit_0001.exr (emission pass, for the app's music-lit glow).
Run: blender -b --python backdrop_world.py -- <id> <out-dir> <state> <width> <samples>"""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix, noise
argv = sys.argv[sys.argv.index('--') + 1:]; ID, OUT, STATE, W, SPP = argv[0], argv[1], argv[2], int(argv[3]), int(argv[4]); os.makedirs(OUT, exist_ok=True)
LON = (-100, 100); LAT = (-14, 36); H = int(W * (LAT[1] - LAT[0]) / (LON[1] - LON[0]))
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
sc = bpy.context.scene; random.seed(hash(ID) % 1000); night = STATE == 'night'

def mat(name, col, rough=0.85, emit=None, es=0.0, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    return m
def obj(name, bm, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return o
def terrain(name, m, x0, x1, y0, y1, n, height, base, scale, rough=1.0, ridge_y=None):
    """A heightfield from layered noise; ridge_y lifts the far edge into a skyline."""
    bm = bmesh.new(); verts = []
    for j in range(n + 1):
        row = []
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n; y = y0 + (y1 - y0) * j / n
            h = noise.fractal(Vector((x * scale, y * scale, hash(name) % 97)), 0.55 * rough, 2.0, 6)
            z = base + height * (0.5 + 0.5 * h) * (1 if ridge_y is None else max(0.15, min(1, (y - ridge_y[0]) / (ridge_y[1] - ridge_y[0]))))
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for j in range(n):
        for i in range(n): bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    return obj(name, bm, m)
def cyl(bm, a, b, r, seg=8):
    a, b = Vector(a), Vector(b); d = b - a
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r * 0.9, depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
def sphere(name, loc, r, m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc); o = bpy.context.object; o.name = name; o.data.materials.append(m); return o

EYE = 1.6
# ---------------- per world ----------------
if ID == 'hero':
    sky = [(0.0, (0.05, 0.055, 0.07)), (0.12, (0.03, 0.035, 0.05)), (1.0, (0.006, 0.008, 0.012))] if night else [(0.0, (0.9, 0.55, 0.22)), (0.07, (0.5, 0.33, 0.2)), (0.25, (0.12, 0.11, 0.12)), (1.0, (0.02, 0.022, 0.03))]
    cloud = (0.05, 0.05, 0.06) if night else (0.5, 0.36, 0.22); haze = (0.04, 0.045, 0.06) if night else (0.45, 0.3, 0.18)
    rock = mat('cliff', (0.05, 0.05, 0.055), 0.9)
    terrain('cliffs', rock, -3200, 3200, 300, 1400, 140, 170, -40, 0.004, 1.2, (300, 1000))
    terrain('headland', rock, -400, -80, 60, 260, 50, 45, -20, 0.02)
    terrain('point', rock, 120, 420, 90, 240, 40, 30, -18, 0.025)
    sea = mat('sea', (0.01, 0.014, 0.02), 0.12, metal=0.2); bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, -16)); bpy.context.object.data.materials.append(sea)
    bm = bmesh.new()   # ruined columns on the headland, some fallen
    for k in range(26):
        x, y = random.uniform(-380, -100), random.uniform(80, 240); hz = -20 + 30
        if random.random() < 0.7: cyl(bm, (x, y, hz - 6), (x, y, hz + random.uniform(4, 16)), 1.6)
        else: cyl(bm, (x, y, hz), (x + random.uniform(-10, 10), y + random.uniform(-6, 6), hz + 1), 1.6)
    obj('columns', bm, rock)
    sun = None if night else (math.radians(-22), math.radians(2.5))
elif ID == 'warrior':
    sky = [(0.0, (0.05, 0.07, 0.12)), (0.15, (0.02, 0.03, 0.07)), (1.0, (0.003, 0.005, 0.014))] if night else [(0.0, (0.2, 0.22, 0.38)), (0.15, (0.08, 0.1, 0.22)), (1.0, (0.015, 0.022, 0.06))]
    cloud = (0.05, 0.06, 0.09) if night else (0.16, 0.18, 0.3); haze = (0.05, 0.07, 0.12) if night else (0.14, 0.17, 0.3)
    hill = mat('hill', (0.02, 0.03, 0.035), 0.9)
    terrain('hills_far', hill, -1200, 1200, 600, 1300, 70, 160, -30, 0.004, 1.0, (600, 1000))
    terrain('hills_mid', hill, -700, 700, 220, 600, 60, 60, -20, 0.008)
    bpy.ops.mesh.primitive_plane_add(size=6000, location=(0, 0, -EYE)); bpy.context.object.data.materials.append(hill)
    bam = mat('bamboo', (0.03, 0.06, 0.035), 0.7)
    bm = bmesh.new()
    for cx in range(-30, 31):   # groves in clumps, nearer ones taller
        for _ in range(4):
            gx, gy = cx * 12 + random.uniform(-6, 6), random.uniform(18, 160)
            if abs(math.degrees(math.atan2(gx, gy))) > 105: continue
            for k in range(random.randint(8, 18)):
                x, y = gx + random.uniform(-4, 4), gy + random.uniform(-4, 4); h = random.uniform(9, 18); lean = Vector((random.uniform(-0.06, 0.06), random.uniform(-0.06, 0.06), 1)).normalized()
                cyl(bm, (x, y, -EYE), Vector((x, y, -EYE)) + lean * h, random.uniform(0.07, 0.12), 6)
                for f in range(5):   # a few leaf clusters near the top, as flat cards
                    c = Vector((x, y, -EYE)) + lean * h * random.uniform(0.6, 1.0); a = random.uniform(0, 6.28); L = random.uniform(0.8, 1.6)
                    vs = [bm.verts.new(c), bm.verts.new(c + Vector((math.cos(a) * L, math.sin(a) * L, -0.3))), bm.verts.new(c + Vector((math.cos(a + 0.3) * L * 0.7, math.sin(a + 0.3) * L * 0.7, 0.1)))]
                    bm.faces.new(vs)
    obj('bamboo', bm, bam)
    moon = mat('moon', (0, 0, 0), emit=(0.85, 0.9, 1.0), es=30 if night else 12)
    sphere('moon', Vector((math.sin(math.radians(18)), math.cos(math.radians(18)), math.sin(math.radians(22)))) * 5600, 70, moon)
    sun = None
elif ID == 'machine':
    sky = [(0.0, (0.01, 0.008, 0.016)), (1.0, (0.004, 0.003, 0.008))]
    cloud = (0.0, 0.0, 0.0); haze = (0.03, 0.02, 0.06) if night else (0.08, 0.05, 0.14)
    steel = mat('steel', (0.03, 0.03, 0.035), 0.45, metal=0.7); floor = mat('floor', (0.02, 0.02, 0.025), 0.35, metal=0.3)
    vio = mat('violet', (0, 0, 0), emit=(0.55, 0.42, 1.0), es=(4 if night else 9)); cya = mat('cyan', (0, 0, 0), emit=(0.35, 0.85, 1.0), es=(3 if night else 7))
    warm = mat('work', (0, 0, 0), emit=(1.0, 0.62, 0.3), es=(2 if night else 6))
    bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -EYE)); bpy.context.object.data.materials.append(floor)
    bm = bmesh.new(); bl = bmesh.new(); bc = bmesh.new(); bw = bmesh.new()
    for k in range(40):   # the hall runs away from him: ribs every 12 m, a roof truss, lit seams, work lamps
        y = 14 + k * 12
        for sx in (-1, 1):
            bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((sx * 34, y, 14 - EYE)) @ Matrix.Diagonal((1.6, 1.2, 28, 1)))
            bmesh.ops.create_cube(bl, size=1, matrix=Matrix.Translation((sx * 33.1, y, 12 - EYE)) @ Matrix.Diagonal((0.12, 0.12, 22, 1)))
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, y, 28 - EYE)) @ Matrix.Diagonal((70, 1.0, 1.4, 1)))
        for sx in (-1, 1): bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((sx * 17, y, 24 - EYE)) @ Matrix.Diagonal((0.5, 0.5, 8, 1)))
        if k % 3 == 0: bmesh.ops.create_cube(bw, size=1, matrix=Matrix.Translation((random.uniform(-20, 20), y, 26 - EYE)) @ Matrix.Diagonal((2.4, 0.6, 0.25, 1)))
        if k % 2 == 0:   # machinery and crates along the bays
            for sx in (-1, 1):
                if random.random() < 0.7: bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((sx * random.uniform(18, 28), y + 4, random.uniform(1.5, 4) - EYE)) @ Matrix.Diagonal((random.uniform(3, 7), random.uniform(3, 6), random.uniform(3, 8), 1)))
    for sx in (-1, 0.0, 1): bmesh.ops.create_cube(bc, size=1, matrix=Matrix.Translation((sx * 12, 260, 0.02 - EYE)) @ Matrix.Diagonal((0.3, 500, 0.04, 1)))
    obj('ribs', bm, steel); obj('seams', bl, vio); obj('floorstrips', bc, cya); obj('lamps', bw, warm)
    bmesh_far = bmesh.new(); bmesh.ops.create_cube(bmesh_far, size=1, matrix=Matrix.Translation((0, 500, 14 - EYE)) @ Matrix.Diagonal((80, 1, 30, 1))); obj('endwall', bmesh_far, steel)
    sun = None
else:   # monk
    sky = [(0.0, (0.2, 0.18, 0.3)), (0.1, (0.1, 0.1, 0.22)), (1.0, (0.02, 0.03, 0.08))] if night else [(0.0, (1.0, 0.62, 0.3)), (0.08, (0.85, 0.45, 0.3)), (0.2, (0.45, 0.32, 0.38)), (0.5, (0.15, 0.2, 0.36)), (1.0, (0.05, 0.08, 0.2))]
    cloud = (0.12, 0.11, 0.18) if night else (1.0, 0.6, 0.4); haze = (0.12, 0.12, 0.2) if night else (0.8, 0.52, 0.38)
    rock = mat('ridge', (0.04, 0.035, 0.045), 0.9)
    bpy.ops.mesh.primitive_plane_add(size=9000, location=(0, 0, -60)); bpy.context.object.data.materials.append(rock)   # the valley floor, deep in mist
    for k, (y0, y1, hgt) in enumerate(((180, 420, 50), (420, 900, 140), (900, 1700, 320), (1700, 2600, 520))):
        terrain(f'ridge{k}', rock, -2400, 2400, y0, y1, 80, hgt, -60, 0.004 / (k + 1) ** 0.5, 1.1, (y0, y1))
    sun = None if night else (math.radians(-14), math.radians(3.5))

# ---------------- shared: sky, haze, the sun, camera, compositor ----------------
wo = bpy.data.worlds.new('sky'); sc.world = wo; wo.use_nodes = True; n = wo.node_tree.nodes; l = wo.node_tree.links
bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'], sep.inputs['Vector'])
ramp = n.new('ShaderNodeValToRGB'); l.new(sep.outputs['Z'], ramp.inputs['Fac']); el = ramp.color_ramp.elements
el[0].position, el[0].color = sky[0][0], (*sky[0][1], 1); el[1].position, el[1].color = sky[-1][0], (*sky[-1][1], 1)
for p, c in sky[1:-1]: e = el.new(p); e.color = (*c, 1)
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 6
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 4); l.new(tc.outputs['Generated'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], nz.inputs['Vector'])
cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.45 if ID == 'hero' else 0.52; cr.color_ramp.elements[1].position = 0.75; l.new(nz.outputs['Fac'], cr.inputs['Fac'])
cl = n.new('ShaderNodeMix'); cl.data_type = 'RGBA'; cl.blend_type = 'SCREEN'; l.new(cr.outputs['Color'], cl.inputs['Factor']); l.new(ramp.outputs['Color'], cl.inputs[6]); cl.inputs[7].default_value = (*cloud, 1)
l.new(cl.outputs[2], bg.inputs['Color']); bg.inputs['Strength'].default_value = 1.0
mist = wo.mist_settings; mist.start = 20; mist.depth = {'hero': 700, 'warrior': 500, 'machine': 420, 'monk': 2200}[ID]; mist.falloff = 'QUADRATIC'
def emitm(col, s): return mat('e', (0, 0, 0), emit=col, es=s)
if sun:
    d = Vector((math.sin(sun[0]), math.cos(sun[0]), math.sin(sun[1]))).normalized() * 5600
    sphere('sun', d, 90, emitm((1.0, 0.72, 0.4), 40))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, 0, 0); cam.rotation_euler = (math.radians(90), 0, 0)
c = cam.data; c.type = 'PANO'
try:
    c.panorama_type = 'EQUIRECTANGULAR'; c.longitude_min, c.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.latitude_min, c.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
except AttributeError:
    c.cycles.panorama_type = 'EQUIRECTANGULAR'; c.cycles.longitude_min, c.cycles.longitude_max = math.radians(LON[0]), math.radians(LON[1]); c.cycles.latitude_min, c.cycles.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
c.clip_end = 7000
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'None'
vl = sc.view_layers[0]; vl.use_pass_mist = True; vl.use_pass_emit = True; vl.use_pass_z = True
sc.use_nodes = True; t = sc.node_tree; [t.nodes.remove(x) for x in list(t.nodes)]
rl = t.nodes.new('CompositorNodeRLayers'); mix = t.nodes.new('CompositorNodeMixRGB'); mix.inputs[2].default_value = (*haze, 1)
gam = t.nodes.new('CompositorNodeMath'); gam.operation = 'MULTIPLY'; gam.inputs[1].default_value = 0.92
geo = t.nodes.new('CompositorNodeMath'); geo.operation = 'LESS_THAN'; geo.inputs[1].default_value = 5000; t.links.new(rl.outputs['Depth'], geo.inputs[0])
mm = t.nodes.new('CompositorNodeMath'); mm.operation = 'MULTIPLY'; t.links.new(rl.outputs['Mist'], mm.inputs[0]); t.links.new(geo.outputs[0], mm.inputs[1])
t.links.new(mm.outputs[0], gam.inputs[0]); t.links.new(gam.outputs[0], mix.inputs[0]); t.links.new(rl.outputs['Image'], mix.inputs[1])
fo = t.nodes.new('CompositorNodeOutputFile'); fo.base_path = OUT; fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '16'
fo.file_slots.clear(); fo.file_slots.new(f'{STATE}_img_'); fo.file_slots.new(f'{STATE}_emit_'); t.links.new(mix.outputs[0], fo.inputs[0])
em = t.nodes.new('CompositorNodeMixRGB'); em.inputs[2].default_value = (0, 0, 0, 1); t.links.new(gam.outputs[0], em.inputs[0]); t.links.new(rl.outputs['Emit'], em.inputs[1]); t.links.new(em.outputs[0], fo.inputs[1])
comp = t.nodes.new('CompositorNodeComposite'); t.links.new(mix.outputs[0], comp.inputs[0])
sc.render.filepath = f'{OUT}/{STATE}_preview.png'
bpy.ops.render.render(write_still=True)
print('backdrop done', ID, STATE)
