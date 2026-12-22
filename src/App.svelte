<script lang="ts">
  import { onMount } from 'svelte';
  import { fly, fade, slide } from 'svelte/transition';
  import { app, IDENTITIES } from './lib/state.svelte';
  import { realmFor, CHAPTER_LINES, REALMS, type Hero } from './lib/hero/hero';
  import { createStage, type Stage } from './lib/scene/stage';
  import { pick as pickCine, scriptOf, STILL } from './lib/world/cinema';
  import CommandBar from './lib/ui/CommandBar.svelte';
  import { reduced } from './lib/motion';
  import { check as checkReminders, notify } from './lib/reminders';
  import WeeklyReview from './lib/ui/WeeklyReview.svelte';
  import { makeCard } from './lib/share';
  import { saveAs, nativeSetup, onBack } from './lib/platform';
  import { addDays as plusDays } from './lib/time';
  import FocusCard from './lib/ui/FocusCard.svelte';
  import DayOne from './lib/ui/DayOne.svelte';
  import { matchTask, type Intent } from './lib/commands';
  import { MEAL_NAMES, mealNow } from './lib/state.svelte';
  import type { CharacterId } from './lib/world/ids';
  import { renderPrefs, isPhone, autoPreset, type Preset } from './lib/prefs';
  import { persistStorage, isTauri } from './lib/platform';
  import { dailyBackup, autoBackups, restoreAuto, restoreFromFile } from './lib/backup';
  import PerfOverlay from './lib/ui/PerfOverlay.svelte';
  import { library } from './lib/audio/library.svelte';
  import { sounds, VICTORY } from './lib/audio/sounds.svelte';
  import { wall } from './lib/wall/wall.svelte';
  import { initSync } from './lib/sync/sync.svelte';
  import { getSetting, setSetting } from './lib/db';
  import { prettyDay, isEvening, dayKey } from './lib/time';
  import { attack, release, dur } from './lib/motion';
  import { perfMode } from './lib/perf';
  import TaskBand from './lib/ui/TaskBand.svelte';
  import AddTask from './lib/ui/AddTask.svelte';
  import Onboarding from './lib/ui/Onboarding.svelte';
  import SealSheet from './lib/ui/SealSheet.svelte';
  import FoodPanel from './lib/ui/FoodPanel.svelte';
  import Intro from './lib/ui/Intro.svelte';
  import DaysView from './lib/ui/DaysView.svelte';
  import MusicSheet from './lib/ui/MusicSheet.svelte';
  import SettingsSheet from './lib/ui/SettingsSheet.svelte';
  import RoutineSheet from './lib/ui/RoutineSheet.svelte';
  import AmountEdit from './lib/ui/AmountEdit.svelte';
  import TaskInfo from './lib/ui/TaskInfo.svelte';
  import GoalsPanel from './lib/ui/GoalsPanel.svelte';
  import Loadout from './lib/ui/Loadout.svelte';
  import { haptic } from './lib/platform';
  import { sheet as sheetMotion, type Snap } from './lib/ui/sheet';
  import { goals } from './lib/goalsStore.svelte';
  import { freshStart } from './lib/measures';
  import { dayLook } from './lib/scene/director';
  import BodyPanel from './lib/ui/BodyPanel.svelte';
  import NotesSheet from './lib/ui/NotesSheet.svelte';
  import LensView from './lib/ui/LensView.svelte';
  import ShopPanel from './lib/ui/ShopPanel.svelte';
  import PackOpen from './lib/ui/PackOpen.svelte';
  import { econ } from './lib/econ/store.svelte';
  import type { Pack, Got } from './lib/econ/econ';
  import PinPad from './lib/ui/PinPad.svelte';
  import { lock } from './lib/lock.svelte';
  import { onTaskAction } from './lib/reminders';
  import { updateWidget } from './lib/widget';
  import Wall from './lib/ui/Wall.svelte';
  import LogSheet from './lib/ui/LogSheet.svelte';
  import Tour, { type Step } from './lib/ui/Tour.svelte';
  import { say, type Day as VoiceDay } from './lib/voice';

  let host: HTMLDivElement;
  /** the lights on the old world's ledge, one per finished task (kept for the call; the 2D scene uses the measures) */
  type Mark = import('./lib/world/day').Mark;
  let world: Hero | Stage | null = null, worldOf = '';
  /** bumps when a new world is built, so the effects that feed it run again */
  let worldVersion = $state(0);
  const band = library.band;
  /*
   * Four sections in a bottom bar (Today, Goals, Fuel, You), swiped between; Goals and Fuel each hold two segments; Shop
   * is a page that slides in from the right over You. `tab` names the place in the old words, for everything that reads it.
   */
  type Section = 'today' | 'goals' | 'fuel' | 'you';
  const SECTIONS: Section[] = ['today', 'goals', 'fuel', 'you'];
  let section = $state<Section>('today'), goalsSeg = $state<'stars' | 'days'>('stars'), fuelSeg = $state<'food' | 'body'>('food'), detail = $state<'shop' | null>(null), foodDay = $state(app.today);
  const visited = $state<Record<Section, boolean>>({ today: true, goals: false, fuel: false, you: false });
  $effect(() => { visited[section] = true; });
  const tab = $derived(detail === 'shop' ? 'shop' : section === 'today' ? 'day' : section === 'goals' ? (goalsSeg === 'stars' ? 'goals' : 'days') : section === 'fuel' ? fuelSeg : 'you');
  function go(w: 'day' | 'goals' | 'food' | 'body' | 'days' | 'shop' | Section) {
    if (w === 'shop') { section = 'you'; detail = 'shop'; return; }
    detail = null;
    if (w === 'day' || w === 'today') section = 'today';
    else if (w === 'goals' || w === 'days') { section = 'goals'; goalsSeg = w === 'days' ? 'days' : 'stars'; }
    else if (w === 'food' || w === 'body' || w === 'fuel') { section = 'fuel'; if (w !== 'fuel') fuelSeg = w; if (w === 'food') foodDay = app.today; }
    else section = w;
  }
  let logOpen = $state(false);
  /*
   * The first-run tour: seven lights on the parts that matter, then it's yours. Shown once to someone new (no day won yet),
   * after the opening; "How it works" under You plays it again.
   */
  let tourOpen = $state(false), tourChecked = false;
  const TOUR: Step[] = [
    { target: '.stagebox', title: 'This is you.', body: 'He climbs when you do. Win a day and he moves further up; miss one and he falls, then gets back up.', before: () => go('today') },
    { target: '.day .focal', title: 'Win the day.', body: 'Your musts are the few things that decide today. Finish all of them and the day is won.' },
    { target: '.day .list > div:first-child', title: 'Tap it when it\'s done.', body: 'One tap logs it, no confirm. The small buttons on the line add an amount or notes.' },
    { target: '.tabbar .plus, .topnav .plus', title: 'Log anything.', body: 'A task, a meal, your weight or a set, in two taps, from any screen.' },
    { target: '.layer.goals .scr', title: 'Goals.', body: 'North Stars are what you\'re becoming; each one raises a landmark in your city. Days keeps every day you\'ve won.', before: () => go('goals') },
    { target: '.layer.fuel .scr', title: 'Fuel.', body: 'Set your targets once, then log meals. Hitting them can count as one of your musts.', before: () => go('food') },
    { target: '.layer.you .stats, .layer.you .rows', title: 'You.', body: 'Days won and Grit, which only real work earns. Dress him in the Loadout, spend Grit in the Shop, keep your reasons on the Wall.', before: () => go('you') }
  ];
  function endTour(_done: boolean) { tourOpen = false; void setSetting('tourDone', true); go('today'); setTimeout(greet, 900); }
  /* his voice on the stage: a greeting when the app opens, a word when a tick is worth noticing (lib/voice.ts) */
  let said = $state(''), saidT = 0, greeted = false;
  function speak(s: string | null) { if (!s || cine || tourOpen) return; said = s; clearTimeout(saidT); saidT = window.setTimeout(() => (said = ''), 5200); }
  function voiceDay(): VoiceDay { const next = app.musts.find((t) => !t.done)?.title; return { hour: new Date().getHours(), done: app.mustsDoneAll, total: app.mustsTotalAll, next, won: app.wonToday, away, slipped: app.hardDay, streak: app.streak, name: app.name || undefined }; }
  function greet() { if (greeted || cine || tourOpen) return; greeted = true; speak(say({ kind: 'open', day: voiceDay() })); }
  $effect(() => { if (!greeted && intro === 'done' && worldReady && !cine) setTimeout(greet, 2200); });
  $effect(() => {
    if (tourChecked || intro !== 'done' || !worldReady || cine) return; tourChecked = true;
    void (async () => { if (!(await getSetting('tourDone', false)) && app.wonTotal === 0) setTimeout(() => { if (!cine) tourOpen = true; }, 1400); })();
  });
  let worldReady = $state(false), sheet = $state<'seal' | 'music' | 'settings' | 'habits' | 'jar' | 'mirror' | null>(null), wallOpen = $state(false);
  let verdict = $state(false), revealing = $state(false), reselect = $state(false);
  /* the all-done cinematic and the nudge to seal the day after it */
  let cine = $state<{ milestone: boolean; count: number; replay: boolean; grade?: 'gold' | 'dawn' | null } | null>(null), sealNudge = $state(false);
  let cineTimer = 0, daysOpen = $state<string | undefined>();
  let cmdOpen = $state(false), focusPick = $state(false), logged = $state<string | null>(null), reviewOpen = $state(false), reviewWeek = $state('');
  /** Monday of the week to review: this week from Sunday evening, last week until Monday afternoon. */
  function weekToReview(): string | null {
    const now = new Date(), dow = now.getDay(), h = now.getHours();
    const monday = (offset: number) => plusDays(app.today, -((dow + 6) % 7) + offset);
    if (dow === 0 && h >= 17) return monday(0);
    if (dow === 1 && h < 14) return monday(-7);
    return null;
  }
  function openReview(week = weekToReview() ?? plusDays(app.today, -((new Date().getDay() + 6) % 7))) { reviewWeek = week; reviewOpen = true; void setSetting('reviewSeen:' + week, true); }
  async function maybeReview() {
    const w = weekToReview(); if (!w || !app.onboarded || app.revealPending) return;
    if (await getSetting('reviewSeen:' + w, false)) return;
    const started = await getSetting<string>('startedOn', app.today); if (started > plusDays(w, 3)) return; // too new to review
    setTimeout(() => { if (!cine && !wallOpen && !app.focus) openReview(w); }, 2500);
  }
  const ident = $derived(IDENTITIES.find((i) => i.k === app.identity)!);
  const left = $derived(app.mustsTotalAll - app.mustsDoneAll);
  /* ---------- the phone: a compact line on top, the day in a sheet below, the character between ---------- */
  const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 760px)') : null;
  let phone = $state(!!narrow?.matches), up = $state(false), peek = $state(false), showDone = $state(false);
  narrow?.addEventListener('change', (e) => (phone = e.matches));
  /** the one line a phone shows on top: the real number, always */
  const line = $derived(app.wonToday ? `Won. ${app.mustsDoneAll} / ${app.mustsTotalAll} musts` : app.mustsTotalAll ? `Day ${app.dayNumber} · ${app.mustsDoneAll} / ${app.mustsTotalAll} musts` : `Day ${app.dayNumber} · not planned yet`);
  /** a ticked task stays in place for a moment, then folds away on a phone; untick it from the fold */
  let fresh = $state<Record<string, true>>({});
  const shown = (t: { uid?: string; done?: boolean }) => !phone || !t.done || showDone || !!fresh[t.uid!];
  const folded = $derived(phone && !showDone ? app.tasks.filter((t) => t.done && !fresh[t.uid!]).length : 0);
  /** where the sheet rests: peek (just the tabs and the number), day, or full */
  const snap = $derived<Snap>(peek ? 'peek' : up ? 'full' : 'day');
  function onsnap(s: Snap) { up = s === 'full'; peek = s === 'peek'; haptic(); }
  const statement = $derived(
    !app.mustsTotalAll ? 'Your day starts quiet. Add what has to happen.'
    : app.wonToday ? 'Won. Everything after this is extra.'
    : app.mustsDoneAll === 0 ? 'Your day starts in the dark.'
    : left === 1 ? 'One left. The last light is yours to switch on.'
    : `${left} left to win it.`);
  // the stickman has no character select: he is the hero
  /** the 3D world and its character select left in package 8 (17 Dec 2026): the 2D hero is the only look */
  const stick = true, showSelect = false;
  const songName = $derived(library.tracks.find((t) => t.id === library.current)?.name ?? null);

  /* ---------- intro: once per open, after the character is chosen and set up ---------- */
  let intro = $state<'pending' | 'on' | 'opening' | 'done'>(perfMode ? 'done' : 'pending'), introShort = $state(false), needsTap = $state(false);
  let worldIsReady: () => void = () => {};
  const worldReadyP = new Promise<void>((r) => { worldIsReady = r; setTimeout(r, 7000); /* never trap anyone behind the door */ });
  const partOfDay = () => { const h = new Date().getHours(); return h < 4 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
  /* small, unannounced: a different line on a milestone morning or on the anniversary of the start */
  let startedOn = $state<string | null>(null);
  $effect(() => { if (app.ready) getSetting<string | null>('startedOn', null).then((v) => (startedOn = v)); });
  const delight = $derived.by(() => {
    if (startedOn && startedOn !== app.today && startedOn.slice(5) === app.today.slice(5)) { const y = +app.today.slice(0, 4) - +startedOn.slice(0, 4); return y === 1 ? 'A year ago today, you started.' : `${y} years ago today, you started.`; }
    if (!app.wonToday && [7, 30, 100, 365].includes(app.streak)) return `${app.streak} won in a row. Today is the next one.`;
    return null;
  });
  const introLabel = $derived(delight ?? `${partOfDay()} · Day ${app.dayNumber}${app.streak > 1 ? ` · ${app.streak} won in a row` : ''}${app.revealPending ? ' · your sealed day is waiting' : app.wonToday ? ' · today is won' : ''}`);
  async function startIntro() {
    if (perfMode || !app.onboarded || !app.chosen) { intro = 'done'; return; }
    introShort = (await getSetting<string | null>('introOn', null)) === app.today;
    void setSetting('introOn', app.today);
    intro = 'on';
    if (library.current != null) needsTap = !(await library.canAutoplay());
  }
  function introOpen() { intro = 'opening'; if (library.current != null && !library.playing) void library.start(); }

  /* ---------- the day pushed into the world and the band ---------- */
  /* repeats and habits: the sheet opens with what was typed; amounts open a small editor under their band */
  /* the Wall's lock: a PIN first when one is set; it locks again when Aura goes to the background */
  let pinOpen = $state(false), lensOpen = $state(false), pinFor = $state<'wall' | 'lens'>('wall');
  function openWall() { if (lock.isOpen()) { lock.touch(); wallOpen = true; } else { pinFor = 'wall'; pinOpen = true; } }
  function openLens() { if (lock.isOpen()) { lock.touch(); lensOpen = true; } else { pinFor = 'lens'; pinOpen = true; } }
  $effect(() => { void lock.load(); });
  $effect(() => { const relock = () => { if (document.hidden) { lock.relock(); if (lock.on) { wallOpen = false; lensOpen = false; } } }; document.addEventListener('visibilitychange', relock); return () => document.removeEventListener('visibilitychange', relock); });
  let infoOpen = $state<string | null>(null);
  let repeatDraft = $state<{ title: string; kind: 'must' | 'extra' } | null>(null), amountOpen = $state<string | null>(null);
  function setAmount(t: (typeof app.tasks)[number], got: number) {
    const was = t.done, won = app.setAmount(t, got);
    if (t.done && !was) { const all = app.tasks.length, done = app.tasks.filter((x) => x.done).length; onBeat(() => { world?.react(all ? done / all : 0.5); if (!won) sounds.play('taskDone'); }); amountOpen = null; }
    after(won);
  }
  function runUndo() { app.runUndo(); sounds.play('taskUndo'); pushDay(); setTimeout(() => pushDay(), 80); }
  /** the world's landmarks and the Goals screen's Momentum, from the measures (a moment after a change, so ticks stay instant) */
  let measureT = 0;
  /** today's look (weather, season, framing) from the director, once per day */
  let lookOf = '';
  $effect(() => { const d = app.today; if (worldReady && world && 'setDayLook' in world && lookOf !== d) { lookOf = d; world.setDayLook(dayLook(d), app.streak > 0); } });
  function measureSoon() { clearTimeout(measureT); measureT = window.setTimeout(async () => { const ws = await goals.measure(app.today, $state.snapshot(app.routines)); if (world && 'setState' in world) world.setState(ws); }, 400); }
  function pushDay(instant = false) {
    measureSoon();
    // partial amounts count: 3 of 5 km lights the world 60% of that must's share
    const m = app.mustsTotalAll ? app.mustsShare / app.mustsTotalAll : 0, e = app.extras.length ? app.extrasDone / app.extras.length : 0;
    const t = app.targets, fuel = t ? Math.min(1, (Math.min(1, app.totals.p / t.p) + Math.min(1, app.totals.kcal / t.kcal)) / 2) : 0;
    band.setProgress(m, e, app.wonToday, instant);
    world?.setDay({ musts: app.mustsShare, mustsTotal: app.mustsTotalAll, extras: app.extrasDone, extrasTotal: app.extras.length, won: app.wonToday, fuel });
    if (!cine) world?.grade(app.golden ? 'gold' : null); // a golden day keeps its warmer light
    if (!app.wonToday) sealNudge = false; // unticked: the day isn't won, so nothing to seal yet
    const marks: Mark[] = app.tasks.filter((x) => x.done).map((x) => ({ key: x.uid!, kind: x.kind }));
    if (app.foodCounts && app.foodDone) marks.push({ key: 'food-' + app.today, kind: 'food' });
    world?.setMarks(marks);
    updateWidget({ day: app.dayNumber, done: app.mustsDoneAll, total: app.mustsTotalAll, won: app.wonToday, streak: app.streak, musts: app.musts.map((x) => ({ t: x.title, d: x.done })) });
  }
  function after(wonNow: boolean) {
    pushDay();
    if (!wonNow) return;
    if (library.playing && songName) void app.saveDaySong(app.today, songName);
    void (async () => {
      // the tick that wins the day plays its cinematic; win it again after an untick and the same one plays again
      if (world) { await playCine(app.today, (await app.cineOf(app.today)) ? 'again' : 'live'); return; }
      onBeat(() => sounds.play('allDone'));
      verdict = true; setTimeout(() => (verdict = false), 2600);
    })();
  }
  /**
   * Play a day's cinematic. Live: the variation comes from the date (milestones on 7, 30, 100, 365 won) and is
   * saved so Days replays the same one. Again: the day was won, unticked and won again, so its own cinematic plays
   * again with the music and the verdict (the day's still stays the first one). Replay: from Days, quietly.
   * The climax lands on a downbeat of the song when one is playing.
   */
  async function playCine(date: string, mode: 'live' | 'again' | 'replay') {
    if (!world || cine) return;
    const c = app.identity as CharacterId, reduce = renderPrefs.reduce, replay = mode === 'replay';
    let script, m: boolean, count = 0;
    if (mode === 'again') {
      const r = await app.cineOf(date), p = pickCine(c, date, 0); count = await app.wonRun();
      m = !!r?.m; script = reduce ? STILL : r?.c === c && r.v >= 0 ? scriptOf(c, m ? 99 : r.v) : p.script;
    } else if (replay) {
      const r = await app.cineOf(date), p = pickCine(c, date, 0);
      m = !!r?.m; script = reduce ? STILL : scriptOf(c, m ? 99 : (r?.v ?? p.variant));
    } else {
      count = await app.wonRun(); const p = pickCine(c, date, count, reduce);
      script = p.script; m = p.milestone; void app.saveCine(date, { c, v: p.variant, m });
    }
    sheet = null; sealNudge = false; verdict = false;
    const land = library.playing ? band.landing(script.climax * 0.8, script.climax * 1.35) : null;
    // the day's own grade: gold when every task and food target was hit, dawn for the first win after a Day One
    const grade: 'gold' | 'dawn' | null = mode !== 'live' ? ((await app.frames()).find((f) => f.date === date)?.grade ?? (app.golden && !replay ? 'gold' : null)) : app.golden ? 'gold' : (await app.comeback(count)) ? 'dawn' : null;
    world.grade(grade);
    // the 2D hero: what rose today floats around him in the slow part (real numbers, from the same rules as the wallet)
    if ('setValues' in world) { const done = app.tasks.filter((t) => t.done).length; world.setValues(replay ? [] : [`+${Math.min(8, done) * 4 + 40} Grit`, `${app.wonTotal} days won`, `${app.streak} day streak`, `${app.mustsDoneAll} of ${app.mustsTotalAll} musts`]); }
    cine = { milestone: m, count, replay, grade };
    const at = world.cinematic(script, land?.at ?? null, land?.period ?? null, () => {
      cine = null; verdict = false; clearTimeout(cineTimer);
      // the won moment belongs to the celebration and the seal, nothing else (no wall pictures)
      if (!replay && !app.tomorrowSealed) sealNudge = true;
      if (!replay) void chapterLine();
    }) ?? script.climax;
    // the last task's moment: the music closes for a bar and opens on the beat the climax lands on
    if (!replay && land && !('setValues' in world)) band.dropAt(at);   // the 2D hero slows the song itself and snaps it back
    // no song playing: a short default bed builds to the beat instead, so the moment never lands in silence
    if (!land && !reduce) sounds.bed(at, VICTORY[c]);
    // the sound and the verdict arrive with the climax: one low hit, tuned to this world, under the song
    cineTimer = setTimeout(() => { if (!cine) return; sounds.play(m ? 'milestone' : 'allDone', undefined, VICTORY[c]); verdict = true; }, Math.max(0, at * 1000 - 25));
    // the frame where the slow motion settles is kept: for the reel in Days, and to save (taken without stopping)
    if (mode === 'live') { const fa = world.lingerAt; setTimeout(async () => { const b = await world?.snapshot(); if (b) void app.saveFrame(date, b, grade ?? undefined); }, ((fa ?? at + 1.4) + 0.35) * 1000); }
  }
  /* ---------- deep work ---------- */
  $effect(() => { world?.focus(!!app.focus); });
  async function startFocus(min: number) {
    focusPick = false; sheet = null; await app.startFocus(min);
    // focus music: a song read as calm, if there is one
    const calm = library.tracks.find((t) => (t.mood ?? t.auto) === 'calm');
    if (calm && calm.id !== library.current) await library.play(calm.id);
    if (library.current != null && !library.playing) void library.start();
  }
  async function endFocus(log: boolean) {
    if (!app.focus) return;
    const min = await app.endFocus(log); pushDay();
    if (!min) return;
    if (document.hidden) void notify('Deep work done.', `Logged · ${min} min.`);
    world?.seal(); sounds.play('allDone');
    logged = `Deep work · ${min} min`; setTimeout(() => (logged = null), 3200);
  }

  /* ---------- the command bar ---------- */
  const taskOf = (q: string, done?: boolean) => matchTask(app.tasks.filter((t) => done == null || t.done === done), q);
  function describe(i: Intent): string {
    switch (i.kind) {
      case 'log': return `Log ${i.items.join(' · ')} to ${MEAL_NAMES[mealNow()].toLowerCase()}`;
      case 'done': { const t = taskOf(i.task, false); return t ? `Complete “${t.title}”` : 'No open task like that today.'; }
      case 'undo': { const t = taskOf(i.task, true); return t ? `Mark “${t.title}” not done` : 'No finished task like that today.'; }
      case 'add': return `Add ${i.extra ? 'an extra' : 'a must'} for ${i.tomorrow ? 'tomorrow' : 'today'}: “${i.title}”`;
      case 'song': return { next: 'Next song', prev: 'Previous song', play: 'Play the music', pause: 'Pause the music' }[i.to];
      case 'focus': return `Start ${i.minutes} min of deep work`;
      case 'focusEnd': return app.focus ? 'End deep work and log it' : 'No deep work running.';
      case 'open': return 'Open ' + { food: 'Food', days: 'Days', day: 'the day', wall: 'the wall', admire: 'the wall', music: 'your songs', settings: 'settings', seal: 'tomorrow', review: 'the weekly review' }[i.what];
      case 'replay': return app.wonToday ? "Replay today's cinematic" : "Today isn't won yet.";
      default: return '';
    }
  }
  async function run(i: Intent): Promise<string> {
    switch (i.kind) {
      case 'log': {
        const { resolveText } = await import('./lib/food/store');
        const own = app.ownFoods.map((f) => ({ id: String(f.id), n: f.n, a: [], u: f.u, g: f.g, k: f.k, p: f.p, c: f.c, f: f.f, own: true }));
        const recent = new Set(app.recent.map((e) => e.foodId)), ok: string[] = []; let won = false;
        // the whole line at once, so "mac and cheese" stays one food and "rice and dal" is two
        for (const m of await resolveText(i.text ?? i.items.join(', '), own, recent)) {
          won = app.logFood(m.food, m.grams) || won;
          ok.push(`${m.food.n.split(',')[0]} ${Math.round(m.grams)} g${m.food.est ? ' (estimate)' : ''}`);
        }
        if (ok.length) { sounds.play('foodLogged'); after(won); }
        return ok.length ? `Logged. ${ok.join(' · ')}` : '';
      }
      case 'done': case 'undo': {
        const t = taskOf(i.task, i.kind === 'undo'); if (!t) return describe(i);
        toggle(t); return i.kind === 'done' ? '' : `“${t.title}” is open again.`;
      }
      case 'add': { await app.addTask(i.tomorrow ? plusDays(app.today, 1) : app.today, i.title, i.extra ? 'extra' : 'must'); sounds.play('confirm'); pushDay(); return `Added “${i.title}”${i.tomorrow ? ' for tomorrow' : ''}.`; }
      case 'song':
        if (i.to === 'next') await library.next(); else if (i.to === 'prev') await library.prev(); else if (i.to === 'play') await library.start(); else await library.pause();
        return '';
      case 'focus': await startFocus(i.minutes); return '';
      case 'focusEnd': await endFocus(true); return '';
      case 'open':
        if (i.what === 'food' || i.what === 'days' || i.what === 'day') go(i.what);
        else if (i.what === 'wall' || i.what === 'admire') openWall();
        else if (i.what === 'review') openReview();
        else sheet = i.what;
        return '';
      case 'replay': if (app.wonToday) void playCine(app.today, 'replay'); return app.wonToday ? '' : describe(i);
      default: return '';
    }
  }
  /** Laptop shortcuts; never while typing, never over a cinematic or the wall. */
  function shortcut(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); cmdOpen = !cmdOpen; return; }
    const el = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || cmdOpen || cine || wallOpen || intro !== 'done' || el.closest('input, textarea, select, [contenteditable]')) return;
    const k = e.key;
    if (k === '/' || k === '?') { e.preventDefault(); cmdOpen = true; }
    else if (k === '1') go('today'); else if (k === '2') go('goals'); else if (k === '3') go('food'); else if (k === '4') go('you');
    else if (k === '+' || k === '=') { e.preventDefault(); logOpen = true; }
    else if (k === 'n' || k === 'N') { e.preventDefault(); go('today'); setTimeout(() => (document.querySelector('.day input[aria-label="Task name"]') as HTMLInputElement | null)?.focus(), 60); }
    else if (k === 'f' || k === 'F') { e.preventDefault(); go('food'); setTimeout(() => (document.querySelector('input[aria-label="Log food"]') as HTMLInputElement | null)?.focus(), 80); }
    else if (k === 't' || k === 'T') sheet = 'seal';
    else if (k === 'w' || k === 'W') openWall();
    else if (k === 'm' || k === 'M') sheet = 'music';
    else if (k === ']') void library.next(); else if (k === '[') void library.prev();
  }
  /** Save today's card (9:16) to this device. */
  async function saveCard() {
    const cur = library.tracks.find((t) => t.id === library.current);
    const blob = await makeCard({ snapshot: (await world?.snapshot()) ?? null, colour: app.colour, day: app.dayNumber, won: app.wonToday, musts: [app.mustsDoneAll, app.mustsTotalAll], streak: app.streak,
      kcal: app.targets ? [app.totals.kcal, app.targets.kcal] : undefined, protein: app.targets ? [app.totals.p, app.targets.p] : undefined,
      song: library.playing ? cur?.name : null, mood: library.playing ? (cur?.mood ?? cur?.auto ?? null) : null, character: ident.name });
    await saveAs(`aura-day-${app.dayNumber}.png`, blob); sealNudge = false;
  }
  /* ---------- Day One: a new run, with a short moment and a 10 s undo ---------- */
  let back = $state<{ best: number; prev: number } | null>(null), backT = 0;
  async function startDayOne() {
    sheet = null; const prev = await app.dayOne();
    world?.dayOne(); sounds.play('reset'); pushDay();
    back = { best: app.best, prev }; clearTimeout(backT); backT = setTimeout(() => (back = null), 10000);
  }
  async function undoDayOne() { clearTimeout(backT); back = null; await app.undoDayOne(); pushDay(); sounds.play('taskUndo'); }
  function skipCine() { if (!cine) return; clearTimeout(cineTimer); world?.skipCinematic(); }
  /**
   * Completions land on the music: the reaction and its sound wait for the next half beat when it's close
   * (at most 140 ms, so the tap still feels instant). The tick itself shows at once. No music: no wait.
   */
  function onBeat(fn: () => void) {
    const ms = library.playing ? band.nextBeatIn(true) : null;
    if (ms != null && ms <= 140) setTimeout(fn, ms); else fn();
  }
  function toggle(t: (typeof app.tasks)[number]) {
    const won = app.toggle(t);
    if (t.done && t.uid) { const k = t.uid; fresh[k] = true; setTimeout(() => delete fresh[k], 1500); }
    const all = app.tasks.length, done = app.tasks.filter((x) => x.done).length;
    if (t.done) onBeat(() => { world?.react(all ? done / all : 0.5); if (!won) sounds.play('taskDone'); }); else sounds.play('taskUndo');
    if (t.done && !won) { const must = app.musts.includes(t), run = t.routine && app.habits[t.routine]?.unit === 'days' ? app.habits[t.routine].current : 0; speak(say({ kind: 'tick', day: voiceDay(), title: t.title, must, run, first: must && app.mustsDoneAll === 1 })); }
    after(won);
  }
  async function onSong(f: File) {
    const id = await library.add([f]); if (id == null) return;
    if (library.current == null) { await library.cue(id); band.setSpeed(app.speed); band.setMuted(app.muted); await library.start(); }
    else await library.play(id);
    pushDay(true);
  }
  function finishOnboarding() { app.finishOnboarding(); world?.setPhase('day'); pushDay(); }
  async function reveal() {
    revealing = true; world?.setPhase('day'); pushDay();
    setTimeout(async () => { await app.markRevealed(); revealing = false; }, dur(400 + app.tasks.length * 260 + 1400));
  }
  async function chosen(id: string) { await app.choose(id); reselect = false; }
  function play() { void library.start(); }

  /* the world follows the chosen character; it is built after the select so only one 3D scene runs at a time */
  $effect(() => {
    if (!app.ready || (!stick && (!app.chosen || reselect)) || !host) return;
    const key = (stick ? 'stickman' : app.identity + '|' + presetKey) + '|' + app.motion;
    if (worldOf === key && world) return;
    world?.dispose(); worldReady = false; worldOf = key;
    if (app.motion === 'system') delete document.documentElement.dataset.motion; else document.documentElement.dataset.motion = app.motion;
    renderPrefs.reduce = reduced(); // the world reads this once, when it's built
    const w = createStage(host, { music: () => band.analyse(), reduce: renderPrefs.reduce, tape: (k) => band.tape(k), snap: () => { band.snap(); band.setProgress(1, 0, true, true); haptic('medium'); }, rise: () => haptic('medium') });
    world = w; worldVersion++;
    w.frame(1.1);
    w.onReady(() => {
      if (world !== w) return;
      worldReady = true; worldIsReady();
      if (app.onboarded && !app.revealPending) { w.setPhase('day'); pushDay(); }
    });
  });
  $effect(() => { if (reselect && world && !stick) { world.dispose(); world = null; worldOf = ''; worldReady = false; } });
  /* the stickman's realm: the highest chapter reached by total days won (Ink, then Dusk at 30, Void at 180), or one chosen */
  const realmNow = () => { const r = app.realm, reached = REALMS.find((x) => x.k === r); return r === 'auto' || !reached || app.wonTotal < reached.from ? realmFor(app.wonTotal) : r; };
  $effect(() => { void worldVersion; const r = realmNow(); if (world && 'setRealm' in world) world.setRealm(r); });
  $effect(() => { void worldVersion; const st = { streak: app.streak, wonTotal: app.wonTotal, hard: app.hardDay, low: lowBattery }; if (world && 'setStory' in world) world.setStory(st); });
  /* the story's one line per chapter, once, after the day that reaches it */
  let chapter = $state<{ name: string; line: string } | null>(null);
  /* rewards: earned from your history; what he wears follows the shop (and anything being tried on) */
  let opening = $state<{ got: Got[]; embers: number; pack: Pack } | null>(null);
  async function openPack(pack: Pack, key?: string) { const r = await econ.open(pack, key); if (r) opening = r; }
  async function openMany(pack: 'daily' | 'chest', n: number) { const r = await econ.openMany(pack, n); if (r) opening = r; }
  const waitingN = $derived(econ.wallet.dailyLeft + econ.wallet.chestsLeft + econ.wallet.gifts.length);
  $effect(() => { if (app.ready) void econ.load(); });
  $effect(() => { void app.streak; void app.wonToday; if (app.ready) void econ.refresh(); });
  $effect(() => { void worldVersion; const l = econ.look(); if (world && 'setLook' in world) world.setLook(l); });
  /** Back.: two or more days away with something planned, and nothing done yet today. One easy thing gets him up. */
  const away = $derived(goals.ws?.back && !app.tasks.some((t) => t.done) ? goals.ws.away : 0);
  const easy = $derived([...app.extras, ...app.musts].filter((t) => !t.done).sort((a, b) => (a.target ?? 0) - (b.target ?? 0) || a.title.length - b.title.length)[0]);
  const fresh0 = $derived(freshStart(app.today));
  const freshName = $derived(new Date(fresh0 + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }));
  /** the morning: the first open of a day says which day it is, and the musts come up one at a time */
  let morning = $state<string | null>(null), rising = $state(false);
  $effect(() => { if (!worldReady || !app.ready || cine) return; void (async () => {
    const { getSetting, setSetting } = await import('./lib/db'); if ((await getSetting('openedOn', '')) === app.today) return;
    await setSetting('openedOn', app.today); rising = true; morning = `Day ${app.dayNumber}.`; haptic();
    setTimeout(() => (morning = null), 2600); setTimeout(() => (rising = false), 3200); })(); });
  /** the Loadout: everything he wears and the numbers behind him, full screen over the world */
  let loadout = $state(false);
  $effect(() => { if (tab !== 'shop' && !loadout) econ.trying = null; });
  /** the fitting room: trying something on shrinks the shop to a bar and brings the camera in on him */
  const fitting = $derived(tab === 'shop' && !!econ.trying);
  /** You shows him close: the same framing as the fitting room, under the screen's clear top */
  $effect(() => { const f = fitting || loadout || (section === 'you' && !detail && !phone); if (world && 'fit' in world) world.fit(f, fitting && phone ? 0.74 : 0.42); });
  /*
   * Swiping between sections: the screens follow the finger (rubber at the ends) and settle on release by distance and
   * speed. Only a clearly sideways move takes over; anything vertical stays with the sheet or the scroll.
   */
  const cur = $derived(SECTIONS.indexOf(section));
  let dragX = $state(0), dragging = $state(false), pg0: { x: number; y: number; t: number; mode: 'none' | 'x' | 'no' } | null = null, pgLast: [number, number][] = [];
  function pgStart(e: TouchEvent) {
    if (e.touches.length !== 1 || cine || detail || fitting) { pg0 = null; return; }
    const t = e.touches[0], el = e.target as HTMLElement;
    pg0 = el.closest('input, textarea, select, [type=range], .fitting, .cards, .scrollx, .noswipe') ? null : { x: t.clientX, y: t.clientY, t: performance.now(), mode: 'none' }; pgLast = [];
  }
  function pgMove(e: TouchEvent) {
    if (!pg0 || pg0.mode === 'no') return; const t = e.touches[0], dx = t.clientX - pg0.x, dy = t.clientY - pg0.y;
    if (pg0.mode === 'none') { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; pg0.mode = Math.abs(dx) > 1.2 * Math.abs(dy) ? 'x' : 'no'; if (pg0.mode === 'no') return; pg0.x = t.clientX; dragging = true; }
    e.preventDefault(); let d = t.clientX - pg0.x; const W = innerWidth;
    if ((cur === 0 && d > 0) || (cur === SECTIONS.length - 1 && d < 0)) d = Math.sign(d) * Math.sqrt(Math.abs(d)) * 6;   // the ends give a little
    dragX = Math.max(-W, Math.min(W, d)); pgLast.push([performance.now(), t.clientX]); if (pgLast.length > 5) pgLast.shift();
  }
  function pgEnd() {
    if (!pg0) return; const was = pg0.mode; pg0 = null; if (was !== 'x') { dragging = false; return; }
    const a = pgLast[0], b = pgLast[pgLast.length - 1], v = a && b && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;   // px per ms
    const W = innerWidth, j = dragX < -W * 0.28 || v < -0.45 ? cur + 1 : dragX > W * 0.28 || v > 0.45 ? cur - 1 : cur;
    dragging = false; dragX = 0;
    if (j !== cur && j >= 0 && j < SECTIONS.length) { if (SECTIONS[j] === 'fuel' && fuelSeg === 'food') foodDay = app.today; section = SECTIONS[j]; haptic(); }
  }
  /* the Shop page: an edge swipe from the left takes it back to You */
  let dtX = $state(0), dt0: { x: number; y: number; on: boolean } | null = null;
  function dtStart(e: TouchEvent) { const t = e.touches[0]; dt0 = t.clientX < 28 && !econ.trying ? { x: t.clientX, y: t.clientY, on: false } : null; }
  function dtMove(e: TouchEvent) { if (!dt0) return; const t = e.touches[0], dx = t.clientX - dt0.x; if (!dt0.on) { if (Math.abs(t.clientY - dt0.y) > Math.abs(dx)) { dt0 = null; return; } if (dx < 8) return; dt0.on = true; } e.preventDefault(); dtX = Math.max(0, dx); }
  function dtEnd() { if (dt0?.on && dtX > innerWidth * 0.3) { detail = null; haptic(); } dt0 = null; dtX = 0; }
  /** touch handlers that may stop the page scrolling (Svelte's own touchmove handlers are passive) */
  function touch(node: HTMLElement, h: { start: (e: TouchEvent) => void; move: (e: TouchEvent) => void; end: () => void }) {
    const s = (e: TouchEvent) => h.start(e), m = (e: TouchEvent) => h.move(e), en = () => h.end();
    node.addEventListener('touchstart', s, { passive: true }); node.addEventListener('touchmove', m, { passive: false }); node.addEventListener('touchend', en); node.addEventListener('touchcancel', en);
    return { destroy() { node.removeEventListener('touchstart', s); node.removeEventListener('touchmove', m); node.removeEventListener('touchend', en); node.removeEventListener('touchcancel', en); } };
  }
  /* the + button's choices that live elsewhere */
  function logMeal() { go('food'); setTimeout(() => (document.querySelector('input[aria-label="Log food"]') as HTMLInputElement | null)?.focus(), 380); }
  function logSet() { go('body'); setTimeout(() => { const el = [...document.querySelectorAll('.fuel .label')].find((x) => x.textContent?.startsWith('Strength')); el?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }, 420); }
  const ICON: Record<Section, string> = {
    today: 'M4 18h16M7 18v-5l5-4 5 4v5M12 4v2M5.6 6.6l1.4 1.4M18.4 6.6 17 8',
    goals: 'M12 3l2.2 5.6 6 .4-4.6 3.8 1.5 5.8L12 15.4 6.9 18.6l1.5-5.8L3.8 9l6-.4L12 3Z',
    fuel: 'M12 3c3.5 4 6 7.2 6 10.4A6 6 0 0 1 6 13.4C6 10.2 8.5 7 12 3Z',
    you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5'
  };
  const NAME: Record<Section, string> = { today: 'Today', goals: 'Goals', fuel: 'Fuel', you: 'You' };
  // the Goals tab reads fresh each time it opens, so what sync brought from the other device shows
  $effect(() => { if (tab === 'goals') void goals.load().then(measureSoon); });
  async function chapterLine() {
    if (!stick) return;
    const due = CHAPTER_LINES.filter(([n]) => app.wonTotal >= n); if (!due.length) return;
    const seen = await Promise.all(due.map(([n]) => getSetting('story:' + n, false))), open = due.filter((_, i) => !seen[i]);
    if (!open.length) return;
    for (const [n] of open) await setSetting('story:' + n, true);
    const [, name, line] = open[open.length - 1]; chapter = { name, line }; setTimeout(() => (chapter = null), 9000);
  }
  $effect(() => { world?.pause(wallOpen); });
  /* interface sounds for the moments that aren't a single button */
  let lastSheet: string | null = null, lastTab = 'day', lastWall = false;
  $effect(() => { const sh = sheet; if (sh !== lastSheet) { sounds.play(sh ? 'open' : 'close'); lastSheet = sh; } });
  $effect(() => { const t = tab; if (t !== lastTab) { sounds.play('transition'); lastTab = t; } });
  $effect(() => { const w = wallOpen; if (w !== lastWall) { sounds.play('transition'); lastWall = w; } });
  $effect(() => { if (app.pendingMiss) sounds.play('notify'); });
  let lastSong: number | null | undefined;
  $effect(() => { const c = library.current; if (lastSong !== undefined && c != null && c !== lastSong) sounds.play('songChange'); lastSong = c; });
  $effect(() => { if (intro === 'on') setTimeout(() => sounds.play('welcome'), 380); });
  $effect(() => { renderPrefs.motionBlur = app.motionBlur ?? !isPhone(); renderPrefs.shake = app.shake; renderPrefs.hand = app.handheld; });
  /* comfort settings live on the document so every screen follows them */
  $effect(() => {
    const d = document.documentElement;
    if (app.motion === 'system') delete d.dataset.motion; else d.dataset.motion = app.motion;
    renderPrefs.reduce = reduced();
    if (app.contrast) d.dataset.contrast = 'high'; else delete d.dataset.contrast;
    d.style.setProperty('--ui-zoom', String(app.textSize));
  });
  /* quality: the user's pick, or the device's own (battery when it runs low); a change rebuilds the scene */
  let lowBattery = $state(false), presetKey = $state('');
  $effect(() => {
    const p: Preset = app.quality === 'auto' ? (lowBattery ? 'battery' : autoPreset()) : app.quality;
    renderPrefs.preset = p; renderPrefs.pixels = app.pixels; presetKey = p + '|' + app.pixels;
  });

  if (perfMode) (window as unknown as Record<string, unknown>).__auraApp = {
    intro: () => { introShort = false; needsTap = false; intro = 'on'; },
    wall: (on: boolean) => (wallOpen = on), tab: (t: 'day' | 'goals' | 'food' | 'body' | 'days' | 'shop') => go(t), song: onSong
  };

  /* a wiped database on Windows: offer the latest automatic backup before starting over */
  let restoreOffer = $state<string | null>(null), restoring = $state(false);
  async function acceptRestore() { if (!restoreOffer) return; restoring = true; await restoreAuto(restoreOffer); location.reload(); }

  onMount(() => {
    void persistStorage();
    void sounds.load();
    // every button gets its tap, every hover a whisper (mouse only); specific moments play their own sound
    const QUIET = '[data-sound="none"], .band, [role=tab], .tracks .name, .card';
    const press = (e: PointerEvent) => {
      if (app.focus) return; // deep work is quiet
      const el = (e.target as HTMLElement).closest('button, [role=radio], label.btn, label.file, input[type=checkbox], select'); if (!el || el.closest(QUIET)) return;
      if (el.matches('[role=radio]')) sounds.play('toggleOn');
      else if (el.matches('input[type=checkbox]')) sounds.play((el as HTMLInputElement).checked ? 'toggleOff' : 'toggleOn');
      else if (/remove|delete/i.test(el.getAttribute('aria-label') ?? el.textContent ?? '')) sounds.play('delete');
      else sounds.play('tap');
    };
    let hovered: Element | null = null;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as HTMLElement).closest('button, [role=tab], .card, .cell, .tracks li, .meal .item'); if (el === hovered) return; hovered = el;
      if (el && !(el as HTMLButtonElement).disabled) sounds.play('hover');
    };
    addEventListener('pointerdown', press, true); addEventListener('pointerover', over, true);
    // changes from another device: reload what they touched, quietly (a win there doesn't replay its cinematic here)
    const synced = async (e: Event) => {
      if (cine) { setTimeout(() => void synced(e), 2000); return; }
      const kinds = (e as CustomEvent<{ kinds: string[] }>).detail?.kinds ?? [];
      await app.load(); pushDay();
      if (kinds.includes('song') || kinds.includes('set')) await library.refresh();
      if (kinds.includes('pic')) void wall.load();
    };
    addEventListener('perseveer:synced', synced);
    type Battery = EventTarget & { level: number; charging: boolean };
    (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery?.().then((b) => { const f = () => (lowBattery = b.level < 0.2 && !b.charging); f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); }).catch(() => {});
    app.load().then(async () => {
      if (!app.onboarded && !app.chosen && isTauri() && !perfMode) { const b = await autoBackups(); if (b.length) restoreOffer = b[0]; }
      await library.load();
      band.setSpeed(app.speed); band.setMuted(app.muted);
      const id = library.openingTrack(); if (id != null) await library.cue(id);
      void wall.load();
      if (!perfMode) void initSync();
      await startIntro();
      if (intro === 'done' && id != null && !perfMode) void library.start();
      if (!perfMode) void maybeReview();
      // once a day, in the background: mirror new songs and pictures, snapshot everything
      if (app.onboarded) setTimeout(() => void dailyBackup().catch(() => {}), 6000);
    });
    // a tap anywhere starts the music if the platform held it back
    const unlock = () => { if (library.blocked && library.current != null) void library.start(); };
    addEventListener('pointerdown', unlock);
    // silence when the app isn't in front; back with a fade when it is
    let resume = false;
    const vis = () => {
      // deep work keeps its music going while you work in other windows
      if (document.hidden) { if (app.focus) return; resume = library.playing; if (resume) void library.pause(); }
      else if (resume) { resume = false; void library.start(); }
    };
    document.addEventListener('visibilitychange', vis);
    // Android: dark system bars, and the back gesture closes what's open before it leaves the app
    void nativeSetup();
    const offBack = onBack(() => {
      if (sheet) { sheet = null; return true; }
      if (wallOpen) { wallOpen = false; return true; }
      if (cmdOpen) { cmdOpen = false; return true; }
      if (reviewOpen) { reviewOpen = false; return true; }
      if (logOpen) { logOpen = false; return true; }
      if (loadout) { loadout = false; return true; }
      if (detail) { detail = null; return true; }
      if (section !== 'today') { section = 'today'; return true; }
      return false;
    });
    // reminders: checked each minute and when Aura goes to the background
    const remind = () => { if (!app.ready || !app.onboarded) return; void checkReminders({ today: app.today, open: Math.max(0, app.mustsTotalAll - app.mustsDoneAll), won: app.wonToday, tomorrowSealed: app.tomorrowSealed, hidden: document.hidden, r: $state.snapshot(app.reminders),
      tasks: app.tasks.filter((t) => t.at && !t.done).map((t) => ({ uid: t.uid!, title: t.title, at: t.at! })) }); };
    // Android: Done on a task's reminder opens Aura and ticks it (with the usual undo)
    void onTaskAction(async (uid, action) => {
      for (let i = 0; i < 100 && !app.ready; i++) await new Promise((r) => setTimeout(r, 100));
      const t = app.tasks.find((x) => x.uid === uid); if (!t) return;
      go('today'); if (action === 'done' && !t.done) toggle(t);
    });
    const remindT = setInterval(remind, 60000); document.addEventListener('visibilitychange', remind);
    // past midnight with Aura still open: the new day starts (its repeats and habits are made) without a restart
    const roll = () => { if (app.ready && !document.hidden && dayKey() !== app.today && !cine) void app.load().then(() => pushDay()); };
    const rollT = setInterval(roll, 60000); document.addEventListener('visibilitychange', roll);
    // Windows app: fade the music out before the window closes
    let unlisten: (() => void) | undefined;
    if ('__TAURI_INTERNALS__' in window) {
      import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        unlisten = await win.onCloseRequested(async (e) => {
          e.preventDefault();
          if (library.playing) await library.pause(library.fades.close);
          await win.destroy();
        });
      }).catch(() => {});
    }
    return () => { removeEventListener('perseveer:synced', synced); void offBack.then((off) => off()); clearInterval(remindT); document.removeEventListener('visibilitychange', remind); clearInterval(rollT); document.removeEventListener('visibilitychange', roll); removeEventListener('pointerdown', press, true); removeEventListener('pointerover', over, true); removeEventListener('pointerdown', unlock); document.removeEventListener('visibilitychange', vis); unlisten?.(); world?.dispose(); };
  });
</script>

<div bind:this={host} class="world" class:on={worldReady && !showSelect} class:lift={stick && phone && !cine} class:fitlift={phone && loadout} class:trylift={phone && fitting} aria-hidden="true"></div>
<!-- where he stands: the tour's first light points here -->
<div class="stagebox" aria-hidden="true"></div>
<div class="scrim" class:on={worldReady && !showSelect && !cine}></div>

<div class="root" class:cinema={!!cine} class:loadout class:fitting class:focusing={!!app.focus} class:backing={!!back} style:--id={app.colour}>
  {#if !app.ready}
    <p class="loading">Lighting the set…</p>
  {:else if restoreOffer}
    <section class="restore" in:fly={{ y: 14, duration: dur(800), easing: attack }}>
      <div class="label">Welcome back</div>
      <h1 class="display-1">Your Aura can come back.</h1>
      <p>This device has a backup from {prettyDay(restoreOffer)}, with your songs and pictures.</p>
      <div class="row"><button class="primary" onclick={acceptRestore} disabled={restoring}>{restoring ? 'Restoring…' : 'Restore it'}</button><button class="ghost" onclick={() => (restoreOffer = null)}>Start fresh</button></div>
    </section>
    {#if !app.onboarded}
      <label class="havebackup">{restoring ? 'Restoring…' : 'Have a backup? Restore it'}<input type="file" accept=".aura,application/octet-stream"
        onchange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; restoring = true; try { await restoreFromFile(f); location.reload(); } catch { restoring = false; } }} /></label>
    {/if}
  {:else if intro === 'pending'}
    <span></span>
  {:else if !worldReady && intro !== 'on'}
    <p class="loading" in:fade={{ duration: dur(400), delay: dur(300) }}>Lighting the set…</p>
  {:else if !worldReady}
    <span></span>
  {:else if !app.onboarded}
    <Onboarding onsong={onSong} ondone={finishOnboarding} />
  {:else if app.revealPending}
    <section class="reveal" in:fly={{ y: 16, duration: dur(900), easing: attack }} out:fade={{ duration: dur(300) }}>
      <div class="label">{prettyDay(app.today)}</div>
      <h1 class="display-1">{revealing ? 'Here it is.' : 'You sealed this last night.'}</h1>
      <div class="list">
        {#each app.tasks as t, i (t.uid)}
          <div class="in" class:on={revealing} style:transition-delay={revealing ? 400 + i * 260 + 'ms' : '0ms'}><TaskBand task={t} editable={false} /></div>
        {/each}
      </div>
      {#if !revealing}<button class="primary" onclick={reveal}>Reveal today</button>{/if}
    </section>
  {:else if intro !== 'on'}
    <header class="head" class:away={section !== 'today' && !phone} in:fly={{ y: 14, duration: dur(1000), delay: dur(200), easing: attack }}>
      {#if phone}
        <div class="pline">
          <span class="label" class:won={app.wonToday}>{line}</span>
          <button class="chip" onclick={() => (sheet = 'music')} aria-label={songName ? 'Music: ' + songName : 'Add songs'}>
            {#if library.playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{:else}<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.5" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>{/if}
            <span class="sn">{songName ?? 'Add a song'}</span>
          </button>
        </div>
      {:else}
      {#if sealNudge && !cine && sheet !== 'seal'}
        <!-- the won moment's next step sits above the day's words, in the same column, so nothing overlaps -->
        <div class="nudge" role="status" in:fly={{ y: 10, duration: dur(520), easing: attack }} out:fade={{ duration: dur(200) }}>
          <p>The day is won. Seal it and set tomorrow.</p>
          <div class="row"><button class="primary" onclick={() => { sealNudge = false; sheet = 'seal'; }}>Set tomorrow</button><button onclick={saveCard}>Save a card</button><button onclick={() => (sealNudge = false)}>Later</button></div>
        </div>
      {/if}
      <div class="label" class:won={app.wonToday}>Day {app.dayNumber} · {app.wonToday ? 'won' : app.mustsTotalAll ? left + ' to win it' : 'not planned yet'}{app.streak > 1 ? ' · ' + app.streak + ' won' : ''}</div>
      <h1 class="title">{statement}</h1>
      <DayOne onstart={startDayOne} />
      {/if}
    </header>

    {#if !phone}
      <!-- the laptop: the four sections as a row over the column, with the song and the + beside them -->
      <nav class="topnav" aria-label="Sections" in:fade={{ duration: dur(600), delay: dur(300) }}>
        {#each SECTIONS as s (s)}<button aria-current={section === s ? 'page' : undefined} onclick={() => go(s)}>{NAME[s]}</button>{/each}
        <button class="chip" onclick={() => (sheet = 'music')} aria-label={songName ? 'Music: ' + songName : 'Add songs'}>{#if library.playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{:else}♪{/if}<span class="sn">{songName ?? 'Add a song'}</span></button>
        <button class="plus" aria-label="Log something" title="Log (+)" onclick={() => (logOpen = true)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </nav>
    {/if}

    <div class="pager" class:drag={dragging} class:phone use:touch={{ start: pgStart, move: pgMove, end: pgEnd }} style:--dx={dragX + 'px'}>
      <!-- Today: the world and the day's sheet -->
      <div class="layer today" style:--i={0 - cur} inert={section !== 'today'}>
        <section class="day" class:up class:fit={fitting} use:sheetMotion={{ snap, enabled: false, onsnap, reduce: renderPrefs.reduce }} aria-label="Today" in:fly={phone ? { y: 40, duration: dur(800), delay: dur(300), easing: attack } : { x: 28, duration: dur(1000), delay: dur(380), easing: attack }}>
          {#if false}<button class="grab" aria-label={up ? 'Show less' : 'Show more'} aria-expanded={up} onclick={() => { peek = false; up = !up; }}><i></i></button>{/if}
          {#if phone && sealNudge && !cine && sheet !== 'seal'}
            <div class="nudge inline" role="status" in:fly={{ y: 10, duration: dur(520), easing: attack }} out:slide={{ duration: dur(300), easing: attack }}>
              <p>The day is won. Seal it and set tomorrow.</p>
              <div class="row"><button class="primary" onclick={() => { sealNudge = false; sheet = 'seal'; }}>Set tomorrow</button><button onclick={saveCard}>Save a card</button><button onclick={() => (sealNudge = false)}>Later</button></div>
            </div>
          {/if}
          {#if away && !app.pendingMiss}
            <div class="back-card" in:fly={{ y: 10, duration: dur(600), easing: attack }} out:fade={{ duration: dur(400) }}>
              <b>Back.</b>
              <p>{away} days away. One easy thing gets you up.{#if fresh0 !== app.today}<small>A fresh start comes {freshName}.</small>{/if}</p>
              {#if easy}<button onclick={() => toggle(easy)}>{easy.title}</button>{/if}
            </div>
          {:else if app.hardDay && !app.pendingMiss}
            <div class="jar" in:fly={{ y: -8, duration: dur(500), easing: attack }}>
              {#if app.jarForToday}<p><span class="label">From your Cookie Jar</span><strong>Not twice.</strong> {app.jarForToday.text}</p>
              {:else}<p><span class="label">Hard day</span><strong>Not twice.</strong> Yesterday slipped. Write down a win you've earned, so the next hard day has something to read.</p>{/if}
              <button onclick={() => (sheet = 'jar')}>{app.jarForToday ? 'Open the jar' : 'Add a win'}</button>
            </div>
          {/if}
          {#if app.pendingMiss}
            <div class="miss" role="alert" in:fly={{ y: -8, duration: dur(500), easing: attack }}>
              <p><strong>Yesterday slipped.</strong> Your streak, your call.</p>
              <div class="row"><button onclick={() => app.decideMiss('kept')}>Keep it going</button><button onclick={() => app.decideMiss('reset')}>Start fresh</button></div>
            </div>
          {/if}
          <div class="focal" aria-label={`${app.mustsDoneAll} of ${app.mustsTotalAll} musts done`}><b>{app.mustsDoneAll}</b><span>/{app.mustsTotalAll}</span><em>{app.wonToday ? 'Won.' : app.mustsTotalAll - app.mustsDoneAll === 1 ? 'One left.' : 'musts'}</em></div>
          <p class="sec">Musts</p>
          <div class="list">
            {#each app.musts.filter(shown) as t, i (t.uid)}<div in:fly={{ y: rising ? 22 : 8, duration: dur(rising ? 640 : 420), delay: rising ? dur(700 + i * 160) : 0, easing: attack }} out:slide={{ duration: dur(360), easing: attack }}><TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => { app.removeTask(t); pushDay(); }} streak={t.routine ? app.habits[t.routine] : undefined} onamount={() => (amountOpen = amountOpen === t.uid ? null : t.uid!)} oninfo={() => (infoOpen = infoOpen === t.uid ? null : t.uid!)} />{#if amountOpen === t.uid}<AmountEdit task={t} onset={(g) => setAmount(t, g)} onclose={() => (amountOpen = null)} />{/if}{#if infoOpen === t.uid}<TaskInfo task={t} onsave={(info) => app.setTaskInfo(t, info)} onclose={() => (infoOpen = null)} />{/if}</div>{/each}
            {#if app.foodCounts && app.targets}
              <button class="foodband" aria-pressed={app.foodDone} onclick={() => go('food')}>
                <span>Eat to target</span><small>{Math.round(app.totals.p)} / {app.targets.p} g protein · {Math.round(app.totals.kcal)} / {app.targets.kcal} kcal</small>
              </button>
            {/if}
          </div>
          {#if app.extras.length}
            <p class="sec">Habits and extras</p>
            <div class="list">
              {#each app.extras.filter(shown) as t (t.uid)}<div in:fly={{ y: 8, duration: dur(420), easing: attack }} out:slide={{ duration: dur(360), easing: attack }}><TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => { app.removeTask(t); pushDay(); }} streak={t.routine ? app.habits[t.routine] : undefined} onamount={() => (amountOpen = amountOpen === t.uid ? null : t.uid!)} oninfo={() => (infoOpen = infoOpen === t.uid ? null : t.uid!)} />{#if amountOpen === t.uid}<AmountEdit task={t} onset={(g) => setAmount(t, g)} onclose={() => (amountOpen = null)} />{/if}{#if infoOpen === t.uid}<TaskInfo task={t} onsave={(info) => app.setTaskInfo(t, info)} onclose={() => (infoOpen = null)} />{/if}</div>{/each}
            </div>
          {/if}
          {#if folded || (phone && showDone)}
            <button class="fold" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>{showDone ? 'Fold the done ones' : `${folded} done`}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d={showDone ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'} fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
          {/if}
          <AddTask onadd={(title, kind) => { void app.addTask(app.today, title, kind); sounds.play('confirm'); pushDay(); }} onrepeat={(title, kind) => { repeatDraft = { title, kind }; sheet = 'habits'; }} />
          <button class="tonight" class:glow={isEvening() && !app.tomorrowSealed} onclick={() => (sheet = 'seal')}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/></svg>
            <span><small>Tonight</small>{app.tomorrowSealed ? 'Tomorrow is sealed' : 'Set tomorrow'}</span><i aria-hidden="true">›</i>
          </button>
          {#if !app.name && !perfMode}
            <form class="askname" in:fade={{ duration: dur(400) }} onsubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('n'); if (v) app.setName(String(v)); }}>
              <label for="askn">What should Perseveer call you when it opens?</label>
              <div class="row"><input id="askn" name="n" maxlength="40" autocomplete="given-name" placeholder="Your first name" /><button type="submit">Save</button></div>
            </form>
          {/if}
          {#if library.blocked}<p class="hint">Tap anywhere to start your song.</p>{/if}
        </section>
      </div>

      <!-- Goals: North Stars and Days -->
      <div class="layer screen goals" style:--i={1 - cur} inert={section !== 'goals'}>
        {#if visited.goals}
          <div class="scr">
            <div class="seg" role="tablist" aria-label="Goals">
              <button role="tab" aria-selected={goalsSeg === 'stars'} onclick={() => (goalsSeg = 'stars')}>North Stars</button>
              <button role="tab" aria-selected={goalsSeg === 'days'} onclick={() => (goalsSeg = 'days')}>Days{#if app.streak}<small>{app.streak}</small>{/if}</button>
            </div>
            {#if goalsSeg === 'stars'}<GoalsPanel today={app.today} onchange={measureSoon} />
            {:else}<DaysView ondayone={startDayOne} onreview={() => openReview()} open={daysOpen} onfood={(d) => { foodDay = d; section = 'fuel'; fuelSeg = 'food'; }} onreplay={(d) => playCine(d, 'replay')} />{/if}
          </div>
        {/if}
      </div>

      <!-- Fuel: Food and Body -->
      <div class="layer screen fuel" style:--i={2 - cur} inert={section !== 'fuel'}>
        {#if visited.fuel}
          <div class="scr">
            <div class="seg" role="tablist" aria-label="Fuel">
              <button role="tab" aria-selected={fuelSeg === 'food'} onclick={() => { fuelSeg = 'food'; foodDay = app.today; }}>Food{#if app.targets}<small>{Math.round(app.totals.p)}/{app.targets.p} g</small>{/if}</button>
              <button role="tab" aria-selected={fuelSeg === 'body'} onclick={() => (fuelSeg = 'body')}>Body</button>
            </div>
            {#if fuelSeg === 'food'}<FoodPanel onlogged={after} bind:day={foodDay} ondays={(d) => { daysOpen = d; section = 'goals'; goalsSeg = 'days'; }} />
            {:else}<BodyPanel onlens={openLens} />{/if}
          </div>
        {/if}
      </div>

      <!-- You: him, close; what he's earned; everything else in rows -->
      <div class="layer screen you" style:--i={3 - cur} inert={section !== 'you'}>
        {#if visited.you}
          <div class="scr">
            <button class="portrait" aria-label="Open the loadout" onclick={() => (loadout = true)}></button>
            <div class="stats">
              <div class="big"><b>{app.wonTotal}</b><span>days won</span></div>
              <div><b>{econ.wallet.grit}</b><span>Grit</span></div>
              <div><b>{app.streak}</b><span>in a row</span></div>
            </div>
            <nav class="rows" aria-label="You">
              <button onclick={() => (loadout = true)}><span>Loadout</span><small>Outfit and skills</small><i>›</i></button>
              <button onclick={() => (detail = 'shop')}><span>Shop</span><small>{waitingN ? `${waitingN > 9 ? '9+' : waitingN} waiting to open` : 'Spend Grit'}</small><i>›</i></button>
              <button onclick={openWall}><span>Wall</span><small>Your pictures, locked</small><i>›</i></button>
              <button onclick={() => (sheet = 'music')}><span>Songs</span><small>{songName ?? 'Add your music'}</small><i>›</i></button>
              <button onclick={() => (focusPick = true)}><span>Focus</span><small>Deep work, timed</small><i>›</i></button>
              <button onclick={() => (sheet = 'settings')}><span>Settings</span><small>Sync, backup, comfort</small><i>›</i></button>
              <button onclick={() => { go('today'); setTimeout(() => (tourOpen = true), 480); }}><span>How it works</span><small>The tour, seven steps</small><i>›</i></button>
            </nav>
          </div>
        {/if}
      </div>
    </div>

    {#if phone}
      <nav class="tabbar" aria-label="Sections">
        {#each SECTIONS as s, i (s)}
          {#if i === 2}<button class="plus" aria-label="Log something" onclick={() => { haptic(); logOpen = true; }}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>{/if}
          <button aria-current={section === s ? 'page' : undefined} onclick={() => { if (section === s && s === 'today') { peek = false; up = !up; } go(s); haptic(); }}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={ICON[s]} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
            <span>{NAME[s]}</span>{#if s === 'you' && waitingN}<em aria-label={waitingN + ' waiting'}></em>{/if}
          </button>
        {/each}
      </nav>
    {/if}

    {#if detail === 'shop'}
      <div class="detail" class:fit={fitting} class:drag={dtX > 0} style:--dt={dtX + 'px'} use:touch={{ start: dtStart, move: dtMove, end: dtEnd }} in:fly={{ x: 360, duration: dur(420), easing: attack }} out:fly={{ x: 360, duration: dur(300), easing: release }}>
        {#if !fitting}<header><button class="dback" onclick={() => (detail = null)}>‹ You</button><h2>Shop</h2><span class="grit">{econ.wallet.grit} Grit</span></header>{/if}
        <div class="dscr"><ShopPanel onopen={openPack} onopenmany={openMany} /></div>
      </div>
    {/if}
    {#if said && !cine}<p class="says" aria-live="polite" in:fly={{ y: 8, duration: dur(420), easing: attack }} out:fade={{ duration: dur(500) }}>{said}</p>{/if}
    {#if tourOpen}<Tour steps={TOUR} onclose={endTour} />{/if}
    {#if logOpen}<LogSheet onclose={() => (logOpen = false)} ontask={(title, kind) => { void app.addTask(app.today, title, kind); sounds.play('confirm'); pushDay(); }} onmeal={logMeal} onset={logSet} />{/if}
    {#if loadout}<Loadout onclose={() => (loadout = false)} onshop={() => { loadout = false; go('shop'); }} />{/if}
    {#if sheet === 'seal'}<SealSheet onclose={() => (sheet = null)} onsealed={() => world?.seal()} />{/if}
    {#if sheet === 'habits'}<RoutineSheet title={repeatDraft?.title} kind={repeatDraft?.kind} onclose={() => { sheet = null; repeatDraft = null; pushDay(); }} />{/if}
    {#if sheet === 'music'}<MusicSheet onclose={() => (sheet = null)} onplay={play} />{/if}
    {#if sheet === 'settings'}<SettingsSheet onclose={() => (sheet = null)} onblur={(on) => (renderPrefs.motionBlur = on)} onquality={() => {}} oncharacter={stick ? undefined : () => { sheet = null; reselect = true; }} />{/if}
  {/if}
  <p class="verdict" class:on={verdict} class:film={!!cine} class:gold={cine?.grade === 'gold'} aria-live="polite">{#if verdict && cine}{#if !stick}<span class="who">{ident.name}</span>{/if}Day {cine.count || app.dayNumber}. Won.<small>{cine.grade === 'dawn' ? 'Back. The first win of the new run.' : cine.milestone && cine.count ? `${cine.count} days won` : cine.replay ? '' : `${app.mustsDoneAll} of ${app.mustsTotalAll}${cine.grade === 'gold' ? ' · every target hit' : ''}`}</small>{:else}{verdict ? 'Won.' : ''}<small>{verdict ? `${app.mustsDoneAll} of ${app.mustsTotalAll} · day ${app.dayNumber}` : ''}</small>{/if}</p>
</div>
{#if cine}
  <div class="bars" aria-hidden="true" transition:fade={{ duration: dur(160) }}><i></i><i></i></div>
  <button class="skip" onclick={skipCine} aria-label="Skip the cinematic"><span>Tap to skip</span></button>
{/if}
<svelte:window onkeydown={(e) => { if (cine && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); skipCine(); return; } shortcut(e); }} />
{#if back}
  <div class="back" role="status" in:fade={{ duration: dur(500), delay: dur(450) }} out:fade={{ duration: dur(400) }}>
    <p class="bw">Back.</p>
    <p class="bs">Day 1 of the next run. Best: {back.best}.</p>
    <button onclick={undoDayOne}>Undo</button>
  </div>
{/if}
{#if reviewOpen}<WeeklyReview week={reviewWeek} onclose={() => (reviewOpen = false)} />{/if}
{#if cmdOpen}<CommandBar {run} {describe} onclose={() => (cmdOpen = false)} />{/if}
{#if (app.focus || focusPick) && intro === 'done' && !cine}<FocusCard onstart={startFocus} onend={endFocus} oncancel={() => (focusPick = false)} />{/if}
{#if chapter}
  <button class="chapter" onclick={() => (chapter = null)} in:fade={{ duration: dur(900) }} out:fade={{ duration: dur(600) }} aria-label="Close">
    <span class="label">{chapter.name}</span><span class="cl">{chapter.line}</span>
  </button>
{/if}
{#if app.undo && !cine}
  {#key app.undo.id}
    <div class="undo" role="status" in:fly={{ y: 10, duration: dur(260), easing: attack }} out:fade={{ duration: dur(160) }}>
      <span>{app.undo.label}</span><button onclick={runUndo}>Undo</button><i aria-hidden="true"></i>
    </div>
  {/key}
{/if}
<p class="verdict" class:on={!!logged} aria-live="polite">{logged ? 'Logged.' : ''}<small>{logged ?? ''}</small></p>

{#if morning}<p class="morning" in:fly={{ y: 14, duration: dur(900), easing: attack }} out:fade={{ duration: dur(700) }}>{morning}</p>{/if}
{#if wallOpen}<Wall onclose={() => (wallOpen = false)} onnotes={() => (sheet = 'jar')} />{/if}
{#if sheet === 'jar' || sheet === 'mirror'}<NotesSheet start={sheet === 'jar' ? 'cookieJar' : 'mirror'} onclose={() => (sheet = null)} />{/if}
{#if pinOpen}<PinPad onok={() => { pinOpen = false; if (pinFor === 'lens') lensOpen = true; else wallOpen = true; }} oncancel={() => (pinOpen = false)} />{/if}
{#if lensOpen}<LensView onclose={() => (lensOpen = false)} />{/if}
{#if opening}<PackOpen result={opening} onclose={() => (opening = null)} />{/if}
{#if app.perfOverlay}<PerfOverlay />{/if}
{#if intro === 'on' || intro === 'opening'}
  <Intro name={app.name} label={introLabel} colour={app.colour} short={introShort} ready={worldReadyP} {needsTap} onopen={introOpen} ondone={() => (intro = 'done')} />
{/if}

<style>
  .world { position: fixed; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 1600ms var(--ease-release); }
  .world.on { opacity: 1; }
  .root.loadout > :global(.pager), .root.loadout > :global(.tabbar), .root.loadout > :global(.topnav), .root.loadout > :global(.head) { opacity: 0; pointer-events: none; transition: opacity 260ms var(--ease-attack); }
  /* the 2D world on a phone: lifted so he stands on the deck's edge, always in view; the won-day moment brings it back down to full screen */
  .world { transition: opacity 1600ms var(--ease-release), transform 900ms var(--ease-release); }
  .world.lift { transform: translateY(-46.5dvh); }
  .world.lift.trylift { transform: translateY(-11dvh); }   /* the fitting room: the whole of him, above the item's bar */
  .root.fitting > :global(.pager.phone), .root.fitting > :global(.tabbar) { opacity: 0; pointer-events: none; transition: opacity 260ms var(--ease-attack); }
  .world.lift.fitlift { transform: translateY(-18dvh); }   /* zoomed in on him (fitting room, loadout): his feet stay above the deck */
  /* what he says: a line of plain text on the stage, near him, gone after a few seconds; no bubble */
  .says { position: fixed; z-index: 6; left: max(4vw, 24px); top: 9vh; max-width: min(440px, 40vw); margin: 0; font: 500 var(--t-16)/1.4 var(--body); color: var(--text-bright); text-shadow: 0 1px 10px rgba(0,0,0,.7); pointer-events: none; }
  .says::before { content: ''; display: block; width: 16px; height: 2px; margin-bottom: var(--space-2); background: var(--sky); }
  @media (max-width: 760px) { .says { left: 16px; right: 16px; max-width: none; top: calc(env(safe-area-inset-top, 0px) + 52px); } }
  .stagebox { position: fixed; left: 18vw; right: 18vw; top: 8dvh; height: 31dvh; pointer-events: none; }
  @media (min-width: 761px) { .stagebox { left: 4vw; right: auto; width: 40vw; top: 14vh; height: 64vh; } }
  .scrim { position: fixed; inset: 0; pointer-events: none; opacity: 0; transition: opacity 1600ms var(--ease-release);
    background: linear-gradient(270deg, rgba(7,7,6,.82) 0 24%, rgba(7,7,6,0) 52%), linear-gradient(0deg, rgba(7,7,6,.7), rgba(7,7,6,0) 40%); }
  .scrim.on { opacity: 1; }
  .root { position: fixed; inset: 0; pointer-events: none; zoom: var(--ui-zoom, 1); }
  .root > :global(.head), .root > :global(.pager), .root > :global(.tabbar), .root > :global(.topnav) { transition: opacity 520ms var(--ease-release); }
  .root.cinema > :global(.head), .root.cinema > :global(.pager), .root.cinema > :global(.tabbar), .root.cinema > :global(.topnav) { opacity: 0; pointer-events: none; transition-duration: 380ms; }
  .root.focusing > :global(.head), .root.focusing > :global(.pager), .root.focusing > :global(.tabbar), .root.focusing > :global(.topnav) { opacity: 0; pointer-events: none; transition-duration: 1600ms; }
  .root.backing > :global(.head) { opacity: 0; pointer-events: none; transition-duration: 300ms; }
  .bars { position: fixed; inset: 0; pointer-events: none; z-index: 5; }
  .bars i { position: absolute; left: 0; right: 0; height: 9vh; background: #000; animation: bar 700ms var(--ease-attack) both; }
  .bars i:first-child { top: 0; transform-origin: top; } .bars i:last-child { bottom: 0; transform-origin: bottom; }
  @keyframes bar { from { transform: scaleY(0); } }
  .skip { position: fixed; inset: 0; z-index: 6; border: 0; background: none; cursor: pointer; display: flex; align-items: flex-end; justify-content: flex-end; padding: 0 max(4vw, 20px) calc(9vh + 14px); }
  .skip span { font-size: 12px; letter-spacing: .04em; color: var(--text-muted); opacity: .7; }
  .skip:focus-visible span { outline: 1px solid var(--line); outline-offset: 4px; }
  .back { position: fixed; left: max(4vw, 24px); bottom: max(10vh, 40px); z-index: 9; display: flex; flex-direction: column; gap: 6px; pointer-events: auto; }
  .bw { margin: 0; font: 600 clamp(64px, 8vw, 110px)/0.9 var(--display); color: var(--text-bright); text-shadow: 0 0 40px rgba(0,0,0,.6); }
  .bs { margin: 0; font-size: 15px; color: var(--text-secondary); }
  .back button { align-self: flex-start; margin-top: 8px; min-height: 36px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.7); color: var(--text-secondary); cursor: pointer; }
  .nudge { margin-bottom: var(--space-3); max-width: 380px; padding: var(--space-4); border-radius: var(--radius-md); background: rgba(26,23,20,.92); border: 1px solid var(--line); display: flex; flex-direction: column; gap: var(--space-3); backdrop-filter: blur(6px); }
  .nudge p { margin: 0; color: var(--text); }
  .nudge .row { display: flex; gap: var(--space-2); }
  .nudge button { min-height: 40px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .nudge button.primary { background: var(--id); border-color: transparent; color: #120f0d; font-weight: 600; }
  .root > :global(*) { pointer-events: auto; }
  .loading { position: fixed; inset: 0; display: grid; place-items: center; margin: 0; color: var(--text-muted); }
  .head { position: fixed; left: max(4vw, 24px); bottom: max(5vh, 24px); max-width: 520px; display: flex; flex-direction: column; gap: 6px; }
  .head .title { margin: 0; font-size: clamp(26px, 3vw, 38px); line-height: 1.05; font-weight: 600; text-wrap: balance; }
  .label.won { color: var(--won-text); }
  .day { position: fixed; right: max(3vw, 20px); top: 50%; transform: translateY(-50%); width: min(420px, 44vw); max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-4); padding: 2px; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
  .list { display: flex; flex-direction: column; gap: var(--space-2); }
  /* one number leads: musts done, in the condensed face; the label small and spaced */
  .focal { display: flex; align-items: baseline; gap: 2px; margin: 2px 0 -2px; font-family: var(--display); font-variant-numeric: tabular-nums; }
  .focal b { font-size: 44px; line-height: 1; font-weight: 600; color: var(--text-bright); }
  .focal span { font-size: 22px; color: var(--text-muted); }
  .focal em { margin-left: 10px; font: 500 11px var(--body); letter-spacing: .14em; text-transform: uppercase; font-style: normal; color: var(--sky); }
  .foodband { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 48px; padding: 6px 2px 6px 30px; border: 0; border-bottom: 1px solid rgba(255,236,210,.07); border-radius: 0; color: var(--text-secondary); text-align: left; cursor: pointer; background: none;
    box-shadow: inset 2px 0 0 -0px transparent; transition: color 320ms, box-shadow 420ms var(--ease-attack); }
  .foodband small { font-size: 12px; color: var(--text-muted); }
  .foodband[aria-pressed='true'] { color: var(--text-muted); box-shadow: inset 2px 0 0 0 var(--sky); }
  .foodband[aria-pressed='true'] small { color: var(--sky); }
  .askname { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 4px 14px; border: 0; border-left: 2px solid var(--sky-dim); border-radius: 0; background: none; font-size: 14px; color: var(--text-secondary); }
  .askname .row { display: flex; gap: 6px; }
  .askname input { flex: 1; min-height: 40px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; color: var(--text); font: inherit; font-size: 16px; }
  .askname input:focus { outline: none; border-bottom-color: var(--sky); }
  .askname button { min-height: 40px; padding: 0 8px; border: 0; background: none; color: var(--sky); cursor: pointer; font: 600 16px var(--display); }
  .eq { display: inline-flex; gap: 2px; align-items: flex-end; height: 11px; }
  .eq i { width: 2px; height: 40%; background: var(--id); animation: eq 900ms ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay: -300ms; } .eq i:nth-child(3) { animation-delay: -600ms; }
  @keyframes eq { 50% { height: 100%; } }
  .hint { margin: 0; font-size: 13px; color: var(--text-muted); }
  .miss { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: rgba(26,23,20,.9); border: 1px solid var(--line); }
  .miss p { margin: 0 0 var(--space-2); }
  .miss .row { display: flex; gap: 6px; }
  .miss button { min-height: 38px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; cursor: pointer; }
  .restore { position: fixed; left: max(6vw, 24px); top: 50%; transform: translateY(-50%); width: min(480px, 86vw); display: flex; flex-direction: column; gap: var(--space-4); }
  .restore h1, .restore p { margin: 0; } .restore p { color: var(--text-secondary); } .restore .row { display: flex; gap: 8px; }
  .havebackup { position: fixed; left: max(4vw, 24px); bottom: max(3vh, 16px); z-index: 4; font-size: 12px; color: var(--text-muted); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .havebackup input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .havebackup:hover { color: var(--text); }
  .ghost { min-height: 46px; padding: 0 var(--space-4); border-radius: var(--radius-sm); border: 1px solid var(--line); background: none; color: var(--text-secondary); cursor: pointer; }
  .reveal { position: fixed; left: max(6vw, 24px); top: 50%; transform: translateY(-50%); width: min(460px, 86vw); display: flex; flex-direction: column; gap: var(--space-4); }
  .reveal .display-1 { margin: 0; }
  .in { opacity: 0; transform: translateX(-12px); clip-path: inset(0 100% 0 0); transition: opacity 600ms var(--ease-attack), transform 700ms var(--ease-attack), clip-path 900ms var(--ease-release); }
  .in.on { opacity: 1; transform: none; clip-path: inset(0 0 0 0); }
  .primary { align-self: flex-start; min-height: 46px; padding: 0 var(--space-6); border-radius: var(--radius-sm); border: 1px solid var(--id); background: var(--id); color: var(--on-light); font-weight: 500; cursor: pointer; }
  /* Back.: the verdict word in the display face, plain words under it, the easy action as a line you tap */
  .back-card { display: flex; flex-direction: column; gap: 6px; padding: 6px 0 10px 14px; border-left: 2px solid var(--sky); }
  .back-card b { font: 600 30px/1 var(--display); color: var(--text-bright); }
  .back-card p { margin: 0; font-size: 15px; color: var(--text-secondary); } .back-card small { display: block; margin-top: 2px; font-size: 12px; color: var(--text-muted); }
  .back-card button { align-self: flex-start; min-height: 44px; padding: 0; border: 0; border-bottom: 2px solid var(--sky); background: none; color: var(--text-bright); font: 600 18px var(--display); cursor: pointer; }
  /* the morning's line: which day it is, over the world, then gone */
  .morning { position: fixed; left: 0; right: 0; top: 24dvh; z-index: 8; margin: 0; text-align: center; font: 600 52px/1 var(--display); letter-spacing: .02em; color: var(--text-bright); text-shadow: 0 0 30px var(--sky-dim), 0 2px 12px rgba(0,0,0,.7); pointer-events: none; }
  .jar { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 4px 0 8px 14px; border: 0; border-left: 2px solid var(--sky-dim); border-radius: 0; background: none; }
  .jar p { flex: 1; margin: 0; font-size: 14px; color: var(--text); } .jar .label { display: block; margin-bottom: 2px; }
  .jar button { min-height: 40px; padding: 0; border: 0; border-bottom: 1px solid var(--sky-dim); border-radius: 0; background: none; color: var(--sky); font: 600 16px var(--display); cursor: pointer; white-space: nowrap; }
  .chapter { position: fixed; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 0 10vw; border: 0; cursor: pointer;
    background: radial-gradient(ellipse at 50% 50%, rgba(8,7,10,.88), rgba(8,7,10,.97)); color: var(--text-bright, #ece6da); text-align: center; }
  .chapter .cl { font: 600 clamp(26px, 4.6vw, 46px)/1.15 var(--display); max-width: 22ch; letter-spacing: .01em; }
  /* the last log, for 10 seconds, with a way back; a hairline runs out with the time */
  .undo { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 92px); transform: translateX(-50%); z-index: 30; display: flex; align-items: center; gap: 12px;
    max-width: min(440px, calc(100vw - 32px)); padding: 6px 6px 6px 14px; border-radius: var(--radius-sm); background: rgba(26,23,20,.96); border: 1px solid var(--line); overflow: hidden; font-size: 13px; color: var(--text-secondary); }
  .undo span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .undo button { min-height: 36px; padding: 0 14px; border-radius: var(--radius-sm); border: 1px solid var(--id); background: none; color: var(--text); cursor: pointer; font-weight: 500; }
  .undo i { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; background: var(--id); transform-origin: left; animation: undo-run 10s linear forwards; }
  @keyframes undo-run { to { transform: scaleX(0); } }
  @media (hover: hover) { .undo button:hover { background: var(--id); color: var(--on-light); } }
  .undo button:active { transform: scale(.97); }
  @media (prefers-reduced-motion: reduce) { .undo i { animation: none; opacity: .5; } }
  .verdict { position: fixed; left: max(4vw, 24px); top: 16vh; margin: 0; font: 600 clamp(72px, 11vw, 112px)/.9 var(--display); color: var(--text-bright); opacity: 0; transform: translateY(10px);
    transition: opacity 900ms var(--ease-release), transform 1200ms var(--ease-attack); pointer-events: none; }
  .verdict.on { opacity: 1; transform: none; }
  .verdict.film { z-index: 7; top: auto; bottom: calc(9vh + 28px); pointer-events: none; }
  .verdict.gold::after { content: ''; display: block; width: 96px; height: 2px; margin-top: 14px; background: linear-gradient(90deg, #d8b060, #c8902a 70%, transparent); }
  .verdict .who { display: block; font: 500 13px var(--body); letter-spacing: .14em; text-transform: uppercase; color: var(--text-secondary); margin-bottom: 10px; }
  .verdict.film { font-size: clamp(48px, 6vw, 64px); }
  .verdict small { display: block; font: 400 15px var(--body); color: var(--text-secondary); margin-top: 12px; }
  @media (hover: hover) {
    .foodband:hover { border-color: var(--line-strong); transform: translateY(-1px); }
    .primary:hover, .askname button:hover { filter: brightness(1.1); }
    .miss button:hover { border-color: var(--id); color: var(--text); }
  }
  .foodband:active, .primary:active, .miss button:active { transform: scale(.97); transition-duration: 80ms; }
  @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 70%; } }
  /* phone: the day's header sits at the top over the world, the panel at the bottom, so neither covers the other */
  .fold { align-self: flex-start; display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 2px; border: 0; border-radius: 0; background: none; color: var(--text-muted); font: 500 11px var(--body); letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
  .pline { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .pline .label { font-size: 14px; line-height: 18px; letter-spacing: .02em; text-transform: none; color: var(--text); font-variant-numeric: tabular-nums; }
  .pline .label.won { color: var(--won-text); }
  /* the ledge: a parapet cap the sheet hangs from; dragging it lifts the roof's edge */
  .grab { position: sticky; top: 0; z-index: 1; flex: none; height: 22px; margin: 0 -16px; display: grid; place-items: center; border: 0; background: var(--ink); cursor: grab; touch-action: none; }
  .grab i { width: 28px; height: 2px; border-radius: 0; background: var(--sky-dim); transition: width 320ms var(--ease-attack), background 320ms; }
  .grab:active i { width: 44px; background: var(--sky); }
  /* ---------- the four sections ---------- */
  .head.away { opacity: 0; pointer-events: none; transition: opacity 260ms var(--ease-attack); }
  .chip { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 32px; max-width: 46vw; padding: 0 var(--space-3); border: 1px solid var(--hair); border-radius: var(--radius-full); background: rgba(11,8,9,.55);
    color: var(--text-secondary); font: 500 var(--t-12) var(--body); cursor: pointer; backdrop-filter: blur(6px); }
  .chip .sn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pager { position: fixed; inset: 0; overflow: hidden; pointer-events: none; touch-action: pan-y; }
  .layer { position: absolute; inset: 0; transform: translate3d(calc(var(--i) * 100% + var(--dx, 0px)), 0, 0); transition: transform 460ms var(--ease-page); pointer-events: none; }
  .pager.drag .layer { transition: none; will-change: transform; }
  .layer > :global(*) { pointer-events: auto; }
  .layer[inert] > :global(*) { pointer-events: none; }
  .layer.screen { background: linear-gradient(180deg, rgba(11,8,9,.9), rgba(11,8,9,.97) 30%); }
  .layer.you { background: linear-gradient(180deg, rgba(11,8,9,0) 0, rgba(11,8,9,0) 38%, rgba(11,8,9,.94) 54%, var(--ink) 66%); }
  .scr { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: var(--space-4);
    padding: calc(env(safe-area-inset-top, 0px) + var(--space-4)) var(--space-4) calc(env(safe-area-inset-bottom, 0px) + 88px); scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
  .seg { display: flex; gap: var(--space-6); border-bottom: 1px solid var(--hair); flex: none; }
  .seg button { position: relative; min-height: 48px; padding: 0; border: 0; background: none; color: var(--text-muted); font: 600 var(--t-20) var(--display); cursor: pointer; display: inline-flex; align-items: baseline; gap: var(--space-2); transition: color 260ms var(--ease-attack); }
  .seg button::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--sky); transform: scaleX(0); transform-origin: left; transition: transform 360ms var(--ease-attack); }
  .seg button[aria-selected='true'] { color: var(--text-bright); } .seg button[aria-selected='true']::after { transform: none; }
  .seg small { font: 500 var(--t-12) var(--body); color: var(--text-muted); }
  .sec { margin: var(--space-2) 0 calc(-1 * var(--space-1)); font: 500 var(--t-12)/16px var(--body); letter-spacing: .12em; text-transform: uppercase; color: var(--sky); }
  .tonight { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: var(--space-3); min-height: 56px; padding: 0 2px; border: 0; border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair);
    background: none; color: var(--text-secondary); text-align: left; cursor: pointer; font: 500 var(--t-16) var(--body); }
  .tonight svg { color: var(--text-muted); } .tonight small { display: block; font-size: var(--t-12); line-height: 16px; letter-spacing: .12em; text-transform: uppercase; color: var(--text-muted); }
  .tonight i { font-style: normal; font-size: var(--t-20); color: var(--text-muted); }
  .tonight.glow, .tonight.glow svg { color: var(--text-bright); } .tonight.glow small { color: var(--sky); }
  .portrait { flex: none; height: 40dvh; border: 0; background: none; cursor: pointer; }
  .stats { display: flex; align-items: flex-end; gap: var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--hair); }
  .stats div { display: flex; flex-direction: column; gap: 2px; }
  .stats b { font: 600 var(--t-20)/1 var(--display); color: var(--text-bright); font-variant-numeric: tabular-nums; }
  .stats .big b { font-size: var(--t-44); }
  .stats span { font-size: var(--t-12); letter-spacing: .1em; text-transform: uppercase; color: var(--text-muted); }
  .stats .big span { color: var(--sky); }
  .rows { display: flex; flex-direction: column; }
  .rows button { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto auto; column-gap: var(--space-3); align-items: center; min-height: 56px; padding: var(--space-2) 2px; border: 0; border-bottom: 1px solid var(--hair);
    background: none; color: var(--text); text-align: left; cursor: pointer; }
  .rows span { font: 600 var(--t-20)/1.1 var(--display); color: var(--text-bright); }
  .rows small { grid-row: 2; font-size: var(--t-12); color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rows i { grid-row: 1 / 3; grid-column: 2; font-style: normal; font-size: var(--t-20); color: var(--text-muted); }
  .rows button:active, .tonight:active { background: rgba(255,236,210,.03); }
  .tabbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 12; display: grid; grid-template-columns: repeat(5, 1fr); align-items: center; height: calc(56px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px); background: var(--ink); border-top: 1px solid var(--hair); }
  .tabbar button { position: relative; height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border: 0; background: none; color: var(--text-muted); cursor: pointer; font: 500 var(--t-12)/14px var(--body); transition: color 240ms var(--ease-attack); }
  .tabbar button svg { transition: transform 360ms var(--ease-swing); }
  .tabbar button[aria-current='page'] { color: var(--sky); } .tabbar button[aria-current='page'] svg { transform: translateY(-1px) scale(1.06); }
  .tabbar em { position: absolute; top: 10px; left: calc(50% + 9px); width: 6px; height: 6px; border-radius: 50%; background: var(--sky); }
  .tabbar .plus { justify-self: center; width: 48px; height: 48px; border-radius: 50%; background: var(--sky); color: #140d08; box-shadow: 0 0 0 4px var(--ink), 0 6px 22px -4px var(--sky-dim); transform: translateY(-10px); }
  .tabbar .plus:active { transform: translateY(-10px) scale(.92); transition: transform 90ms; }
  .detail { position: fixed; inset: 0; z-index: 14; display: flex; flex-direction: column; background: var(--ink); transform: translate3d(var(--dt, 0px), 0, 0); box-shadow: -20px 0 40px rgba(0,0,0,.5);
    transition: transform 360ms var(--ease-page); padding-top: env(safe-area-inset-top, 0px); }
  .detail.drag { transition: none; }
  .detail header { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; min-height: 56px; padding: 0 var(--space-4); border-bottom: 1px solid var(--hair); flex: none; }
  .detail h2 { margin: 0; font: 600 var(--t-20) var(--display); color: var(--text-bright); }
  .detail .dback { justify-self: start; min-height: 48px; padding: 0; border: 0; background: none; color: var(--sky); font: 500 var(--t-16) var(--body); cursor: pointer; }
  .detail .grit { justify-self: end; font: 500 var(--t-14) var(--body); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  .dscr { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: var(--space-4) var(--space-4) calc(env(safe-area-inset-bottom, 0px) + var(--space-8)); }
  .detail.fit { top: auto; max-height: 46dvh; background: var(--ink); border-top: 1px solid var(--sky-dim); box-shadow: 0 -18px 30px -22px var(--sky-dim); }
  .detail.fit .dscr { padding-top: var(--space-2); }
  .topnav { position: fixed; right: max(3vw, 20px); top: 4vh; width: min(420px, 44vw); z-index: 6; display: flex; align-items: center; gap: var(--space-4); min-height: 48px; border-bottom: 1px solid var(--hair); }
  .topnav > button:not(.chip):not(.plus) { position: relative; min-height: 48px; padding: 0; border: 0; background: none; color: var(--text-muted); font: 600 var(--t-20) var(--display); cursor: pointer; }
  .topnav > button[aria-current='page'] { color: var(--text-bright); }
  .topnav > button[aria-current='page']::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--sky); }
  .topnav .chip { margin-left: auto; max-width: 140px; }
  .topnav .plus { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--sky); color: #140d08; cursor: pointer; }
  @media (hover: hover) { .rows button:hover span, .tonight:hover { color: var(--text-bright); } .tabbar button:hover, .topnav > button:hover { color: var(--text); } .chip:hover { color: var(--text); border-color: var(--line); } }
  @media (min-width: 761px) {
    .pager { inset: auto; right: max(3vw, 20px); top: calc(4vh + 60px); bottom: 4vh; width: min(420px, 44vw); }
    .pager .day { position: absolute; inset: 0; transform: none; width: auto; max-height: none; top: 0; }
    .layer.screen, .layer.you { background: none; }
    .scr { padding: 0 4px var(--space-6); }
    .portrait { display: none; }
    .detail { left: auto; right: max(3vw, 20px); top: 4vh; bottom: 4vh; width: min(420px, 44vw); border: 1px solid var(--hair); }
  }
  @media (prefers-reduced-motion: reduce) { .layer, .detail { transition-duration: 1ms; } }
  /* the phone: one line on top, the character in the middle, the day in a sheet that covers a third */
  @media (max-width: 760px) { .head { top: calc(env(safe-area-inset-top, 0px) + 12px); bottom: auto; left: 16px; right: 16px; max-width: none; }
    .day { left: 0; right: 0; top: auto; bottom: 0; transform: none; width: auto; height: 88dvh; max-height: none; gap: var(--space-3); padding: 0 16px calc(env(safe-area-inset-bottom, 0px) + 72px); overflow-y: hidden; will-change: transform; overscroll-behavior: contain;
      border-radius: 0; border-top: 1px solid var(--sky-dim); background: var(--ink); box-shadow: 0 -1px 0 rgba(0,0,0,.6), 0 -18px 30px -22px var(--sky-dim);
      }
    .day.fit .askname, .day.fit .jar { display: none; }
    .nudge.inline { position: static; max-width: none; padding: var(--space-3); gap: var(--space-2); backdrop-filter: none; }
    .nudge.inline .row button { flex: 1; padding: 0 8px; white-space: nowrap; }
    .scrim { background: linear-gradient(180deg, rgba(7,7,6,.7) 0, rgba(7,7,6,0) 14%); }
    .verdict.film { left: 16px; bottom: calc(10vh + 22px); font-size: 44px; }
    /*
     * Stage and deck (19 Dec): the phone splits in two. The top 40% is the stage, where he always stands; everything you do
     * happens on the deck under him (every section, the Shop, the + sheet), so he's in view whatever you're doing.
     */
    .pager.phone { top: 40dvh; bottom: 0; background: var(--ink); border-top: 1px solid var(--sky-dim); box-shadow: 0 -24px 32px -26px var(--sky-dim); }
    .pager.phone::before { content: ''; position: absolute; left: 0; right: 0; top: -1px; height: 1px; background: linear-gradient(90deg, transparent, var(--sky) 50%, transparent); opacity: .5; }
    .pager.phone .day { position: absolute; inset: 0; height: auto; border-top: 0; box-shadow: none; overflow-y: auto; padding-top: var(--space-4); will-change: auto; }
    .layer.screen, .layer.you { background: none; }
    .scr { padding-top: var(--space-4); }
    .portrait { display: none; }
    .detail { top: 40dvh; padding-top: 0; border-top: 1px solid var(--sky-dim); box-shadow: 0 -24px 32px -26px var(--sky-dim); }
    .detail.fit { top: auto; } }
</style>
