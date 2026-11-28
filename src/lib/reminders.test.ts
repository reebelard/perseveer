import { describe, it, expect } from 'vitest';
import { due, quiet } from './reminders';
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
});
