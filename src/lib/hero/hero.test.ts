import { describe, it, expect } from 'vitest';
import { realmFor, simulateLeap, speedAt } from './hero';
import { ground } from './engine';

describe('stickman hero', () => {
  it('realm follows the chapter: total days won, never the streak', () => {
    expect(realmFor(0)).toBe('ink');
    expect(realmFor(29)).toBe('ink');
    expect(realmFor(30)).toBe('dusk');
    expect(realmFor(179)).toBe('dusk');
    expect(realmFor(180)).toBe('void');
    expect(realmFor(400)).toBe('void');
  });

  it('the leap lands him standing on the higher roof, the same every time', () => {
    const a = simulateLeap(), b = simulateLeap();
    expect(a.land).toBeGreaterThan(1);
    expect(a.land).toBe(b.land);
    const end = a.fr[a.fr.length - 1];
    expect(end.mode).toBe('land');
    expect(ground(end.x)).toBeLessThan(0); // the upper roof
    expect(end.x).toBeCloseTo(b.fr[b.fr.length - 1].x, 6);
    // standing: the hip sits about one leg length above the roof
    expect(ground(end.x) - end.y).toBeGreaterThan(70);
  });

  it('the landing hits the climax: slow motion is accounted for', () => {
    const { land } = simulateLeap();
    for (const C of [land, land + 1.3, land + 4]) {
      let s = land - C + 0.0875; const dt = 1 / 240;
      for (let tau = 0; tau < C; tau += dt) s += speedAt(tau + dt / 2, C) * dt;
      expect(Math.abs(s - land)).toBeLessThan(0.02);
    }
  });
});
