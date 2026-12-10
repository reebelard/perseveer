import { describe, it, expect } from 'vitest';
import { patterns } from './patterns';
import type { DayRecord } from './state.svelte';

const D = (date: string, won: boolean, o: Partial<DayRecord> = {}): DayRecord => ({ date, status: won ? 'won' : 'missed', reset: false, kept: false, mustsDone: 0, musts: 3, extrasDone: 0, extras: 0, kcal: 0, p: 0, ...o });
const date = (i: number) => new Date(Date.UTC(2026, 10, 2 + i)).toISOString().slice(0, 10); // 2 Nov 2026 is a Monday

describe('patterns', () => {
  it('says nothing without enough days on both sides', () => {
    expect(patterns([D(date(0), true, { energy: 5 }), D(date(1), false, { energy: 1 })], 3000)).toEqual([]);
  });
  it('energy, water and weekdays, plainly', () => {
    const days = Array.from({ length: 28 }, (_, i) => {
      const sunday = i % 7 === 6, won = !sunday && i % 5 !== 0;
      return D(date(i), won, { energy: won ? 4 + (i % 2) : 1 + (i % 2), water: won ? 3200 : 1500 });
    });
    const p = patterns(days, 3000);
    expect(p[0]).toMatch(/^On high-energy days \(4–5\) you won \d+ of \d+\. On low ones \(1–2\), 0 of \d+\.$/);
    expect(p[1]).toMatch(/^When you drank your water, you won \d+ of \d+ days\. When you didn't, 0 of \d+\.$/);
    expect(p[2]).toMatch(/Sundays are the hardest \(0 of 4\)\.$/);
  });
});
