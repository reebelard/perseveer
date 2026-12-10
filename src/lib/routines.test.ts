import { describe as group, it, expect } from 'vitest';
import { due, weekly, streak, parseAmount, describe, makeTask, weekStart, type Routine } from './routines';
import type { Task } from './db';

const R = (o: Partial<Routine>): Routine => ({ id: 'r1', title: 'Run', kind: 'must', rule: { t: 'daily' }, type: 'yes', rest: [], from: '2026-12-07', ...o });
const done = (date: string, id = 'r1', d = true): Task => ({ date, title: 'Run', kind: 'must', done: d, order: 1, routine: id });

group('repeat rules', () => {
  it('weekdays, picked days, every other day, rest days', () => {
    const wk = R({ rule: { t: 'days', days: [1, 2, 3, 4, 5] } });
    expect(due(wk, '2026-12-11')).toBe(true);   // Friday
    expect(due(wk, '2026-12-12')).toBe(false);  // Saturday
    const eo = R({ rule: { t: 'every', n: 2 } });
    expect(due(eo, '2026-12-07')).toBe(true); expect(due(eo, '2026-12-08')).toBe(false); expect(due(eo, '2026-12-09')).toBe(true);
    const rest = R({ rest: [0] });
    expect(due(rest, '2026-12-13')).toBe(false); // Sunday is a rest day
    expect(due(R({}), '2026-12-06')).toBe(false); // before it began
    expect(due(R({ paused: '2026-12-09' }), '2026-12-10')).toBe(false);
    expect(due(R({ paused: '2026-12-09' }), '2026-12-08')).toBe(true);
    expect(due(R({ pauses: [['2026-12-08', '2026-12-09']] }), '2026-12-09')).toBe(false);
  });
  it('X times a week: an extra with slack, a must when the days left run out', () => {
    const r = R({ rule: { t: 'weekly', times: 3 }, rest: [0] });
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(weekly(r, '2026-12-07', [])).toMatchObject({ left: 3, kind: 'extra', on: true });
    // Thursday, one done: 2 left, Thu Fri Sat left (Sunday rests) → still slack
    expect(weekly(r, '2026-12-10', [done('2026-12-08')])).toMatchObject({ left: 2, daysLeft: 3, kind: 'extra' });
    // Friday, one done: 2 left, Fri and Sat left → now a must
    expect(weekly(r, '2026-12-11', [done('2026-12-08')])).toMatchObject({ left: 2, daysLeft: 2, kind: 'must' });
    // met: not offered again this week
    expect(weekly(r, '2026-12-11', ['2026-12-07', '2026-12-08', '2026-12-09'].map((d) => done(d))).on).toBe(false);
  });
  it('made tasks carry a fixed uid and the amount', () => {
    const t = makeTask(R({ target: 5, unit: 'km', type: 'count' }), '2026-12-11', 3);
    expect(t).toMatchObject({ uid: 'rt-r1-2026-12-11', target: 5, unit: 'km', got: 0, routine: 'r1', order: 3 });
  });
  it('describes itself plainly', () => {
    expect(describe(R({ rule: { t: 'days', days: [1, 2, 3, 4, 5] } }))).toBe('Weekdays');
    expect(describe(R({ rule: { t: 'every', n: 2 }, rest: [0] }))).toBe('Every other day · rest Sun');
    expect(describe(R({ rule: { t: 'weekly', times: 3 } }))).toBe('3 times a week');
  });
});

group('habit streaks', () => {
  it('rest days and days off never break it; a missed due day does; today open does not', () => {
    const r = R({ rest: [0] });
    const tasks = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'].map((d) => done(d));
    expect(streak(r, '2026-12-15', tasks)).toMatchObject({ current: 7, best: 7 }); // Sunday the 13th rests; the 15th is still open
    const broke = [...tasks.slice(0, 2), ...tasks.slice(3)];
    expect(streak(r, '2026-12-15', broke)).toMatchObject({ current: 4, best: 4 });
    // the missed day fell inside a pause: no break
    expect(streak({ ...r, pauses: [['2026-12-09', '2026-12-09']] }, '2026-12-15', broke)).toMatchObject({ current: 6 });
  });
  it('an amount counts when it reaches its target', () => {
    const r = R({ target: 5, unit: 'km', type: 'count' });
    const t = (d: string, got: number): Task => ({ ...done(d, 'r1', false), target: 5, got });
    expect(streak(r, '2026-12-09', [t('2026-12-07', 5), t('2026-12-08', 3)]).current).toBe(0);
    expect(streak(r, '2026-12-09', [t('2026-12-07', 5), t('2026-12-08', 6)]).current).toBe(2);
  });
  it('weekly habits count weeks', () => {
    const r = R({ rule: { t: 'weekly', times: 2 }, from: '2026-11-30' });
    const tasks = ['2026-11-30', '2026-12-02', '2026-12-08', '2026-12-10'].map((d) => done(d));
    expect(streak(r, '2026-12-15', tasks)).toMatchObject({ current: 2, unit: 'weeks' });
  });
});

group('amounts in a task name', () => {
  it('reads common units', () => {
    expect(parseAmount('Run 5 km zone 2')).toEqual({ target: 5, unit: 'km', type: 'count' });
    expect(parseAmount('Read 20 pages')).toEqual({ target: 20, unit: 'pages', type: 'count' });
    expect(parseAmount('Deep work 2 h')).toEqual({ target: 2, unit: 'h', type: 'time' });
    expect(parseAmount('Stretch 15 min')).toEqual({ target: 15, unit: 'min', type: 'time' });
    expect(parseAmount('100 push-ups')).toEqual({ target: 100, unit: 'push-ups', type: 'count' });
    expect(parseAmount('Walk 8k steps')).toEqual({ target: 8, unit: 'k steps', type: 'count' });
    expect(parseAmount('Drink 3 L water')).toEqual({ target: 3, unit: 'L', type: 'count' });
  });
  it('leaves plain tasks alone', () => {
    expect(parseAmount('Sleep by 11')).toBeNull();
    expect(parseAmount('Call home')).toBeNull();
    expect(parseAmount('Push day: 5 sets')).toEqual({ target: 5, unit: 'sets', type: 'count' });
  });
});
