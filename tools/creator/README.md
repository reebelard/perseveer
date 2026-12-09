# Creator body pipeline

Builds `public/creator/body.{json,bin}`: one low-poly MakeHuman body (CC0 data, via MPFB 2 in Blender 4.2) whose
shape is linear in the creator's sliders, with a skeleton that re-fits to every shape. Paths in the scripts point at
the build machine's Blender and MPFB install; adjust them to rebuild.

1. `blender -b --python extract.py -- ex` — the raw base mesh, body faces and UVs, the default rig's weights, and
   every macro (age 25) and face/body modifier target as sparse deltas.
2. `blender -b --python lowpoly.py -- ex 4400 0.015` — decimates the body once (face kept densest, hands next) and
   ties each low-poly vertex to a point on the high-poly surface.
3. `blender -b --python mpfb_build.py -- recipe_default.json def`, then
   `blender -b def/base.blend --python rerest.py -- oldrig_underdog.json def/base_r.blend`, then
   `blender -b def/base_r.blend --python dumprig.py -- def` — the default human re-rested into Aura's rig
   (arms down, the app's bone orientations), used to check step 4.
4. `python3 build.py out` — packs everything for the app and checks: joints and body against Blender's re-rest,
   the linear model against a direct evaluation. `check_macro.py` checks the macro weights against MPFB.

## Your face from photos (stage 3d)

The app reads photos with MediaPipe's Face Landmarker (on the device; `src/lib/creator/photo/`), fits the face
sliders to its 478 points and paints the face from the photos. Two scripts here make the data that needs:

- `python3 facemap.py <app url> <face_landmarker.task> ../../public/creator/facemap.json` — renders the default face
  (`?bodytest&facemap`) turned to seven angles, runs MediaPipe on each render and raycasts every point onto the body:
  a triangle and barycentric weights per point per angle (the points slide over a turning face, so the fit blends the
  two angles nearest a photo's).
- `python3 facesynth.py <app url> <face_landmarker.task> ../../src/lib/creator/photo.fixture.json 'persp=0.45&light=side'`
  — test faces with known sliders, rendered at three angles with a phone's perspective and a side light, with
  MediaPipe's points for each (`fit.test.ts` checks the fit gets closer to the true face).

Both need `pip install mediapipe playwright` and the app built and served.

