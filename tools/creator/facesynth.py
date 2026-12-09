"""Stage 3d test fixtures: faces with known sliders, rendered by the app at three angles (front, left, right), with
MediaPipe's landmarks for each, so the photo fit (fit.ts) can be tested against the truth.
Run: python3 facesynth.py <app url> <model.task> <out.json>"""
import asyncio, sys, json, random, numpy as np, urllib.parse
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from playwright.async_api import async_playwright
URL, MODEL, OUT = sys.argv[1:4]
EXTRA = sys.argv[4] if len(sys.argv) > 4 else ''   # more render options, e.g. 'persp=0.45&light=side'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODEL), num_faces=1))
SL = ['head-square', 'head-round', 'head-scale-horiz-decr-incr', 'chin-bones-decr-incr', 'chin-prominent-decr-incr', 'chin-width-decr-incr', 'cheek-bones-decr-incr', 'cheek-volume-decr-incr',
      'eye-scale-decr-incr', 'eye-trans-in-out', 'eye-trans-down-up', 'nose-scale-horiz-decr-incr', 'nose-scale-vert-decr-incr', 'nose-hump-decr-incr', 'mouth-scale-horiz-decr-incr',
      'mouth-upperlip-volume-decr-incr', 'mouth-lowerlip-volume-decr-incr', 'ear-scale-decr-incr', 'forehead-scale-vert-decr-incr', 'eyebrows-trans-down-up']
random.seed(11); cases = []
for k in range(4):
    s = {x: round(random.uniform(-0.7, 0.7), 2) for x in random.sample(SL, 12)}
    for one in ('head-square', 'head-round'):
        if one in s: s[one] = abs(s[one])
    cases.append({'s': s, 'g': [0.9, 0.2, 0.6, 1.0][k]})
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS); pg = await b.new_page(viewport={'width': 1024, 'height': 1024})
        out = []
        for c in cases:
            views = []
            for yaw in (0, 0.55, -0.55):
                q = urllib.parse.urlencode({'s': json.dumps(c['s']), 'g': c['g'], 'yaw': yaw})
                await pg.goto(URL + '?bodytest&facemap&' + q + ('&' + EXTRA if EXTRA else '')); await pg.wait_for_function('window.__facemap', timeout=120000); await pg.wait_for_timeout(800)
                await pg.screenshot(path='/tmp/fs.png'); r = det.detect(mp.Image.create_from_file('/tmp/fs.png'))
                if not r.face_landmarks: print('no face', c, yaw); views.append(None); continue
                views.append({'yaw': yaw, 'w': 1024, 'h': 1024, 'lm': [[round(p.x * 1024, 2), round(p.y * 1024, 2), round(p.z * 1024, 2)] for p in r.face_landmarks[0]]})
            out.append({**c, 'views': views}); print('case', len(out), [v is not None for v in views])
        json.dump(out, open(OUT, 'w'), separators=(',', ':'))
        await b.close()
asyncio.run(main())
