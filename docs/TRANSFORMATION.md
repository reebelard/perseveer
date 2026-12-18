# Perseveer: the transformation, 17 to 19 Dec 2026

What this run changed, kept, replaced and left. Branch `stage4/hero`.

## A. What changed
- **Smoothness.** Skies, resizes and the resolution step-down are painted in a worker and swapped in whole (each used to freeze the screen 1 to 2 s). Canvas blur filters replaced with a shrink-and-scale blur; no per-frame filters.
- **Layout (phone): stage and deck.** The top 40% is the stage where he always stands; Today, Goals, Fuel, You, the Shop and the + sheet live on the deck under him. Laptop: him on the left, the sections in the right column.
- **Navigation.** Four sections (Today, Goals with North Stars and Days, Fuel with Food and Body, You), swiped between with the finger; Shop slides in from the right with an edge swipe back; Android back closes layers in order.
- **Design system.** One spacing scale (4 to 48), one type scale (12, 14, 16, 20, 44), 48 px targets, hairlines and small sky labels instead of boxes, page easing; Food, Body and Shop restyled to it.
- **The aura.** A soft glow laid exactly over his outline, driven by the music (kick, beat flash, loudness, mids warm it).

## B. What was kept (and how it got better)
- Daily musts, habits and extras, ticks in one tap (now with a + that logs a task, meal, weight or set in two taps).
- North Stars, Expeditions, momentum, Days, consistency: same logic, now one section (Goals).
- Food targets, meals, diet, water, weight, measurements, strength: same logic, now Fuel, restyled.
- The hero, his outfits, Loadout, Shop with odds and pity, Grit, Collection: unchanged rules; Shop is a page over You.
- The won-day cinematic (restored to the 17 Dec version on request), Back., Not twice., chapters, the Wall, sync.

## C. What was replaced
- The six tabs in the day sheet and the corner icons: replaced by the four sections and the bottom bar (too many entry points, no room for him).
- The draggable full-height sheet on the phone: replaced by the fixed deck, so he's never covered.
- The old drifting Wall and its film styles: replaced by the film-strip field (Wall opens straight into it; Edit keeps add, arrange, pin, caption).
- The aura's scaled outline copies: they read as afterimages.

## D. What was added
- The + log sheet; the film-strip Wall (half-frame 35mm strips looping, free throw in any direction, lens like the Apple Watch grid, tap for a close-up).
- The first-run tour: seven steps, skippable, replayable from You, How it works.
- His voice (`src/lib/voice.ts`): a greeting by context (time of day, partial progress with the next must, won, back after time away, the day after a miss) and a word on ticks worth noticing (the first must, a week-long run on a habit). Most ticks stay quiet.

## E. Technical results
- Svelte 5, Vite, TypeScript, Dexie (local-first), Canvas 2D world in `src/lib/scene` with a bake worker (`bake.worker.ts`), Tauri for Windows, Capacitor for Android (CI builds the APK on every push).
- `npm test`: all pass. `npm run check`: one known error in the untracked `src/lib/hero/diag.test.ts` (node:fs), not part of the app. `npm run build`: passes.
- No new dependencies.

## F. Not done in this run (and why)
- The research section (competitors, behavioural science, pricing in India): not done; it needs web research time this week's usage couldn't cover.
- Monetisation, social features: not started; by the brief's own order they come after the individual experience. No payment code, no accounts.
- A rest-day status that counts as legitimate progress: not built; needs a decision on how it interacts with streaks and Grit.
- World growth per milestone beyond what exists (landmarks per North Star, chapters, seasons, weather): no new world regions were added.
- New art assets: none generated; the world and hero are drawn in code.

## G. How to run
- `npm install`, then `npm run dev` (browser, http://localhost:5173), `npm run tauri dev` (Windows app).
- Android: push to a `stage*/**` branch; GitHub Actions workflow `android` uploads `perseveer-android` (the APK).
- Dev only: `?variety` shows 14 days of skies.

## H. Next, by impact
1. Rest days that count (with the streak and Grit rules written down first).
2. Milestones that leave something in the world: each finished Expedition raises a lasting structure on the stage.
3. A short weekly look-back (what moved, what's next) in Days, built from data already stored.
4. Research pass, then pricing (free core tracking; premium worlds and insights; nothing earned behind a paywall).
5. Optional shared challenges, built on the existing encrypted sync.
