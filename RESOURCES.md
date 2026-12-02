# Resources and licences

Everything outside our own code that Aura uses, considered or tested, with its licence and what that means for a
public launch. Updated with "Aura · The Next Level" (Dec 2026). Accessed dates are when the terms were checked.

## In the app

| Resource | Used for | Licence | What it means |
| --- | --- | --- | --- |
| Romain Raynal, Open Sounds: *Modern UI Vol. 1* and the orchestral pack | Sound themes Modern and Orchestral | His licence: use inside the app; no redistributing the files on their own; no AI training | Files never go in the public repo, plain or encrypted (`.gitignore`); CI fetches them from a private link (`MAINTENANCE.md`). Credit in Settings |
| MakeHuman base mesh and skeleton | All six characters | CC0 | Free for any use |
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

## Blocked from the build machine (would help; Vedanth to allow)

- `world.openfoodfacts.org`, `static.openfoodfacts.org` (Open Food Facts, ODbL): packaged brands with real label values.
- `fdc.nal.usda.gov` (USDA FoodData Central): Foundation Foods, fresher than SR Legacy.
- `polyhaven.com`, `dl.polyhaven.org`, `ambientcg.com` (CC0 skies, textures, models) for the environment rebuild.

## Sources for the terms above

- Mixamo FAQ, licensing (Adobe community, staff answers): https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775
- CMU mocap terms (as quoted on Papers with Code): https://paperswithcode.com/dataset/cmu-motion-capture · database: http://mocap.cs.cmu.edu/
- Bandai Namco Research motion dataset (CC BY-NC 4.0): https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset
- tempo-food-db and @ifct2017/compositions: their `package.json` and `LICENSE` files (npm, checked 2 Dec 2026)
