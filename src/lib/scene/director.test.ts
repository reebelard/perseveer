import { describe, it, expect } from 'vitest';
import { dayLook, seasonOf, WEATHER, FRAMINGS } from './director';

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10));

describe('the director', () => {
  it("follows Bengaluru's seasons", () => {
    expect(seasonOf('2026-04-10')).toBe('summer'); expect(seasonOf('2026-07-01')).toBe('monsoon');
    expect(seasonOf('2026-10-20')).toBe('festive'); expect(seasonOf('2026-12-17')).toBe('winter'); expect(seasonOf('2027-02-28')).toBe('winter');
  });
  it('never gives the same weather or framing two days running, over two years', () => {
    const ds = days('2026-01-01', 730);
    for (let i = 1; i < ds.length; i++) { const a = dayLook(ds[i - 1]), b = dayLook(ds[i]);
      expect(b.weather, ds[i]).not.toBe(a.weather); expect(b.framing, ds[i]).not.toBe(a.framing); expect(b.set).not.toBe(a.set); }
  });
  it('uses every weather a season has and every framing within a few weeks', () => {
    const july = days('2026-07-01', 21).map((d) => dayLook(d));
    expect(new Set(july.map((l) => l.weather))).toEqual(new Set(WEATHER.monsoon));
    expect(new Set(july.map((l) => l.framing))).toEqual(new Set(FRAMINGS));
  });
  it('is the same on every device for the same date', () => { expect(dayLook('2026-12-17')).toEqual(dayLook('2026-12-17')); });
});
