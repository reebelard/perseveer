import bpy, sys
OUT = sys.argv[sys.argv.index('--') + 1]
ao = bpy.data.images.get('roof_ao'); ao.filepath = OUT + '/roof_ao.png'; ao.source = 'FILE'; ao.reload()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT + '/set.gltf', export_format='GLTF_SEPARATE', use_selection=True, export_apply=True, export_image_format='AUTO', export_texture_dir='tex', export_yup=True, export_lights=False, export_cameras=False)
print('exported')
