import { db, getSetting, setSetting, type Task, type Kind, type Day, type Entry, type OwnFood, type Targets, type Meal, type SavedMeal } from './db';
import type { Look } from './creator/look';
import type { Food } from './food/search';
import { DIET, DIET_TARGETS, type DietMeal } from './food/diet';
import { dayKey, addDays } from './time';

export interface DayRecord { date: string; status: 'won' | 'partial' | 'missed' | 'empty' | 'today'; reset: boolean; dayOne?: boolean; kept: boolean; mustsDone: number; musts: number; extrasDone: number; extras: number; kcal: number; p: number }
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
  /** your character's current look, and every look you've saved (the Mirror switches between them); null: no look yet */
  look = $state<Look | null>(null);
  looks = $state<Look[]>([]);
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
  colour = $derived(IDENTITIES.find((i) => i.k === this.identity)?.colour ?? '#c98a3a');

  async load() {
    this.today = dayKey();
    this.onboarded = await getSetting('onboarded', false);
    // a character that has since been removed (First Light, 8 Dec) falls back to the hero rather than an empty stage
    const id = await getSetting('identity', 'hero'); this.identity = IDENTITIES.some((i) => i.k === id) ? id : 'hero';
    this.chosen = (await getSetting('identityChosen', false)) || this.onboarded;
    this.looks = await getSetting<Look[]>('looks', []);
    const lid = await getSetting<string | null>('look', null);
    this.look = this.looks.find((l) => l.id === lid) ?? null;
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
    this.wonToday = this.computeWon();
    this.streak = await this.computeStreak();
  }

  private taskIds = new Map<string, Promise<number>>();
  /** Optimistic: the task shows on this frame; the write happens behind it. */
  addTask(date: string, title: string, kind: Kind): Promise<void> {
    const t = title.trim();
    if (!t) return Promise.resolve();
    const list = date === this.today ? 'tasks' : date === addDays(this.today, 1) ? 'tomorrow' : null;
    const order = (list ? this[list].length : 0) + 1;
    const task: Task = { date, title: t, kind, done: false, order, uid: uid() };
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
  removeTask(task: Task) {
    this.tasks = this.tasks.filter((x) => x.uid !== task.uid);
    this.tomorrow = this.tomorrow.filter((x) => x.uid !== task.uid);
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    void (async () => { const id = await this.idOf(task); if (id != null) await db.tasks.delete(id); await this.saveWon(won); })();
  }

  /** Optimistic: the band, light and music respond on this frame; the write happens behind it. Returns true when this tick wins the day. */
  toggle(task: Task): boolean {
    const wasWon = this.wonToday;
    task.done = !task.done;
    task.doneAt = task.done ? Date.now() : undefined;
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    this.settle = (async () => {
      const id = await this.idOf(task);
      if (id != null) await db.tasks.update(id, { done: task.done, doneAt: task.doneAt });
      await this.saveWon(won);
    })();
    return won && !wasWon;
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
    const day: Day = (await db.days.get(this.today)) ?? { date: this.today };
    await db.days.put({ ...day, wonAt: won ? day.wonAt ?? Date.now() : undefined });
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
    return won && !wasWon;
  }
  async removeEntry(e: Entry) {
    this.entries = this.entries.filter((x) => x.uid !== e.uid);
    this.wonToday = this.computeWon();
    if (e.id) await db.entries.delete(e.id);
    await this.saveWon(this.wonToday);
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
      out.push({ date: k, status, reset, dayOne: !!d?.dayOne, kept: d?.missDecision === 'kept', mustsDone: musts.filter((t) => t.done).length, musts: musts.length,
        extrasDone: ts.filter((t) => t.kind === 'extra' && t.done).length, extras: ts.filter((t) => t.kind === 'extra').length, kcal, p });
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
  /** Show a look now (creator edits, Mirror switches); `save` keeps it in your looks too. */
  async setLook(l: Look, save = true) {
    this.look = l;
    if (save) {
      const i = this.looks.findIndex((x) => x.id === l.id);
      this.looks = i >= 0 ? this.looks.map((x, k) => (k === i ? l : x)) : [...this.looks, l];
      await setSetting('looks', $state.snapshot(this.looks));
    }
    await setSetting('look', l.id);
  }
  async deleteLook(id: string) {
    this.looks = this.looks.filter((l) => l.id !== id); await setSetting('looks', $state.snapshot(this.looks));
    if (this.look?.id === id) { this.look = this.looks[0] ?? null; await setSetting('look', this.look?.id ?? null); }
  }
  async setName(n: string) { this.name = n.trim().slice(0, 40); await setSetting('name', this.name); }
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
