# Rebuilt worlds (direction C)

Each rebuilt world is two things, both made in Blender 4.2 LTS (free) from CC0 assets:

1. **The near set** (`nearset_<id>.py`): what the character stands on and next to, modelled and textured with
   ambientCG materials and Poly Haven models, with ambient occlusion baked into the floor. Exported as glTF
   (`export_set.py`), then every texture shrunk to WebP at 1024 px (`shrink.py`).
2. **The backdrop** (`backdrop_<id>.py`): the far world, rendered once with Cycles as a wide panorama slice
   (longitude -100..100°, latitude -14..36°) in two light states (night, dusk). The emission pass (lit windows)
   is saved alongside, so the app can brighten them with the music (`exr2jpg.py`).

The app (`src/lib/world/envs.ts`) puts the backdrop on a big sphere and lights the set with it (PMREM), and keeps
every music reaction live on top: rain, the bag's swing, the sign, the windows, the light.

```
B=/opt/blender/blender-4.2.9-linux-x64/blender
$B -b --python tools/world/nearset_underdog.py -- out/ud
$B -b out/ud/set.blend --python tools/world/export_set.py -- out/ud && python3 tools/world/shrink.py out/ud/set.gltf 1024
$B -b --python tools/world/backdrop_underdog.py -- out/bd night 4800 24     # ~6 min on 2 CPU cores
$B -b --python tools/world/backdrop_underdog.py -- out/bd dusk 4800 24
# night_preview.png -> night.jpg; night_emit_0001.exr -> night-win.jpg (exr2jpg.py); same for dusk
```
Asset folders the scripts read: `~/assets/acg/<id>/` (ambientCG 1K/2K JPG zips, unzipped) and
`~/assets/ph/<id>/` (Poly Haven glTF 1k). All CC0; listed in RESOURCES.md.

## First Light (terrace before dawn)

```
$B -b --python tools/world/nearset_firstlight.py -- out/fl
$B -b out/fl/set.blend --python tools/world/export_set.py -- out/fl && python3 tools/world/shrink.py out/fl/set.gltf 1024
$B -b --python tools/world/backdrop_firstlight.py -- out/flbd night 3600 16   # ~4.5 min each on 2 CPU cores
$B -b --python tools/world/backdrop_firstlight.py -- out/flbd dusk 3600 16
```
The two backdrop states are pre-dawn indigo (`night`) and sunrise (`dusk`); the app mixes them by how much of the day
is done, and the rare celebration brings the sun up on the drop. The city is built in chunks of ~12k faces: bmesh
operators slow down as a mesh grows, and one big mesh took over 20 minutes.

## The hero, silent warrior, machine and monk (direction C, far view)

Their near sets stay live in code (columns, bamboo, the gate, the hangar bays, the bell: all answer the music) and now
carry CC0 surfaces from ambientCG (`public/world/tex/`, 512 px WebP: rock, ground, paving, planks, bamboo, metal). The far
view is one Cycles panorama per world in two states, from `backdrop_world.py`:

```
for id in hero warrior machine monk; do for st in night dusk; do
  $B -b --python tools/world/backdrop_world.py -- $id out/bd_$id $st 3000 12      # about 1 to 3 min each
done; done
```
hero: storm (night) breaking to gold (dusk) as the day fills · warrior: night to blue hour, by the real hour ·
machine: the hall's work lights come up as the day fills · monk: blue before dawn to sunrise as the day fills.
