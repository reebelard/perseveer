"""Shrinks a glTF's textures for phones: every image to WebP, at most MAX px (colour) / MAX px (data), uris rewritten."""
import json, sys, os
from PIL import Image
gl, MAX = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1024
d = json.load(open(gl)); base = os.path.dirname(gl)
for im in d.get('images', []):
    u = im['uri']; p = os.path.join(base, u); I = Image.open(p)
    I = I.convert('RGBA') if I.mode in ('RGBA', 'LA', 'P') and 'opacity' in u.lower() or I.mode == 'RGBA' else I.convert('RGB')
    if max(I.size) > MAX: I = I.resize((MAX, MAX * I.size[1] // I.size[0]), Image.LANCZOS)
    nu = os.path.splitext(u)[0] + '.webp'; I.save(os.path.join(base, nu), 'WEBP', quality=80, method=6)
    if nu != u: os.remove(p)
    im['uri'] = nu; im['mimeType'] = 'image/webp'
json.dump(d, open(gl, 'w'))
print('shrunk', len(d.get('images', [])))
