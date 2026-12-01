import { describe, it, expect } from 'vitest';
import { REACTIONS, ReactionPicker, shape } from './reactions';
import { CHARACTER_IDS } from './characters';

describe('task reactions', () => {
  it('every character has six, across all three sizes', () => {
    for (const id of CHARACTER_IDS) {
      expect(REACTIONS[id].length).toBe(6);
      expect(new Set(REACTIONS[id].map((r) => r.tier))).toEqual(new Set([1, 2, 3]));
    }
  });
  it('never repeats back to back, and plays them all before repeating', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const id of CHARACTER_IDS) {
      const p = new ReactionPicker(REACTIONS[id], rnd);
      let last = -1; const firstSix = new Set<number>();
      for (let i = 0; i < 60; i++) { const { v } = p.next(0.6); expect(v).not.toBe(last); last = v; if (i < 6) firstSix.add(v); }
      expect(firstSix.size).toBe(6);
    }
  });
  it('builds through the day: small ones early and softer, big ones late and stronger', () => {
    const p = new ReactionPicker(REACTIONS.hero);
    for (let i = 0; i < 20; i++) expect(REACTIONS.hero[p.next(0.1).v].tier).toBeLessThan(3);
    const q = new ReactionPicker(REACTIONS.hero);
    for (let i = 0; i < 20; i++) expect(REACTIONS.hero[q.next(0.95).v].tier).toBeGreaterThan(1);
    expect(new ReactionPicker(REACTIONS.monk).next(0.1).k).toBeLessThan(new ReactionPicker(REACTIONS.monk).next(1).k);
  });
  it('every movement starts and ends at rest, so blends never jump', () => {
    for (const s of ['hit', 'late', 'hold', 'twice', 'swing'] as const) {
      expect(Math.abs(shape(s, 0))).toBe(0); expect(Math.abs(shape(s, 1))).toBe(0);
      expect(Math.abs(shape(s, 0.004))).toBeLessThan(0.08); expect(Math.abs(shape(s, 0.996))).toBeLessThan(0.05);
    }
  });
});
