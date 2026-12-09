import bpy, sys, json, random
from bl_ext.user_default.mpfb.services.targetservice import TargetService
random.seed(5); out = []
for k in range(40):
    m = {'gender': random.random(), 'age': 0.5, 'muscle': random.random(), 'weight': random.random(), 'proportions': random.random(), 'height': random.random(), 'cupsize': 0.5, 'firmness': 0.5}
    a, b = sorted([random.random(), random.random()]); m['race'] = {'african': a, 'asian': b - a, 'caucasian': 1 - b}
    if k < 4: m.update({'gender': [0, 1, 0.5, 1][k], 'muscle': [0, 1, 1, 0.5][k], 'weight': [1, 0, 0.5, 1][k], 'height': [0, 1, 0.5, 0.49][k], 'proportions': [0, 1, 0.5, 0.2][k]})
    out.append({'m': m, 'stack': TargetService.calculate_target_stack_from_macro_info_dict(m)})
json.dump(out, open(sys.argv[sys.argv.index('--') + 1], 'w'))
