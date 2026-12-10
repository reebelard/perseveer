import { describe, it, expect } from 'vitest';
import { due, quiet, ahead } from './reminders';
const base = { today: '2026-11-28', open: 2, won: false, tomorrowSealed: false, hidden: true, r: { evening: true, eveningAt: '20:30', bedtime: true, bedtimeAt: '22:15', quietFrom: '23:00', quietTo: '07:00' } };
const at = (h: number, m = 0) => h * 60 + m;
const none = { evening: false, bedtime: false };
describe('reminders', () => {
  it('quiet hours wrap past midnight', () => { expect(quiet(at(23, 30), '23:00', '07:00')).toBe(true); expect(quiet(at(6), '23:00', '07:00')).toBe(true); expect(quiet(at(12), '23:00', '07:00')).toBe(false); });
  it('evening nudge only when musts are open, once', () => {
    expect(due(base, at(20, 45), none)).toBe('evening');
    expect(due({ ...base, open: 0 }, at(20, 45), none)).toBe(null);
    expect(due({ ...base, won: true }, at(20, 45), none)).toBe(null);
    expect(due(base, at(20, 45), { evening: true, bedtime: false })).toBe(null);
  });
  it('bedtime nudge only when tomorrow is not set', () => {
    expect(due(base, at(22, 20), { evening: true, bedtime: false })).toBe('bedtime');
    expect(due({ ...base, tomorrowSealed: true }, at(22, 20), { evening: true, bedtime: false })).toBe(null);
  });
  it('never while you are looking at Aura, never in quiet hours', () => {
    expect(due({ ...base, hidden: false }, at(20, 45), none)).toBe(null);
    expect(due({ ...base, r: { ...base.r, bedtimeAt: '23:10' } }, at(23, 20), none)).toBe(null);
  });
  it('phone: schedules what is still to come today, with the same rules', () => {
    expect(ahead(base, at(15), none)).toEqual({ evening: at(20, 30), bedtime: at(22, 15) });
    expect(ahead(base, at(21), none)).toEqual({ evening: at(21, 1), bedtime: at(22, 15) });
    expect(ahead({ ...base, won: true, tomorrowSealed: true }, at(15), none)).toEqual({ evening: null, bedtime: null });
    expect(ahead(base, at(15), { evening: true, bedtime: false }).evening).toBe(null);
    expect(ahead({ ...base, r: { ...base.r, bedtimeAt: '23:10' } }, at(15), none).bedtime).toBe(null);
    expect(ahead(base, at(23, 50), none)).toEqual({ evening: null, bedtime: null });
  });
});

import { tasksDue, taskId } from './reminders';
describe('task reminders', () => {
  const r = { quietFrom: '23:00', quietTo: '07:00' };
  const list = [{ uid: 'a', title: 'Run 5 km', at: '07:30' }, { uid: 'b', title: 'Creatine', at: '21:00' }];
  it('fire at their time, within two hours, once, never in quiet hours', () => {
    expect(tasksDue(list, 7 * 60 + 29, r, new Set()).map((t) => t.uid)).toEqual([]);
    expect(tasksDue(list, 7 * 60 + 31, r, new Set()).map((t) => t.uid)).toEqual(['a']);
    expect(tasksDue(list, 7 * 60 + 31, r, new Set(['a']))).toEqual([]);
    expect(tasksDue(list, 9 * 60 + 31, r, new Set())).toEqual([]);
    expect(tasksDue([{ uid: 'c', title: 'Late', at: '23:30' }], 23 * 60 + 31, r, new Set())).toEqual([]);
  });
  it('ids stay in their own range', () => { for (const u of ['a', 'rt-x-2026-12-11', 'db12']) { const i = taskId(u); expect(i).toBeGreaterThanOrEqual(9200); expect(i).toBeLessThan(9900); } });
});
