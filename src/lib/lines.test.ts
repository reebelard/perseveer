import { describe, it, expect } from 'vitest';
import { wonLine, shotOf } from './lines';

describe('his line', () => {
  it('always says something, for any day', () => {
    for (let d = 0; d < 400; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      for (const day of [{ grade: null, milestone: false, streak: 1, hour: 18 }, { grade: 'gold', milestone: false, streak: 9, hour: 9 }, { grade: 'dawn', milestone: false, streak: 1, hour: 23 }, { grade: null, milestone: true, streak: 30, hour: 15 }] as const) {
        const l = wonLine({ date, count: 30, ...day }); expect(typeof l).toBe('string'); expect(l.length).toBeGreaterThan(3);
      }
    }
  });
  it('the same day says the same line and gets the same camera', () => {
    const d = { date: '2026-12-18', count: 4, streak: 4, milestone: false, grade: null, hour: 20 } as const;
    expect(wonLine(d)).toBe(wonLine(d)); expect(shotOf('2026-12-18', '2026-12-17')).toBe(shotOf('2026-12-18', '2026-12-17'));
    for (let i = 1; i < 60; i++) expect([0, 1, 2]).toContain(shotOf(new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10), new Date(Date.UTC(2026, 0, i)).toISOString().slice(0, 10)));
  });
});
