import { describe, it, expect } from 'vitest';
import { realmFor, simulateLeap, speedAt, slowLag } from './hero';
import { ground } from './engine';

describe('stickman hero', () => {
  it('the place follows the chapter: total days won, never the streak', () => {
    expect(realmFor(0)).toBe('ink');
    expect(realmFor(29)).toBe('ink');
    expect(realmFor(30)).toBe('dusk');
    expect(realmFor(99)).toBe('dusk');
    expect(realmFor(100)).toBe('spire');
    expect(realmFor(180)).toBe('void');
    expect(realmFor(364)).toBe('void');
    expect(realmFor(365)).toBe('aura');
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

  it('the landing hits the climax for the wall climb too (lighter slow motion)', () => {
    const { land } = simulateLeap();
    for (const [lo, hold] of [[0.62, 0.45], [0.3, 1.2]]) for (const C of [land, land + 2]) {
      let s = land - C + slowLag(lo); const dt = 1 / 240;
      for (let tau = 0; tau < C; tau += dt) s += speedAt(tau + dt / 2, C, lo, hold) * dt;
      expect(Math.abs(s - land)).toBeLessThan(0.02);
    }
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

import { IDLES, pool, plank, fall } from './idles';
import { STRIKER, legLen } from './engine';
describe('idles and the fall', () => {
  it('the pool grows with the streak, stays within the realm, and needs a ledge for the ledge sit', () => {
    expect(pool(1, 'dusk', true, []).map((d) => d.id).sort()).toEqual(['breath', 'eyes', 'horizon', 'shift']);
    expect(pool(400, 'void', false, []).every((d) => !d.realms || d.realms.includes('void'))).toBe(true);
    expect(pool(30, 'dusk', false, []).some((d) => d.id === 'ledge')).toBe(false);
    expect(pool(30, 'dusk', true, []).length).toBeGreaterThan(10);
    expect(IDLES.every((d) => d.unlock <= 30)).toBe(true);
  });
  it('a plank is one straight line with the toes on the roof', () => {
    for (const d of [0, 0.5, 1]) {
      const { pose, P } = plank(0, 0, d);
      const ank = [P[0] + Math.sin(pose.th1 * Math.PI / 180) * legLen(STRIKER), P[1] + Math.cos(pose.th1 * Math.PI / 180) * legLen(STRIKER)];
      expect(Math.abs(ank[1] - -11.5)).toBeLessThan(1.5); // the ankle sits just above the roof
    }
  });
  it('the fall ends standing on the roof', () => { const f = fall(5.3, [330, 0]); expect(f.done).toBe(true); expect(f.P[1]).toBeLessThan(-60); });
});

import { SCENES, simulateScene, sceneFor } from './hero';
describe('the director', () => {
  it('ten won days in a row are ten different scenes', () => { expect(new Set(Array.from({ length: 10 }, (_, i) => sceneFor(100 + i).name)).size).toBe(10); });
  for (const plan of SCENES) it(`${plan.name}: lands, and ends standing on the next roof`, () => {
    const r = simulateScene(plan), last = r.fr[r.fr.length - 1];
    expect(r.land).toBeGreaterThan(1); expect(r.land).toBeLessThan(5);
    expect(Math.abs(last.y - (r.top.y - 2.6 - 77.5 * 0.982))).toBeLessThan(4); // standing tall on the roof
    expect(last.rot).toBe(0);
  });
});
