import { describe, it, expect } from 'vitest';
import { moodAt, DUSK, NIGHT } from './palette';
import { shapeOf, SLOTS } from './landmarks';

describe('the clock picks the look', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m);
  it('night from 19:30 to 05:00, dusk otherwise', () => {
    expect(moodAt(at(19, 29))).toBe('dusk'); expect(moodAt(at(19, 30))).toBe('night'); expect(moodAt(at(2))).toBe('night');
    expect(moodAt(at(5))).toBe('dusk'); expect(moodAt(at(13))).toBe('dusk');
  });
  it('night lights more windows and dims the rims', () => { expect(NIGHT.win).toBeGreaterThan(DUSK.win); expect(NIGHT.rimA).toBeLessThan(DUSK.rimA); expect(NIGHT.floor).toBeNull(); });
});

describe('landmarks', () => {
  it('every shape has at least five rows of lights, one per stage, and a beacon inside its box', () => {
    for (const k of ['spire', 'tower', 'bridge', 'dome', 'mast'] as const) {
      const s = shapeOf(k, 200), [x0, y0, w, h] = s.box;
      expect(s.rows.length).toBeGreaterThanOrEqual(5);
      expect(s.rows.every((r) => r.length > 0)).toBe(true);
      expect(s.beacon[0]).toBeGreaterThanOrEqual(x0); expect(s.beacon[0]).toBeLessThanOrEqual(x0 + w);
      expect(s.beacon[1]).toBeGreaterThanOrEqual(y0); expect(s.beacon[1]).toBeLessThanOrEqual(y0 + h);
      // rows run bottom to top
      const ys = s.rows.map((r) => Math.max(...r.map((l) => l.y))); expect([...ys].sort((a, b) => b - a)).toEqual(ys);
    }
  });
  it('five slots on the skyline, the first two where frame B put the spire and the tower', () => { expect(SLOTS).toHaveLength(5); expect(SLOTS.slice(0, 2)).toEqual([262, 346]); });
});
