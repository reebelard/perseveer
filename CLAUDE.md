# Perseveer: rules for working in this repo

- Source of truth for product decisions: Project doc `aura/AURA-CONCEPT.md` (feature list, reward rules, motion system). Read it before adding features.
- Tracker first (changed 10 Dec 2026, Vedanth's decision): the tracker is the product and must have everything a tracker needs. Real numbers stay at the centre of every screen. No notifications that pull people back.
- Rewards are earned, never bought: Grit (coins) comes only from real discipline (tasks, won days, calorie and macro goals, streak milestones, chapters), never from opening the app or time spent. No real money anywhere. A single tick is worth little; full days and streaks carry the big rewards, so lying never pays. Nothing functional (no streak protection) is behind chance. Every pack shows its odds and keeps its pity counters; duplicates become shards. AURA items are never bought or crafted: 365 days won plus 10 Embers. No XP or player levels.
- Rarity tiers: Common, Uncommon, Rare, Epic, Legendary, Mythic, Ascendant, AURA.
- Story: "The Climb" (Streets/Ink, Rooftops/Dusk, Spire, Void, AURA) against the Drift. Chapters count total days won and are never lost; the current streak only sets how high the Drift rises. A broken streak is a fall, then "Back."
- Hero: the faceless silhouette in `src/lib/scene/hero.ts` (spring physics, locked feet, cloth and outfits) drawn by our own 2D renderer; the older stickman engine in `src/lib/hero` still plays the Wall film.
- Logging a task or meal takes under 10 seconds and is never blocked by an animation. Ticks are optimistic (UI first, write behind).
- Motion: envelope tokens in `src/app.css` (attack, decay, release; named easings). No stock ease-in-out. Every cinematic is skippable; respect `prefers-reduced-motion`.
- Copy: short, plain, honest. Verdict words are only "Won.", "Back.", "Logged."; the only other set lines are "One left." (the last must) and "Not twice." (the day after a miss), approved 16 Dec. His voice on the stage (greetings and the odd word on a tick) lives only in `src/lib/voice.ts` (19 Dec): grounded, never preachy, no exclamation marks.
- Data is local-first. Song files and vault media never leave the device unencrypted.
- Sync (opt-in): server in `sync/` (Cloudflare Worker, SQLite Durable Objects), client in `src/lib/sync/`. The server never sees the passphrase or plain data. Keep its safety checks: the first sync merges, pushes only land on the version last seen, a mass deletion stops and asks, a new empty vault is confirmed (typo check), and a restore resets sync's bookkeeping.
- Laptop (Windows, Tauri) first; keep everything Android-ready (no desktop-only APIs in `src/` without a fallback).
- The world is 2D: `src/lib/scene` (painted scene and physics hero) behind `src/lib/scene/stage.ts`. The three.js world, its character select and its assets were removed in package 8 (17 Dec 2026); nothing in `src/` may import three.js again.
- Before pushing: `npm run check`, `npm test` and `npm run build` must pass.
