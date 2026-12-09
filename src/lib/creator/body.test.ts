import { describe, it, expect } from 'vitest';
import { macroCoeffs, unpack, shape, DEFAULT_MACRO, type Macro } from './body';
import fixture from './macro.fixture.json';

// node's fs, reached without node's type definitions (as coverage.test.ts does)
const nodeFs = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync: (p: string, e?: string) => Uint8Array & string };

describe('creator body', () => {
  it('macro weights match MakeHuman (MPFB) exactly', () => {
    for (const c of fixture as unknown as { m: Macro & { age: number }; stack: [string, number][] }[]) {
      const mine = new Map(macroCoeffs(c.m)), ref = new Map(c.stack);
      for (const k of new Set([...mine.keys(), ...ref.keys()])) expect(Math.abs((mine.get(k) ?? 0) - (ref.get(k) ?? 0)), k).toBeLessThan(1e-9);
    }
  });
  const buf = readFileSync('public/creator/body.bin'), meta = JSON.parse(readFileSync('public/creator/body.json', 'utf8'));
  const body = unpack(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  const height = (m: Partial<Macro>, s: Record<string, number> = {}) => { const { v } = shape(body, { macro: { ...DEFAULT_MACRO, ...m }, s }); let hi = 0, lo = Infinity; for (let i = 1; i < v.length; i += 3) { hi = Math.max(hi, v[i]); lo = Math.min(lo, v[i]); } return { hi, lo }; };
  it('every body stands on the floor, and the height slider orders them', () => {
    const a = height({ height: 0.1 }), b = height({}), c = height({ height: 0.9 });
    for (const x of [a, b, c]) expect(Math.abs(x.lo)).toBeLessThan(1e-6);
    expect(a.hi).toBeLessThan(b.hi); expect(b.hi).toBeLessThan(c.hi);
    expect(b.hi).toBeGreaterThan(1.55); expect(b.hi).toBeLessThan(1.75); // MakeHuman's default adult, about 1.66 m
  });
  it('face sliders move only the head, and the same slider twice is twice the move', () => {
    const base = shape(body, { macro: DEFAULT_MACRO, s: {} }).v.slice();
    const half = shape(body, { macro: DEFAULT_MACRO, s: { 'nose-scale-horiz-decr-incr': 0.5 } }).v.slice();
    const full = shape(body, { macro: DEFAULT_MACRO, s: { 'nose-scale-horiz-decr-incr': 1 } }).v;
    let moved = 0, below = 0;
    for (let i = 0; i < base.length; i += 3) {
      const d1 = Math.hypot(half[i] - base[i], half[i + 1] - base[i + 1], half[i + 2] - base[i + 2]);
      const d2 = Math.hypot(full[i] - base[i], full[i + 1] - base[i + 1], full[i + 2] - base[i + 2]);
      if (d2 > 1e-5) { moved++; if (base[i + 1] < 1.4) below++; expect(Math.abs(d2 - 2 * d1)).toBeLessThan(1e-5); }
    }
    expect(moved).toBeGreaterThan(5); expect(below).toBe(0);
  });
});
