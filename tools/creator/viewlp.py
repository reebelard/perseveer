"""Renders the low-poly body (wireframe over solid) from the lp.npz written by lowpoly.py, at its mapped positions."""
import bpy, sys, numpy as np, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; EX, OUT = argv[0], argv[1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
d = np.load(EX + '/lp.npz'); co = np.load(EX + '/co.npy')
P = (co[d['mt']] * d['mb'][:, :, None]).sum(1) if 'snap' in argv else d['lv']
me = bpy.data.meshes.new('lp'); me.from_pydata([tuple(p) for p in P], [], [tuple(t) for t in d['tri']])
ob = bpy.data.objects.new('lp', me); bpy.context.scene.collection.objects.link(ob)
w = ob.modifiers.new('w', 'WIREFRAME'); w.thickness = 0.0006; w.use_replace = False
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
def shot(tag, at, dist, lens, ang=0, w=500, h=500):
    a = math.radians(ang); cam.location = (at[0] + dist * math.sin(a), at[1] - dist * math.cos(a), at[2]); cam.data.lens = lens
    cam.rotation_euler = (Vector(at) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.filepath = f'{OUT}_{tag}.png'; bpy.ops.render.render(write_still=True)
zt = P[:, 2].max()
shot('full', (0, 0, 0.88), 4.2, 35, 20, 400, 700)
shot('face', (0, 0, zt - 0.11), 0.7, 50, 25)
hand = P[np.argmax(P[:, 0])]
shot('hand', tuple(hand - np.array([0.06, 0, 0])), 0.45, 50, 0)
