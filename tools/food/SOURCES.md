# Food data: sources, licences, how it's built

`src/lib/food/foods.json` is built by `tools/food/build_world.py` from the sources below. Every food keeps a
`db` field saying where its numbers come from, and the app shows it under the selected food.

| Source | What it gives | Licence / terms | How it got here |
| --- | --- | --- | --- |
| **INDB**, Indian Nutrient Databank (Vijayakumar et al., 2024) | ~1,000 Indian dishes as cooked and served, with serving sizes | Research data; **ask the authors before a public launch** (already noted) | `src/lib/food/indb.json`, built earlier by `tools/build-foods.py` |
| **IFCT 2017**, Indian Food Composition Tables (ICMR-NIN) | 525 Indian ingredients, measured; local names in Indian languages | Package `@ifct2017/compositions` 2.0.9 is MIT (Subhajit Sahu). The values are ICMR-NIN's published tables, and the package doesn't state NIN's reuse terms: cite ICMR-NIN, and **ask NIN before a public launch**, as for INDB. (The ifct2017 website repo is AGPL-3.0; it isn't used.) | npm |
| **USDA FoodData Central, SR Legacy** | 5,897 generic foods, drinks, restaurant and fast food | Public domain (US government work) | Through `tempo-food-db` 1.0.0 (TempoLife), **CC BY 4.0**: credit "Food nutrition data from TempoLife (tempolife.app), CC BY 4.0". Only its USDA rows are used, not its own curated rows |
| **Calculated from a recipe** | ~360 dishes the tables don't have (momos, jalebi, chicken biryani, pad thai…) | Ours | `tools/food/recipes.py`: each ingredient is an exact row from the sources above, with grams and a cooked-weight yield. Shown as "from a recipe" |

The credit line is in the Food panel and in Settings → Credits.

## What was left out, and why

- **115 INDB rows** whose numbers count all the frying oil (fat over 70% of the macros and over 300 kcal per
  100 g, for foods that aren't fats, pickles or tempering). Poori at 738 kcal with 8 g carbs isn't a poori. The list
  is in `DROPPED.md`; the everyday ones (poori, bhatura, medu vada, samosa, pakoras, kachori, kadhi, kebabs, cutlets,
  chilli paneer…) are back as calculated recipes that count only the oil a fried food absorbs (about 10–15%).
- **No values typed from memory.** Brand foods (Parle-G, Good Day, Kurkure, Bournvita…) point to the closest
  generic food, whose name is what you see. Real per-brand values need Open Food Facts, which this build machine
  couldn't reach; see "To get further" below.

## Search, in one paragraph

`src/lib/food/search.ts`: spellings fold together (chapathi/chapati, idly/idli, parantha/paratha), typos within one
or two letters match, Hindi and regional words map across (dahi → curd, chawal → rice), quantities and Indian
portions parse ("2 rotis", "1 katori dal", "half plate biryani", "200 ml milk", "large fries"), and one line can be a
whole meal ("2 rotis with dal fry, a bowl of curd and a banana") while "mac and cheese" stays one food. When nothing
matches exactly, it takes the dish word ("prawn biryani" → a biryani) and says it's unsure; only when nothing is close
does it give an estimate (the average of similar dishes), always labelled, with "Save as your food" and, with your own
API key, "Ask Claude". When you pick a different match, that phrase means that food from now on (Settings → Food to
forget it).

## How well it works (the honest numbers)

`src/lib/food/coverage.ts` holds four lists of things people actually type; `coverage.test.ts` runs them.
Strict scoring: an answer counts only if its name matches a pattern written beforehand.

| List | Phrases | Score | What it means |
| --- | --- | --- | --- |
| Main list (tuned against) | 336 | 100% | Shows what's covered; flatters, because the aliases were written against it |
| Held-out 1, first run | 123 | **52.0%** | Before the breadth work; the real starting point |
| Held-out 2, first run | 143 | **66.4%** | After the first data batch |
| **Final held-out, first and only run** | **150** | **92.7%** (139) | The figure to quote. 3 of the 11 misses are right but failed the strict pattern ("cup of green tea" → "Beverages, tea, green, brewed", brown rice, chole kulche → chole); the 8 real misses are dal baati churma, ker sangri, gatte ki sabzi, sattu sharbat, kosha mangsho, KitKat, 5 Star and "scrambled eggs on toast" |

Speed: 3–5 ms per phrase on the build machine, list already loaded; the list loads in the background as its own
204 KB (gzipped) file, so the first screen doesn't carry it.

## To get further

1. Allow `world.openfoodfacts.org` and `static.openfoodfacts.org` (Open Food Facts, ODbL) for packaged brands with
   real label values, and `fdc.nal.usda.gov` for USDA Foundation Foods (fresher than SR Legacy).
2. The eight real misses above go in the next data batch.
3. Ask INDB's authors and ICMR-NIN (IFCT 2017) for permission before a public launch.
