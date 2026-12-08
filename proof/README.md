# Stage 0: phone proof

Not part of the app. One page that renders the heaviest scene the new plan needs and measures every frame, so the
technology decision is made on real devices (the plan's stage 0 gate).

- The scene: the creator base (MakeHuman/MPFB, CC0) with 60 live shape targets, on Aura's rig, playing two of the
  app's captured clips; a grown world with displaced Poly Haven terrain, scanned boulders (decimated to a phone level
  of detail), 2,400 grass tufts, fire, fireflies, shadows, bloom and depth of field; three.js r187.
- The run: display rate, World on High, World on Balanced, Creator close-up, Celebration move. Each phase records
  every frame after a warm-up and reports fps, p50, p95, p99, max and the share of frames over 33 ms.
- The gate: World on High with 95% of frames within 17.5 ms and under 0.5% over 33 ms.

Build: `npm ci && npm run build`. Android: built by `.github/workflows/proof.yml` (Capacitor, debug APK).
`?quick` shortens the phases (headless check), `?auto` starts by itself, `?view=world|creator|celebrate` holds a shot.

Assets (all CC0): Poly Haven `rocky_terrain_02`, `namaqualand_boulder_02`, `grass_medium_01`, `blouberg_sunrise_2`;
MakeHuman/MPFB base, skin, eyes, brows, lashes, `short02` hair, `elvs_crude_t-shirt_male`, `cortu_cargo_pants`,
`shoes06`. Motion: the app's own retargeted clips. Skin pore detail: generated in the page.

## PS2 look test (`ps2.html`)

The same character rebuilt the way a PS2-era game would ship it, to judge the style before the plan changes.
- Character: about 9,000 triangles (decimated from the MPFB base), the app's rig and clips, sculpted hair (209 tapered
  clumps grown from the scalp, rigid to the head), small painted textures (skin and outfit 512 px, boots 256, hair 128)
  with soft light and occlusion baked in, shown with nearest filtering.
- Rendering: one material lit per vertex (ambient, the dusk sun as key and rim, the fire), the 3D drawn at 480 lines
  (720 on "Fine") and scaled up without smoothing, bloom, and a gentle ordered dither. The interface stays sharp.
- World: the Ash world at dusk, built in the page: ground, ruins, dead trees, the standing stone with the ring,
  a pixel-sprite fire, embers and falling ash.
- Assets (CC0 unless noted): MakeHuman/MPFB base, skin, eyes, brows, lashes, `male_casualsuit02` (repainted as a
  tunic with belt, baldric and bracers), `culturalibre_male_boots` (author culturalibre, original by Roachburn);
  ground from Poly Haven `rocky_terrain_02`; stone, bark, flames and the ring are made here; Barlow Condensed
  (SIL Open Font License 1.1, `public/fonts/OFL.txt`).
