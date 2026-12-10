import { describe, it, expect } from 'vitest';
import { trend, rate, projection, e1rm, score, best, ladderReady, lastOf, csv, zip, crc32, DEFAULT_EXERCISES, type LiftDay } from './body';

const day = (i: number) => { const d = new Date(Date.UTC(2026, 10, 1 + i)); return d.toISOString().slice(0, 10); };

describe('weight', () => {
  it('the trend smooths the noise and the pace comes out right', () => {
    // losing 0.5 kg a week, with ±0.6 kg of daily noise
    const pts = Array.from({ length: 42 }, (_, i) => ({ date: day(i), kg: 80 - (0.5 / 7) * i + (i % 2 ? 0.6 : -0.6) }));
    const tr = trend(pts), r = rate(tr)!;
    expect(r.perWeek).toBeGreaterThan(-0.65); expect(r.perWeek).toBeLessThan(-0.35);
    const p = projection(tr[tr.length - 1].kg, 75, r)!;
    expect(p.lo).toBeGreaterThan(2); expect(p.hi).toBeGreaterThanOrEqual(p.lo);
  });
  it('no projection when moving away from the goal, or too little data', () => {
    const up = Array.from({ length: 20 }, (_, i) => ({ date: day(i), kg: 70 + i * 0.05 }));
    expect(projection(71, 68, rate(trend(up))!)).toBeNull();
    expect(rate(trend(up.slice(0, 2)))).toBeNull();
  });
});

describe('strength', () => {
  const H: LiftDay[] = [
    { date: '2026-12-01', lifts: [{ ex: 'Bench press', sets: [{ reps: 5, kg: 80, at: 1 }] }, { ex: 'Push-up', sets: [{ reps: 20, at: 2 }] }] },
    { date: '2026-12-04', lifts: [{ ex: 'Bench press', sets: [{ reps: 3, kg: 85, at: 3 }] }] }
  ];
  it('records: e1RM for weights, reps for body weight, seconds for holds', () => {
    expect(e1rm(80, 5)).toBeCloseTo(93.33, 1);
    expect(best(H, 'Bench press', 'weight', '2026-12-10')).toBeCloseTo(93.5, 1); // 3×85 beats 5×80
    expect(best(H, 'Push-up', 'body', '2026-12-10')).toBe(20);
    expect(score('hold', { secs: 45, at: 0 })).toBe(45);
  });
  it('ladders: three sets at the goal opens the next step', () => {
    const push = DEFAULT_EXERCISES.find((e) => e.name === 'Push-up')!;
    expect(ladderReady(push, [12, 12, 11].map((reps) => ({ reps, at: 0 })))).toBeNull();
    expect(ladderReady(push, [12, 13, 12].map((reps) => ({ reps, at: 0 })))).toBe('Diamond push-up');
  });
  it('the last set fills the next one', () => { expect(lastOf(H, 'Bench press', '2026-12-10')).toMatchObject({ reps: 3, kg: 85 }); });
});

describe('export', () => {
  it('CSV quotes what needs quoting', () => { expect(csv([['a', 'b,c', 'say "hi"', null]])).toBe('a,"b,c","say ""hi""",\r\n'); });
  it('CRC32 matches the standard', () => { expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926); });
  it('the zip reads back: headers, sizes and checksums line up', () => {
    const z = zip([{ name: 'tasks.csv', text: csv([['date', 'title'], ['2026-12-11', 'Run']]) }, { name: 'days.csv', text: 'x\r\n' }]), v = new DataView(z.buffer);
    const eocd = z.length - 22; expect(v.getUint32(eocd, true)).toBe(0x06054b50); expect(v.getUint16(eocd + 10, true)).toBe(2);
    let c = v.getUint32(eocd + 16, true); const names: string[] = [];
    for (let i = 0; i < 2; i++) {
      expect(v.getUint32(c, true)).toBe(0x02014b50);
      const crc = v.getUint32(c + 16, true), size = v.getUint32(c + 20, true), nl = v.getUint16(c + 28, true), lo = v.getUint32(c + 42, true);
      names.push(new TextDecoder().decode(z.slice(c + 46, c + 46 + nl)));
      expect(v.getUint32(lo, true)).toBe(0x04034b50);
      const data = z.slice(lo + 30 + v.getUint16(lo + 26, true), lo + 30 + v.getUint16(lo + 26, true) + size);
      expect(crc32(data)).toBe(crc); if (i === 0) expect(new TextDecoder().decode(data)).toContain('2026-12-11,Run');
      c += 46 + nl;
    }
    expect(names).toEqual(['tasks.csv', 'days.csv']);
  });
});

import { merge } from './sync/merge';
describe('sync merge of body logs', () => {
  it('sets logged on two devices are joined; routine skips are joined; plain values from the device syncing now', () => {
    const mine = { t: 'day' as const, v: { water: 1500, lifts: [{ ex: 'Push-up', sets: [{ reps: 12, at: 1 }] }], skip: ['a'] } };
    const theirs = { t: 'day' as const, v: { weight: 72.4, lifts: [{ ex: 'Push-up', sets: [{ reps: 10, at: 2 }] }, { ex: 'Dip', sets: [{ reps: 8, at: 3 }] }], skip: ['b'] } };
    const v = merge('day:2026-12-11', mine, theirs).v as Record<string, unknown>;
    expect(v.water).toBe(1500); expect(v.weight).toBe(72.4);
    expect(v.skip).toEqual(['b', 'a']);
    expect(v.lifts).toEqual([{ ex: 'Push-up', sets: [{ reps: 12, at: 1 }, { reps: 10, at: 2 }] }, { ex: 'Dip', sets: [{ reps: 8, at: 3 }] }]);
  });
});
