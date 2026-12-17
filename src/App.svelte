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

  let host: HTMLDivElement;
  /** the lights on the old world's ledge, one per finished task (kept for the call; the 2D scene uses the measures) */
  type Mark = import('./lib/world/day').Mark;
  let world: Hero | Stage | null = null, worldOf = '';
  /** bumps when a new world is built, so the effects that feed it run again */
  let worldVersion = $state(0);
  const band = library.band;
  let tab = $state<'day' | 'goals' | 'food' | 'body' | 'days' | 'shop'>('day'), foodDay = $state(app.today);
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
  // Food and Days need the room: the sheet opens up for them
  $effect(() => { if (tab !== 'day') { up = true; peek = false; } });
  /** where the sheet rests: peek (just the tabs and the number), day, or full */
  const snap = $derived<Snap>(peek ? 'peek' : up ? 'full' : 'day');
  function onsnap(s: Snap) { up = s === 'full'; peek = s === 'peek'; if (s !== 'full' && tab !== 'day' && !fitting) tab = 'day'; haptic(); }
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
        if (i.what === 'food' || i.what === 'days' || i.what === 'day') { tab = i.what; if (i.what === 'food') foodDay = app.today; }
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
    else if (k === '1') tab = 'day'; else if (k === '2') { foodDay = app.today; tab = 'food'; } else if (k === '3') tab = 'days';
    else if (k === 'n' || k === 'N') { e.preventDefault(); tab = 'day'; setTimeout(() => (document.querySelector('.day input[aria-label="Task name"]') as HTMLInputElement | null)?.focus(), 60); }
    else if (k === 'f' || k === 'F') { e.preventDefault(); foodDay = app.today; tab = 'food'; setTimeout(() => (document.querySelector('input[aria-label="Log food"]') as HTMLInputElement | null)?.focus(), 80); }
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
  $effect(() => { const f = fitting || loadout; if (world && 'fit' in world) world.fit(f); if (fitting) up = false; });
  /* swipe sideways on the sheet to move between Day, Goals, Food, Body, Shop and Days */
  const TABS = ['day', 'goals', 'food', 'body', 'shop', 'days'] as const;
  let tabDir = $state(1), sw0: { x: number; y: number; t: number } | null = null;
  function swDown(e: PointerEvent) { const el = e.target as HTMLElement; sw0 = el.closest('input, textarea, select, [type=range], .fitting, .cards, .scrollx') ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; }
  function swUp(e: PointerEvent) {
    if (!sw0 || fitting) return; const dx = e.clientX - sw0.x, dy = e.clientY - sw0.y, quick = performance.now() - sw0.t < 700; sw0 = null;
    if (!quick || Math.abs(dx) < 56 || Math.abs(dx) < 1.7 * Math.abs(dy)) return;
    const i = TABS.indexOf(tab), j = i + (dx < 0 ? 1 : -1); if (j < 0 || j >= TABS.length) return;
    tabDir = dx < 0 ? 1 : -1; if (TABS[j] === 'food') foodDay = app.today; tab = TABS[j]; haptic();
  }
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
    wall: (on: boolean) => (wallOpen = on), tab: (t: 'day' | 'goals' | 'food' | 'body' | 'days' | 'shop') => (tab = t), song: onSong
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
      if (tab !== 'day') { tab = 'day'; return true; }
      return false;
    });
    // reminders: checked each minute and when Aura goes to the background
    const remind = () => { if (!app.ready || !app.onboarded) return; void checkReminders({ today: app.today, open: Math.max(0, app.mustsTotalAll - app.mustsDoneAll), won: app.wonToday, tomorrowSealed: app.tomorrowSealed, hidden: document.hidden, r: $state.snapshot(app.reminders),
      tasks: app.tasks.filter((t) => t.at && !t.done).map((t) => ({ uid: t.uid!, title: t.title, at: t.at! })) }); };
    // Android: Done on a task's reminder opens Aura and ticks it (with the usual undo)
    void onTaskAction(async (uid, action) => {
      for (let i = 0; i < 100 && !app.ready; i++) await new Promise((r) => setTimeout(r, 100));
      const t = app.tasks.find((x) => x.uid === uid); if (!t) return;
      tab = 'day'; if (action === 'done' && !t.done) toggle(t);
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

<div bind:this={host} class="world" class:on={worldReady && !showSelect} class:lift={stick && phone && !cine} aria-hidden="true"></div>
<div class="scrim" class:on={worldReady && !showSelect && !cine}></div>

<div class="root" class:cinema={!!cine} class:loadout class:focusing={!!app.focus} class:backing={!!back} style:--id={app.colour}>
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
    <header class="head" in:fly={{ y: 14, duration: dur(1000), delay: dur(200), easing: attack }}>
      {#if phone}
        <div class="pline"><span class="label" class:won={app.wonToday}>{line}</span><button class="set" aria-label="Settings" title="Settings" onclick={() => (sheet = 'settings')}><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M10.3 3h3.4l.5 2.4 1.8.8 2.1-1.3 2.4 2.4-1.3 2.1.8 1.8 2.4.5v3.4l-2.4.5-.8 1.8 1.3 2.1-2.4 2.4-2.1-1.3-1.8.8-.5 2.4h-3.4l-.5-2.4-1.8-.8-2.1 1.3-2.4-2.4 1.3-2.1-.8-1.8L3 13.7v-3.4l2.4-.5.8-1.8-1.3-2.1 2.4-2.4 2.1 1.3 1.8-.8.5-2.4Z"/></svg></button></div>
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
      {#if !stick}<p class="ident"><i style:background={ident.colour}></i>{ident.name}<button class="change" onclick={() => (reselect = true)}>Change</button></p>{/if}
      <DayOne onstart={startDayOne} />
      {/if}
    </header>

    <section class="day" class:up class:fit={fitting} use:sheetMotion={{ snap, enabled: phone, onsnap, reduce: renderPrefs.reduce }} onpointerdown={swDown} onpointerup={swUp} aria-label="Today" in:fly={phone ? { y: 40, duration: dur(800), delay: dur(300), easing: attack } : { x: 28, duration: dur(1000), delay: dur(380), easing: attack }}>
      {#if phone}<button class="grab" aria-label={up ? 'Show less' : 'Show more'} aria-expanded={up} onclick={() => { peek = false; up = !up; if (!up && tab !== 'day') tab = 'day'; }}><i></i></button>{/if}
      {#if phone && sealNudge && !cine && sheet !== 'seal'}
        <!-- on a phone the won moment's next step sits in the sheet, so the character stays clear -->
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
      <div class="tabs" role="tablist" aria-label="Today">
        <button role="tab" aria-selected={tab === 'day'} onclick={() => { tabDir = TABS.indexOf('day') >= TABS.indexOf(tab) ? 1 : -1; tab = 'day'; }}>Day</button>
        <button role="tab" aria-selected={tab === 'goals'} onclick={() => { tabDir = TABS.indexOf('goals') >= TABS.indexOf(tab) ? 1 : -1; tab = 'goals'; }}>Goals</button>
        <button role="tab" aria-selected={tab === 'food'} onclick={() => { tabDir = TABS.indexOf('food') >= TABS.indexOf(tab) ? 1 : -1; foodDay = app.today; tab = 'food'; }}>Food{#if app.targets}<small> · {Math.round(app.totals.p)}/{app.targets.p} g</small>{/if}</button>
        <button role="tab" aria-selected={tab === 'body'} onclick={() => { tabDir = TABS.indexOf('body') >= TABS.indexOf(tab) ? 1 : -1; tab = 'body'; }}>Body</button>
        <button role="tab" aria-selected={tab === 'shop'} onclick={() => { tabDir = TABS.indexOf('shop') >= TABS.indexOf(tab) ? 1 : -1; tab = 'shop'; }}>Shop{#if waitingN}<small> · {waitingN > 9 ? '9+' : waitingN}</small>{/if}</button>
        <button role="tab" aria-selected={tab === 'days'} onclick={() => { tabDir = TABS.indexOf('days') >= TABS.indexOf(tab) ? 1 : -1; tab = 'days'; }}>Days{#if app.streak}<small> · {app.streak}</small>{/if}</button>
      </div>
      {#key tab}
        <div class="pane" in:fly={{ x: 22 * tabDir, duration: dur(420), easing: attack }}>
          {#if tab === 'day'}
            <div class="focal" aria-label={`${app.mustsDoneAll} of ${app.mustsTotalAll} musts done`}><b>{app.mustsDoneAll}</b><span>/{app.mustsTotalAll}</span><em>{app.wonToday ? 'Won.' : app.mustsTotalAll - app.mustsDoneAll === 1 ? 'One left.' : 'musts'}</em></div>
            <div class="list">
              {#each app.musts.filter(shown) as t, i (t.uid)}<div in:fly={{ y: rising ? 22 : 8, duration: dur(rising ? 640 : 420), delay: rising ? dur(700 + i * 160) : 0, easing: attack }} out:slide={{ duration: dur(360), easing: attack }}><TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => { app.removeTask(t); pushDay(); }} streak={t.routine ? app.habits[t.routine] : undefined} onamount={() => (amountOpen = amountOpen === t.uid ? null : t.uid!)} oninfo={() => (infoOpen = infoOpen === t.uid ? null : t.uid!)} />{#if amountOpen === t.uid}<AmountEdit task={t} onset={(g) => setAmount(t, g)} onclose={() => (amountOpen = null)} />{/if}{#if infoOpen === t.uid}<TaskInfo task={t} onsave={(info) => app.setTaskInfo(t, info)} onclose={() => (infoOpen = null)} />{/if}</div>{/each}
              {#if app.foodCounts && app.targets}
                <button class="foodband" aria-pressed={app.foodDone} onclick={() => { foodDay = app.today; tab = 'food'; }}>
                  <span>Eat to target</span><small>{Math.round(app.totals.p)} / {app.targets.p} g protein · {Math.round(app.totals.kcal)} / {app.targets.kcal} kcal</small>
                </button>
              {/if}
              {#each app.extras.filter(shown) as t (t.uid)}<div in:fly={{ y: 8, duration: dur(420), easing: attack }} out:slide={{ duration: dur(360), easing: attack }}><TaskBand task={t} ontoggle={() => toggle(t)} onremove={() => { app.removeTask(t); pushDay(); }} streak={t.routine ? app.habits[t.routine] : undefined} onamount={() => (amountOpen = amountOpen === t.uid ? null : t.uid!)} oninfo={() => (infoOpen = infoOpen === t.uid ? null : t.uid!)} />{#if amountOpen === t.uid}<AmountEdit task={t} onset={(g) => setAmount(t, g)} onclose={() => (amountOpen = null)} />{/if}{#if infoOpen === t.uid}<TaskInfo task={t} onsave={(info) => app.setTaskInfo(t, info)} onclose={() => (infoOpen = null)} />{/if}</div>{/each}
              {#if folded || (phone && showDone)}
                <button class="fold" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>{showDone ? 'Fold the done ones' : `${folded} done`}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d={showDone ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'} fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
              {/if}
              <AddTask onadd={(title, kind) => { void app.addTask(app.today, title, kind); sounds.play('confirm'); pushDay(); }} onrepeat={(title, kind) => { repeatDraft = { title, kind }; sheet = 'habits'; }} />
            </div>
          {:else if tab === 'goals'}
            <GoalsPanel today={app.today} onchange={measureSoon} />
          {:else if tab === 'food'}
            <FoodPanel onlogged={after} bind:day={foodDay} ondays={(d) => { daysOpen = d; tab = 'days'; }} />
          {:else if tab === 'shop'}
            <ShopPanel onopen={openPack} onopenmany={openMany} />
          {:else if tab === 'body'}
            <BodyPanel onlens={openLens} />
          {:else}
            <DaysView ondayone={startDayOne} onreview={() => openReview()} open={daysOpen} onfood={(d) => { foodDay = d; tab = 'food'; }} onreplay={(d) => playCine(d, 'replay')} />
          {/if}
        </div>
      {/key}
      {#if !app.name && !perfMode}
        <form class="askname" in:fade={{ duration: dur(400) }} onsubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('n'); if (v) app.setName(String(v)); }}>
          <label for="askn">What should Aura call you when it opens?</label>
          <div class="row"><input id="askn" name="n" maxlength="40" autocomplete="given-name" placeholder="Your first name" /><button type="submit">Save</button></div>
        </form>
      {/if}
      {#if library.blocked}<p class="hint">Tap anywhere to start your song.</p>{/if}
      {#if !phone}
      <div class="tools">
        <button class:glow={isEvening() && !app.tomorrowSealed} onclick={() => (sheet = 'seal')}>{app.tomorrowSealed ? 'Tomorrow sealed' : 'Set tomorrow'}</button>
        <button class="song" onclick={() => (sheet = 'music')}>{#if library.playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{:else}♪{/if}<span class="sn">{songName ?? 'Add songs'}</span></button>
        <button onclick={() => (focusPick = !focusPick)} aria-pressed={focusPick}>Focus</button>
        <button onclick={openWall}>Wall</button>
        <button class="icon" aria-label="Settings" title="Settings" onclick={() => (sheet = 'settings')}><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M10.3 3h3.4l.5 2.4 1.8.8 2.1-1.3 2.4 2.4-1.3 2.1.8 1.8 2.4.5v3.4l-2.4.5-.8 1.8 1.3 2.1-2.4 2.4-2.1-1.3-1.8.8-.5 2.4h-3.4l-.5-2.4-1.8-.8-2.1 1.3-2.4-2.4 1.3-2.1-.8-1.8L3 13.7v-3.4l2.4-.5.8-1.8-1.3-2.1 2.4-2.4 2.1 1.3 1.8-.8.5-2.4Z"/></svg></button>
      </div>
      {/if}
    </section>
    {#if phone && !fitting}
        <div class="tools icons">
          <button class:glow={isEvening() && !app.tomorrowSealed} aria-label={app.tomorrowSealed ? 'Tomorrow sealed' : 'Set tomorrow'} title={app.tomorrowSealed ? 'Tomorrow sealed' : 'Set tomorrow'} onclick={() => (sheet = 'seal')}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>{#if app.tomorrowSealed}<path fill="none" stroke="currentColor" stroke-width="1.6" d="m14 8 2 2 4-4"/>{/if}</svg></button>
          <button class="song" aria-label={songName ? 'Music: ' + songName : 'Add songs'} title={songName ?? 'Add songs'} onclick={() => (sheet = 'music')}>{#if library.playing}<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>{:else}<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17.5" cy="16" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>{/if}</button>
          <button aria-label="Focus" title="Focus" onclick={() => (focusPick = !focusPick)} aria-pressed={focusPick}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
          <button aria-label="Loadout" title="Loadout" aria-pressed={loadout} onclick={() => (loadout = true)}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M12.4 3.2c1.7.1 2.7 1.5 2.5 3-.2 1.4-1.4 2.4-2.8 2.3M9.6 5.6c.4-1.4 1.6-2.4 2.8-2.4M8.4 4.8 6.6 3.6M12 9.4 10.6 14l-3 6.6M10.6 14l3.6 2.8 1.2 3.8M11.6 10.6l-3.8 1.6-1.4 2.6M11.8 10.4l3.6.8 2.2 3.2"/></svg></button>
          <button aria-label="Wall" title="Wall" onclick={openWall}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg></button>
        </div>
    {/if}
    {#if loadout}<Loadout onclose={() => (loadout = false)} onshop={() => { tab = 'shop'; up = true; peek = false; }} />{/if}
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
  .root.loadout .day, .root.loadout .tools.icons, .root.loadout :global(.head) { opacity: 0; pointer-events: none; transition: opacity 260ms var(--ease-attack); }
  /* the 2D world on a phone: lifted so he stands just above the day's sheet; the won-day moment brings it back down to full screen */
  .world { transition: opacity 1600ms var(--ease-release), transform 900ms var(--ease-release); }
  .world.lift { transform: translateY(-24dvh); }
  .scrim { position: fixed; inset: 0; pointer-events: none; opacity: 0; transition: opacity 1600ms var(--ease-release);
    background: linear-gradient(270deg, rgba(7,7,6,.82) 0 24%, rgba(7,7,6,0) 52%), linear-gradient(0deg, rgba(7,7,6,.7), rgba(7,7,6,0) 40%); }
  .scrim.on { opacity: 1; }
  .root { position: fixed; inset: 0; pointer-events: none; zoom: var(--ui-zoom, 1); }
  .root > :global(.head), .root > :global(.day) { transition: opacity 520ms var(--ease-release); }
  .root.cinema > :global(.head), .root.cinema > :global(.day) { opacity: 0; pointer-events: none; transition-duration: 380ms; }
  .root.focusing > :global(.head), .root.focusing > :global(.day) { opacity: 0; pointer-events: none; transition-duration: 1600ms; }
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
  .ident { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13px; }
  .ident i { width: 8px; height: 8px; border-radius: 50%; }
  .change { border: 0; background: none; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; font-size: 13px; padding: 4px; }
  .day { position: fixed; right: max(3vw, 20px); top: 50%; transform: translateY(-50%); width: min(420px, 44vw); max-height: 92vh; overflow-y: auto; display: flex; flex-direction: column; gap: var(--space-4); padding: 2px; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
  .list { display: flex; flex-direction: column; gap: var(--space-2); }
  .tabs { display: flex; gap: 2px; border-bottom: 1px solid var(--line); }
  /* one number leads: musts done, in the condensed face; the label small and spaced */
  .focal { display: flex; align-items: baseline; gap: 2px; margin: 2px 0 -2px; font-family: var(--display); font-variant-numeric: tabular-nums; }
  .focal b { font-size: 44px; line-height: 1; font-weight: 600; color: var(--text-bright); }
  .focal span { font-size: 22px; color: var(--text-muted); }
  .focal em { margin-left: 10px; font: 500 11px var(--body); letter-spacing: .14em; text-transform: uppercase; font-style: normal; color: var(--sky); }
  .tabs button { min-height: 38px; padding: 0 var(--space-3); border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--text-muted); cursor: pointer; font: 600 17px var(--display);
    transition: color 300ms var(--ease-attack), border-color 400ms var(--ease-attack); }
  .tabs button[aria-selected='true'] { color: var(--text); border-bottom-color: var(--sky); }
  .tabs small { font: 400 12px var(--body); color: var(--text-muted); }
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
  .tools { display: flex; flex-wrap: wrap; gap: 6px; }
  .tools button { position: relative; min-height: 40px; padding: 0 var(--space-3); border-radius: var(--radius-sm); border: 1px solid var(--line); background: rgba(13,12,11,.62); color: var(--text-secondary); font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;
    transition: border-color var(--hover-t) var(--ease-attack), color var(--hover-t) var(--ease-attack), transform var(--hover-t) var(--ease-attack), background-color var(--hover-t) var(--ease-attack); }
  .tools .glow { border-color: var(--id); color: var(--text); }
  .tools .icon { padding: 0; width: 40px; justify-content: center; }
  .song .sn { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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
    background: radial-gradient(ellipse at 50% 55%, rgba(8,7,10,.55), rgba(8,7,10,.9)); color: var(--text-bright, #ece6da); text-align: center; }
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
    .tabs button:hover { color: var(--text); }
    .tools button:hover { border-color: var(--id); color: var(--text); transform: translateY(-1px); background: rgba(20,18,16,.74); }
    .foodband:hover { border-color: var(--line-strong); transform: translateY(-1px); }
    .change:hover { color: var(--text); }
    .primary:hover, .askname button:hover { filter: brightness(1.1); }
    .miss button:hover { border-color: var(--id); color: var(--text); }
  }
  .tools button:active, .foodband:active, .primary:active, .miss button:active { transform: scale(.97); transition-duration: 80ms; }
  @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 70%; } }
  /* phone: the day's header sits at the top over the world, the panel at the bottom, so neither covers the other */
  .fold { align-self: flex-start; display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 2px; border: 0; border-radius: 0; background: none; color: var(--text-muted); font: 500 11px var(--body); letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
  .pline { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .pline .label { font-size: 14px; line-height: 18px; letter-spacing: .02em; text-transform: none; color: var(--text); font-variant-numeric: tabular-nums; }
  .pline .label.won { color: var(--won-text); }
  .set { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: var(--radius-sm); background: rgba(13,12,11,.55); color: var(--text-secondary); cursor: pointer; }
  /* the ledge: a parapet cap the sheet hangs from; dragging it lifts the roof's edge */
  .grab { position: sticky; top: 0; z-index: 1; flex: none; height: 22px; margin: 0 -16px; display: grid; place-items: center; border: 0; background: var(--ink); cursor: grab; touch-action: none; }
  .grab i { width: 28px; height: 2px; border-radius: 0; background: var(--sky-dim); transition: width 320ms var(--ease-attack), background 320ms; }
  .grab:active i { width: 44px; background: var(--sky); }
  .tools.icons { position: fixed; left: 0; right: 0; bottom: 0; z-index: 7; margin-top: auto; display: grid; grid-template-columns: repeat(5, 1fr); gap: 0; padding: 4px 0 calc(env(safe-area-inset-bottom, 0px) + 6px); background: var(--ink); border-top: 1px solid rgba(255,236,210,.05); }
  .tools.icons button { justify-content: center; min-height: 46px; padding: 0; border: 0; background: none; color: var(--text-muted); }
  .tools.icons button[aria-pressed='true'], .tools.icons button.glow { color: var(--sky); }
  /* the phone: one line on top, the character in the middle, the day in a sheet that covers a third */
  @media (max-width: 760px) { .head { top: calc(env(safe-area-inset-top, 0px) + 12px); bottom: auto; left: 16px; right: 16px; max-width: none; }
    .day { left: 0; right: 0; top: auto; bottom: 0; transform: none; width: auto; height: 88dvh; max-height: none; gap: var(--space-3); padding: 0 16px calc(env(safe-area-inset-bottom, 0px) + 72px); overflow-y: hidden; will-change: transform; overscroll-behavior: contain;
      border-radius: 0; border-top: 1px solid var(--sky-dim); background: var(--ink); box-shadow: 0 -1px 0 rgba(0,0,0,.6), 0 -18px 30px -22px var(--sky-dim);
      }
    .day.fit .askname, .day.fit .jar { display: none; }
    .day .tabs button { min-height: 36px; font-size: 16px; }
    .nudge.inline { position: static; max-width: none; padding: var(--space-3); gap: var(--space-2); backdrop-filter: none; }
    .nudge.inline .row button { flex: 1; padding: 0 8px; white-space: nowrap; }
    .scrim { background: linear-gradient(180deg, rgba(7,7,6,.7) 0, rgba(7,7,6,0) 14%); }
    .verdict.film { left: 16px; bottom: calc(10vh + 22px); font-size: 44px; } }
</style>
