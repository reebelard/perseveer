/**
 * The measures (Phase 5): plain rules over the task history, no drawing code. The world reads only `worldState`.
 *
 * - Consistency: the share of planned actions done over a window (7 and 28 days), today included. An action still
 *   open today never counts as a miss. Amounts give partial credit. "X times a week" rules count per Monday-to-Sunday
 *   week: a running week counts only what's done; a closed week owes its X (or its share, where the window cuts it).
 *   One-off extras are optional, so they never count against you (they still earn Momentum).
 * - Momentum: 1 per action done (partial for amounts), +5 per Expedition milestone reached. It only ever grows.
 * - Landmark stages: a North Star's Momentum passing 10, 30, 70, 150, 300.
 * - Kept Week: a closed week at 60% Consistency or more, with at least one action toward a North Star.
 * - Drift: 1 - 7-day Consistency, in 10 floors.
 * - Away: two or more planned days in a row with nothing done, ending yesterday: the next open shows "Back.".
 */
import type { Task } from './db';
import { weekStart, daysBetween, type Routine } from './routines';
import { UNSORTED, type Expedition, type Star } from './goals';
import { addDays } from './time';

export const STAGES = [10, 30, 70, 150, 300];
export const KEPT_AT = 60;
export interface Inputs { tasks: Task[]; routines: Routine[]; exps: Expedition[]; stars: Star[]; today: string }
export interface Share { due: number; done: number; pct: number }

/** How much of a task is done, 0..1. */
export const credit = (t: Task) => (t.done ? 1 : t.target ? Math.min(1, Math.max(0, t.got ?? 0) / t.target) : 0);
const r2 = (x: number) => Math.round(x * 100) / 100;

function index(inp: Inputs) {
  const rt = new Map(inp.routines.map((r) => [r.id, r]));
  const expStar = new Map(inp.exps.map((e) => [e.id, e.star]));
  /** the Expedition an action serves: its own link, or its repeat rule's */
  const expOf = (t: Task) => t.exp ?? (t.routine ? rt.get(t.routine)?.exp : undefined);
  const starOf = (t: Task) => { const e = expOf(t); return e ? expStar.get(e) : undefined; };
  return { rt, expOf, starOf };
}

/** Consistency over the days from..to (inclusive). Days before `today` are closed; `today` itself is still open. */
export function consistencyRange(inp: Inputs, from: string, to: string): Share {
  const { rt } = index(inp), today = inp.today;
  let due = 0, done = 0;
  const weekly = new Map<string, Task[]>();
  for (const t of inp.tasks) {
    if (t.date < from || t.date > to || t.date > today) continue;
    const r = t.routine ? rt.get(t.routine) : undefined;
    if (r?.rule.t === 'weekly') { (weekly.get(r.id) ?? weekly.set(r.id, []).get(r.id)!).push(t); continue; }
    if (!t.routine && t.kind === 'extra') continue;          // optional: never a miss
    const c = credit(t);
    if (t.date === today && c === 0) continue;               // still open today
    due += 1; done += c;
  }
  for (const r of inp.routines) {
    if (r.rule.t !== 'weekly') continue;
    const x = r.rule.times, mine = weekly.get(r.id) ?? [];
    const first = from > r.from ? from : r.from, last = to < today ? to : today;
    if (first > last) continue;
    for (let w = weekStart(first); w <= last; w = addDays(w, 7)) {
      const a = w > first ? w : first, b = addDays(w, 6) < last ? addDays(w, 6) : last;
      const n = mine.filter((t) => t.date >= a && t.date <= b).reduce((s, t) => s + credit(t), 0);
      if (today <= addDays(w, 6)) { const c = Math.min(x, n); due += c; done += c; continue; }   // the running week
      const share = x * (daysBetween(a, b) + 1) / 7; due += share; done += Math.min(n, share);
    }
  }
  return { due: r2(due), done: r2(done), pct: due ? Math.min(100, Math.round((done / due) * 100)) : 100 };
}
export const consistency = (inp: Inputs, days: number) => consistencyRange(inp, addDays(inp.today, -(days - 1)), inp.today);

/** Momentum in all, and per North Star (through the Expeditions its actions serve). */
export function momentum(inp: Inputs) {
  const { starOf } = index(inp), byStar = new Map<string, number>();
  let total = 0;
  for (const t of inp.tasks) { if (t.date > inp.today) continue; const c = credit(t); if (!c) continue; total += c; const s = starOf(t); if (s) byStar.set(s, (byStar.get(s) ?? 0) + c); }
  for (const e of inp.exps) for (const m of e.milestones) if (m.done) { total += 5; byStar.set(e.star, (byStar.get(e.star) ?? 0) + 5); }
  return { total: r2(total), byStar };
}
/** Landmark stage 0..5 for a Momentum, and how far it is toward the next one (0..1). */
export function stage(m: number) {
  let s = 0; while (s < STAGES.length && m >= STAGES[s]) s++;
  const lo = s ? STAGES[s - 1] : 0, hi = STAGES[s] ?? lo;
  return { stage: s, into: s >= STAGES.length ? 1 : (m - lo) / (hi - lo), next: STAGES[s] ?? null };
}
/** A closed Monday-to-Sunday week kept: 60% or more, and something done toward a North Star (any Star, if none is sorted yet). */
export function keptWeek(inp: Inputs, monday: string) {
  const sunday = addDays(monday, 6); if (sunday >= inp.today) return false;
  const c = consistencyRange(inp, monday, sunday); if (c.due === 0 || c.pct < KEPT_AT) return false;
  const { starOf } = index(inp), real = inp.stars.some((s) => s.id !== UNSORTED && !s.archived);
  return inp.tasks.some((t) => t.date >= monday && t.date <= sunday && credit(t) > 0 && (() => { const s = starOf(t); return !!s && (!real || s !== UNSORTED); })());
}
export const drift = (pct: number) => Math.round((1 - pct / 100) * 10);

/** Days away: planned days in a row with nothing done, ending yesterday (days with nothing planned don't count either way). */
export function away(inp: Inputs, look = 60) {
  const byDay = new Map<string, Task[]>(); for (const t of inp.tasks) (byDay.get(t.date) ?? byDay.set(t.date, []).get(t.date)!).push(t);
  let n = 0, since: string | undefined;
  for (let d = addDays(inp.today, -1), i = 0; i < look; d = addDays(d, -1), i++) {
    const ts = byDay.get(d) ?? [];
    if (ts.some((t) => credit(t) > 0)) break;                       // something done: the run of away days ends here
    if (!ts.some((t) => t.routine || t.kind === 'must')) continue;    // nothing planned: neither away nor back
    n++; since = d;
  }
  return { days: n, since, back: n >= 2 };
}
/** The next fresh start: the coming Monday or the 1st of next month, whichever is sooner. */
export function freshStart(today: string) {
  const mon = addDays(weekStart(today), 7), [y, m] = today.split('-').map(Number), first = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`;
  return mon < first ? mon : first;
}

/** Everything the world may read. It never writes back. */
export interface WorldState { consistency7: number; consistency28: number; drift: number; momentum: number; stars: { id: string; title: string; shape: Star['shape']; colour: string; momentum: number; stage: number; into: number }[]; away: number; back: boolean }
export function worldState(inp: Inputs): WorldState {
  const c7 = consistency(inp, 7).pct, c28 = consistency(inp, 28).pct, m = momentum(inp), a = away(inp);
  const stars = inp.stars.filter((s) => !s.archived).sort((p, q) => p.order - q.order).map((s) => { const sm = r2(m.byStar.get(s.id) ?? 0), st = stage(sm); return { id: s.id, title: s.title, shape: s.shape, colour: s.colour, momentum: sm, stage: st.stage, into: st.into }; });
  return { consistency7: c7, consistency28: c28, drift: drift(c7), momentum: m.total, stars, away: a.days, back: a.back };
}

/** Grit for a week under the Phase 6 rules (kept here so the numbers are checked now; the shop is unchanged in Phase 5). */
export const gritWeek = (actionsPerDay: number, wonDays: number, macroDays: number, kept: boolean) => Math.round(Math.min(8, actionsPerDay) * 4 * 7 + wonDays * 40 + macroDays * 15 + (kept ? 150 : 0));
