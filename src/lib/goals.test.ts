import { describe, it, expect } from 'vitest';
import { fromGoals, monthEnd, canAddStar, canActivate, UNSORTED, type Star, type Expedition } from './goals';
import { due, describe as say, makeTask, type Routine } from './routines';
import type { Goal } from './db';

const goals: Goal[] = [
  { id: 1, month: '2026-10', title: 'Sub 55 10 km', done: true },
  { id: 2, month: '2026-11', title: 'Read 3 books', done: false },
  { id: 3, month: '2026-12', title: 'Bulk to 56 kg', done: false },
  { id: 4, month: '2026-12', title: 'First muscle-up', done: false },
  { id: 5, month: '2026-12', title: 'Zone 2 base', done: true },
  { id: 6, month: '2027-01', title: 'Sub 50 10 km', done: false },
  { id: 7, month: '2027-01', title: 'Read 3 books', done: false },
  { id: 8, month: '2027-01', title: 'Read 3 books', done: false }
];

describe('version 7 migration of monthly goals', () => {
  const { star, exps, byGoal } = fromGoals(goals, '2026-12-16', 1000);
  it('makes one Unsorted North Star and an Expedition per goal', () => {
    expect(star?.id).toBe(UNSORTED); expect(exps).toHaveLength(goals.length);
    expect(exps.every((e) => e.star === UNSORTED)).toBe(true);
    expect(byGoal.size).toBe(goals.length);
  });
  it('ends each on its month\'s last day', () => {
    expect(exps.find((e) => e.title === 'Bulk to 56 kg')!.ends).toBe('2026-12-31');
    expect(monthEnd('2027-02')).toBe('2027-02-28'); expect(monthEnd('2028-02')).toBe('2028-02-29');
  });
  it('closes past months, keeps at most three active, pauses the rest', () => {
    const st = (t: string, m: string) => exps.find((e) => e.title === t && e.ends!.startsWith(m))!.status;
    expect(st('Sub 55 10 km', '2026-10')).toBe('done'); expect(st('Read 3 books', '2026-11')).toBe('ended');
    expect(st('Zone 2 base', '2026-12')).toBe('done');
    expect(exps.filter((e) => e.status === 'active')).toHaveLength(3);
    expect(exps.filter((e) => e.status === 'paused')).toHaveLength(2);
  });
  it('gives the same ids every run, and distinct ids to same-named goals', () => {
    const again = fromGoals(goals, '2026-12-16', 2000);
    expect(again.exps.map((e) => e.id)).toEqual(exps.map((e) => e.id));
    const ids = exps.map((e) => e.id); expect(new Set(ids).size).toBe(ids.length);
    expect(byGoal.get(7)).not.toBe(byGoal.get(8));
  });
  it('does nothing when there are no goals', () => {
    const none = fromGoals([], '2026-12-16'); expect(none.star).toBeNull(); expect(none.exps).toHaveLength(0);
  });
});

describe('limits', () => {
  const s = (id: string, archived = false): Star => ({ id, title: id, colour: '#fff', shape: 'spire', order: 0, createdAt: 0, archived });
  it('five North Stars at most; Unsorted and archived ones don\'t count', () => {
    expect(canAddStar([1, 2, 3, 4].map((i) => s('st-' + i)))).toBe(true);
    expect(canAddStar([1, 2, 3, 4, 5].map((i) => s('st-' + i)))).toBe(false);
    expect(canAddStar([...[1, 2, 3, 4].map((i) => s('st-' + i)), s(UNSORTED), s('st-old', true)])).toBe(true);
  });
  it('three active Expeditions at most', () => {
    const e = (status: Expedition['status']): Expedition => ({ id: 'x', star: 's', title: 't', milestones: [], status, started: '2026-12-01' });
    expect(canActivate([e('active'), e('active'), e('paused')])).toBe(true);
    expect(canActivate([e('active'), e('active'), e('active')])).toBe(false);
  });
});

describe('the Once schedule and Expedition links', () => {
  const r: Routine = { id: 'r1', title: 'Race day 10 km', kind: 'must', rule: { t: 'once', on: '2027-01-18' }, type: 'count', target: 10, unit: 'km', rest: [], from: '2026-12-16', exp: 'ex-2027-01-sub-50-10-km' };
  it('is due on its one day only', () => { expect(due(r, '2027-01-18')).toBe(true); expect(due(r, '2027-01-19')).toBe(false); expect(say(r)).toBe('Once, 2027-01-18'); });
  it('its task carries the Expedition', () => { expect(makeTask(r, '2027-01-18', 0).exp).toBe('ex-2027-01-sub-50-10-km'); });
});
