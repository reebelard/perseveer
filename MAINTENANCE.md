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
- The pack files are licensed for use inside the app only. **Never commit them**: `*.aurasound` is in `.gitignore`.
- To rebuild the themes from the source packs: `python3 tools/sounds/build_packs.py` (needs `ffmpeg`, the unzipped packs path set at the top of the script). It writes `aura-modern.aurasound`, `aura-orchestral.aurasound` and `sound-map.md`.
- To map a different sound to an event, edit the table in `build_packs.py`, rebuild, and bump the theme's `version`.
- Hosting: upload the `.aurasound` files to your Cloudflare R2 bucket under unguessable names, allow `GET` from the app's origins in the bucket's CORS policy, and paste each link in Settings → Sound. Or use **Import a theme file**.
- Credit "Music by Romain Raynal" must stay in Settings → Credits while Orchestral is offered.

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
- Food data: Indian Nutrient Databank. No licence file; get the authors' written permission before a public release.
- Characters: MakeHuman base (CC0), built in Blender.
- Sounds: Romain Raynal (Open Sounds): fine inside the app; never redistribute the files on their own; no AI training.
