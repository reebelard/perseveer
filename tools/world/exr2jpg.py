"""Converts a backdrop's emission pass (linear EXR) to a display JPEG for the app (Standard view, no AgX)."""
import bpy, sys
src, dst = sys.argv[sys.argv.index('--') + 1:]
im = bpy.data.images.load(src); sc = bpy.context.scene
sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
im.save_render(dst, scene=sc); print('saved', dst)
