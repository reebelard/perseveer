/**
 * Repeat rules and habits (10 Dec 2026, tracker essentials batch 1). A routine makes a task on the days its rule
 * picks; the tasks are ordinary tasks (history, sync and the won day work as before) carrying the routine's id.
 * A habit's streak counts the days it was due and done: rest days and days it wasn't due never break it.
 */
import type { Kind, Task } from './db';
import { addDays } from './time';

export type Rule = { t: 'daily' } | { t: 'days'; days: number[] } | { t: 'every'; n: number } | { t: 'weekly'; times: number } | { t: 'once'; on: string };
/** yes/no, an amount (count or time), or something to stay away from (ticked when kept) */
export type HabitType = 'yes' | 'count' | 'time' | 'avoid';
export interface Routine {
  id: string; title: string; kind: Kind; rule: Rule; type: HabitType;
  target?: number; unit?: string;
  /** planned rest days (0 Sunday … 6 Saturday): not due, never a break */
  rest: number[];
  /** the first day it applies */
  from: string;
  /** paused since this day; earlier pauses as ranges. Days in a pause aren't due, so they never break the streak */
  paused?: string;
  pauses?: [string, string][];
  /** remind at this time ("07:00") while the day's task is open */
  at?: string;
  /** the Expedition it serves (Phase 5) */
  exp?: string;
}

const parts = (key: string) => key.split('-').map(Number) as [number, number, number];
export const weekday = (key: string) => { const [y, m, d] = parts(key); return new Date(y, m - 1, d).getDay(); };
export const daysBetween = (a: string, b: string) => { const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5); };
/** Weeks start on Monday. */
export const weekStart = (key: string) => addDays(key, -((weekday(key) + 6) % 7));
export const WEEKDAYS = [1, 2, 3, 4, 5], WEEKEND = [0, 6];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Is the routine due on this day by its rule (weekly routines: any day that isn't a rest day)? */
export function due(r: Routine, date: string): boolean {
  if (date < r.from || (r.paused && date >= r.paused) || r.pauses?.some(([a, b]) => date >= a && date <= b)) return false;
  const wd = weekday(date);
  if (r.rest.includes(wd)) return false;
  switch (r.rule.t) {
    case 'daily': return true;
    case 'days': return r.rule.days.includes(wd);
    case 'every': return daysBetween(r.from, date) % Math.max(1, r.rule.n) === 0;
    case 'weekly': return true;
    case 'once': return date === r.rule.on;
  }
}

const isDone = (t: Task | undefined) => !!t && (t.done || (t.target != null && (t.got ?? 0) >= t.target));

/**
 * A weekly routine (X times a week) on a given day: how many are done this week before today, how many are left,
 * and whether it's on today at all. It shows as an extra while there's slack, and becomes a must on the day the
 * sessions left equal the days left: now or never.
 */
export function weekly(r: Routine, date: string, tasks: Task[]) {
  const times = r.rule.t === 'weekly' ? r.rule.times : 0, ws = weekStart(date);
  const before = tasks.filter((t) => t.routine === r.id && t.date >= ws && t.date < date && isDone(t)).length;
  let daysLeft = 0; for (let d = date; d < addDays(ws, 7); d = addDays(d, 1)) if (due(r, d)) daysLeft++;
  const left = Math.max(0, times - before);
  return { before, left, daysLeft, on: left > 0 && due(r, date), kind: (left >= daysLeft ? 'must' : 'extra') as Kind };
}

/** The task a routine makes on a day. Its uid is fixed, so two devices making the same one sync as one task. */
export function makeTask(r: Routine, date: string, order: number, kind: Kind = r.kind): Task {
  const t: Task = { date, title: r.title, kind, done: false, order, routine: r.id, uid: `rt-${r.id}-${date}` };
  if (r.exp) t.exp = r.exp;
  if (r.target != null) { t.target = r.target; t.unit = r.unit; t.got = 0; }
  if (r.at) t.at = r.at;
  return t;
}

/**
 * Current and best streak. Daily kinds count due days in a row; a due day not done breaks it; today, still open,
 * doesn't. Weekly routines count weeks that met their number.
 */
export function streak(r: Routine, today: string, tasks: Task[]): { current: number; best: number; unit: 'days' | 'weeks' } {
  const mine = new Map<string, Task>(); for (const t of tasks) if (t.routine === r.id) mine.set(t.date, t);
  let run = 0, best = 0;
  if (r.rule.t === 'weekly') {
    const times = r.rule.times;
    for (let w = weekStart(r.from); w <= today; w = addDays(w, 7)) {
      let n = 0; for (let i = 0; i < 7; i++) if (isDone(mine.get(addDays(w, i)))) n++;
      const thisWeek = w === weekStart(today);
      if (n >= times) run++; else if (!thisWeek) run = 0;
      best = Math.max(best, run);
    }
    return { current: run, best, unit: 'weeks' };
  }
  for (let d = r.from; d <= today; d = addDays(d, 1)) {
    if (!due(r, d)) continue;
    if (isDone(mine.get(d))) run++; else if (d !== today) run = 0;
    best = Math.max(best, run);
  }
  return { current: run, best, unit: 'days' };
}

/** "Every day", "Weekdays", "Mon, Wed, Fri", "Every 2 days", "3 times a week", with rest days. */
export function describe(r: Routine): string {
  const rest = r.rest.length ? ` · rest ${r.rest.map((d) => DAY[d]).join(', ')}` : '';
  switch (r.rule.t) {
    case 'daily': return 'Every day' + rest;
    case 'days': { const d = [...r.rule.days].sort(); const k = d.join();
      return (k === WEEKDAYS.join() ? 'Weekdays' : k === WEEKEND.join() ? 'Weekends' : d.map((x) => DAY[x]).join(', ')) + rest; }
    case 'every': return (r.rule.n === 2 ? 'Every other day' : `Every ${r.rule.n} days`) + rest;
    case 'weekly': return `${r.rule.times} times a week` + rest;
    case 'once': return 'Once, ' + r.rule.on;
  }
}

/* ---------- amounts: "Run 5 km", "Read 20 pages", "Deep work 2 h" ---------- */
const UNITS: [RegExp, string, HabitType, number][] = [
  [/^(km|kms|kilometres?|kilometers?)$/i, 'km', 'count', 1], [/^(mi|miles?)$/i, 'mi', 'count', 1], [/^(m|metres?|meters?)$/i, 'm', 'count', 100],
  [/^(min|mins|minutes?)$/i, 'min', 'time', 10], [/^(h|hr|hrs|hours?)$/i, 'h', 'time', 0.5],
  [/^(pages?)$/i, 'pages', 'count', 5], [/^(reps?)$/i, 'reps', 'count', 5], [/^(sets?)$/i, 'sets', 'count', 1],
  [/^(glasses?)$/i, 'glasses', 'count', 1], [/^(l|litres?|liters?)$/i, 'L', 'count', 0.5], [/^(k)$/i, 'k steps', 'count', 1],
  [/^(steps?)$/i, 'steps', 'count', 1000], [/^(times|x)$/i, 'times', 'count', 1],
  [/^(push-?ups?|pull-?ups?|squats?|dips?|burpees?)$/i, '', 'count', 5]
];
/** An amount written in a task's name, if there is one: "Run 5 km zone 2" → 5 km. */
export function parseAmount(title: string): { target: number; unit: string; type: HabitType } | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(k\s*steps|[a-z-]+)\b/i.exec(title);
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.')), word = m[2].replace(/\s+/g, ' ');
  if (!(n > 0)) return null;
  if (/^k steps$/i.test(word)) return { target: n, unit: 'k steps', type: 'count' };
  for (const [re, unit, type] of UNITS) if (re.test(word)) return { target: n, unit: unit || word.toLowerCase(), type };
  return null;
}
/** One tap of + on an amount: a sensible step for its unit. */
export function stepOf(unit: string | undefined, target: number): number {
  for (const [, u, , s] of UNITS) if (u && u === unit) return s;
  return target >= 50 ? 5 : 1;
}
/** How much of a task is done, 0..1 (partial credit for amounts). */
export const share = (t: Task) => (t.done ? 1 : t.target ? Math.min(1, (t.got ?? 0) / t.target) : 0);
export const fmtAmount = (n: number) => (Math.round(n * 10) / 10).toString();
