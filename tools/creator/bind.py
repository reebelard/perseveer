"""Stage 3b: ties every vertex of a piece to the body, so it follows any shape the creator makes.
- Eyes are rigid, each riding its eye bone's joint (which moves with the face sliders).
- Everything else (brows, lashes, clothes, hair) is bound like MakeHuman's own clothes: to the nearest body triangle,
  as barycentric weights plus an offset in that triangle's frame; skin weights come from the same triangle.
- Clothes list the body triangles they cover, which the app hides while they're worn.
Run: python3 bind.py <px dir> <body dir> <out dir> <items.json>"""
import json, sys, os, numpy as np
from PIL import Image
PX, BODY, OUT, ITEMS = sys.argv[1:5]; os.makedirs(OUT, exist_ok=True)
items = json.load(open(ITEMS))
meta = json.load(open(f'{BODY}/body.json')); buf = open(f'{BODY}/body.bin', 'rb').read()
def view(name):
    off, dt, sh = meta['layout'][name]; return np.frombuffer(buf, dt, int(np.prod(sh)), off).reshape(sh)
# the default body (as the app shapes it): base + macro targets at their default weights
sys.argv = ['x', '/tmp/_unused']
ns = {}; exec(open('build.py').read().split('# ------------------------------------------------------------------ joints')[0], ns)
cdef = ns['macro_coeffs'](ns['DEFAULT'])
V = view('base').astype(np.float64).copy(); J = view('joints').astype(np.float64).copy()
for k, t in enumerate(meta['targets']):
    if t['n'] not in cdef: continue
    w = cdef[t['n']]; V += w * view(f't{k}d').astype(np.float64) * t['q']
    ji = view(f't{k}ji'); J[ji] += w * view(f't{k}jd')
lo = V[:, 1].min(); V[:, 1] -= lo; J[:, 1] -= lo
weld = view('weld'); IDX = view('index'); TRI = weld[IDX]                     # body triangles on welded vertices
SI, SW = view('skinIndex'), view('skinWeight').astype(np.float64) / 255
bones = [b['n'] for b in meta['bones']]
LP = np.load('ex/lp.npz'); mt = LP['mt']

def closest(P, A, B, Cc):
    """closest points on triangles (A,B,C: (T,3)) for points P (N,3): best triangle, barycentric (v,w), point"""
    best = np.full(len(P), np.inf); bt = np.zeros(len(P), int); bv = np.zeros(len(P)); bw = np.zeros(len(P)); bq = np.zeros((len(P), 3))
    ab, ac = B - A, Cc - A
    for s in range(0, len(P), 256):
        p = P[s:s + 256, None, :]
        ap = p - A; d1 = (ab * ap).sum(-1); d2 = (ac * ap).sum(-1)
        bp = p - B; d3 = (ab * bp).sum(-1); d4 = (ac * bp).sum(-1)
        cp = p - Cc; d5 = (ab * cp).sum(-1); d6 = (ac * cp).sum(-1)
        va = d3 * d6 - d5 * d4; vb = d5 * d2 - d1 * d6; vc = d1 * d4 - d3 * d2
        den = va + vb + vc; den = np.where(np.abs(den) < 1e-20, 1e-20, den)
        v = vb / den; w = vc / den
        # regions outside the face: clamp onto the edges/vertices (Ericson, Real-Time Collision Detection 5.1.5)
        m = d1 <= 0; m &= d2 <= 0; v = np.where(m, 0, v); w = np.where(m, 0, w)
        m2 = (d3 >= 0) & (d4 <= d3); v = np.where(m2, 1, v); w = np.where(m2, 0, w)
        m3 = (d6 >= 0) & (d5 <= d6); v = np.where(m3, 0, v); w = np.where(m3, 1, w)
        m4 = (vc <= 0) & (d1 >= 0) & (d3 <= 0) & ~(m | m2 | m3); t = np.where(m4, d1 / np.where(d1 - d3 == 0, 1, d1 - d3), 0); v = np.where(m4, t, v); w = np.where(m4, 0, w)
        m5 = (vb <= 0) & (d2 >= 0) & (d6 <= 0) & ~(m | m2 | m3 | m4); t = np.where(m5, d2 / np.where(d2 - d6 == 0, 1, d2 - d6), 0); v = np.where(m5, 0, v); w = np.where(m5, t, w)
        m6 = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0) & ~(m | m2 | m3 | m4 | m5)
        t = np.where(m6, (d4 - d3) / np.where((d4 - d3) + (d5 - d6) == 0, 1, (d4 - d3) + (d5 - d6)), 0); v = np.where(m6, 1 - t, v); w = np.where(m6, t, w)
        q = A + v[..., None] * ab + w[..., None] * ac
        dist = np.linalg.norm(p - q, axis=-1); k = dist.argmin(1); r = np.arange(len(k))
        best[s:s + 256] = dist[r, k]; bt[s:s + 256] = k; bv[s:s + 256] = v[r, k]; bw[s:s + 256] = w[r, k]; bq[s:s + 256] = q[r, k]
    return bt, bv, bw, bq, best
def frames(A, B, Cc):
    t = B - A; t /= np.linalg.norm(t, axis=1, keepdims=True)
    n = np.cross(B - A, Cc - A); n /= np.linalg.norm(n, axis=1, keepdims=True)
    return t, np.cross(n, t), n

A, Bv, Cv = V[TRI[:, 0]], V[TRI[:, 1]], V[TRI[:, 2]]
manifest = []
for it in items:
    d = np.load(f"{PX}/{it['id']}.npz"); P = d['P'].astype(np.float64); tri = d['tri']; uvc = d['uv']
    # split at UV seams, as the body does
    key = {}; src, uvs, idx = [], [], np.zeros_like(tri)
    for f in range(len(tri)):
        for k in range(3):
            kk = (int(tri[f, k]), round(float(uvc[f, k, 0]), 5), round(float(uvc[f, k, 1]), 5))
            if kk not in key: key[kk] = len(src); src.append(kk[0]); uvs.append(kk[1:])
            idx[f, k] = key[kk]
    src = np.array(src); uvs = np.array(uvs, np.float32); Pn = P[src]
    rec = {'id': it['id'], 'kind': it['kind'], 'verts': int(len(src)), 'tris': int(len(tri))}
    lay = {}; out = bytearray()
    def put(name, a):
        global out
        while len(out) % 4: out += b'\0'
        a = np.ascontiguousarray(a); lay[name] = [len(out), a.dtype.str, list(a.shape)]; out += a.tobytes()
    put('uv', uvs); put('index', idx.astype(np.uint16))
    if it['kind'] == 'eyes':
        # each eye rides its own eye bone's joint
        jl, jr = J[bones.index('eyeL')], J[bones.index('eyeR')]
        side = np.where(np.linalg.norm(Pn - jl, axis=1) < np.linalg.norm(Pn - jr, axis=1), bones.index('eyeL'), bones.index('eyeR'))
        rel = Pn - J[side]
        put('rel', rel.astype(np.float32)); put('bone', side.astype(np.uint8)); rec['rigid'] = True
        print(it['id'], 'eyes: offset from joint, mm, max', round(np.linalg.norm(rel, axis=1).max() * 1000, 1))
    else:
        bt, bv, bw, bq, dist = closest(Pn, A, Bv, Cv)
        t, b, n = frames(A[bt], Bv[bt], Cv[bt])
        off = Pn - bq; o = np.stack([(off * t).sum(1), (off * b).sum(1), (off * n).sum(1)], 1)
        # skin weights from the bound triangle's corners
        wv = np.zeros((len(Pn), len(bones)))
        for c, bary in ((0, 1 - bv - bw), (1, bv), (2, bw)):
            vi = TRI[bt, c]
            for k in range(4): np.add.at(wv, (np.arange(len(Pn)), SI[vi, k]), bary * SW[vi, k])
        top = np.argsort(-wv, 1)[:, :4]; tw = np.take_along_axis(wv, top, 1); tw /= tw.sum(1, keepdims=True)
        put('tri', bt.astype(np.uint16)); put('bary', np.stack([bv, bw], 1).astype(np.float32)); put('off', o.astype(np.float32))
        put('skinIndex', top.astype(np.uint8)); put('skinWeight', np.round(tw * 255).astype(np.uint8))
        print(it['id'], 'bound: distance to body mm median', round(np.median(dist) * 1000, 1), 'max', round(dist.max() * 1000, 1))
    # the body triangles it covers (all three corners under it)
    dele = set(d['dele'].tolist())
    if dele:
        hv = np.array([all(int(x) in dele for x in mt[i]) for i in range(len(mt))])
        hide = np.nonzero(hv[TRI].all(1))[0]
        put('hide', hide.astype(np.uint16)); rec['hides'] = int(len(hide))
    rec['layout'] = lay
    # the texture, small (PS2-era sizes), with alpha where the piece needs it
    tex = str(d['tex'])
    if tex and os.path.exists(tex):
        im = Image.open(tex); alpha = it['kind'] in ('eyebrows', 'eyelashes', 'hair') and im.mode in ('RGBA', 'LA', 'P')
        size = {'eyes': 128, 'eyebrows': 256, 'eyelashes': 128, 'hair': 256}.get(it['kind'], 512)
        im = im.convert('RGBA' if alpha else 'RGB'); im.thumbnail((size, size), Image.LANCZOS)
        if it['kind'] in ('hair', 'eyebrows', 'eyelashes'):
            # grey, so the creator's hair colour tints it: luminance scaled to an average of 0.6 where it's opaque
            a = np.asarray(im, np.float32) / 255; lum = (a[..., :3] ** 2.2 @ np.array([0.2126, 0.7152, 0.0722]))
            op = a[..., 3] > 0.5 if a.shape[-1] == 4 else np.ones(lum.shape, bool)
            g = np.clip(lum / max(1e-4, lum[op].mean()) * 0.6, 0, 1) ** (1 / 2.2)
            a[..., :3] = g[..., None]; im = Image.fromarray((a * 255 + 0.5).astype(np.uint8), im.mode); rec['tint'] = True
        im.save(f"{OUT}/{it['id']}.webp", 'WEBP', quality=88, lossless=False); rec['tex'] = f"{it['id']}.webp"; rec['alpha'] = bool(alpha)
        if it['kind'] == 'eyes':
            # every iris colour MakeHuman ships, as alternatives
            E = '/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/eyes/materials/'
            rec['irises'] = []
            for f in sorted(os.listdir(E)):
                if not f.endswith('_eye.png'): continue
                c = f[:-len('_eye.png')]; e = Image.open(E + f).convert('RGB'); e.thumbnail((size, size), Image.LANCZOS)
                e.save(f"{OUT}/eyes_{c}.webp", 'WEBP', quality=90); rec['irises'].append(c)
    json.dump(rec, open(f"{OUT}/{it['id']}.json", 'w'), separators=(',', ':')); open(f"{OUT}/{it['id']}.bin", 'wb').write(bytes(out))
    manifest.append({'id': it['id'], 'kind': it['kind']})
    print(' ->', it['id'], len(out) // 1024, 'KB', rec.get('hides', 0), 'body tris hidden')
