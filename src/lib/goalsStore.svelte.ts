/**
 * The Goals screen's store (package 6): North Stars and Expeditions, read and written through the synced tables.
 * Every write is a put of a whole record (same id on every device), so sync merges it like any other record.
 * Also builds the measures' inputs, so the world and the screen show the same Momentum.
 */
import { db } from './db';
import { addDays } from './time';
import { worldState, momentum, type Inputs, type WorldState } from './measures';
import { canAddStar, canActivate, newId, UNSORTED, MAX_STARS, type Star, type Expedition, type ExpStatus, type Landmark } from './goals';
import type { Routine } from './routines';

export const LANDMARKS: { k: Landmark; name: string }[] = [
  { k: 'spire', name: 'Spire' }, { k: 'tower', name: 'Tower' }, { k: 'bridge', name: 'Bridge' }, { k: 'dome', name: 'Dome' }, { k: 'mast', name: 'Mast' }
];
/** colours that read on the dusk and the night palettes */
export const STAR_COLOURS = ['#c98a3a', '#6fc2b0', '#8fa8e8', '#d98fb8', '#e8d27a', '#d9694a'];

class Goals {
  stars = $state<Star[]>([]);
  exps = $state<Expedition[]>([]);
  /** Momentum by North Star over the last 28 days, from the measures */
  momentum = $state<Record<string, number>>({});
  loaded = false;
  /** the last world state the measures gave (Consistency, Momentum, Drift) */
  ws = $state<WorldState | null>(null);

  live = $derived(this.stars.filter((s) => !s.archived).sort((a, b) => a.order - b.order));
  /** Expeditions you can link an action to: active first, then paused */
  linkable = $derived(this.exps.filter((e) => e.status === 'active' || e.status === 'paused').sort((a, b) => (a.status === b.status ? a.title.localeCompare(b.title) : a.status === 'active' ? -1 : 1)));
  canAdd = $derived(canAddStar(this.stars));
  activeCount = $derived(this.exps.filter((e) => e.status === 'active').length);

  async load() { [this.stars, this.exps] = await Promise.all([db.stars.toArray(), db.expeditions.toArray()]); this.loaded = true; }
  starOf(id?: string) { return id ? this.stars.find((s) => s.id === id) : undefined; }
  expOf(id?: string) { return id ? this.exps.find((e) => e.id === id) : undefined; }
  expsOf(star: string) { const rank: Record<ExpStatus, number> = { active: 0, paused: 1, done: 2, ended: 3 }; return this.exps.filter((e) => e.star === star).sort((a, b) => rank[a.status] - rank[b.status] || a.started.localeCompare(b.started)); }

  /* ---------- North Stars ---------- */
  async addStar(title: string, shape: Landmark, colour: string, why?: string) {
    if (!title.trim() || !canAddStar(this.stars)) return null;
    const order = Math.max(-1, ...this.live.filter((s) => s.id !== UNSORTED).map((s) => s.order)) + 1;
    const s: Star = { id: newId('st'), title: title.trim(), why: why?.trim() || undefined, shape, colour, order, createdAt: Date.now() };
    this.stars = [...this.stars, s]; await db.stars.put($state.snapshot(s)); return s;
  }
  async updateStar(id: string, change: Partial<Pick<Star, 'title' | 'why' | 'shape' | 'colour'>>) {
    const s = this.stars.find((x) => x.id === id); if (!s) return;
    const next = { ...s, ...change, title: (change.title ?? s.title).trim() || s.title };
    this.stars = this.stars.map((x) => (x.id === id ? next : x)); await db.stars.put($state.snapshot(next));
  }
  /** Archive, never delete: its days and Momentum stay in your history. Its active Expeditions pause. */
  async archiveStar(id: string) {
    await this.updateRaw(id, { archived: true });
    for (const e of this.exps.filter((x) => x.star === id && x.status === 'active')) await this.setStatus(e.id, 'paused');
  }
  async restoreStar(id: string) { if (canAddStar(this.stars)) await this.updateRaw(id, { archived: false }); }
  private async updateRaw(id: string, change: Partial<Star>) {
    const s = this.stars.find((x) => x.id === id); if (!s) return; const next = { ...s, ...change };
    this.stars = this.stars.map((x) => (x.id === id ? next : x)); await db.stars.put($state.snapshot(next));
  }

  /* ---------- Expeditions ---------- */
  async addExp(star: string, title: string, ends?: string, outcome?: string, today = new Date().toISOString().slice(0, 10)) {
    if (!title.trim()) return null;
    const e: Expedition = { id: newId('ex'), star, title: title.trim(), outcome: outcome?.trim() || undefined, ends: ends || undefined, milestones: [], status: canActivate(this.exps) ? 'active' : 'paused', started: today };
    this.exps = [...this.exps, e]; await db.expeditions.put($state.snapshot(e)); return e;
  }
  async updateExp(id: string, change: Partial<Pick<Expedition, 'title' | 'outcome' | 'ends' | 'star'>>) { await this.putExp(id, (e) => ({ ...e, ...change, title: (change.title ?? e.title).trim() || e.title })); }
  /** Status changes keep the rule: at most three active. Returns false when a fourth would be active. */
  async setStatus(id: string, status: ExpStatus) {
    const e = this.expOf(id); if (!e) return false;
    if (status === 'active' && e.status !== 'active' && !canActivate(this.exps)) return false;
    await this.putExp(id, (x) => ({ ...x, status })); return true;
  }
  async addMilestone(id: string, title: string) { if (title.trim()) await this.putExp(id, (e) => ({ ...e, milestones: [...e.milestones, { id: newId('ms'), title: title.trim() }] })); }
  async toggleMilestone(id: string, ms: string) { await this.putExp(id, (e) => ({ ...e, milestones: e.milestones.map((m) => (m.id === ms ? { ...m, done: m.done ? undefined : Date.now() } : m)) })); }
  async removeMilestone(id: string, ms: string) { await this.putExp(id, (e) => ({ ...e, milestones: e.milestones.filter((m) => m.id !== ms) })); }
  private async putExp(id: string, f: (e: Expedition) => Expedition) {
    const e = this.expOf(id); if (!e) return; const next = f(e);
    this.exps = this.exps.map((x) => (x.id === id ? next : x)); await db.expeditions.put($state.snapshot(next));
  }

  /* ---------- the measures ---------- */
  async inputs(today: string, routines: Routine[]): Promise<Inputs> {
    const tasks = await db.tasks.where('date').between(addDays(today, -28), today, true, true).toArray();
    return { tasks, routines, exps: $state.snapshot(this.exps), stars: $state.snapshot(this.stars), today };
  }
  /** the world's state and each North Star's Momentum, from the same numbers */
  async measure(today: string, routines: Routine[]) {
    if (!this.loaded) await this.load();
    const inp = await this.inputs(today, routines), m = momentum(inp);
    this.momentum = Object.fromEntries([...m.byStar].map(([k, v]) => [k, Math.round(v * 10) / 10]));
    this.ws = worldState(inp); return this.ws;
  }
}
export const goals = new Goals();
export { MAX_STARS };
