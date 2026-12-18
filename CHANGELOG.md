# Changelog

## Unreleased · The Next Level

### 19 Dec 2026 · Stage and deck, the tour, a balanced aura
- **Stage and deck (phone):** the top 40% is the stage where he always stands; every section, the Shop and the + sheet
  live on the deck under him, so he's in view whatever you're doing. Trying on or the Loadout zooms in on him there.
- **The tour:** seven steps for someone new (him, winning the day, ticking, the +, Goals, Fuel, You), a light gliding
  between the parts; skip at any step. "How it works" under You plays it again.
- **The aura:** a soft glow that hugs his outline (no copies of him), driven hard by the music: the kick, a flash on each
  beat, the song's loudness; the mids warm it toward white. Fewer flame puffs on the beat.
- **The won-day cinematic** is back to the earlier version (no talking scene or face close-up).

### 18 Dec 2026 · He talks, and the Wall is film
- **Wall mode is film:** your pictures on strips of half-frame 35mm (sprocket holes, frame numbers, the stock name on the
  edge), five strips running on loops at their own pace. Drag or throw the whole field any way, like the Apple Watch's
  app grid; the middle is full size and the edges shrink and dim. Tap a frame to bring it up close; swipe through.
  The Wall opens straight into it; Edit takes you to add, arrange, pin and caption.

### 18 Dec 2026 · As smooth as it gets, and four sections
- **No more freezes:** a change of sky, a new screen size or the resolution step-down is painted in a background worker
  and swapped in whole; frames never wait for it (each used to freeze the screen for 1 to 2 seconds). The slow canvas
  blur filters are gone, and a landmark lighting its floors no longer blurs every frame.
- **Four sections in a bottom bar:** Today (the world and the day's sheet), Goals (North Stars, Days), Fuel (Food,
  Body), You (him, close; days won, Grit, the streak; Loadout, Shop, Wall, Songs, Focus, Settings). Swipe between them;
  the screens follow the finger. Each keeps its scroll. Shop slides in from the right; swipe from the left edge to go back.
- **The + button:** log a task, a meal, your weight or a set in two taps. On a laptop it's beside the sections (or press +).
- **Today:** Musts, then Habits and extras, under small sky-coloured labels; "Tonight: Set tomorrow" as a row; the song
  in a small chip at the top. One spacing scale (4 to 48), one type scale (12, 14, 16, 20, 44), tap targets of 48 px.
- **Food, Body and Shop in the same language:** no boxes, rows on hairlines, underlined fields, sky labels, round
  actions. Food leads with kcal left, then the log field, then the day's diet; Shop's items are rows with their tier's line.

### 11 Dec 2026 · The tracker, the climb, the shop and Wall mode
- **The hero is the stickman:** drawn by our own 2D engine with key poses and locked feet. He runs and jumps the gap
  between two roofs when you win a day, in five places that change as your days won add up: Streets (Ink), Rooftops
  (Dusk), the Spire, the Void, AURA. Twelve ways to cross: leaps, vaults over a water tank, climbs up a wall, rolls,
  slides, kneeling and touch landings. The camera changes with each, and the big milestones always get the climb.
- **Everything answers the music, physically:** gusts travel across the city from the bass, the wires ring, palms and
  antennas bend, the scarf and coat stream, lights breathe. Kicks reported twice count once.
- **Idles:** after a quiet moment he does something on his own (17 of them, unlocked over the first 30 days: shadowbox,
  push-ups, sitting on the ledge, pacing, meditating, watching the rain or the storm). A broken streak is a fall: he
  drops, catches the edge, hangs and pulls himself back up. Then "Back."
- **Tracker essentials:** repeating tasks and habits with their own streaks and pauses; amounts (5 km, 20 pages) with
  a quick edit; undo for 10 seconds; editing a past day (an edited day earns nothing new); water, weight with a trend
  line and a projection, lifts with an estimated one-rep max and strength ladders, body measurements; a night line and
  energy 1 to 5 when you set tomorrow, and patterns from them; the Cookie Jar and the Mirror; a hard-day card the
  morning after a miss; Lens (progress photos with a ghost overlay, kept behind the Wall's lock); a Today widget and a
  Done button on reminders for Android; CSV export; a PIN lock; deleting everything (typed, then held).
- **Grit and the shop:** Grit comes only from real discipline (ticks, macros, won days, streak milestones, chapters,
  perfect weeks) and is worked out from your history every time, so it can't drift. 43 original items across nine
  slots and eight tiers (Common to AURA). Packs show their odds and keep their pity counters; duplicates become
  Shards; Shards craft anything up to Ascendant. AURA items are earned with 365 days won and 10 Embers, never bought. No real money.
  Piled-up Daily Packs can be opened ten at a time.
- **Outfits and rarity:** scarves, coats, hoods, bands, wraps, shoes, trails, glows and props (a pull-up bar, a plant that
  grows with your streak, a speaker that thumps with the bass, a bag that swings on the kick, a neon sign). Rare and up
  catch the rim light; Mythic and up get a sigil and glowing eyes; Ascendant gets rays; AURA cracks the air.
- **Wall mode:** your pictures as a film in five places, plus the old film. On the Rooftop he walks along the stair-room
  wall, stops at a picture, looks up, and the camera pushes in; the realm styles the wall (Ink paste-ups, Dusk posters
  with a neon frame, Void frames of light). Gallery, Billboards, Polaroids and Constellation too. Changes land on
  downbeats, a drop brings up the pinned picture, captions show under each moment, Cookie Jar and Mirror notes sit
  between pictures, and "Your climb" adds your won days' final frames.
- **Battery:** the stage drops to 30 fps after 45 s untouched and 10 fps after 3 minutes; Wall mode decodes only what's
  in view.

### 8 Dec 2026 · First Light removed
- First Light is gone from the app: his character, his terrace and backdrop, his reactions, celebrations and motion
  clips, his select station, and his build scripts. Anyone who had picked him lands on the hero. The other six keep
  everything from Stage 8 (their celebrations, the motion-capture playback, the rebuilt worlds).

### Stage 8 · Motion capture, First Light, celebrations for everyone (2 Dec 2026)
- **Motion capture (Mixamo):** clips are retargeted onto Aura's shared skeleton in Blender
  (`tools/characters/retarget.py`: each bone's world rotation carried over through a T-pose correction, baked as local
  rotations, the hips as a root offset) and played by the celebrations, blended over the procedural pose. Travelling
  clips can end on a mark. Only the baked rotations ship; the original files stay off the repo.
- **First Light, his own character:** a runner on the MPFB2 base (brown skin, short dark hair, a black long-sleeve
  training top, shorts over tights, worn grey running shoes, a sports watch, headphones round his neck). The fitted
  garments grow from the body itself and the skin under them is removed, so nothing pokes through.
- **His world, direction C:** a Bengaluru terrace before dawn (weathered concrete, a plastered parapet, the stair room
  with a black water tank on top, a TV antenna and a dish, overhead wires, an AC unit, his green pull-up bar), in
  front of the neighbourhood rendered in Cycles: low houses with water tanks, coconut palms, a few towers in the haze.
  The sky goes from indigo to sunrise as the day fills.
- **His four celebrations:** Low hero (a muscle-up, the top held on the beat), Friend filming (a sprint that ends with
  hands on his head, turning to the lens), Selfie (a look at the watch, a breath out, a nod), and the rare First light
  (he walks to the parapet and the sun breaks over the city on the drop).
- **Celebrations for the other five:** the hero (stands from one knee; through the ruins; head up in the rain; the
  edge), the silent warrior (plants the staff; one staff turn; opens his eyes; into the grove), the machine (locks
  out; neck roll and a hard stop; visor close-up; out of the hangar), the monk (palms open; the bow; eyes open; the
  steps) and the phoenix (low hero; out of the smoke with a wing beat; embers; the turn). The old orbit and crane
  cinematics are retired. Eyes can close and open on the beat.
- **Four more worlds, direction C:** the hero's storm ruins, the warrior's bamboo courtyard, the machine's hangar and
  the monk's temple now look out on views rendered once in Cycles (cliffs and the sea with ruins on the headlands; bamboo
  groves on misty hills under the moon; the hangar hall running away under its girders and light strips; mountain
  ridges in mist), in two states each: the storm breaks to gold, the hall's work lights come up and the sun rises over
  the monk's mountains as the day fills; the warrior's night turns to blue hour with the real hour. Their near sets
  stay live (everything still answers the music) and now carry CC0 rock, paving, bamboo and metal surfaces.
- **No music, no silence:** a short synthesised bed builds to the climax when no song is playing.
- **The select screen:** the underdog and First Light stand in front of their own pre-rendered cities.
- **Fixes:** the day count now restarts with the run: after Day One (or a reset on a missed day) the header reads
  Day 1, not the days since you first opened Aura; the underdog's hood pull uses a measured hands-behind-head pose (his hands no longer meet in front of his
  face); the skin under his sweatshirt is gone, so raised arms can't poke through; his joggers and wraps sit a stop
  darker; the rebuilt characters' eyes no longer bloom white.

### Stage 7 · Celebrations, starting with the underdog (2 Dec 2026)
- **The celebration language in code:** build, a ramp into slow motion before the downbeat, the peak on the beat,
  a held final frame. Each celebration carries its own body action (bone moves timed against the climax) and can
  place the character, pull a hood back, or give the world its own beat. The three daily ones take turns (never the
  same two days running); the fourth plays on 7, 30, 100 and 365 won days.
- **The underdog's four:** Low hero (wraps, then he looks up), Shadowbox (jabs and a slip, the last straight held at
  the lens), Hood back (the hood comes off on the beat), and the rare one, The edge (at the parapet as the city comes
  on block by block). Recording: `aura-underdog-celebrations.mp4`.
- **The held frame** reads the character's name in small caps, then "Day N. Won." (N is the run count).
- **Fists:** the rebuilt characters measure their own finger-curl axis, so their hands close properly.

### Stage 6 · Approved items, part 1 (2 Dec 2026)
- **Sound:** Modern UI is the only theme and it's on. Orchestral is removed from the app, the build and any device
  that had it; sound switches on once for everyone, and turning it off afterwards is kept.
- **The underdog, rebuilt (for approval):** a new body on MPFB2 (MakeHuman, CC0) with a real face, skin, eyes, brows
  and lashes; a charcoal fleece hoodie with the hood up, grey joggers, black sneakers and teal hand wraps, all with
  ambientCG fabric textures. The rig matches the old one's bone axes, so every pose, reaction and fist still works.
- **His world, rebuilt (direction C, for approval):** a textured rooftop set made in Blender (wet asphalt, a concrete
  parapet with a railing, an I-beam frame for the bag, a tyre, a boombox on a crate, AC units; ambient occlusion
  baked into the roof) in front of a city rendered with Cycles, in a night and a dusk state that follow the real
  hour. The windows still brighten with the music, the bag still swings on the kick, the sign still pulses, rain falls.
- **The last task's moment:** the music closes for a bar after the final tick and opens on the downbeat the
  celebration's climax lands on.
- **Golden day:** every task done and every food target hit gives a warmer light for the day and a gold rule under
  "Won.", with "every target hit".
- **Comeback:** the first win of a new run (after a Day One or a reset) gets its own dawn grade and the line
  "Back. The first win of the new run."
- **Victory sound per world:** the same low hit, tuned to each world (speed and a low-pass), under the song.
- **The fixed diet:** one day of six meals from a picked list of foods (vegetarian plus at most two whole eggs,
  early-morning training): ~2,900 kcal, ~164 g protein, ~404 g carbs, ~66 g fat, all from Aura's own food tables.
  The Food tab lists the meals with one-tap logging ("Logged."), the next one highlighted. Existing targets switch to
  the diet's once; with none set, the card offers them (`src/lib/food/diet.ts`, with tests).
- **The reel:** every won day's final frame is kept; Days shows them newest first. Tap to replay, Save for the
  full-size frame.

Built from the brief "Aura · The Next Level", one working commit per stage.

### Stage 1 · Sound and the moment after a win
- Sound themes actually ship now. They never did before: nothing was bundled, so Aura sat on "Off". Both themes come encrypted inside the app, install on first launch, and can be downloaded again. All 20 events play in both themes.
- The picture that appeared after a day was won is gone.

### Stage 2 · Day One
- A visible way to start a new run: press and hold "Day One" (rename it in Settings). The streak goes to zero, your history and best stay, and you can undo for 10 seconds.

### Stage 3 · Food
- About 7,800 foods (from about 1,160): Indian dishes and ingredients (INDB, IFCT 2017 with names in Indian languages), world foods, drinks, restaurant and fast food (USDA), and about 360 dishes calculated from recipes, marked as such.
- 115 INDB dishes whose numbers counted all the frying oil (poori at 738 kcal) are out; the everyday ones are back, calculated properly.
- Type a whole meal in one line ("2 rotis with dal fry, a bowl of curd and a banana"); tap a food to switch it to the next match; log all in one tap.
- Indian portions (katori, plate, piece, glass, scoop, handful), sizes (small, large), misspellings and regional names.
- A quiet dot says how sure each match is. Nothing is ever "no results": an unknown dish gets a labelled estimate you can save; with your own API key, Claude can estimate it.
- Search learns: pick a different match once and that phrase means that food from then on.
- On a list of 150 phrases written after the work and scored once: 92.7% right.

### Stage 4 · Reactions and the camera
- Six task-complete reactions per character instead of one, each in its own body language (the machine flexes, the monk's hands meet, the underdog throws a jab-jab, the warrior barely moves).
- Never the same one twice in a row, and all six before any repeats. They build through the day: small and soft early on, the big ones for the last tasks.
- A new reaction blends over one still playing; every movement starts and ends at rest.
- The camera is held by a person everywhere (home, character select, celebrations): a slow drift, a breath, a small correction now and then. A slider in Settings → Look and motion sets how much; at zero, or with reduced motion, it's steady.

### Stage 5 · The world hears more
- A gust that follows the bass and jumps on the kick: hair and cloth lift with it, the air's particles drift with it, the bamboo leans into it.
- Dust lifts around the feet on the first beat of a bar and on drops (not every beat, so it stays a moment).
- Each world has its own: the underdog's heavy bag swings on the kick and twists on the snare; the monk's bell swings slowly on strong downbeats and takes its time to settle; the hangar's crane hook swings; the storm's light shafts swell with the bass; the hangar's floor strips glow harder with it.
- All of it is physical (springs and gusts), never a flash, and all of it stops with reduced motion.
- The gust follows the mood: aggressive tracks push hard, calm and warm ones barely stir the air. The underdog's skyline eases with the high end.

### Polish from the aura review
A fresh reviewer judged every reaction, world, cinematic and screen on one question: aura, or cringe? What failed was fixed or cut:
- Cut: the machine's flex (trying too hard) and shrug (the wrong message); the underdog's touchdown pose for one ticked task (unearned) and the jab (read as a zombie reach). In their place: a sharp nod, a look at the fist, a neck roll, a chest thump.
- Fists actually close now in every reaction, the fist pumps are tucked pulls with knuckles forward (they read as waving before), the hero's reactions are twice as big, the fist goes to the heart, the monk's hands meet at the breastbone, the phoenix keeps his arms low so his mantle never vanishes.
- No cinematic frames a face in close-up any more (the machine's did, with glowing eyes); his legless overhead shot is gone too.
- The underdog's floating neon is now a sign on posts; the hangar's stray floor lines run behind the character; floor ripples come once a bar and stay small (on every beat they looked like a rhythm game); the underdog's towel no longer glows like a tube.
- Food shows the words you typed ("Curd", not "Yogurt, plain, whole milk"); the table's name stays in the source line.
- The Day One moment ends with two thin rings from the feet as the light returns, not the win's shockwave (it read like a game effect).
- The built-in smoothness test measures the day-won celebration too, and runs from Settings.

## 0.4.0 · The Final Update (29 Nov 2026)

Built from the brief "Aura · The Final Update" in seven stages, each a working commit.

### Data and safety
- Songs live in persistent storage and are mirrored as files in the app's folder; a song that can't be read heals from its mirror.
- Daily automatic backup (last 14 days kept), one-tap export and restore (`.aura` file), a safety copy before any restore.
- A crash screen that says your day is safe and reopens where you were.

### Look, speed and battery
- Quality presets Ultra, High, Balanced and Battery, picked automatically; Battery when the battery is low.
- A frame-rate overlay you can switch on in Settings.
- Rendering pauses when Aura is hidden.

### Worlds and characters
- Each character has its own world in the tracker and the select: storm ruins (hero), bamboo courtyard (silent warrior), forge hangar (machine), rooftop gym (underdog), bell temple (monk), ash field (phoenix).
- The real time of day tints every world.
- Characters breathe at their own pace, blink, sway (cloth and hair), glance toward the cursor or a phone tilt, and react to each task in their own way.

### Music
- Songs are read when added: tempo, beat grid, sections, energy, mood. Set a song's mood yourself if the reading is off.
- The world answers kick, snare, hats, bass, loudness and brightness; mood shapes the light, fog and particles.
- Camera shake on hard hits, capped, with a slider; off with reduced motion.
- Completions land on the next half beat when it's close (140 ms at most).

### Sound themes
- Modern (default) and Orchestral, from Romain Raynal's packs, every event mapped and loudness-matched.
- Install from a file or download from your own link with progress and retry; interface volume, mute, hover sounds.

### Cinematics
- Each character has three daily all-done cinematics (about 7 s) and a milestone cut (about 11 s) for 7, 30, 100 and 365 won days.
- The climax lands on a downbeat of your song. Tap or Escape skips. Replay any won day from Days.

### The day
- After the cinematic: a nudge to seal the day. The seal sheet shows how today went and copies today's musts in one tap.

### Food
- Sections in reading order: at a glance, add food, meals, insights.
- One colour per macro across the app.
- Pre- and post-workout meals; move a food between meals.
- Quick picks: often, recent, saved meals.

### Days
- Month and year views, streak timeline with resets and milestones, weekly rows, trends, and where your current pace leads (labelled as a projection).
- Day detail shows the song you won it to and the cinematic replay.

### Wall
- Admire: a hands-off film of your pictures with your song, six rotating transitions, handovers on the beat.
- Swipe through pictures.

### New
- Deep work: a focus timer; the world calms, the day steps aside, and the block logs itself.
- Weekly review on Sunday evening or Monday morning.
- Command bar (Ctrl/Cmd K) and keyboard shortcuts.
- Reminders: evening and bedtime, once a day each, with quiet hours.
- Comfort settings: motion, text size, higher contrast.
- Share card: a 9:16 image of today, saved only to your device.

### Not in this release
- Sync between phone and laptop.
- The Android app.
- Garmin.
- Share card as video.
- Poses from the Figma character sheet (the sheet wasn't available).

## 0.3.0 (28 Nov 2026)
Round 6 refinements: smoothness meter and fixes, clean edges, motion blur, music library, the world answering the music, marks, Days, intro, the wall.
