import { describe, it, expect } from 'vitest';
import { Mover, joints, B, type Pose } from './hero';

const DT = 1 / 120;
const sim = (m: Mover, s: number, each?: (p: Pose, m: Mover) => void) => { let p = m.last; for (let t = 0; t < s; t += DT) { p = m.step(DT); each?.(p, m); } return p; };
const soles = (p: Pose) => { const j = joints(p); return [j.A1, j.A2].map((A) => ({ x: A[0], h: -(A[1] + B.sole) })); };
const lowest = (p: Pose) => { const j = joints(p); return Math.max(j.A1[1] + B.sole, j.K1[1] + 6, j.K2[1] + 6, j.A2[1] + B.sole * 0.5); };

describe('hero moves', () => {
  it('a timed run stops by itself, and a foot on the ground does not slide', () => {
    const m = new Mover(); sim(m, 0.5); m.run(3);
    const planted: number[][] = [[], []]; let worst = 0, frames = 0;
    sim(m, 3.4, (p, mv) => soles(p).forEach((s, i) => {
      if (s.h < 0.4) { frames++; planted[i].push(mv.ground + s.x); if (planted[i].length > 1) worst = Math.max(worst, Math.abs(planted[i][planted[i].length - 1] - planted[i][planted[i].length - 2])); }
      else planted[i] = [];
    }));
    expect(frames).toBeGreaterThan(200); expect(worst).toBeLessThan(1.2);   // under a unit per frame while planted (body units; he covers ~2.5 a frame)
    sim(m, 3); expect(m.wantJog).toBe(false); expect(Math.abs(m.v)).toBeLessThan(1);
  });

  it('a kept week flips him all the way round and he lands on his feet', () => {
    const m = new Mover(); sim(m, 0.5); m.celebrate('week');
    let maxRot = 0, maxH = 0;
    sim(m, 0.24 + 0.72, (p, mv) => { maxRot = Math.max(maxRot, mv.flip?.rot ?? 0); maxH = Math.max(maxH, -p.py); });
    expect(maxRot).toBeGreaterThan(330); expect(maxRot).toBeLessThanOrEqual(360);
    expect(maxH).toBeGreaterThan(100);   // a real jump, not a spin on the spot
    const end = sim(m, 1); expect(m.flip).toBeNull(); expect(end.rot).toBe(0);
    expect(Math.min(...soles(end).map((s) => s.h))).toBeLessThan(1);
    expect(m.timeScale).toBeLessThan(1);  // the slow-motion tail runs after the landing
    sim(m, 2); expect(m.timeScale).toBe(1);
  });

  it('after a break he goes down on one knee, rests on the ground, and gets back up', () => {
    const m = new Mover(); sim(m, 0.5); m.fall(); const held = sim(m, 2);
    expect(m.down?.st).toBe('hold'); expect(Math.abs(lowest(held))).toBeLessThan(0.6);
    m.run(3); expect(m.wantJog).toBe(false);  // he doesn't run off while he's down
    m.rise(); const up = sim(m, 1.4); expect(m.down).toBeNull();
    expect(Math.min(...soles(up).map((s) => s.h))).toBeLessThan(1);
  });

  it('reduced motion never slows time', () => {
    const m = new Mover(); m.reduced = true; m.celebrate('week'); sim(m, 1.2); expect(m.timeScale).toBe(1);
  });
});
