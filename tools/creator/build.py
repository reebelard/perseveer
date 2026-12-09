"""Stage 3a, step 3: the creator's body data for the app (numpy only).

The model is linear, so it is exact: positions = base + sum(coefficient x delta), the same for the joints.
- MakeHuman's macros (race, gender, muscle, weight, height, proportions at age 25) are 96 targets whose coefficients
  are linear blends between neighbouring levels (macro_coeffs below; checked equal to MPFB's output in check_macro.py).
- Face and body modifiers are paired sliders (-1..1), left and right sides combined, stored sparse.
- The skeleton's joints are averages of base-mesh vertices (MPFB's rig file), so they move linearly too.
- Arms are swung down into Aura's rest pose with fixed per-bone rotations measured on the default human (as
  rerest.py does), which keeps everything linear. Checked against Blender's own re-rest of the default human.
Output: body.json (layout, bones, sliders) + body.bin (arrays). App axes: y up, x left-right, z forward (metres)."""
import json, sys, re, numpy as np
EX, DEF, OUT = 'ex', 'def', sys.argv[1] if len(sys.argv) > 1 else 'out'
import os; os.makedirs(OUT, exist_ok=True)
MP = '/root/.config/blender/4.2/extensions/user_default/mpfb/data/'
co = np.load(f'{EX}/co.npy').astype(np.float64); N = len(co)
TZ = np.load(f'{EX}/targets.npz'); tidx, tdel, toff, tnames = TZ['idx'], TZ['d'].astype(np.float64), TZ['off'], list(TZ['names'])
tid = {n: i for i, n in enumerate(tnames)}
def delta(i):
    d = np.zeros((N, 3)); a, b = toff[i], toff[i + 1]; d[tidx[a:b]] = tdel[a:b]; return d
LP = np.load(f'{EX}/lp.npz'); tri, tuv, mt, mb = LP['tri'], LP['tuv'], LP['mt'], LP['mb'].astype(np.float64)
L = len(mt)
W = json.load(open(f'{EX}/weights.json')); G = json.load(open(f'{EX}/groups.json'))
RIG = json.load(open(f'{EX}/rig.default.json')); REST = json.load(open(f'{DEF}/rest.json'))
OLD = json.load(open('/home/claude/chars2/oldrig_underdog.json')); OLD.pop('__heads', None)

# ------------------------------------------------------------------ MakeHuman's macro weighting
MACRO = json.load(open(MP + 'targets/macrodetails/macro.json'))['macrotargets']
def interp(name, v):
    out = []
    for p in MACRO[name]['parts']:
        lo, hi = p['lowest'], p['highest']
        if lo < v < hi:
            pct = (v - lo) / (hi - lo)
            if p['low']: out.append((p['low'], round(1 - pct, 4)))
            if p['high']: out.append((p['high'], round(pct, 4)))
    return out
def macro_coeffs(m):
    c = {}; comp = {k: interp(k, m[k]) for k in ('gender', 'age', 'muscle', 'weight', 'proportions', 'height')}
    for race, rv in m['race'].items():
        if rv <= 0.0001: continue
        for a, aw in comp['age']:
            for g, gw in comp['gender']: c[f'macrodetails/{race}-{g}-{a}'] = rv * gw * aw
    for g, gw in comp['gender']:
        for a, aw in comp['age']:
            for mu, mw in comp['muscle']:
                for w, ww in comp['weight']:
                    c[f'macrodetails/universal-{g}-{a}-{mu}-{w}'] = gw * aw * mw * ww
                    for h, hw in comp['height']: c[f'macrodetails/height/{g}-{a}-{mu}-{w}-{h}'] = gw * aw * mw * ww * hw
                    for p, pw in comp['proportions']: c[f'macrodetails/proportions/{g}-{a}-{mu}-{w}-{p}'] = gw * aw * mw * ww * pw
    return {k: v for k, v in c.items() if v > 0.01 and k in tid}   # MPFB's cutoff; age 25 has no 'old' share at this precision
DEFAULT = {'gender': 0.5, 'age': 0.5, 'muscle': 0.5, 'weight': 0.5, 'proportions': 0.5, 'height': 0.5, 'race': {'african': 1 / 3, 'asian': 1 / 3, 'caucasian': 1 / 3}}

# ------------------------------------------------------------------ joints: linear in the base-mesh vertices
bones = list(RIG.keys())
order = []; seen = set()
def visit(b):
    if b in seen: return
    p = RIG[b].get('parent')
    if p: visit(p)
    seen.add(b); order.append(b)
for b in bones: visit(b)
BI = {b: i for i, b in enumerate(order)}; B = len(order)
def pick(spec):
    s = spec['strategy']
    if s == 'CUBE': ids = [i for i, w in G[spec['cube_name']]]
    elif s == 'VERTEX': ids = [spec['vertex_index']]
    elif s == 'MEAN': ids = spec['vertex_indices']
    else: raise ValueError(s)
    return np.array(ids)
HEAD = [pick(RIG[b]['head']) for b in order]; TAIL = [pick(RIG[b]['tail']) for b in order]
def joints(X):  # (N,3) -> heads, tails (B,3)
    return np.array([X[i].mean(0) for i in HEAD]), np.array([X[i].mean(0) for i in TAIL])

# ------------------------------------------------------------------ default human, A-pose, and the arm swing
cdef = macro_coeffs(DEFAULT)
Xd = co.copy()
for n, w in cdef.items(): Xd += w * delta(tid[n])
Hd, Td = joints(Xd)
par = [BI[RIG[b]['parent']] if RIG[b].get('parent') else -1 for b in order]
ARM = re.compile(r'^(upperarm0[12]|lowerarm0[12]|wrist)\.[LR]$')
def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a.dot(b)
    if np.linalg.norm(v) < 1e-12: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K * (1 / (1 + c))
Q = np.zeros((B, 3, 3))
for i, b in enumerate(order):
    Qp = Q[par[i]] if par[i] >= 0 else np.eye(3)
    Q[i] = Qp
    if ARM.match(b) and b in OLD:
        cur = Qp @ (Td[i] - Hd[i]); want = np.array(OLD[b])[:, 1]
        Q[i] = rot_between(cur, want) @ Qp
def fk(H):  # A-pose heads -> re-rested heads (fixed swings)
    P = np.zeros_like(H)
    for i in range(B):
        P[i] = H[i] if par[i] < 0 else P[par[i]] + Q[par[i]] @ (H[i] - H[par[i]])
    return P
Pd = fk(Hd)
err = max(np.linalg.norm(Pd[i] - np.array(REST[b]['head'])) for i, b in enumerate(order))
print('re-rested joints vs Blender, max mm:', round(err * 1000, 3))

# ------------------------------------------------------------------ skin weights, high poly (normalised, as Blender's armature does)
wh = np.zeros((N, B))
for b, lst in W.items():
    for vi, w in lst: wh[vi, BI[b]] = w
s = wh.sum(1, keepdims=True); wh = np.divide(wh, s, out=np.zeros_like(wh), where=s > 0)
# validate the re-rest on the high-poly default body against Blender's evaluated mesh
used = LP['used']; EV = np.load(f'{DEF}/evaluated.npy').astype(np.float64)
Xu = Xd[used]; wu = wh[used]
Xr = np.zeros_like(Xu)
for i in range(B):
    nz = wu[:, i] > 0
    if nz.any(): Xr[nz] += wu[nz, i:i + 1] * ((Xu[nz] - Hd[i]) @ Q[i].T + Pd[i])
e = np.linalg.norm(Xr - EV, axis=1)
print('re-rested body vs Blender, mm: median', round(np.median(e) * 1000, 3), 'max', round(e.max() * 1000, 3))

# ------------------------------------------------------------------ the low-poly body: weights (top four), the linear map
wl = (wh[mt] * mb[:, :, None]).sum(1)
top = np.argsort(-wl, 1)[:, :4]; tw = np.take_along_axis(wl, top, 1); tw = tw / tw.sum(1, keepdims=True)
wl4 = np.zeros_like(wl); np.put_along_axis(wl4, top, tw, 1)
def lowpoly(X):  # (N,3) A-pose -> low-poly re-rested verts (L,3) and re-rested heads (B,3)
    H, _ = joints(X); P = fk(H); A = (X[mt] * mb[:, :, None]).sum(1)
    out = np.zeros((L, 3))
    for i in range(B):
        nz = wl4[:, i] > 0
        if nz.any(): out[nz] += wl4[nz, i:i + 1] * ((A[nz] - H[i]) @ Q[i].T + P[i])
    return out, P
def lin(D):  # the same map for a delta (no base): joints are linear, swings fixed
    return lowpoly(D)  # affine in X with zero offset terms: lowpoly(0) == 0, so lowpoly is linear

# ------------------------------------------------------------------ app axes: Blender (x, y, z) -> app (x, z, -y)
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], np.float64)
app = lambda X: X @ C.T
base_v, base_j = lowpoly(co); base_v, base_j = app(base_v), app(base_j)

# ------------------------------------------------------------------ targets in app space
def tdelta(names):
    D = np.zeros((N, 3))
    for n in names:
        if n in tid: D += delta(tid[n])
    v, j = lin(D); return app(v), app(j)
macro_names = [n for n in tnames if n.startswith('macrodetails/')]
mac_v, mac_j = [], []
for n in macro_names:
    v, j = tdelta([n]); mac_v.append(v); mac_j.append(j)
print('macro targets', len(macro_names))

TJ = json.load(open(MP + 'targets/target.json'))
GROUPS = ['head', 'forehead', 'eyebrows', 'eyes', 'nose', 'mouth', 'cheek', 'chin', 'ears', 'neck', 'torso', 'hip', 'arms', 'legs', 'stomach', 'buttocks', 'pelvis', 'hands', 'feet']
sliders = []
for g in GROUPS:
    for c in TJ[g]['categories']:
        op = c.get('opposites') or {}
        if c['has_left_and_right']: neg = [op.get('negative-left'), op.get('negative-right')]; pos = [op.get('positive-left'), op.get('positive-right')]
        else: neg = [op.get('negative-unsided')]; pos = [op.get('positive-unsided')]
        neg = [g + '/' + x for x in neg if x]; pos = [g + '/' + x for x in pos if x]
        if not neg and not pos: pos = [g + '/' + x for x in c['targets']]
        sliders.append({'id': c['name'], 'group': g, 'neg': neg, 'pos': pos})
print('sliders', len(sliders))

# ------------------------------------------------------------------ check the whole model on random looks against a direct evaluation
rng = np.random.default_rng(3)
worst = 0
for k in range(6):
    m = {'gender': rng.uniform(0, 1), 'age': 0.5, 'muscle': rng.uniform(0, 1), 'weight': rng.uniform(0, 1), 'proportions': rng.uniform(0, 1), 'height': rng.uniform(0, 1)}
    r = rng.dirichlet([1, 1, 1]); m['race'] = {'african': r[0], 'asian': r[1], 'caucasian': r[2]}
    cs = macro_coeffs(m); X = co.copy()
    for n, w in cs.items(): X += w * delta(tid[n])
    sv = {s['id']: rng.uniform(-1, 1) for s in rng.choice(sliders, 12, replace=False)}
    for s in sliders:
        v = sv.get(s['id'], 0)
        for n in (s['pos'] if v > 0 else s['neg']):
            if n in tid: X += abs(v) * delta(tid[n])
    ref_v, ref_j = lowpoly(X); ref_v, ref_j = app(ref_v), app(ref_j)
    v = base_v.copy(); j = base_j.copy()
    for n, w in cs.items(): i = macro_names.index(n); v += w * mac_v[i]; j += w * mac_j[i]
    for s in sliders:
        x = sv.get(s['id'], 0)
        if x: dv, dj = tdelta(s['pos'] if x > 0 else s['neg']); v += abs(x) * dv; j += abs(x) * dj
    worst = max(worst, np.abs(v - ref_v).max(), np.abs(j - ref_j).max())
print('model vs direct evaluation, max mm:', round(worst * 1000, 4))

# ------------------------------------------------------------------ pack: split vertices at UV seams; int16 deltas
corner = {}; split_src, split_uv, idx = [], [], np.zeros_like(tri)
for f in range(len(tri)):
    for k in range(3):
        key = (int(tri[f, k]), round(float(tuv[f, k, 0]), 5), round(float(tuv[f, k, 1]), 5))
        if key not in corner: corner[key] = len(split_src); split_src.append(key[0]); split_uv.append(key[1:])
        idx[f, k] = corner[key]
split_src = np.array(split_src, np.uint16); split_uv = np.array(split_uv, np.float32)
print('verts', L, 'after splitting at seams', len(split_src), 'tris', len(tri))
buf = bytearray(); layout = {}
def put(name, arr):
    global buf
    while len(buf) % 4: buf += b'\0'
    a = np.ascontiguousarray(arr); layout[name] = [len(buf), a.dtype.str, list(a.shape)]; buf += a.tobytes()
put('base', base_v.astype(np.float32)); put('joints', base_j.astype(np.float32))
put('weld', split_src); put('uv', split_uv); put('index', idx.astype(np.uint16))
put('skinIndex', top.astype(np.uint8)); put('skinWeight', np.round(tw * 255).astype(np.uint8))
targets = []
def put_target(name, v, j, sparse):
    q = max(np.abs(v).max(), 1e-9) / 32767
    if sparse:
        nz = np.nonzero(np.abs(v).max(1) > 2e-5)[0]
        put(f't{len(targets)}i', nz.astype(np.uint16)); put(f't{len(targets)}d', np.round(v[nz] / q).astype(np.int16))
    else: put(f't{len(targets)}d', np.round(v / q).astype(np.int16))
    jn = np.nonzero(np.abs(j).max(1) > 1e-6)[0]
    put(f't{len(targets)}ji', jn.astype(np.uint8)); put(f't{len(targets)}jd', j[jn].astype(np.float32))
    targets.append({'n': name, 'q': q, 's': bool(sparse)})
for n, v, j in zip(macro_names, mac_v, mac_j): put_target(n, v, j, False)
out_sliders = []
for s in sliders:
    rec = {'id': s['id'], 'g': s['group']}
    for side in ('neg', 'pos'):
        if s[side]:
            v, j = tdelta(s[side])
            if np.abs(v).max() < 1e-6: continue
            rec[side] = len(targets); put_target(s['id'] + ':' + side, v, j, True)
    if 'neg' in rec or 'pos' in rec: out_sliders.append(rec)
# bones: rest frames from Blender's re-rested default human (Aura's orientations), in app axes
bl = []
for i, b in enumerate(order):
    R = C @ np.array(REST[b]['R'])          # the bone's own axes, written in app axes (as the GLB exporter does)
    bl.append({'n': b.replace('.', ''), 'p': par[i], 'R': R.round(7).tolist()})
meta = {'v': 1, 'verts': int(L), 'split': int(len(split_src)), 'tris': int(len(tri)), 'bones': bl, 'layout': layout, 'targets': targets,
        'macro': macro_names, 'sliders': out_sliders}
json.dump(meta, open(f'{OUT}/body.json', 'w'), separators=(',', ':'))
open(f'{OUT}/body.bin', 'wb').write(bytes(buf))
print('wrote', len(buf) // 1024, 'KB bin,', os.path.getsize(f'{OUT}/body.json') // 1024, 'KB json,', len(out_sliders), 'sliders')
