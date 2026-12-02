"""First Light's textures, tinted on disk: brown skin from the CC0 young male skin, near-black hair, black training
fabrics (ambientCG, CC0) and worn grey running shoes. Run before finish.py: python3 tint_firstlight.py <out>/tex"""
import sys, os
from PIL import Image, ImageEnhance
A = '/home/claude/assets/acg/'; T = sys.argv[1].rstrip('/') + '/'; os.makedirs(T, exist_ok=True)
MH = '/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/'
def tint(src, dst, rgb, contrast=1.15):
    im = ImageEnhance.Contrast(Image.open(src).convert('L')).enhance(contrast)
    Image.merge('RGB', [im.point(lambda v, c=c: int(min(255, v / 128 * c))) for c in rgb]).save(dst, quality=92)
tint(A + 'Fabric082A/Fabric082A_1K-JPG_Color.jpg', T + 'top_col.jpg', (26, 27, 30))      # black long-sleeve training top
tint(A + 'Fabric082A/Fabric082A_1K-JPG_Color.jpg', T + 'tights_col.jpg', (22, 22, 25))   # black tights
tint(A + 'Fabric070/Fabric070_1K-JPG_Color.jpg', T + 'shorts_col.jpg', (40, 41, 44))     # charcoal running shorts
for a, n in (('Fabric082A', 'top'), ('Fabric082A', 'tights'), ('Fabric070', 'shorts')):
    Image.open(A + f'{a}/{a}_1K-JPG_NormalGL.jpg').save(T + f'{n}_nrm.jpg', quality=92); Image.open(A + f'{a}/{a}_1K-JPG_Roughness.jpg').save(T + f'{n}_rough.jpg', quality=92)
# skin: the CC0 light male skin re-toned to a warm medium brown, keeping its detail (pores, lips, stubble shadow)
sk = Image.open(MH + 'skins/young_caucasian_male/young_lightskinned_male_diffuse.png').convert('RGB')
l = ImageEnhance.Contrast(sk.convert('L')).enhance(1.1); mean = sum(i * c for i, c in enumerate(l.histogram())) / (l.size[0] * l.size[1])
tone = (132, 88, 63)
Image.merge('RGB', [l.point(lambda v, c=c: int(min(255, v / mean * c))) for c in tone]).save(T + 'skin_col.png')
# near-black hair, keeping the card alpha
h = Image.open(MH + 'hair/short02/short02_diffuse.png').convert('RGBA'); r, g, b, a = h.split(); lh = Image.merge('RGB', (r, g, b)).convert('L')
d = lh.point(lambda v: int(10 + v * 0.14)); Image.merge('RGBA', (d, d.point(lambda v: int(v * 0.93)), d.point(lambda v: int(v * 0.86)), a)).save(T + 'hair_col.png')
# worn grey running shoes, from shoes06
im = Image.open(MH + 'clothes/shoes06/shoes06_diffuse.png').convert('RGB'); g = ImageEnhance.Color(im).enhance(0.0)
out = Image.new('RGB', im.size); o, s, gp = out.load(), im.load(), g.load()
for y in range(im.size[1]):
    for x in range(im.size[0]):
        r, gg, b = s[x, y]; v = gp[x, y][0]; accent = max(0, b - max(r, gg)) / 255 > 0.08
        o[x, y] = (int(v * 0.30), int(v * 0.32), int(v * 0.36)) if accent else (int(v * 0.62), int(v * 0.62), int(v * 0.64))
out.save(T + 'sneaker_col.jpg', quality=92)
print('tinted', T)
