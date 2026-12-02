# Maintaining Perseveer

How to build, release and change the app without breaking anyone's data.

## Every change
1. `npm run check`, `npm test` and `npm run build` must pass (also in `CLAUDE.md`).
2. Push to `main`. GitHub Actions runs the checks and builds the Windows installer (artifact `perseveer-windows`).

## Releasing
1. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` (all three must match). Add a section to `CHANGELOG.md`.
2. Push and wait for the build to go green.
3. On GitHub: **Releases → Draft a new release**, tag `v0.4.0` (create it on publish), target `main`, paste the changelog section, **Publish**. Publishing builds the installer again and attaches it to the release.

Tag pushes from the command line are blocked in this setup; use the GitHub page.

## Data (never lose it)
- Everything lives in IndexedDB (`src/lib/db.ts`, Dexie). **Never change an existing version's schema.** Add a new `this.version(n)` with an upgrade function and test it on a copy of real data.
- Songs and pictures are also mirrored as files under the app data folder (`media/`); daily backups go to `backups/` (14 kept). See `src/lib/backup.ts`.
- Before any risky change: Settings → Your data → **Export everything** and keep the file.
- Restore: Settings → Your data → Restore from file. A safety copy is written first.

## Sound themes
- The pack files are licensed for use inside the app only. **Never commit them, plain or encrypted**: `*.aurasound`, `*.enc` and `public/sounds/` are in `.gitignore`.
- Rebuild from the source packs: `python3 tools/sounds/build_packs.py "<Modern UI Vol.1 folder>" <out folder>` (needs `ffmpeg`). It writes `modern.aurasound` and `sound-map.md`. Modern is the only theme since 2 Dec 2026; Orchestral and Sci-Fi were dropped.
- Encrypt for shipping: `AURA_SOUND_KEY=<64 hex chars> node tools/sounds/encrypt.mjs <out>/*.aurasound --out public/sounds`. The key lives in `.env.local` as `VITE_SOUND_KEY` (never committed) and in the GitHub secret `AURA_SOUND_KEY`.
- How a build gets them: CI downloads `modern.aurasound.enc` from the private folder in the secret `AURA_SOUND_URL` into `public/sounds/`, and bakes `VITE_SOUND_KEY` and `VITE_SOUND_CLOUD` into the app. On first launch Aura installs the theme from the bundled file and switches it on; "Download again" in Settings fetches the same files from `AURA_SOUND_URL`.
- To map a different sound to an event, edit the table in `build_packs.py`, rebuild, re-encrypt, upload, and bump the theme's `version`.
- Check every sound: Settings → Sound plays each event; the QA script `snd.py` checks that all 20 events decode and play in both themes.
- Credit "Sounds and music by Romain Raynal" stays in Settings → Credits.

## Food
- The list is `src/lib/food/foods.json`, built by `python3 tools/food/build_world.py <IFCT index.csv> <tempolife-foods.json>` from INDB (`indb.json`), IFCT 2017 (npm `@ifct2017/compositions`), USDA SR Legacy (npm `tempo-food-db`, CC BY 4.0) and `tools/food/recipes.py`. Sources, licences, what's left out and why: `tools/food/SOURCES.md`.
- Add a missing dish: a recipe in `recipes.py` (every ingredient an exact food name; grams; `yld` = cooked weight / ingredient weight), or an alias in `aliases.py` if the food exists under another name. Rebuild, then run `npm test`.
- `src/lib/food/coverage.ts` is the accuracy test. When you add a list, score it once before tuning and write that number down: tuning against a list makes its score flatter you.
- What search learned from someone's picks lives in the setting `foodLearn`; Settings → Food clears it.

## Cinematics
- Scripts live in `src/lib/world/cinema.ts`: per character, three daily versions and a milestone cut. Each shot is `[azimuth, height, distance, look-at height, lens]` around the character.
- The climax must end a shot (the tests check this). Shots with `beats` are placed on the beats before the climax.
- Glossy floors (hangar, rooftop) mirror the key light from above: keep those characters' wide shots level.
- Check framing fast: `npm run build && npx vite preview`, then open `/?cinetest=hero&v=0` (v 0–2 daily, 3 milestone). `window.__cine.start()` and `window.__cine.step()` step it frame by frame for recordings.

## Music analysis
- `src/lib/audio/analysisCore.ts` runs in a worker when a song is added. Tempo is reliable on steady beats; mood is a rough heuristic, and the user can override it per song.
- Tests in `src/lib/audio/analysis.test.ts` use synthetic loops; add a case before changing the tempo code.

## Reminders
- `src/lib/reminders.ts`. The rules (once a day, quiet hours, only in the background) are covered by tests. Windows notifications use `tauri-plugin-notification` (permission `notification:default`).

## Measuring smoothness on a device
Settings → Look and motion → **Show frame rate**. Use the app for a minute on each screen and note fps, p95 and worst. For a repeatable run, open the app with `?perf`: it plays through every screen on a separate test database and prints a table.

## Licences to keep in mind
- Food data: Indian Nutrient Databank: no licence file; get the authors' written permission before a public release. IFCT 2017: the npm package is MIT, but the values are ICMR-NIN's: cite them and ask NIN before a public launch. USDA SR Legacy: public domain, reached through TempoLife's tempo-food-db (CC BY 4.0): keep the credit "Food nutrition data from TempoLife (tempolife.app), CC BY 4.0".
- Characters: MakeHuman base (CC0), built in Blender.
- Sounds: Romain Raynal (Open Sounds): fine inside the app; never redistribute the files on their own; no AI training.
