import { describe, it, expect } from 'vitest';

import { Cloth } from './cloth';
import { CATALOG } from '../econ/econ';

const feel = { cd: 0.0125, fl: 1, g: 1, floor: -1, spread: 0.12 }, pins: [number, number][] = [[-11, -90], [-6, -90], [-1, -90], [4, -90], [9, -90]];
const make = () => new Cloth(5, 8, [66, 65, 64, 63, 62], 5.4, 8.4);
const worst = (c: Cloth) => { let w = 0; for (let k = 0; k < c.nc; k++) { const p = c.col(k); for (let i = 1; i < p.length; i++) w = Math.max(w, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / (64 / 7)); } return w; };

describe('cloth', () => {
  it('hangs from its pins, never stretches far, never blows up: still, running, and on a slow frame', () => {
    for (const [wind, dt] of [[-100, 1 / 60], [-330, 1 / 60], [-330, 1 / 20], [-330, 1 / 120]] as const) {
      const c = make(); for (let i = 0; i < 240; i++) c.step(dt, pins, [wind, -10], i % 60 === 0 ? 900 : 0, feel);
      expect(c.p.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true); expect(worst(c)).toBeLessThan(1.5);
      pins.forEach((q, k) => { expect(c.at(k, 0).x).toBeCloseTo(q[0]); expect(c.at(k, 0).y).toBeCloseTo(q[1]); });
    }
  });
  it('hangs down in a light wind and streams back in a strong one, and stays above the ground', () => {
    const lean = (wind: number) => { const c = make(); for (let i = 0; i < 240; i++) c.step(1 / 60, pins, [wind, -10], 0, feel); expect(Math.max(...c.p.map((q) => q.y))).toBeLessThanOrEqual(-0.9); return c.at(0, 7).x - c.at(0, 0).x; };
    expect(Math.abs(lean(-40))).toBeLessThan(20); expect(lean(-340)).toBeLessThan(-30);
  });
  it('is laid out afresh when he jumps somewhere else, so it never snaps across the screen', () => {
    const c = make(); for (let i = 0; i < 60; i++) c.step(1 / 60, pins, [-100, -10], 0, feel);
    const far = pins.map(([x, y]): [number, number] => [x + 300, y]); c.step(1 / 60, far, [-100, -10], 0, feel); expect(worst(c)).toBeLessThan(1.3); expect(c.at(0, 7).x).toBeGreaterThan(230);
  });
});

