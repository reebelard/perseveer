# Perseveer

A tracker where your day lights a world. Goals are sealed the night before and waiting in the morning; each must you finish switches on a light and opens up your own song; finish them all and the day is won.

Laptop first (Windows, via Tauri), Android next (Capacitor). Everything is stored on the device first.

## Run it

```bash
npm install
npm run dev          # browser, http://localhost:5173
npm run tauri dev    # Windows desktop app (needs Rust + WebView2)
```

Every push to `main` runs the checks and builds the Windows installer on GitHub Actions. Download it from the run's **Artifacts** (`perseveer-windows`).

## What's in this first build (M0 / start of M1)

- First run: identity, how you want to feel, your walk-out song, today's musts.
- Today: musts and extras as bands; ticking is instant; all musts = **Won.**
- Band mode: your own song file (kept on this device) plays behind a wall; musts open it, the last one drops it. Speed control keeps pitch.
- The phoenix world, lit live by your day: key, fill, rim; extras add atmosphere; a won day is the ascension.
- Night ritual: set tomorrow and hold to seal it. Morning reveal of a sealed day.
- Streaks you control: a missed day asks whether to keep the streak or start fresh.

## Where things are

| Path | What |
|---|---|
| `src/lib/state.svelte.ts` | App state: day, tasks, sealing, reveal, streak |
| `src/lib/db.ts` | Local database (Dexie / IndexedDB) |
| `src/lib/audio/band.ts` | Band mode audio engine |
| `src/lib/world/world.ts` | The 3D world (three.js r128, pinned to match the prototypes) |
| `public/world/phoenix/` | Phoenix world and character (CC0 MakeHuman base, built in Blender) |
| `src-tauri/` | Windows app shell |

The full concept lives in the Project doc `aura/AURA-CONCEPT.md`.
