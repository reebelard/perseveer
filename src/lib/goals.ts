/**
 * North Stars and Expeditions (Phase 5, 16 Dec 2026).
 *
 * A North Star is who you're becoming ("Elite runner"); up to 5. An Expedition is a dated push toward one
 * ("10 km under 50 min by March"); 1 to 3 active at a time. Actions (repeat rules and one-off tasks) link to an
 * Expedition through `exp`. Ids are strings made from what a record says, so the same goal on two devices gets
 * the same id and syncs as one record.
 */
import type { Goal } from './db';

export interface Star { id: string; title: string; why?: string; colour: string; shape: Landmark; order: number; archived?: boolean; createdAt: number }
export type ExpStatus = 'active' | 'paused' | 'done' | 'ended';
export interface Milestone { id: string; title: string; done?: number }
export interface Expedition { id: string; star: string; title: string; outcome?: string; ends?: string; milestones: Milestone[]; status: ExpStatus; started: string; fromGoal?: string }
/** The landmark a North Star raises in the world. */
export type Landmark = 'spire' | 'tower' | 'bridge' | 'dome' | 'mast';

export const MAX_STARS = 5, MAX_ACTIVE = 3;
export const UNSORTED = 'st-unsorted';
export const unsortedStar = (now: number): Star => ({ id: UNSORTED, title: 'Unsorted', colour: '#a89f92', shape: 'mast', order: 99, createdAt: now });

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'goal';
/** The last day of a month key ("2026-12" → "2026-12-31"). */
export function monthEnd(month: string) {
  const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, '0')}`;
}

/**
 * Version 7's migration of the old monthly goals, as a pure function so it can be tested and dry-run on an export.
 * Each goal becomes an Expedition under "Unsorted" ending on its month's last day. Past months end as done or
 * ended; this month and later stay active, at most three, the rest paused. Safe to run twice: same input, same ids.
 */
export function fromGoals(goals: Goal[], today: string, now = Date.now()) {
  const thisMonth = today.slice(0, 7), byGoal = new Map<number, string>(), exps: Expedition[] = [], used = new Set<string>();
  const sorted = [...goals].sort((a, b) => a.month.localeCompare(b.month) || (a.id ?? 0) - (b.id ?? 0));
  let active = 0;
  for (const g of sorted) {
    let id = `ex-${g.month}-${slug(g.title)}`, n = 2; while (used.has(id)) id = `ex-${g.month}-${slug(g.title)}-${n++}`; used.add(id);
    const past = g.month < thisMonth;
    const status: ExpStatus = past ? (g.done ? 'done' : 'ended') : g.done ? 'done' : active < MAX_ACTIVE ? 'active' : 'paused';
    if (status === 'active') active++;
    exps.push({ id, star: UNSORTED, title: g.title, ends: monthEnd(g.month), milestones: [], status, started: `${g.month}-01`, fromGoal: `${g.month}|${g.title}` });
    if (g.id != null) byGoal.set(g.id, id);
  }
  return { star: exps.length ? unsortedStar(now) : null, exps, byGoal };
}

/** Rules a user's edits must keep: at most five North Stars, at most three active Expeditions. */
export function canAddStar(stars: Star[]) { return stars.filter((s) => !s.archived && s.id !== UNSORTED).length < MAX_STARS; }
export function canActivate(exps: Expedition[]) { return exps.filter((e) => e.status === 'active').length < MAX_ACTIVE; }
/** A fresh id for a new record, unique enough across devices. */
export const newId = (prefix: 'st' | 'ex' | 'ms') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
