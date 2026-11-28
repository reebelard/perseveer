import { db, getSetting, setSetting, type Task, type Kind, type Day, type Entry, type OwnFood, type Targets } from './db';
import type { Food } from './food/search';
import { dayKey, addDays } from './time';

export interface Identity { k: string; name: string; colour: string; world: string | null; line: string }
export const IDENTITIES: Identity[] = [
  { k: 'hero', name: 'The hero', colour: '#d9a441', world: null, line: 'Stands up when it counts.' },
  { k: 'warrior', name: 'The silent warrior', colour: '#9db2c9', world: null, line: 'Does the work without announcing it.' },
  { k: 'machine', name: 'The machine', colour: '#a99bff', world: null, line: 'Never misses.' },
  { k: 'underdog', name: 'The underdog', colour: '#38b2c4', world: null, line: 'Nobody bet on him.' },
  { k: 'monk', name: 'The monk', colour: '#e87b22', world: null, line: 'Discipline as stillness.' },
  { k: 'phoenix', name: 'The phoenix', colour: '#e0503a', world: 'phoenix', line: 'Rising from a low point.' }
];
/** Worlds still being built fall back to the field of ash, and the app says so. */
export const worldFor = (k: string) => IDENTITIES.find((i) => i.k === k)?.world ?? 'phoenix';

class App {
  ready = $state(false);
  onboarded = $state(false);
  identity = $state('phoenix');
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
  songName = $state<string | null>(null);
  speed = $state(1);
  muted = $state(false);
  entries = $state<Entry[]>([]);
  ownFoods = $state<OwnFood[]>([]);
  recent = $state<Entry[]>([]);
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
    this.identity = await getSetting('identity', 'phoenix');
    this.feeling = await getSetting('feeling', '');
    this.speed = await getSetting('speed', 1);
    this.muted = await getSetting('muted', false);
    this.targets = await getSetting<Targets | null>('targets', null);
    this.foodMust = await getSetting('foodMust', true);
    let started = await getSetting<string | null>('startedOn', null);
    if (!started) { started = this.today; await setSetting('startedOn', started); }
    this.dayNumber = Math.round((Date.parse(this.today) - Date.parse(started)) / 864e5) + 1;
    const song = await db.songs.orderBy('addedAt').last();
    this.songName = song?.name ?? null;
    await this.refresh();
    const d = await db.days.get(this.today);
    this.revealPending = !!(d?.sealedAt && !d.revealedAt);
    this.pendingMiss = await this.findUndecidedMiss();
    this.ready = true;
  }

  async refresh() {
    this.tasks = await db.tasks.where('date').equals(this.today).sortBy('order');
    this.tomorrow = await db.tasks.where('date').equals(addDays(this.today, 1)).sortBy('order');
    this.tomorrowSealed = !!(await db.days.get(addDays(this.today, 1)))?.sealedAt;
    this.entries = await db.entries.where('date').equals(this.today).sortBy('at');
    this.ownFoods = await db.foods.toArray();
    await this.loadRecent();
    this.wonToday = this.computeWon();
    this.streak = await this.computeStreak();
  }

  async addTask(date: string, title: string, kind: Kind) {
    const t = title.trim();
    if (!t) return;
    const order = (await db.tasks.where('date').equals(date).count()) + 1;
    await db.tasks.add({ date, title: t, kind, done: false, order });
    await this.refresh();
  }
  async removeTask(id: number) { await db.tasks.delete(id); await this.refresh(); }

  /** Optimistic: the band, light and music respond on this frame; the write happens behind it. Returns true when this tick wins the day. */
  toggle(task: Task): boolean {
    const wasWon = this.wonToday;
    task.done = !task.done;
    task.doneAt = task.done ? Date.now() : undefined;
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    void (async () => {
      await db.tasks.update(task.id!, { done: task.done, doneAt: task.doneAt });
      await this.saveWon(won);
    })();
    return won && !wasWon;
  }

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
  }
  /** Optimistic like ticks. Returns true when this entry wins the day. */
  logFood(food: Food, grams: number): boolean {
    const wasWon = this.wonToday, r = grams / 100;
    const e: Entry = { date: this.today, foodId: (food.own ? 'own:' : 'indb:') + food.id, name: food.n, grams: Math.round(grams),
      kcal: food.k * r, p: food.p * r, c: food.c * r, f: food.f * r, at: Date.now() };
    this.entries.push(e);
    const live = this.entries[this.entries.length - 1]; // the reactive copy; its id is set once saved
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    void (async () => { live.id = await db.entries.add({ ...e }); await this.loadRecent(); await this.saveWon(won); })();
    return won && !wasWon;
  }
  relog(e: Entry): boolean {
    const wasWon = this.wonToday;
    const { id: _old, ...rest } = $state.snapshot(e) as Entry;
    const copy: Entry = { ...rest, date: this.today, at: Date.now() };
    this.entries.push(copy);
    const live = this.entries[this.entries.length - 1];
    this.wonToday = this.computeWon();
    const won = this.wonToday;
    void (async () => { live.id = await db.entries.add({ ...copy }); await this.loadRecent(); await this.saveWon(won); })();
    return won && !wasWon;
  }
  async removeEntry(e: Entry) {
    this.entries = this.entries.filter((x) => x !== e);
    this.wonToday = this.computeWon();
    if (e.id) await db.entries.delete(e.id);
    await this.saveWon(this.wonToday);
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
    const day: Day = (await db.days.get(k)) ?? { date: k };
    await db.days.put({ ...day, missDecision: choice });
    if (choice === 'reset') await setSetting('streakResetOn', addDays(k, 1));
    this.pendingMiss = await this.findUndecidedMiss();
    this.streak = await this.computeStreak();
  }
  private async computeStreak() {
    const resetOn = await getSetting<string | null>('streakResetOn', null);
    const started = await getSetting<string>('startedOn', this.today);
    let n = 0;
    for (let k = this.today; k >= started && (!resetOn || k >= resetOn); k = addDays(k, -1)) {
      const d = await db.days.get(k);
      if (d?.wonAt) n++;
    }
    return n;
  }

  async choose(identity: string) { this.identity = identity; await setSetting('identity', identity); }
  async setFeeling(f: string) { this.feeling = f; await setSetting('feeling', f); }
  async finishOnboarding() { this.onboarded = true; await setSetting('onboarded', true); }
  async saveSong(file: File) {
    await db.songs.add({ name: file.name.replace(/\.[^.]+$/, ''), blob: file, addedAt: Date.now() });
    this.songName = file.name.replace(/\.[^.]+$/, '');
  }
  async latestSong() { return db.songs.orderBy('addedAt').last(); }
  async setSpeed(s: number) { this.speed = s; await setSetting('speed', s); }
  async setMuted(m: boolean) { this.muted = m; await setSetting('muted', m); }
}

export const app = new App();
