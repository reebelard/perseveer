import { describe, it, expect } from 'vitest';
import { consistency, consistencyRange, momentum, stage, keptWeek, drift, away, freshStart, worldState, gritWeek, STAGES, type Inputs } from './measures';
import type { Task } from './db';
import type { Routine } from './routines';
import type { Expedition, Star } from './goals';
import { addDays } from './time';

/* The spec's worked example 1 (spec/measures.mjs): the week of Mon 7 Dec to Sun 13 Dec 2026, judged on Sunday evening.
   Run 3 times a week (2 done), Read 20 pages daily (Wed 10 of 20, Thu none, Sun still open), Protein daily (Thu missed),
   Mobility Mon/Wed/Fri (Wed missed). */
const MON = '2026-12-07', days = Array.from({ length: 7 }, (_, i) => addDays(MON, i));
const routines: Routine[] = [
  { id: 'run', title: 'Run', kind: 'extra', rule: { t: 'weekly', times: 3 }, type: 'yes', rest: [], from: '2026-11-01', exp: 'ex-sub50' },
  { id: 'read', title: 'Read 20 pages', kind: 'must', rule: { t: 'daily' }, type: 'count', target: 20, unit: 'pages', rest: [], from: '2026-11-01' },
  { id: 'protein', title: 'Protein 120 g', kind: 'must', rule: { t: 'daily' }, type: 'yes', rest: [], from: '2026-11-01', exp: 'ex-bulk' },
  { id: 'mob', title: 'Mobility', kind: 'must', rule: { t: 'days', days: [1, 3, 5] }, type: 'yes', rest: [], from: '2026-11-01' }
];
const pages = [20, 20, 10, 0, 20, 20, 0], protein = [1, 1, 1, 0, 1, 1, 1], mob: Record<number, number> = { 0: 1, 2: 0, 4: 1 };
let id = 0;
const task = (date: string, routine: string, done: boolean, extra: Partial<Task> = {}): Task => ({ id: ++id, date, title: routine, kind: 'must', done, order: 0, routine, uid: `${routine}-${date}`, ...extra });
const tasks: Task[] = [];
days.forEach((d, i) => {
  tasks.push(task(d, 'read', false, { target: 20, got: pages[i] }));
  tasks.push(task(d, 'protein', !!protein[i]));
  if (i in mob) tasks.push(task(d, 'mob', !!mob[i]));
});
tasks.push(task(days[0], 'run', true, { kind: 'extra' }), task(days[3], 'run', true, { kind: 'extra' }), task(days[6], 'run', false, { kind: 'extra' }));
const stars: Star[] = [{ id: 'st-run', title: 'Elite runner', colour: '#c98a3a', shape: 'spire', order: 0, createdAt: 0 }, { id: 'st-body', title: 'Strong body', colour: '#6fc2b0', shape: 'tower', order: 1, createdAt: 0 }];
const exps: Expedition[] = [
  { id: 'ex-sub50', star: 'st-run', title: '10 km under 50 min', milestones: [{ id: 'm1', title: 'Sub 55', done: 1 }], status: 'active', started: '2026-11-01' },
  { id: 'ex-bulk', star: 'st-body', title: 'Bulk to 56 kg', milestones: [], status: 'active', started: '2026-11-01' }
];
const base: Inputs = { tasks, routines, exps, stars, today: days[6] };

describe('Consistency (worked example 1)', () => {
  it('on Sunday evening the week so far is 14.5 of 18, 81%', () => {
    expect(consistency(base, 7)).toEqual({ due: 18, done: 14.5, pct: 81 });
  });
  it('once the week closes it is 14.5 of 20, 73%, and still a kept week', () => {
    const next = { ...base, today: addDays(days[6], 1) };
    expect(consistencyRange(next, days[0], days[6])).toEqual({ due: 20, done: 14.5, pct: 73 });
    expect(keptWeek(next, MON)).toBe(true);
  });
  it('a running week is never kept or lost', () => expect(keptWeek(base, MON)).toBe(false));
  it('one-off extras never count as misses', () => {
    const plus = { ...base, tasks: [...tasks, { id: 999, date: days[2], title: 'Stretch', kind: 'extra' as const, done: false, order: 9 }] };
    expect(consistency(plus, 7).pct).toBe(81);
  });
});

describe('Momentum (worked example 2) and landmark stages (example 3)', () => {
  it('week 1 adds 14.5 plus 5 for a milestone, and it only grows', () => {
    const m = momentum(base); expect(m.total).toBe(19.5);
    expect(m.byStar.get('st-run')).toBe(2 + 5); expect(m.byStar.get('st-body')).toBe(6);
    const bad = { ...base, tasks: [...tasks, task('2026-12-15', 'protein', true), task('2026-12-16', 'protein', true), task('2026-12-17', 'protein', true)], today: '2026-12-20' };
    expect(momentum(bad).total).toBe(22.5);   // a bad week adds a little; nothing is taken away
  });
  it('stages fall at 10, 30, 70, 150 and 300', () => {
    expect(STAGES).toEqual([10, 30, 70, 150, 300]);
    expect(stage(9.9).stage).toBe(0); expect(stage(10).stage).toBe(1); expect(stage(50).stage).toBe(2); expect(stage(50).into).toBeCloseTo(0.5);
    expect(stage(300)).toEqual({ stage: 5, into: 1, next: null });
    const perWeek = 2 * 7 * 0.85; expect(STAGES.map((s) => Math.round((s / perWeek) * 100) / 100)).toEqual([0.84, 2.52, 5.88, 12.61, 25.21]);
  });
});

describe('Drift (example 5), away days, fresh starts and Grit (example 4)', () => {
  it('Drift floors', () => expect([100, 85, 60, 30, 0].map(drift)).toEqual([0, 2, 4, 7, 10]));
  it('two planned days with nothing done means Back.; a rest day in between changes nothing', () => {
    const later = '2026-12-18', t2 = [...tasks, task('2026-12-14', 'protein', true), task('2026-12-15', 'protein', false), task('2026-12-17', 'protein', false)];
    const a = away({ ...base, tasks: t2, today: later }); expect(a).toEqual({ days: 2, since: '2026-12-15', back: true });
    const one = away({ ...base, tasks: [...t2, task('2026-12-15', 'read', true)], today: later }); expect(one.back).toBe(false);
  });
  it('fresh start is the next Monday or the 1st, whichever comes first', () => {
    expect(freshStart('2026-12-16')).toBe('2026-12-21'); expect(freshStart('2026-12-29')).toBe('2027-01-01');
  });
  it('a steady week earns 480 Grit under the new rules', () => expect(gritWeek(4 * 0.85, 4, 5, true)).toBe(480));
  it('the world reads one state', () => {
    const w = worldState(base); expect(w.consistency7).toBe(81); expect(w.drift).toBe(2);
    expect(w.stars.map((s) => [s.id, s.stage])).toEqual([['st-run', 0], ['st-body', 0]]);
  });
});
