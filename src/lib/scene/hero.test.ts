import { describe, it, expect } from 'vitest';
import { Mover, joints, B, M_BACK, M_TALK, type Pose } from './hero';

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

describe('the flow pass', () => {
  const run = (flow: boolean, seed = 7) => { const m = new Mover(seed); m.flow = flow; sim(m, 0.5); m.run(7); const out: Pose[] = []; sim(m, 6, (p) => out.push(p)); return { m, out }; };
  it('the chest bends with each stride and the same seed moves identically', () => {
    const a = run(true).out, b = run(true).out, bd = a.slice(240).map((p) => p.bd ?? 0);
    expect(Math.max(...bd) - Math.min(...bd)).toBeGreaterThan(1.5);
    expect(a.map((p) => p.ua1)).toEqual(b.map((p) => p.ua1));
  });
  it('no two strides swing their arms alike', () => {
    const { out } = run(true), peaks: number[] = [];
    for (let i = 241; i < out.length - 1; i++) if (out[i].ua1 > out[i - 1].ua1 && out[i].ua1 >= out[i + 1].ua1) peaks.push(+out[i].ua1.toFixed(2));
    expect(peaks.length).toBeGreaterThan(3); expect(new Set(peaks).size).toBe(peaks.length);
  });
  it('with flow off the spine stays straight, as in package 4', () => {
    expect(run(false).out.every((p) => !p.bd)).toBe(true);
  });
});

describe('the walk', () => {
  it('a planted foot stays put, both feet are down for a moment each step, and he rides highest over the planted leg', () => {
    const m = new Mover(); m.wantWalk = true; sim(m, 2);
    const planted: number[][] = [[], []]; let worst = 0, both = 0, frames = 0, hi = -1e9, lo = 1e9;
    sim(m, 3.3, (p, mv) => { frames++; const s = soles(p); if (s.every((q) => q.h < 5)) both++;   /* a raised heel still has its toe down */ hi = Math.max(hi, -p.py); lo = Math.min(lo, -p.py);
      s.forEach((q, i) => { if (q.h < 0.4) { planted[i].push(mv.ground + q.x); const n = planted[i].length; if (n > 1) worst = Math.max(worst, Math.abs(planted[i][n - 1] - planted[i][n - 2])); } else planted[i] = []; }); });
    expect(worst).toBeLessThan(0.3); expect(both / frames).toBeGreaterThan(0.08); expect(hi - lo).toBeGreaterThan(1.2); expect(hi - lo).toBeLessThan(6);
  });
});

describe('the won-day moment', () => {
  it('he walks, time slows, his eyes light, and it snaps back once, on the beat it was given', () => {
    const m = new Mover(); sim(m, 0.5); m.celebrate('day', { snap: 2.9 });
    let bursts = 0, at = -1, t = 0, worstLift = 0, slowest = 1, eyeAtSnap = 0, front = [9, 0];
    sim(m, 8, (p, mv) => { t += DT; if (mv.view === 'front') { front[0] = Math.min(front[0], t); front[1] = t; } slowest = Math.min(slowest, mv.timeScale); for (const e of mv.events) if (e.kind === 'burst') { bursts++; at = t; eyeAtSnap = mv.face.eye; }
      worstLift = Math.max(worstLift, Math.min(...soles(p).map((s) => s.h))); });
    expect(bursts).toBe(1); expect(Math.abs(at - 2.9)).toBeLessThan(0.02);
    expect(slowest).toBeLessThan(0.32); expect(eyeAtSnap).toBeGreaterThan(0.9);
    expect(front[0]).toBeLessThan(1.4); expect(front[1]).toBeGreaterThan(2.9 + 0.5 + M_TALK + 0.15 - 0.1); expect(front[1]).toBeLessThan(2.9 + 0.5 + M_TALK + 0.15 + 0.1);   // the camera turns to face him before the snap, cuts in for his line, whips back after it
    expect(worstLift).toBeLessThan(2.6);   // walking: a foot is always on the roof (the trailing heel rises before the other foot lands)
    sim(m, 3); expect(m.power).toBeNull(); expect(m.view).toBe('side'); expect(m.timeScale).toBe(1); expect(m.face.eye).toBeLessThan(0.05); expect(m.cel.zoom).toBeLessThan(0.05); expect(m.v).toBeLessThan(1);
  });
  it('a tap snaps it now; a second ends his line, and he stops soon after', () => {
    const m = new Mover(); sim(m, 0.5); m.celebrate('day'); sim(m, 1.4); m.skip(); let bursts = 0; sim(m, 0.05, (_, mv) => (bursts += mv.events.filter((e) => e.kind === 'burst').length));
    expect(bursts).toBe(1); expect(m.timeScale).toBe(1); sim(m, 0.7); expect(m.talkK).toBeGreaterThanOrEqual(0); m.skip(); sim(m, 4.2); expect(m.power).toBeNull();
  });
  it('after the snap he plants, points at the lens and speaks, then whips back and walks on', () => {
    for (const shot of [0, 1, 2] as const) {
      const m = new Mover(); sim(m, 0.5); m.celebrate('day', { snap: 2.9, shot, talk: 3 }); let pointed = 0, spoke = 0, talkFront = true, v = 9;
      sim(m, 9, (p, mv) => { if (mv.talkK >= 0) { pointed = Math.max(pointed, p.pt ?? 0); if (mv.speaking) spoke += DT; if (mv.view !== 'front') talkFront = false; if (mv.talkK > 0.5) v = Math.min(v, mv.v); } });
      expect(pointed).toBeGreaterThan(0.95); expect(spoke).toBeGreaterThan(2.3); expect(spoke).toBeLessThan(3); expect(talkFront).toBe(true); expect(v).toBeLessThan(2);   // standing while he talks
      expect(m.view).toBe('side');
    }
  });
  it('with reduced motion nothing slows and the camera stays put', () => {
    const m = new Mover(); m.reduced = true; sim(m, 0.5); m.celebrate('day'); let slowest = 1, zoom = 0;
    sim(m, 3, (_, mv) => { slowest = Math.min(slowest, mv.timeScale); zoom = Math.max(zoom, mv.cel.zoom); }); expect(slowest).toBe(1); expect(zoom).toBe(0);
  });
});
