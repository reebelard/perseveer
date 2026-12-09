"""Stage 3d: where each of MediaPipe's 478 face landmarks sits on the creator's body. The app renders its default face
(?facemap) turned to several angles; MediaPipe finds the landmarks in each render; the app raycasts each one onto the
body and returns a triangle and barycentric weights. MediaPipe's points slide over the face as the head turns (the
outline follows the silhouette), so there is one map per angle, and the fit blends the two nearest a photo's angle.
A landmark that misses the body at an angle (off the silhouette) takes its place from the next angle toward the front.
Output: public/creator/facemap.json: { n, yaws, maps }.
Run: python3 facemap.py <app url> <model.task> <out.json>"""
import asyncio, sys, json, numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
from playwright.async_api import async_playwright
URL, MODEL, OUT = sys.argv[1:4]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODEL), num_faces=1, output_face_blendshapes=False))
YAWS = [-0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS); pg = await b.new_page(viewport={'width': 1024, 'height': 1024})
        maps = {}
        for yaw in sorted(YAWS, key=abs):
            await pg.goto(URL + f'?bodytest&facemap&yaw={yaw}'); await pg.wait_for_function('window.__facemap', timeout=120000); await pg.wait_for_timeout(1500)
            shot = f'/home/claude/creator/face/yaw{yaw:+.1f}.png'; await pg.screenshot(path=shot)
            r = det.detect(mp.Image.create_from_file(shot))
            if not r.face_landmarks: print('no face found at', yaw); return
            lm = np.array([[p.x * 1024, p.y * 1024] for p in r.face_landmarks[0]])
            hits = await pg.evaluate('(pts) => window.__facemap.raycast(pts)', lm.tolist())
            # a miss takes the place found at the angle one step toward the front
            inner = 0.0 if yaw == 0 else round(yaw - 0.3 * np.sign(yaw), 1)
            miss = [i for i, h in enumerate(hits) if h is None]
            for i in miss: hits[i] = maps[inner][i] if yaw != 0 else None
            maps[yaw] = hits
            print('yaw', yaw, 'landmarks', len(lm), 'missed', len(miss))
            from PIL import Image, ImageDraw
            im = Image.open(shot).convert('RGB'); d = ImageDraw.Draw(im)
            for i, (x, y) in enumerate(lm): d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(40, 40, 255) if i in miss else (255, 40, 40))
            im.save(shot.replace('.png', '_lm.png'))
        json.dump({'n': 478, 'yaws': YAWS, 'maps': [maps[y] for y in YAWS]}, open(OUT, 'w'), separators=(',', ':'))
        await b.close()
asyncio.run(main())
