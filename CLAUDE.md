# Perseveer: rules for working in this repo

- Source of truth for product decisions: Project doc `aura/AURA-CONCEPT.md` (feature list v1, tracker-not-game rules, motion system). Read it before adding features.
- Tracker, not a game: no XP, levels, coins, unlocks, random rewards, login rewards, or notifications that pull people back. Real numbers stay at the centre of every screen.
- Logging a task or meal takes under 10 seconds and is never blocked by an animation. Ticks are optimistic (UI first, write behind).
- Motion: envelope tokens in `src/app.css` (attack, decay, release; named easings). No stock ease-in-out. Every cinematic is skippable; respect `prefers-reduced-motion`.
- Copy: short, plain, honest. Verdict words are only "Won.", "Back.", "Logged."
- Data is local-first. Song files and vault media never leave the device unencrypted.
- Sync (opt-in): server in `sync/` (Cloudflare Worker, SQLite Durable Objects), client in `src/lib/sync/`. The server never sees the passphrase or plain data. Keep its safety checks: the first sync merges, pushes only land on the version last seen, a mass deletion stops and asks, a new empty vault is confirmed (typo check), and a restore resets sync's bookkeeping.
- Laptop (Windows, Tauri) first; keep everything Android-ready (no desktop-only APIs in `src/` without a fallback).
- three.js is pinned to 0.187.0 (upgraded from r128 on 9 Dec). `src/lib/world/compat.ts` keeps the r128-tuned look (colours as written, the old light units and falloff); a later upgrade must keep its patches matching.
- Before pushing: `npm run check`, `npm test` and `npm run build` must pass.
