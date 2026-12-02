# Resources and licences

Everything outside our own code that Aura uses, considered or tested, with its licence and what that means for a
public launch. Updated with "Aura · The Next Level" (Dec 2026). Accessed dates are when the terms were checked.

## In the app

| Resource | Used for | Licence | What it means |
| --- | --- | --- | --- |
| Romain Raynal, Open Sounds: *Modern UI Vol. 1* | The one sound theme (Orchestral retired 2 Dec 2026) | His licence: use inside the app; no redistributing the files on their own; no AI training | Files never go in the public repo, plain or encrypted (`.gitignore`); CI fetches them from a private link (`MAINTENANCE.md`). Credit in Settings |
| MakeHuman base mesh and skeleton | All six characters | CC0 | Free for any use |
| MPFB 2.0.18 (Blender extension, extensions.blender.org) | Builds the rebuilt characters in Blender (the underdog first) | Add-on GPL-3.0; its output and the MakeHuman assets are CC0 | A tool only; nothing of the add-on ships |
| MakeHuman asset packs: system assets, skins01, hair01, eyebrows01, shirts01, pants01, shoes01, clothes_materials01, hats01 (files.makehumancommunity.org) | The underdog's skin (young_african_male), eyes, brows, lashes, hair (short02), top (toigo_fisherman_sweater, retextured as a hoodie), joggers (toigo_harem_pants), sneakers (shoes06) | CC0 (each pack page) | Free for any use |
| ambientCG: Fabric030, Fabric082A, Asphalt025C, Concrete036, Leather037, PaintedMetal006 | Hoodie, joggers and wraps fabric; the rooftop, parapet, bag and frame | CC0 | Free for any use |
| Poly Haven models: old_tyre, plastic_crate_02, boombox, exterior_aircon_unit, power_box_01, metal_trash_can (1k glTF) | Props on the underdog's rooftop | CC0 | Free for any use |
| Blender 4.2.9 LTS | Builds sets and characters; Cycles renders the backdrops | GPL (a tool; renders are ours) | Nothing of Blender ships |
| three.js r128 | 3D | MIT | Keep the notice |
| INDB, Indian Nutrient Databank (Vijayakumar et al., 2024) | ~1,000 Indian dishes | No licence file | **Written permission from the authors before a public launch** |
| IFCT 2017 (ICMR-NIN), via npm `@ifct2017/compositions` 2.0.9 | 525 Indian ingredients, local names | Package MIT; the values are ICMR-NIN's tables, reuse terms not stated | Cite ICMR-NIN; **ask NIN before a public launch** |
| USDA FoodData Central, SR Legacy, via npm `tempo-food-db` 1.0.0 (TempoLife) | ~5,900 generic and restaurant foods | USDA data public domain; the package CC BY 4.0 | Credit "Food nutrition data from TempoLife (tempolife.app), CC BY 4.0" (Food panel and Settings) |
| Dishes calculated from recipes (`tools/food/recipes.py`) | ~360 dishes the tables lack | Ours | Marked "from a recipe" in the app |

## Tested, not shipped

| Resource | Used for | Licence | Notes |
| --- | --- | --- | --- |
| Poly Haven HDRIs: quarry_01, moonless_golf, blouberg_sunrise_2, pedestrian_overpass, venice_sunset (1k) | The environment-direction test (`?look=ibl`) | CC0 | Fetched from the three.js repo's examples; not committed. Poly Haven itself was blocked from the build machine |

## Considered (research for B3, human motion), accessed 2 Dec 2026

| Source | Licence | Usable for Aura? |
| --- | --- | --- |
| **Mixamo** (Adobe) | Royalty-free in personal, commercial and non-profit projects; no redistributing the raw character or animation files | Yes, baked into the app. **Not as raw files in the public repo**: handle like the sound packs. Needs an Adobe account (Vedanth's call) and retargeting to the MakeHuman skeleton in Blender |
| **CMU Graphics Lab Motion Capture Database** | Free for all uses; may be included in commercial products; the data itself may not be resold | Yes. ~2,600 clips (BVH), quality varies (later subjects are better); toe and hand joints are noisy |
| **Bandai Namco Research motion datasets** | CC BY-NC 4.0, for research | **No**: non-commercial only, and Aura is meant to go public |

What was built instead, for now: the six task reactions per character are hand-set but layered over breathing,
weight shifts, blinking and secondary cloth motion, and always start and end at the idle pose. Retargeted mocap for
idles and celebrations is the next step if the procedural motion isn't enough (see the proposals doc).

## Network access

Allowed by Vedanth on 2 Dec 2026 (all websites). Used so far: Poly Haven, ambientCG, MakeHuman asset packs,
extensions.blender.org, download.blender.org. Open Food Facts (ODbL: attribution and share-alike on the database)
and USDA FoodData Central are reachable for the next food batch.

## Sources for the terms above

- Mixamo FAQ, licensing (Adobe community, staff answers): https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775
- CMU mocap terms (as quoted on Papers with Code): https://paperswithcode.com/dataset/cmu-motion-capture · database: http://mocap.cs.cmu.edu/
- Bandai Namco Research motion dataset (CC BY-NC 4.0): https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset
- tempo-food-db and @ifct2017/compositions: their `package.json` and `LICENSE` files (npm, checked 2 Dec 2026)

## Motion capture (Stage 8)

| What | Source | Licence | Where it is used |
|---|---|---|---|
| Male Fight Idle Boxing Stance, Short Jab Cross, Breathing Idle, Idle Stand Looking Around, Stretching Neck, Running Forwards To Standing Idle, Climbing (pulling up to a ledge), Hanging Idle, Head Nod Yes, Start Walking, Male Fitness Idle With Breathing, Praying (kneeling to standing), Quick Formal Bow, Walking Turn 180 (Texting downloaded, not shipped) | Adobe Mixamo, mixamo.com, downloaded 2 Dec 2026 on Vedanth's Adobe account | Mixamo terms: free to use in personal, commercial and non-profit projects; the raw animation files may not be redistributed on their own | `public/motion/*.json`: retargeted onto Aura's MakeHuman skeleton by `tools/characters/retarget.py` and baked into per-bone rotations. The original FBX files stay off the repo (kept in the private workspace only). |

## First Light (Stage 8)

| What | Source | Licence | Where it is used |
|---|---|---|---|
| Body, skin (young light male, re-toned to brown on disk), eyes, brows (eyebrow001), lashes, hair (short02), teeth, shoes (shoes06) | MakeHuman CC0 asset packs via MPFB2 | CC0 | `public/characters/firstlight/` |
| Fabric082A (top, tights), Fabric070 (shorts), Concrete047A (terrace), Concrete036 (parapet, stair room), PaintedMetal006 (bar, pipes, door) | ambientCG | CC0 | First Light's character and terrace |
| exterior_aircon_unit, plastic_crate_02, power_box_01 | Poly Haven | CC0 | the terrace |
| The neighbourhood backdrop (houses, tanks, palms, towers, sky) | made procedurally in Blender (`tools/world/backdrop_firstlight.py`) | ours | `public/world/firstlight/` |

## The other worlds' surfaces and far views (Stage 8)

| What | Source | Licence | Where it is used |
|---|---|---|---|
| Rock030, Ground037, PavingStones070, Planks021, Bamboo001A, MetalPlates006 (shrunk to 512 px WebP) | ambientCG | CC0 | `public/world/tex/`: the hero's columns and ground, the warrior's paving and bamboo, the machine's floor and steel, the monk's stone |
| Far views for the hero, warrior, machine and monk | made procedurally in Blender (`tools/world/backdrop_world.py`) | ours | `public/world/<id>/` |
