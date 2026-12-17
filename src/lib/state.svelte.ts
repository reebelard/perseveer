import { db, getSetting, setSetting, type Task, type Kind, type Day, type Entry, type OwnFood, type Targets, type Meal, type SavedMeal } from './db';
import type { Food } from './food/search';
import { DIET, DIET_TARGETS, type DietMeal } from './food/diet';
import { dayKey, addDays } from './time';
import { trend, DEFAULT_EXERCISES, best as bestBefore, score, ladderReady, type Weigh, type Lift, type LiftSet, type LiftDay, type Exercise, type ExKind } from './body';
import { due, weekly, weekStart, makeTask, streak, parseAmount, share, fmtAmount, type Routine } from './routines';

export interface Note { id: string; text: string; at: number }
export interface DayRecord { date: string; status: 'won' | 'partial' | 'missed' | 'empty' | 'today'; reset: boolean; dayOne?: boolean; edited?: boolean; kept: boolean; mustsDone: number; musts: number; extrasDone: number; extras: number; kcal: number; p: number; line?: string; energy?: number; water?: number; weight?: number }
export interface Identity { k: string; name: string; colour: string; world: string | null; line: string }
export const IDENTITIES: Identity[] = [
  { k: 'hero', name: 'The hero', colour: '#d9a441', world: 'storm ruins', line: 'Stands up when it counts.' },
  { k: 'warrior', name: 'The silent warrior', colour: '#9db2c9', world: 'bamboo courtyard', line: 'Does the work without announcing it.' },
  { k: 'machine', name: 'The machine', colour: '#a99bff', world: 'forge hangar', line: 'Never misses.' },
  { k: 'underdog', name: 'The underdog', colour: '#38b2c4', world: 'rooftop gym', line: 'Nobody bet on him.' },
  { k: 'monk', name: 'The monk', colour: '#e87b22', world: 'bell temple', line: 'Discipline as stillness.' },
  { k: 'phoenix', name: 'The phoenix', colour: '#e0503a', world: 'phoenix', line: 'Rising from a low point.' }
];
/** Worlds still being built fall back to the field of ash, and the app says so. */
export const worldFor = (k: string) => IDENTITIES.find((i) => i.k === k)?.world ?? 'phoenix';

/** The meal a food logged now belongs to, by the clock (the user can move it). */
export function mealNow(at = Date.now()): Meal {
  const h = new Date(at).getHours(); return h < 4 ? 'dinner' : h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snacks' : 'dinner';
}
export const mealOf = (e: Entry): Meal => e.meal ?? mealNow(e.at);
export const MEAL_NAMES: Record<Meal, string> = { breakfast: 'Breakfast', pre: 'Pre-workout', post: 'Post-workout', lunch: 'Lunch', snacks: 'Snacks', dinner: 'Dinner' };

let seq = 0;
/** Unique per entry, even when two land in the same millisecond. */
const uid = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

class App {
  ready = $state(false);
  onboarded = $state(false);
  identity = $state('phoenix');
  chosen = $state(false);   // identity picked in the character select
  /** who stands in the world: the stickman hero (2D, from 10 Dec) or the classic 3D characters */
  look = $state<'stickman' | 'classic'>('stickman');
  /** the stickman's world: by chapter (total days won), or one chosen */
  realm = $state<'auto' | 'ink' | 'dusk' | 'spire' | 'void' | 'aura'>('auto');
  /** every day won since the start; chapters count these and never lose them */
  wonTotal = $state(0);
  feeling = $state('');
  today = $state(dayKey());
  tasks = $state<Task[]>([]);
  tomorrow = $state<Task[]>([]);
  tomorrowSealed = $state(false);
  revealPending = $state(false);
  pendingMiss = $state<string | null>(null);
  streak = $state(0);
  dayNumber = $state(1);
  wonToday = $state(false);
  name = $state('');
  motionBlur = $state<boolean | null>(null); // null: the device default
  quality = $state<'auto' | 'ultra' | 'high' | 'balanced' | 'battery'>('auto');
  /** the 3D's pixel size: Fine draws 720 lines, Classic 480 */
  pixels = $state<'fine' | 'classic'>('fine');
  perfOverlay = $state(false);
  shake = $state(0.35);
  handheld = $state(0.5);
  /** comfort: motion (follow the system, or force reduce / full), text size, higher contrast */
  motion = $state<'system' | 'reduce' | 'full'>('system');
  textSize = $state(1);
  contrast = $state(false);
  /** reminders: evening nudge if musts are open, bedtime nudge to set tomorrow, quiet hours */
  reminders = $state({ evening: true, eveningAt: '20:30', bedtime: true, bedtimeAt: '22:15', quietFrom: '23:00', quietTo: '07:00' });
  best = $state(0);
  speed = $state(1);
  muted = $state(false);
  entries = $state<Entry[]>([]);
  ownFoods = $state<OwnFood[]>([]);
  recent = $state<Entry[]>([]);
  /** foods logged on several days in the last month, most often first */
  frequent = $state<Entry[]>([]);
  savedMeals = $state<SavedMeal[]>([]);
  /** a deep work block in progress: when it started and how long it runs (survives a restart) */
  focus = $state<{ start: number; minutes: number } | null>(null);
  targets = $state<Targets | null>(null);
  foodMust = $state(true);

  /** repeat rules and habits (lib/routines), and each one's streak */
  routines = $state<Routine[]>([]);
  habits = $state<Record<string, { current: number; best: number; unit: 'days' | 'weeks' }>>({});
  /** the last log, for 10 seconds: what it was and how to take it back */
  undo = $state<{ id: number; label: string; run: () => void } | null>(null);
  /** counts past-day edits, so views that show history refresh */
  edits = $state(0);

  /* body: water, weight, strength */
  water = $state(0);
  waterTarget = $state(3000);
  weights = $state<Weigh[]>([]);
  weightGoal = $state<number | null>(null);
  lifts = $state<Lift[]>([]);
  liftHistory = $state<LiftDay[]>([]);
  exercises = $state<Exercise[]>([...DEFAULT_EXERCISES]);
  liftTemplates = $state<{ name: string; ex: string[] }[]>([]);
  weightTrend = $derived(trend(this.weights));
  /** tape measurements over time, cm */
  measures = $state<{ date: string; m: Record<string, number> }[]>([]);
  /** Goggins mode: past wins to read on hard days, and the hard truths and goals */
  cookieJar = $state<Note[]>([]);
  mirror = $state<Note[]>([]);
  /** tonight's line and energy */
  todayLine = $state(''); todayEnergy = $state<number | null>(null);
  hardDay = $state(false);

  musts = $derived(this.tasks.filter((t) => t.kind === 'must'));
  extras = $derived(this.tasks.filter((t) => t.kind === 'extra'));
  mustsDone = $derived(this.musts.filter((t) => t.done).length);
  extrasDone = $derived(this.extras.filter((t) => t.done).length);
  totals = $derived(this.entries.reduce((t, e) => ({ kcal: t.kcal + e.kcal, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 }));
  /** Food counts as a must when targets are set: protein reached and calories at least 90% of target. */
  foodCounts = $derived(!!this.targets && this.foodMust);
  foodDone = $derived(!!this.targets && this.totals.p >= this.targets.p && this.totals.kcal >= this.targets.kcal * 0.9);
  mustsTotalAll = $derived(this.musts.length + (this.foodCounts ? 1 : 0));
  mustsDoneAll = $derived(this.mustsDone + (this.foodCounts && this.foodDone ? 1 : 0));
  /** musts done with partial credit for amounts (3 of 5 km counts 0.6): the light and the music follow this */
  mustsShare = $derived(this.musts.reduce((a, t) => a + share(t), 0) + (this.foodCounts && this.foodDone ? 1 : 0));
  colour = $derived(IDENTITIES.find((i) => i.k === this.identity)?.colour ?? '#c98a3a');

  async load() {
    this.today = dayKey();
    this.onboarded = await getSetting('onboarded', false);
    // a character that has since been removed (First Light, 8 Dec) falls back to the hero rather than an empty stage
    const id = await getSetting('identity', 'hero'); this.identity = IDENTITIES.some((i) => i.k === id) ? id : 'hero';
    this.chosen = (await getSetting('identityChosen', false)) || this.onboarded;
    this.look = await getSetting<'stickman' | 'classic'>('look', 'stickman');
    this.routines = await getSetting<Routine[]>('routines', []);
    this.waterTarget = await getSetting('waterTarget', 3000);
    this.weightGoal = await getSetting<number | null>('weightGoal', null);
    const own = await getSetting<Exercise[]>('exercises', []);
    this.exercises = [...DEFAULT_EXERCISES, ...own.filter((e) => !DEFAULT_EXERCISES.some((d) => d.name === e.name))];
    this.liftTemplates = await getSetting<{ name: string; ex: string[] }[]>('liftTemplates', []);
    this.cookieJar = await getSetting<Note[]>('cookieJar', []);
    this.mirror = await getSetting<Note[]>('mirror', []);
    this.realm = await getSetting<'auto' | 'ink' | 'dusk' | 'spire' | 'void' | 'aura'>('realm', 'auto');
    this.feeling = await getSetting('feeling', '');
    this.speed = await getSetting('speed', 1);
    this.muted = await getSetting('muted', false);
    this.targets = await getSetting<Targets | null>('targets', null);
    this.foodMust = await getSetting('foodMust', true);
    let started = await getSetting<string | null>('startedOn', null);
    if (!started) { started = this.today; await setSetting('startedOn', started); }
    this.dayNumber = Math.round((Date.parse(this.today) - Date.parse(started)) / 864e5) + 1;
    this.name = await getSetting('name', '');
    this.motionBlur = await getSetting<boolean | null>('motionBlur', null);
    this.quality = await getSetting('quality', 'auto');
    this.pixels = await getSetting('pixels', 'fine');
    this.perfOverlay = await getSetting('perfOverlay', false);
    this.shake = await getSetting('shake', 0.35);
    this.handheld = await getSetting('handheld', 0.5);
    this.motion = await getSetting('motion', 'system'); this.textSize = await getSetting('textSize', 1); this.contrast = await getSetting('contrast', false);
    this.reminders = { ...this.reminders, ...(await getSetting('reminders', {})) };
    await this.refresh();
    const d = await db.days.get(this.today);
    this.revealPending = !!(d?.sealedAt && !d.revealedAt);
    this.pendingMiss = await this.findUndecidedMiss();
    this.ready = true;
  }

  async refresh() {
    const withUid = (t: Task) => ({ ...t, uid: t.uid ?? 'db' + t.id });
    this.tasks = (await db.tasks.where('date').equals(this.today).sortBy('order')).map(withUid);
    this.tomorrow = (await db.tasks.where('date').equals(addDays(this.today, 1)).sortBy('order')).map(withUid);
    this.tomorrowSealed = !!(await db.days.get(addDays(this.today, 1)))?.sealedAt;
    this.entries = (await db.entries.where('date').equals(this.today).sortBy('at')).map((e) => ({ ...e, uid: e.uid ?? 'db' + e.id }));
    this.dietDone = await getSetting<string[]>('dietLog:' + this.today, []);
    // the fixed diet (2 Dec 2026) replaces existing food targets once; editing them afterwards is kept.
    // With no targets yet (a fresh install), the diet card offers them instead of imposing a food must.
    if (this.targets && !(await getSetting('dietTargetsSet', false))) { await this.setTargets({ ...DIET_TARGETS }); await setSetting('dietTargetsSet', true); }
    this.ownFoods = await db.foods.toArray();
    await this.loadRecent();
    this.savedMeals = await getSetting<SavedMeal[]>('savedMeals', []);
    this.focus = await getSetting<{ start: number; minutes: number } | null>('focus', null);
    this.dayOneName = await getSetting('dayOneName', 'Day One');
    await this.materialize();
    this.wonToday = this.computeWon();
    this.streak = await this.computeStreak();
    await this.loadHabits();
    await this.loadBody();
  }

  /* ---------- body: water, weight, strength ---------- */
  private async loadBody() {
    const today = await db.days.get(this.today);
    this.water = today?.water ?? 0; this.lifts = today?.lifts ?? [];
    this.todayLine = today?.line ?? ''; this.todayEnergy = today?.energy ?? null;
    const days = await db.days.filter((d) => d.weight != null || !!d.lifts?.length || !!d.measure).toArray();
    this.measures = days.filter((d) => d.measure && Object.keys(d.measure).length).map((d) => ({ date: d.date, m: d.measure! })).sort((a, b) => (a.date < b.date ? -1 : 1));
    this.weights = days.filter((d) => d.weight != null).map((d) => ({ date: d.date, kg: d.weight! })).sort((a, b) => (a.date < b.date ? -1 : 1));
    this.liftHistory = days.filter((d) => d.lifts?.length).map((d) => ({ date: d.date, lifts: d.lifts! }));
  }
  /** Change one day's record in a transaction, so two quick writes never lose each other. */
  private async patchDay(date: string, f: (d: Day) => Day) {
    await db.transaction('rw', db.days, async () => { const d = (await db.days.get(date)) ?? { date }; await db.days.put(f(d)); });
  }
  addWater(ml: number) {
    const prev = this.water; this.water = Math.max(0, prev + ml); const v = this.water;
    void this.patchDay(this.today, (d) => ({ ...d, water: v }));
    this.offerUndo(`Water · ${(v / 1000).toFixed(2).replace(/0$/, '')} L`, () => { this.water = prev; void this.patchDay(this.today, (d) => ({ ...d, water: prev })); });
  }
  async setWaterTarget(ml: number) { this.waterTarget = Math.max(250, Math.round(ml / 50) * 50); await setSetting('waterTarget', this.waterTarget); }
  logWeight(kg: number) {
    if (!(kg > 20 && kg < 400)) return;
    const v = Math.round(kg * 10) / 10, date = this.today, prev = this.weights.find((w) => w.date === date)?.kg;
    this.weights = [...this.weights.filter((w) => w.date !== date), { date, kg: v }].sort((a, b) => (a.date < b.date ? -1 : 1));
    void this.patchDay(date, (d) => ({ ...d, weight: v }));
    this.offerUndo(`Weight · ${v} kg`, () => {
      this.weights = prev == null ? this.weights.filter((w) => w.date !== date) : this.weights.map((w) => (w.date === date ? { date, kg: prev } : w));
      void this.patchDay(date, (d) => { const n = { ...d }; if (prev == null) delete n.weight; else n.weight = prev; return n; });
    });
  }
  async setWeightGoal(kg: number | null) { this.weightGoal = kg && kg > 20 ? Math.round(kg * 10) / 10 : null; await setSetting('weightGoal', this.weightGoal); }
  kindOf(ex: string): ExKind { return this.exercises.find((e) => e.name === ex)?.kind ?? 'body'; }
  /** Log a set. Says whether it's a personal record, and whether the next step of its ladder is ready. */
  addSet(ex: string, set: Omit<LiftSet, 'at'>): { pr: boolean; ready: string | null } {
    const s: LiftSet = { ...set, at: Date.now() }, kind = this.kindOf(ex);
    const before = Math.max(bestBefore(this.liftHistory, ex, kind, this.today), ...(this.lifts.find((l) => l.ex === ex)?.sets ?? []).map((x) => score(kind, x)), 0);
    const pr = before > 0 && score(kind, s) > before;
    const lifts = this.lifts.some((l) => l.ex === ex) ? this.lifts.map((l) => (l.ex === ex ? { ex, sets: [...l.sets, s] } : l)) : [...this.lifts, { ex, sets: [s] }];
    this.setLifts(lifts);
    const def = this.exercises.find((e) => e.name === ex), ready = def ? ladderReady(def, lifts.find((l) => l.ex === ex)!.sets) : null;
    this.offerUndo(`${ex} · ${kind === 'hold' ? `${s.secs} s` : `${s.reps ?? 0}${s.kg ? ` × ${s.kg} kg` : ''}`}${pr ? ' · record' : ''}`, () => this.removeSet(ex, s.at, false));
    return { pr, ready };
  }
  removeSet(ex: string, at: number, offer = true) {
    const old = this.lifts.find((l) => l.ex === ex)?.sets.find((x) => x.at === at); if (!old) return;
    this.setLifts(this.lifts.map((l) => (l.ex === ex ? { ex, sets: l.sets.filter((x) => x.at !== at) } : l)));
    if (offer) this.offerUndo(`Removed a set · ${ex}`, () => this.setLifts(this.lifts.map((l) => (l.ex === ex ? { ex, sets: [...l.sets, old].sort((a, b) => a.at - b.at) } : l))));
  }
  /** Put an exercise on today's list with no sets yet (from a template or the picker). */
  startExercise(ex: string) { if (!this.lifts.some((l) => l.ex === ex)) this.setLifts([...this.lifts, { ex, sets: [] }]); }
  dropExercise(ex: string) { this.setLifts(this.lifts.filter((l) => l.ex !== ex || l.sets.length > 0)); }
  private setLifts(lifts: Lift[]) {
    this.lifts = lifts; const date = this.today, v = $state.snapshot(lifts) as Lift[], kept = v.filter((l) => l.sets.length);
    this.liftHistory = [...this.liftHistory.filter((d) => d.date !== date), ...(kept.length ? [{ date, lifts: kept }] : [])];
    void this.patchDay(date, (d) => ({ ...d, lifts: v }));
  }
  async addExercise(name: string, kind: ExKind) {
    const n = name.trim(); if (!n || this.exercises.some((e) => e.name.toLowerCase() === n.toLowerCase())) return;
    this.exercises = [...this.exercises, { name: n, kind }];
    await setSetting('exercises', this.exercises.filter((e) => !DEFAULT_EXERCISES.some((d) => d.name === e.name)));
  }
  async saveTemplate(name: string) {
    const n = name.trim(), ex = this.lifts.map((l) => l.ex); if (!n || !ex.length) return;
    this.liftTemplates = [...this.liftTemplates.filter((t) => t.name !== n), { name: n, ex }]; await setSetting('liftTemplates', $state.snapshot(this.liftTemplates));
  }
  async removeTemplate(name: string) { this.liftTemplates = this.liftTemplates.filter((t) => t.name !== name); await setSetting('liftTemplates', $state.snapshot(this.liftTemplates)); }
  /** The night ritual's line ("what won today") and an optional 1..5 energy check-in. */
  async saveReflection(line: string, energy: number | null) {
    this.todayLine = line.trim().slice(0, 140); this.todayEnergy = energy;
    const l = this.todayLine, e = energy;
    await this.patchDay(this.today, (d) => { const n = { ...d }; if (l) n.line = l; else delete n.line; if (e) n.energy = e; else delete n.energy; return n; });
  }
  async saveMeasures(m: Record<string, number>) {
    const clean = Object.fromEntries(Object.entries(m).filter(([, v]) => v > 0 && v < 400).map(([k, v]) => [k, Math.round(v * 10) / 10]));
    if (!Object.keys(clean).length) return;
    const date = this.today;
    await this.patchDay(date, (d) => ({ ...d, measure: { ...(d.measure ?? {}), ...clean } }));
    const cur = this.measures.find((x) => x.date === date);
    this.measures = cur ? this.measures.map((x) => (x.date === date ? { date, m: { ...x.m, ...clean } } : x)) : [...this.measures, { date, m: clean }];
  }
  async addNote(kind: 'cookieJar' | 'mirror', text: string) {
    const t = text.trim(); if (!t) return;
    this[kind] = [...this[kind], { id: uid(), text: t.slice(0, 280), at: Date.now() }]; await setSetting(kind, $state.snapshot(this[kind]));
  }
  async removeNote(kind: 'cookieJar' | 'mirror', id: string) { this[kind] = this[kind].filter((n) => n.id !== id); await setSetting(kind, $state.snapshot(this[kind])); }
  /** One win from the Cookie Jar for a hard day (the morning after a missed day): the same one all day. */
  get jarForToday(): Note | null { const j = this.cookieJar; if (!j.length) return null; let h = 0; for (const c of this.today) h = (h * 31 + c.charCodeAt(0)) >>> 0; return j[h % j.length]; }
  /** A note and a reminder time on a task. */
  setTaskInfo(task: Task, info: { note?: string; at?: string; exp?: string }) {
    task.note = info.note?.trim() || undefined; task.at = info.at || undefined; if (info.exp !== undefined) task.exp = info.exp || undefined;
    void (async () => { const id = await this.idOf(task); if (id != null) await db.tasks.update(id, { note: task.note, at: task.at, exp: task.exp }); })();
  }

  /* ---------- repeat rules and habits ---------- */
  /** Make today's (and tomorrow's) tasks from the routines, once. A routine removed for a day stays removed. */
  private async materialize() {
    const live = this.routines.filter((r) => !r.paused); if (!live.length) return;
    const today = this.today, tomorrow = addDays(today, 1), ws = weekStart(today);
    const week = await db.tasks.where('date').between(ws, addDays(ws, 7), true, false).filter((t) => !!t.routine).toArray();
    let added = false;
    for (const [date, list] of [[today, this.tasks], [tomorrow, this.tomorrow]] as const) {
      const skip = new Set((await db.days.get(date))?.skip ?? []);
      let n = list.length;
      for (const r of live) {
        if (skip.has(r.id) || list.some((t) => t.routine === r.id)) continue;
        let kind = r.kind;
        if (r.rule.t === 'weekly') { if (date !== today) continue; const w = weekly(r, date, week); if (!w.on) continue; kind = w.kind; }
        else if (!due(r, date)) continue;
        const t = makeTask(r, date, ++n, kind);
        if (await db.tasks.filter((x) => x.uid === t.uid).count()) continue;
        await db.tasks.add(t); added = true;
      }
    }
    if (!added) return;
    const withUid = (t: Task) => ({ ...t, uid: t.uid ?? 'db' + t.id });
    this.tasks = (await db.tasks.where('date').equals(today).sortBy('order')).map(withUid);
    this.tomorrow = (await db.tasks.where('date').equals(tomorrow).sortBy('order')).map(withUid);
  }
  /** Each routine's current and best streak (today's live ticks included). */
  async loadHabits() {
    if (!this.routines.length) { this.habits = {}; return; }
    const live = new Map(this.tasks.filter((t) => t.routine).map((t) => [t.uid, $state.snapshot(t) as Task]));
    const all = (await db.tasks.filter((t) => !!t.routine).toArray()).map((t) => live.get(t.uid) ?? t);
    const out: typeof this.habits = {}; for (const r of this.routines) out[r.id] = streak(r, this.today, all); this.habits = out;
  }
  private async saveRoutines() { await setSetting('routines', $state.snapshot(this.routines)); }
  /** A new repeat rule or habit: saved, and today's task made at once when it's due today. */
  async addRoutine(r: Omit<Routine, 'id' | 'from'>) {
    const routine: Routine = { ...r, id: uid(), from: this.today };
    this.routines = [...this.routines, routine]; await this.saveRoutines();
    await this.materialize(); this.wonToday = this.computeWon(); await this.saveWon(this.wonToday); await this.loadHabits();
    return routine;
  }
  async updateRoutine(id: string, change: Partial<Routine>) {
    this.routines = this.routines.map((r) => (r.id === id ? { ...r, ...change } : r)); await this.saveRoutines();
    await this.materialize(); await this.loadHabits();
  }
  /** Pause from today (those days aren't due, so the streak waits), or resume, keeping the pause on record. */
  async pauseRoutine(id: string, on: boolean) {
    const r = this.routines.find((x) => x.id === id); if (!r) return;
    if (on) return this.updateRoutine(id, { paused: this.today });
    const until = addDays(this.today, -1), pauses = r.paused && r.paused <= until ? [...(r.pauses ?? []), [r.paused, until] as [string, string]] : r.pauses;
    return this.updateRoutine(id, { paused: undefined, pauses });
  }
  /** Stop a routine for good. Its past tasks and their history stay; today's open task goes. */
  async removeRoutine(id: string) {
    this.routines = this.routines.filter((r) => r.id !== id); await this.saveRoutines();
    for (const t of this.tasks.filter((x) => x.routine === id && !x.done && !(x.got ?? 0))) this.removeTask(t, false);
    for (const t of this.tomorrow.filter((x) => x.routine === id)) this.removeTask(t, false);
    await this.loadHabits();
  }

  /* ---------- undo: every log can be taken back for 10 seconds ---------- */
  private undoSeq = 0;
  offerUndo(label: string, run: () => void) {
    const id = ++this.undoSeq; this.undo = { id, label, run };
    setTimeout(() => { if (this.undo?.id === id) this.undo = null; }, 10000);
  }
  runUndo() { const u = this.undo; if (!u) return; this.undo = null; u.run(); }
  /** Put a task back exactly as it was (done, amount) after an undo. */
  private restore(task: Task, prev: Pick<Task, 'done' | 'doneAt' | 'got'>) {
    Object.assign(task, prev); this.wonToday = this.computeWon(); const won = this.wonToday;
    this.settle = (async () => { const id = await this.idOf(task); if (id != null) await db.tasks.update(id, { done: task.done, doneAt: task.doneAt, got: task.got }); await this.saveWon(won); await this.loadHabits(); })();
  }

  private taskIds = new Map<string, Promise<number>>();
  /** Optimistic: the task shows on this frame; the write happens behind it. */
  addTask(date: string, title: string, kind: Kind): Promise<void> {
    const t = title.trim();
    if (!t) return Promise.resolve();
    const list = date === this.today ? 'tasks' : date === addDays(this.today, 1) ? 'tomorrow' : null;
    const order = (list ? this[list].length : 0) + 1;
    const task: Task = { date, title: t, kind, done: false, order, uid: uid() };
    const a = parseAmount(t); if (a) { task.target = a.target; task.unit = a.unit; task.got = 0; }
    if (list) { this[list] = [...this[list], task]; this.wonToday = this.computeWon(); }
    const write = db.tasks.add($state.snapshot(task) as Task);
    this.taskIds.set(task.uid!, write);
    return write.then((id) => {
      const live = list ? this[list].find((x) => x.uid === task.uid) : null;
      if (live) live.id = id;
      if (list === 'tasks') return this.saveWon(this.wonToday);
    });
  }
  private async idOf(task: Task) { return task.id ?? (task.uid ? await this.taskIds.get(task.uid) : undefined); }
  removeTask(task: Task, offer = true) {
    const inToday = this.tasks.some((x) => x.uid === task.uid), copy = $state.snapshot(task) as Task;
    this.tasks = this.tasks.filter((x) => x.uid !== task.uid);
    this.tomorrow = this.tomorrow.filter((x) => x.uid !== task.uid);
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    void (async () => {
      const id = await this.idOf(task); if (id != null) await db.tasks.delete(id);
      // a routine's task removed for a day isn't made again that day
      if (task.routine) { const d: Day = (await db.days.get(task.date)) ?? { date: task.date }; await db.days.put({ ...d, skip: [...new Set([...(d.skip ?? []), task.routine])] }); }
      await this.saveWon(won);
    })();
    if (offer) this.offerUndo(`Removed · ${task.title}`, () => void this.putBack(copy, inToday ? 'tasks' : 'tomorrow'));
  }
  private async putBack(t: Task, list: 'tasks' | 'tomorrow') {
    const { id: _drop, ...row } = t; void _drop;
    if (t.routine) { const d = await db.days.get(t.date); if (d?.skip) await db.days.put({ ...d, skip: d.skip.filter((x) => x !== t.routine) }); }
    const id = await db.tasks.add(row as Task);
    this[list] = [...this[list], { ...row, id }].sort((a, b) => a.order - b.order);
    this.wonToday = this.computeWon(); await this.saveWon(this.wonToday); await this.loadHabits();
  }

  /** Optimistic: the band, light and music respond on this frame; the write happens behind it. Returns true when this tick wins the day. */
  toggle(task: Task, offer = true): boolean {
    const wasWon = this.wonToday, prev = { done: task.done, doneAt: task.doneAt, got: task.got };
    task.done = !task.done;
    task.doneAt = task.done ? Date.now() : undefined;
    // an amount: done fills it; undone empties it (a partial amount comes back with Undo)
    if (task.target != null) task.got = task.done ? Math.max(task.got ?? 0, task.target) : 0;
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    this.settle = (async () => {
      const id = await this.idOf(task);
      if (id != null) await db.tasks.update(id, { done: task.done, doneAt: task.doneAt, got: task.got });
      await this.saveWon(won);
      if (task.routine) await this.loadHabits();
    })();
    if (offer) this.offerUndo(`${task.done ? 'Done' : 'Not done'} · ${task.title}`, () => this.restore(task, prev));
    return won && !wasWon;
  }
  /** Log part of an amount ("3 of 5 km"). Reaching the target ticks it. True when this wins the day. */
  setAmount(task: Task, got: number): boolean {
    if (task.target == null) return false;
    const wasWon = this.wonToday, prev = { done: task.done, doneAt: task.doneAt, got: task.got };
    task.got = Math.max(0, Math.round(got * 100) / 100);
    const reached = task.got >= task.target;
    task.done = reached; task.doneAt = reached ? (prev.done ? prev.doneAt : Date.now()) : undefined;
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    this.settle = (async () => {
      const id = await this.idOf(task);
      if (id != null) await db.tasks.update(id, { done: task.done, doneAt: task.doneAt, got: task.got });
      await this.saveWon(won);
      if (task.routine) await this.loadHabits();
    })();
    this.offerUndo(`${fmtAmount(task.got)} of ${fmtAmount(task.target)} ${task.unit ?? ''} · ${task.title}`, () => this.restore(task, prev));
    return won && !wasWon;
  }

  /* ---------- past days: editable, and marked as edited ---------- */
  /** Change a task on a day that's over (tick, untick, amount). The day is judged again and marked edited. */
  async editPast(task: Task, change: Pick<Task, 'done'> & Partial<Pick<Task, 'got'>>) {
    if (task.id == null || task.date >= this.today) return;
    const next: Partial<Task> = { ...change, doneAt: change.done ? (task.doneAt ?? Date.now()) : undefined, edited: Date.now() };
    if (task.target != null && change.got == null) next.got = change.done ? Math.max(task.got ?? 0, task.target) : 0;
    await db.tasks.update(task.id, next);
    await this.rejudge(task.date);
  }
  /** A past day's verdict from its tasks (and food, when food counts), after an edit. */
  async rejudge(date: string) {
    const tasks = await db.tasks.where('date').equals(date).toArray(), musts = tasks.filter((t) => t.kind === 'must');
    const food = !!this.targets && this.foodMust;
    let ok = musts.every((t) => share(t) >= 1), total = musts.length;
    if (food && this.targets) {
      total++;
      const es = await db.entries.where('date').equals(date).toArray(), p = es.reduce((a, e) => a + e.p, 0), k = es.reduce((a, e) => a + e.kcal, 0);
      ok = ok && p >= this.targets.p && k >= this.targets.kcal * 0.9;
    }
    const won = total > 0 && ok, d: Day = (await db.days.get(date)) ?? { date };
    await db.days.put({ ...d, wonAt: won ? (d.wonAt ?? Date.now()) : undefined, editedAt: Date.now() });
    this.streak = await this.computeStreak(); await this.loadHabits();
    this.edits++;
  }

  private settle: Promise<unknown> = Promise.resolve();
  /** Won days in the current run, today included, once the latest tick is written. */
  async wonRun() { await this.settle.catch(() => {}); return (await this.history()).current; }
  /** Which cinematic a day had, so Days can replay the same one. */
  /** Every must and extra done, and every food target hit (calories within 10%, protein reached, carbs and fat
   * within 10% when set). Rare and earned, never random. */
  get golden() {
    const t = this.targets, x = this.totals; if (!this.wonToday || !t || this.extras.some((e) => !e.done)) return false;
    const near = (v: number, w?: number) => w == null || (v >= w * 0.9 && v <= w * 1.1);
    return x.p >= t.p && near(x.kcal, t.kcal) && near(x.c, t.c) && near(x.f, t.f);
  }
  /** The first win of a new run that followed an earlier one (after a Day One or a reset): getting back up. */
  async comeback(run: number) { return run === 1 && !!(await db.days.where('date').below(this.today).filter((d) => !!d.wonAt).first()); }
  async saveFrame(date: string, full: Blob, grade?: 'gold' | 'dawn') {
    const thumb = await shrink(full, 480); await db.frames.put({ date, full, thumb, grade, at: Date.now() });
  }
  async frames() { return db.frames.orderBy('date').reverse().toArray(); }
  async cineOf(date: string) { return getSetting<{ c: string; v: number; m: boolean } | null>('cine:' + date, null); }
  async saveCine(date: string, rec: { c: string; v: number; m: boolean }) { await setSetting('cine:' + date, rec); }
  /** The song playing when the day was won. */
  async saveDaySong(date: string, name: string) { await setSetting('song:' + date, name); }
  /** Copy today's musts to tomorrow in one tap. */
  async repeatMusts() { for (const t of this.musts) if (!this.tomorrow.some((x) => x.title === t.title)) await this.addTask(addDays(this.today, 1), t.title, 'must'); }

  private computeWon() { return this.mustsTotalAll > 0 && this.mustsDoneAll === this.mustsTotalAll; }
  private async saveWon(won: boolean) {
    await this.patchDay(this.today, (day) => ({ ...day, wonAt: won ? day.wonAt ?? Date.now() : undefined }));
    this.streak = await this.computeStreak();
  }

  /* ---------- food ---------- */
  private async loadRecent() {
    const last = await db.entries.orderBy('at').reverse().limit(60).toArray();
    const seen = new Set<string>(); const out: Entry[] = [];
    for (const e of last) { if (!seen.has(e.foodId)) { seen.add(e.foodId); out.push(e); } if (out.length >= 8) break; }
    this.recent = out;
    const month = await db.entries.where('at').above(Date.now() - 30 * 864e5).toArray();
    const by = new Map<string, { e: Entry; days: Set<string> }>();
    for (const e of month) { const x = by.get(e.foodId) ?? { e, days: new Set() }; x.days.add(e.date); if (e.at > x.e.at) x.e = e; by.set(e.foodId, x); }
    this.frequent = [...by.values()].filter((x) => x.days.size >= 2).sort((a, b) => b.days.size - a.days.size).slice(0, 8).map((x) => x.e);
  }
  /** Optimistic like ticks. Returns true when this entry wins the day. */
  logFood(food: Food, grams: number, meal: Meal = mealNow()): boolean {
    const wasWon = this.wonToday, r = grams / 100;
    const e: Entry = { uid: uid(), date: this.today, foodId: (food.own ? 'own:' : 'indb:') + food.id, name: food.n, grams: Math.round(grams),
      kcal: food.k * r, p: food.p * r, c: food.c * r, f: food.f * r, at: Date.now(), meal };
    this.entries.push(e);
    const live = this.entries[this.entries.length - 1]; // the reactive copy; its id is set once saved
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    this.settle = (async () => { live.id = await db.entries.add({ ...e }); await this.loadRecent(); await this.saveWon(won); })();
    this.offerUndo(`${e.name} · ${e.grams} g`, () => void this.settle.then(() => this.removeEntry(live, false)));
    return won && !wasWon;
  }
  relog(e: Pick<Entry, 'foodId' | 'name' | 'grams' | 'kcal' | 'p' | 'c' | 'f'>, meal: Meal = mealNow()): boolean {
    const wasWon = this.wonToday;
    const { foodId, name, grams, kcal, p, c, f } = $state.snapshot(e) as Entry;
    const copy: Entry = { foodId, name, grams, kcal, p, c, f, uid: uid(), date: this.today, at: Date.now(), meal };
    this.entries.push(copy);
    const live = this.entries[this.entries.length - 1];
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    this.settle = (async () => { live.id = await db.entries.add({ ...copy }); await this.loadRecent(); await this.saveWon(won); })();
    this.offerUndo(`${copy.name} · ${copy.grams} g`, () => void this.settle.then(() => this.removeEntry(live, false)));
    return won && !wasWon;
  }
  async removeEntry(e: Entry, offer = true) {
    const copy = $state.snapshot(e) as Entry;
    this.entries = this.entries.filter((x) => x.uid !== e.uid);
    this.wonToday = this.computeWon();
    if (e.id) await db.entries.delete(e.id);
    await this.saveWon(this.wonToday);
    if (offer) this.offerUndo(`Removed · ${copy.name}`, () => void (async () => {
      const { id: _drop, ...row } = copy; void _drop;
      const id = await db.entries.add(row as Entry);
      if (copy.date === this.today) { this.entries = [...this.entries, { ...row, id }].sort((a, b) => a.at - b.at); this.wonToday = this.computeWon(); await this.saveWon(this.wonToday); }
    })());
  }
  /** Move a logged food to another meal (any day). */
  async moveEntry(e: Entry, meal: Meal) {
    const live = this.entries.find((x) => x.uid === e.uid); if (live) live.meal = meal;
    if (e.id) await db.entries.update(e.id, { meal });
    return { ...e, meal };
  }
  /* ---------- deep work ---------- */
  async startFocus(minutes: number) { this.focus = { start: Date.now(), minutes }; await setSetting('focus', $state.snapshot(this.focus)); }
  /** End the block. With `log`, it goes on today as a finished extra ("Deep work · 90 min"). */
  async endFocus(log: boolean) {
    const f = this.focus; this.focus = null; await setSetting('focus', null);
    if (!f || !log) return 0;
    const min = Math.min(f.minutes, Math.round((Date.now() - f.start) / 60000)); if (min < 5) return 0;
    const task: Task = { date: this.today, title: `Deep work · ${min} min`, kind: 'extra', done: true, doneAt: Date.now(), order: this.tasks.length + 1, uid: uid() };
    this.tasks = [...this.tasks, task];
    const id = await db.tasks.add($state.snapshot(task) as Task); const live = this.tasks.find((x) => x.uid === task.uid); if (live) live.id = id;
    return min;
  }
  /** Keep a meal to log again in one tap. */
  async saveMeal(name: string, items: Entry[]) {
    const m: SavedMeal = { id: uid(), name: name.trim().slice(0, 40), items: items.map(({ foodId, name, grams, kcal, p, c, f }) => ({ foodId, name, grams, kcal, p, c, f })) };
    this.savedMeals = [...this.savedMeals, m]; await setSetting('savedMeals', $state.snapshot(this.savedMeals));
  }
  async removeSavedMeal(id: string) { this.savedMeals = this.savedMeals.filter((m) => m.id !== id); await setSetting('savedMeals', $state.snapshot(this.savedMeals)); }
  /* ---------- the fixed diet: each meal logs with one tap ---------- */
  dietDone = $state<string[]>([]);
  diet = DIET;
  async useDietTargets() { await this.setTargets({ ...DIET_TARGETS }); await setSetting('dietTargetsSet', true); }
  logDiet(m: DietMeal): boolean {
    if (this.dietDone.includes(m.key)) return false;
    let won = false; for (const it of m.items) won = this.relog(it, m.meal) || won;
    this.dietDone = [...this.dietDone, m.key]; void setSetting('dietLog:' + this.today, $state.snapshot(this.dietDone));
    return won;
  }
  /** Log every item of a saved meal; true when it wins the day. */
  logSaved(m: SavedMeal, meal: Meal = mealNow()): boolean { let won = false; for (const it of m.items) won = this.relog(it, meal) || won; return won; }
  /** The last 7 days before `date` that had food logged: average calories and protein, and the best protein sources. */
  async foodWeek(date: string) {
    const from = addDays(date, -7), es = await db.entries.where('date').between(from, date, true, false).toArray();
    const days = new Set(es.map((e) => e.date)).size;
    const src = new Map<string, number>(); for (const e of es) src.set(e.name, (src.get(e.name) ?? 0) + e.p);
    return { days, kcal: days ? es.reduce((a, e) => a + e.kcal, 0) / days : 0, p: days ? es.reduce((a, e) => a + e.p, 0) / days : 0,
      top: [...src.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, p]) => ({ n, p })) };
  }
  async addOwnFood(f: OwnFood): Promise<Food> {
    const id = await db.foods.add(f);
    this.ownFoods = await db.foods.toArray();
    return { id: String(id), n: f.n, a: [], u: f.u, g: f.g, k: f.k, p: f.p, c: f.c, f: f.f, own: true };
  }
  async setTargets(t: Targets | null) { this.targets = t; await setSetting('targets', t); this.wonToday = this.computeWon(); await this.saveWon(this.wonToday); }
  async setFoodMust(v: boolean) { this.foodMust = v; await setSetting('foodMust', v); this.wonToday = this.computeWon(); await this.saveWon(this.wonToday); }

  async sealTomorrow() {
    const k = addDays(this.today, 1);
    const day: Day = (await db.days.get(k)) ?? { date: k };
    await db.days.put({ ...day, sealedAt: Date.now() });
    await this.refresh();
  }
  async markRevealed() {
    const day: Day = (await db.days.get(this.today)) ?? { date: this.today };
    await db.days.put({ ...day, revealedAt: Date.now() });
    this.revealPending = false;
  }

  /** A miss is a past day that had musts and wasn't won. Whether it breaks the streak is the user's call. */
  private async isMiss(date: string) {
    const musts = await db.tasks.where({ date, kind: 'must' }).toArray();
    return musts.length > 0 && musts.some((t) => !t.done);
  }
  private async findUndecidedMiss() {
    const resetOn = await getSetting<string | null>('streakResetOn', null);
    for (let i = 1; i <= 7; i++) {
      const k = addDays(this.today, -i);
      if (resetOn && k < resetOn) break;
      const d = await db.days.get(k);
      if (d?.missDecision) continue;
      if (await this.isMiss(k)) return k;
    }
    return null;
  }
  async decideMiss(choice: 'kept' | 'reset') {
    if (!this.pendingMiss) return;
    const k = this.pendingMiss;
    this.pendingMiss = null; // UI first, write behind
    const day: Day = (await db.days.get(k)) ?? { date: k };
    await db.days.put({ ...day, missDecision: choice });
    if (choice === 'reset') await setSetting('streakResetOn', addDays(k, 1));
    this.pendingMiss = await this.findUndecidedMiss();
    this.streak = await this.computeStreak();
  }
  /* ---------- Day One: start a new run (never deletes a log; the best streak stays on record) ---------- */
  dayOneName = $state('Day One');
  async dayOne() {
    const prev = this.streak, d = (await db.days.get(this.today)) ?? { date: this.today };
    await db.days.put({ ...d, dayOne: Date.now() }); this.streak = await this.computeStreak();
    return prev;
  }
  async undoDayOne() {
    const d = await db.days.get(this.today); if (d) { delete d.dayOne; await db.days.put(d); }
    this.streak = await this.computeStreak();
  }
  async setDayOneName(n: string) { this.dayOneName = n.trim() || 'Day One'; await setSetting('dayOneName', this.dayOneName); }
  private async computeStreak() {
    const h = await this.history();
    this.best = h.best;
    // a hard day: the day after a missed one (the Cookie Jar speaks up)
    const y = h.days.find((d) => d.date === addDays(this.today, -1)); this.hardDay = y?.status === 'missed';
    this.wonTotal = h.days.filter((d) => d.status === 'won').length;
    // the day count belongs to the current run: Day One (or a reset on a missed day) starts it again at 1
    this.dayNumber = Math.round((Date.parse(this.today) - Date.parse(h.runStart)) / 864e5) + 1;
    return h.current;
  }

  /**
   * Every day since the start, oldest first, with what happened. A won day extends the run; a missed day
   * the user kept is bridged; a missed day they reset on ends the run (marked as a reset). Today never
   * breaks the run while it is still in play.
   */
  async history(): Promise<{ days: DayRecord[]; current: number; best: number; runStart: string }> {
    const started = await getSetting<string>('startedOn', this.today);
    const [days, tasks, entries] = await Promise.all([
      db.days.where('date').between(started, this.today, true, true).toArray(),
      db.tasks.where('date').between(started, this.today, true, true).toArray(),
      db.entries.where('date').between(started, this.today, true, true).toArray()
    ]);
    const dayBy = new Map(days.map((d) => [d.date, d]));
    const group = <T extends { date: string }>(xs: T[]) => { const m = new Map<string, T[]>(); for (const x of xs) { const l = m.get(x.date); if (l) l.push(x); else m.set(x.date, [x]); } return m; };
    const taskBy = group(tasks), entryBy = group(entries);
    const out: DayRecord[] = [];
    let run = 0, best = 0, runStart = started;
    for (let k = started; k <= this.today; k = addDays(k, 1)) {
      const d = dayBy.get(k), ts = taskBy.get(k) ?? [], musts = ts.filter((t) => t.kind === 'must');
      const es = entryBy.get(k) ?? [];
      const kcal = es.reduce((a, e) => a + e.kcal, 0), p = es.reduce((a, e) => a + e.p, 0);
      const won = !!d?.wonAt, planned = musts.length > 0;
      const isToday = k === this.today;
      const status: DayRecord['status'] = won ? 'won' : isToday ? 'today' : !planned ? 'empty' : musts.some((t) => t.done) ? 'partial' : 'missed';
      // the run ends only where the user chose to start fresh; kept misses are bridged
      const reset = !won && !isToday && d?.missDecision === 'reset';
      // Day One: a new run starts here; this day's own win (if any) is the first of it
      if (d?.dayOne) { run = 0; runStart = k; }
      if (won) run++; else if (reset) { run = 0; runStart = addDays(k, 1); }
      best = Math.max(best, run);
      out.push({ date: k, status, reset, dayOne: !!d?.dayOne, edited: !!d?.editedAt, kept: d?.missDecision === 'kept', mustsDone: musts.filter((t) => t.done).length, musts: musts.length,
        extrasDone: ts.filter((t) => t.kind === 'extra' && t.done).length, extras: ts.filter((t) => t.kind === 'extra').length, kcal, p, line: d?.line, energy: d?.energy, water: d?.water, weight: d?.weight });
    }
    return { days: out, current: run, best, runStart: runStart > this.today ? this.today : runStart };
  }
  async dayDetail(date: string) {
    const tasks = (await db.tasks.where('date').equals(date).sortBy('order'));
    const entries = await db.entries.where('date').equals(date).sortBy('at');
    return { tasks, entries, cine: await this.cineOf(date), song: await getSetting<string | null>('song:' + date, null) };
  }

  /* ---------- food on any day ---------- */
  async entriesOn(date: string) {
    if (date === this.today) return this.entries;
    return (await db.entries.where('date').equals(date).sortBy('at')).map((e) => ({ ...e, uid: e.uid ?? 'db' + e.id }));
  }
  /** Change a logged portion: macros scale with the new weight. Optimistic for today. */
  async regram(e: Entry, grams: number) {
    const g = Math.max(1, Math.round(grams)), r = g / e.grams;
    const next = { grams: g, kcal: e.kcal * r, p: e.p * r, c: e.c * r, f: e.f * r };
    const live = this.entries.find((x) => x.uid === e.uid);
    if (live) { Object.assign(live, next); this.wonToday = this.computeWon(); }
    if (e.id) await db.entries.update(e.id, next);
    if (e.date === this.today) await this.saveWon(this.wonToday);
    return { ...e, ...next };
  }

  async choose(identity: string) { this.identity = identity; this.chosen = true; await setSetting('identity', identity); await setSetting('identityChosen', true); }
  async setFeeling(f: string) { this.feeling = f; await setSetting('feeling', f); }
  async finishOnboarding() { this.onboarded = true; await setSetting('onboarded', true); }
  async setName(n: string) { this.name = n.trim().slice(0, 40); await setSetting('name', this.name); }
  async setLook(v: 'stickman' | 'classic') { this.look = v; await setSetting('look', v); }
  async setRealm(v: 'auto' | 'ink' | 'dusk' | 'spire' | 'void' | 'aura') { this.realm = v; await setSetting('realm', v); }
  async setMotionBlur(v: boolean | null) { this.motionBlur = v; await setSetting('motionBlur', v); }
  async setQuality(v: typeof this.quality) { this.quality = v; await setSetting('quality', v); }
  async setPixels(v: 'fine' | 'classic') { this.pixels = v; await setSetting('pixels', v); }
  async setComfort(k: 'motion' | 'textSize' | 'contrast', v: unknown) { (this as unknown as Record<string, unknown>)[k] = v; await setSetting(k, v); }
  async setReminders(r: Partial<typeof this.reminders>) { this.reminders = { ...this.reminders, ...r }; await setSetting('reminders', $state.snapshot(this.reminders)); }
  async setShake(v: number) { this.shake = v; await setSetting('shake', v); }
  async setHandheld(v: number) { this.handheld = v; await setSetting('handheld', v); }
  async setPerfOverlay(v: boolean) { this.perfOverlay = v; await setSetting('perfOverlay', v); }
  async setSpeed(s: number) { this.speed = s; await setSetting('speed', s); }
  async setMuted(m: boolean) { this.muted = m; await setSetting('muted', m); }
}

export const app = new App();
if (typeof location !== "undefined" && location.search.includes("debug")) (window as unknown as Record<string, unknown>).__app = app;

/** A smaller JPEG copy of an image (for the reel). */
async function shrink(b: Blob, w: number): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(b), h = Math.round((bmp.height * w) / bmp.width), c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    return await new Promise<Blob>((r) => c.toBlob((x) => r(x ?? b), 'image/jpeg', 0.82));
  } catch { return b; }
}
