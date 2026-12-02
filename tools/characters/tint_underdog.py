"""The underdog's fabric and shoe textures, tinted on disk (glTF can't carry Blender colour nodes).
Run before finish.py: python3 tint_underdog.py <out>/tex"""
import sys, os, glob
from PIL import Image, ImageEnhance
A = os.path.expanduser('~/assets/acg/'); T = sys.argv[1].rstrip('/') + '/'; os.makedirs(T, exist_ok=True)
MH = os.path.expanduser('~/.config/blender/4.2/extensions/.user/user_default/mpfb/data/')
def tint(src, dst, rgb):
    im = ImageEnhance.Contrast(Image.open(src).convert('L')).enhance(1.15)
    Image.merge('RGB', [im.point(lambda v, c=c: int(min(255, v / 128 * c))) for c in rgb]).save(dst, quality=92)
tint(A + 'Fabric030/Fabric030_1K-JPG_Color.jpg', T + 'hoodie_col.jpg', (46, 48, 52))      # charcoal fleece
tint(A + 'Fabric082A/Fabric082A_1K-JPG_Color.jpg', T + 'joggers_col.jpg', (92, 94, 98))   # heather grey sweats
tint(A + 'Fabric082A/Fabric082A_1K-JPG_Color.jpg', T + 'wraps_col.jpg', (40, 150, 150))   # teal wraps, his colour
for a, n in (('Fabric030', 'hoodie'), ('Fabric082A', 'joggers'), ('Fabric082A', 'wraps')):
    Image.open(A + f'{a}/{a}_1K-JPG_NormalGL.jpg').save(T + f'{n}_nrm.jpg', quality=92); Image.open(A + f'{a}/{a}_1K-JPG_Roughness.jpg').save(T + f'{n}_rough.jpg', quality=92)
# black sneakers with light soles, from shoes06
im = Image.open(MH + 'clothes/shoes06/shoes06_diffuse.png').convert('RGB'); g = ImageEnhance.Color(im).enhance(0.0)
out = Image.new('RGB', im.size); o, s, gp = out.load(), im.load(), g.load()
for y in range(im.size[1]):
    for x in range(im.size[0]):
        r, gg, b = s[x, y]; l = gp[x, y][0]; v = int(l * (0.18 if max(0, b - max(r, gg)) / 255 > 0.08 else 0.9)); o[x, y] = (v, v, int(v * 1.02))
out.save(T + 'sneaker_col.jpg', quality=92)
# near-black hair, keeping the card alpha
h = Image.open(MH + 'hair/short02/short02_diffuse.png').convert('RGBA'); r, gg, b, a = h.split(); l = Image.merge('RGB', (r, gg, b)).convert('L')
d = l.point(lambda v: int(8 + v * 0.16)); Image.merge('RGBA', (d, d.point(lambda v: int(v * 0.92)), d.point(lambda v: int(v * 0.85)), a)).save(T + 'hair_col.png')
print('tinted', T)
