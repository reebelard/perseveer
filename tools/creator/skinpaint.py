"""Stage 3b: the creator's skin bases. Each is a CC0 MakeHuman skin turned into detail only (its colour divided by its
own average, so tone and undertone come from the creator's sliders), with the baked soft light and occlusion painted in,
at the PS2 size (512). Also writes the masks texture (R: scalp under short hair, G: stubble).
Run: python3 skinpaint.py <bake dir> <out dir>"""
import sys, os, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
BK, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
S = '/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/skins/'
BASES = [('fine', 'young_caucasian_female/young_lightskinned_female_diffuse.png'), ('even', 'young_asian_male/young_lightskinned_male_diffuse3.png'),
         ('deep', 'young_african_male/young_darkskinned_male_diffuse.png'), ('freckled', 'toigo_light_skin_female_freckles/young_lightskinned_female_diffuse_freckles.png'),
         ('weathered', 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png'), ('rugged', 'middleage_african_male/middleage_darkskinned_male_diffuse.png')]
K = 1.7     # the app multiplies the tone by this: detail maps sit around 1/K so they have room above
lin = lambda a: np.power(a, 2.2); srgb = lambda a: np.power(np.clip(a, 0, 1), 1 / 2.2)
light = np.load(f'{BK}/light.npy'); mask = np.load(f'{BK}/mask.npy')
valid = light[..., :3].sum(-1) > 1e-4
Lm = light[..., :3].mean(-1); top = np.percentile(Lm[valid], 98)
shade = (0.58 + 0.42 * np.clip(Lm / top, 0, 1.1))[..., None]
# the masks: soft-edged, small
scalp = ndimage.gaussian_filter(np.clip(mask[..., 0], 0, 1), 2); beard = ndimage.gaussian_filter(np.clip(mask[..., 1], 0, 1), 6)
m = np.stack([scalp, beard, np.zeros_like(scalp)], -1)
Image.fromarray((np.clip(m, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((256, 256), Image.LANCZOS).save(f'{OUT}/masks.webp', 'WEBP', quality=92)
out = []
for name, path in BASES:
    a = lin(np.asarray(Image.open(S + path).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255)
    # its own average colour, over the skin (not lips, eyes or nails: those keep their relative colour)
    mean = np.median(a[valid], axis=0)
    detail = a / mean                                   # 1.0 = this skin's average; lips redder, creases darker
    # keep the detail gentle at the PS2 size, and no stronger than the period's painted skins
    detail = 1 + 0.85 * (detail - 1)
    rgb = detail * shade / K
    rgb = np.where(valid[..., None], rgb, ndimage.gaussian_filter(rgb, (3, 3, 0)))
    im = Image.fromarray((srgb(rgb) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1, percent=40, threshold=1))
    im.save(f'{OUT}/skin_{name}.webp', 'WEBP', quality=90); out.append(name)
    print('skin', name, 'clipped', round(float((rgb > 1).mean() * 100), 2), '%')
json.dump({'bases': out, 'k': K}, open(f'{OUT}/skins.json', 'w'))
