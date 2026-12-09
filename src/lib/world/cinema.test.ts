import { describe, it, expect } from 'vitest';
import { layout, pick, variantsOf, viewAt, speedAt, endOf, LINGER, LINGER_SPEED, CELEBRATIONS, type View } from './cinema';
import type { CharacterId } from './characters';
const ALL: CharacterId[] = ['hero', 'warrior', 'machine', 'underdog', 'monk', 'phoenix'];
describe('cinematics', () => {
  it('every script ends a shot at its climax, so the camera stops on the beat', () => {
    for (const c of ALL) for (const s of variantsOf(c)) {
      const tl = layout(s, null, null);
      expect(tl.shots.some((x) => Math.abs(x.end - tl.climax) < 1e-6), `${c} ${s.name}`).toBe(true);
    }
  });
  it('stretches the lead-in to land the climax on the given downbeat', () => {
    for (const c of ALL) for (const s of variantsOf(c)) {
      const at = s.climax * 1.2, tl = layout(s, at, 0.5);
      expect(tl.climax).toBeCloseTo(at);
      expect(tl.shots.some((x) => Math.abs(x.end - at) < 1e-6), `${c} ${s.name}`).toBe(true);
      for (let i = 1; i < tl.shots.length; i++) expect(tl.shots[i].start).toBeGreaterThan(tl.shots[i - 1].start);
    }
  });
  it('places machine cuts on the beats before the climax', () => {
    // cuts counted in beats (the old machine 'Sequence'): each lands on a beat before the climax
    const V: View = [0, 1.6, 6, 1.8, 30];
    const tl = layout({ name: 'Sequence', climax: 4.0, hush: 0.8, shots: [{ dur: 1, beats: 4, from: V, to: V }, { dur: 1, beats: 3, to: V }, { dur: 1, beats: 2, to: V }, { dur: 1, beats: 1, to: V }, { dur: 2.8, to: V }] }, 4.4, 0.55);
    expect(tl.shots[1].start).toBeCloseTo(4.4 - 3 * 0.55); expect(tl.shots[3].start).toBeCloseTo(4.4 - 0.55);
  });
  it('daily versions run about 7 s, milestones about 11 (the old cinematics)', () => {
    for (const c of ALL) if (!(CELEBRATIONS[c]?.length ?? 0 >= 4) || (CELEBRATIONS[c]?.length ?? 0) < 4) variantsOf(c).forEach((s, i, a) => {
      const len = layout(s, null, null).length;
      if (i < a.length - 1) { expect(len).toBeGreaterThan(6.5); expect(len).toBeLessThan(7.8); } else { expect(len).toBeGreaterThan(10.4); expect(len).toBeLessThan(12.6); }
    });
  });
  it('the same day always gets the same version, milestones on 7, 30, 100, 365', () => {
    expect(pick('hero', '2026-11-28', 3).variant).toBe(pick('hero', '2026-11-28', 3).variant);
    expect(pick('monk', '2026-11-28', 30).milestone).toBe(true);
    const seen = new Set(Array.from({ length: 30 }, (_, i) => pick('warrior', `2026-12-${String(i + 1).padStart(2, '0')}`, 2).variant));
    expect(seen.size).toBe(3);
  });
  it('celebrations run 5 to 7 s (the rare one up to 8), with a held final frame', () => {
    for (const c of ALL) for (const [i, s] of (CELEBRATIONS[c] ?? []).entries()) {
      const len = layout(s, null, null).length;
      expect(len, `${c} ${s.name}`).toBeGreaterThanOrEqual(5); expect(len, `${c} ${s.name}`).toBeLessThanOrEqual(i === 3 ? 8 : 7);
      if ((CELEBRATIONS[c]?.length ?? 0) >= 4) expect(s.freeze, `${c} ${s.name}`).toBeGreaterThan(1);
    }
  });
  it('a character with four celebrations never gets the same daily one two days running', () => {
    let prev = -1;
    for (let i = 1; i <= 60; i++) {
      const d = new Date(2027, 0, i), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const v = pick('underdog', key, 5).variant; expect(v).toBeLessThan(3); expect(v).not.toBe(prev); prev = v;
    }
    expect(pick('underdog', '2027-01-05', 30).variant).toBe(3);
  });
  it('the view is continuous within a shot', () => {
    const tl = layout(variantsOf('hero')[1], null, null), a: View = [0, 0, 0, 0, 0], b: View = [0, 0, 0, 0, 0];
    viewAt(tl, 2, a); viewAt(tl, 2.01, b); expect(Math.abs(a[0] - b[0])).toBeLessThan(1);
  });
  it('celebrations end in slow motion, never a freeze', () => {
    for (const c of Object.keys(CELEBRATIONS) as (keyof typeof CELEBRATIONS)[]) for (const sc of CELEBRATIONS[c] ?? []) {
      if (!sc.freeze) continue;
      const tl = layout(sc, null, null), e = endOf(tl);
      let min = 1; for (let t = 0; t < e + 2; t += 0.02) min = Math.min(min, speedAt(tl, t));
      expect(min, `${c} ${sc.name}`).toBeGreaterThanOrEqual(LINGER_SPEED - 1e-6);
      expect(speedAt(tl, tl.length + LINGER / 2)).toBeCloseTo(LINGER_SPEED, 5);
      expect(speedAt(tl, e + 1.2)).toBeCloseTo(1, 5);
    }
  });
});
