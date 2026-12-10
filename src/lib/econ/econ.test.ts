import { describe, it, expect } from 'vitest';
import { CATALOG, ODDS, VOID_SLOT, rollTiers, applyPity, earned, wallet, itemsFor, rotation, auraReady, TIERS, type EconDay, type Event } from './econ';

/** a seeded generator, so the test is the same every run */
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

describe('the catalogue', () => {
  it('has items in every tier, three AURA items, unique ids', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
    for (let t = 0; t < TIERS.length; t++) expect(CATALOG.some((i) => i.tier === t)).toBe(true);
    expect(CATALOG.filter((i) => i.tier === 7).map((i) => i.realm)).toEqual(['ink', 'dusk', 'void']);
  });
});

describe('published odds match what rolls (100,000 packs)', () => {
  const N = 100_000;
  for (const pack of ['daily', 'rooftop'] as const) {
    it(`${pack}`, () => {
      const rng = mulberry(42), count = Array(7).fill(0); let n = 0;
      for (let i = 0; i < N; i++) for (const t of rollTiers(pack, rng)) { count[t]++; n++; }
      ODDS[pack].forEach((p, t) => { const seen = (count[t] / n) * 100, sd = Math.sqrt((p * (100 - p)) / n) * 1; expect(Math.abs(seen - p)).toBeLessThan(Math.max(0.03, 4.5 * sd)); });
    });
  }
  it('void pack third slot, embers included', () => {
    const rng = mulberry(7), count = Array(7).fill(0); let emb = 0;
    for (let i = 0; i < N; i++) { const t = rollTiers('void', rng)[2]; if (t < 0) emb++; else count[t]++; }
    expect(Math.abs((emb / N) * 100 - VOID_SLOT.ember)).toBeLessThan(0.15);
    expect(Math.abs((count[3] / N) * 100 - 70 * 0.995)).toBeLessThan(0.8);
  });
});

describe('pity', () => {
  it('an Epic within 10 bought packs, a Legendary within 30, a Mythic within 80', () => {
    expect(applyPity([0, 1, 0], { epic: 9, legendary: 9, mythic: 9 })).toContain(3);
    expect(applyPity([0, 3, 0], { epic: 0, legendary: 29, mythic: 29 })).toContain(4);
    expect(applyPity([0, 4, 0], { epic: 0, legendary: 0, mythic: 79 })).toContain(5);
    expect(applyPity([0, 1, 0], { epic: 3, legendary: 3, mythic: 3 })).toEqual([0, 1, 0]);
  });
  it('over a long run, no gap ever passes the limits', () => {
    const rng = mulberry(9), since = { epic: 0, legendary: 0, mythic: 0 }; let worst = { epic: 0, legendary: 0, mythic: 0 };
    for (let i = 0; i < 20000; i++) {
      const top = Math.max(...applyPity(rollTiers('rooftop', rng), since));
      since.epic = top >= 3 ? 0 : since.epic + 1; since.legendary = top >= 4 ? 0 : since.legendary + 1; since.mythic = top >= 5 ? 0 : since.mythic + 1;
      worst = { epic: Math.max(worst.epic, since.epic), legendary: Math.max(worst.legendary, since.legendary), mythic: Math.max(worst.mythic, since.mythic) };
    }
    expect(worst.epic).toBeLessThan(10); expect(worst.legendary).toBeLessThan(30); expect(worst.mythic).toBeLessThan(80);
  });
});

describe('earning is honest', () => {
  const day = (i: number, won: boolean, o: Partial<EconDay> = {}): EconDay => ({ date: new Date(Date.UTC(2026, 10, 2 + i)).toISOString().slice(0, 10), won, ticks: won ? 5 : 2, macros: false, ...o });
  it('ticks pay little and are capped; won days, weeks and streaks pay most', () => {
    const one = earned([day(0, false, { ticks: 30 })]); expect(one.grit).toBe(32); // 8 ticks max
    const week = earned(Array.from({ length: 7 }, (_, i) => day(i, true))); // 2 Nov 2026 is a Monday
    expect(week.grit).toBe(7 * (20 + 40) + 150 + 250); expect(week.daily).toBe(7); expect(week.chests).toBe(1); expect(week.gifts[0]).toMatchObject({ tier: 2, why: '7 days in a row' });
  });
  it('an edited day earns nothing new (but still counts toward the climb)', () => {
    const e = earned([day(0, true, { edited: true }), day(1, true)]);
    expect(e.grit).toBe(60); expect(e.daily).toBe(1); expect(e.wonTotal).toBe(2);
  });
  it('a missed day costs nothing beyond missed Grit', () => {
    const a = earned([day(0, true), day(1, false, { ticks: 0 }), day(2, true)]), b = earned([day(0, true), day(2, true)]);
    expect(a.grit).toBe(b.grit);
  });
});

describe('the wallet', () => {
  it('spends, opens and crafts from the log; duplicates become shards; Legendary+ never duplicates early', () => {
    const e = { grit: 1000, embers: 3, daily: 2, chests: 0, gifts: [], wonTotal: 40 };
    const rng = mulberry(3), owned = new Set<string>();
    const legend = CATALOG.filter((i) => i.tier === 4);
    const seen = new Set<string>(); for (let i = 0; i < legend.length; i++) { const r = itemsFor([4], new Set([...owned, ...seen]), rng); seen.add(r.got[0].id); expect(r.got[0].dup).toBe(false); }
    const log: Event[] = [
      { id: 'a', at: 1, k: 'open', pack: 'rooftop', cost: 300, got: [{ id: 'wraps-street', dup: false, shards: 0 }, { id: 'wraps-street', dup: true, shards: 5 }, { id: 'scarf-cobalt', dup: false, shards: 0 }] },
      { id: 'b', at: 2, k: 'open', pack: 'daily', cost: 0, got: [{ id: 'band-black', dup: false, shards: 0 }] },
      { id: 'c', at: 3, k: 'buy', item: 'shoes-canvas', cost: 120 }
    ];
    const w = wallet(e, log);
    expect(w.grit).toBe(580); expect(w.shards).toBe(5); expect(w.dailyLeft).toBe(1); expect([...w.owned].sort()).toEqual(['band-black', 'scarf-cobalt', 'shoes-canvas', 'wraps-street']);
    expect(w.pity.epic).toBe(1);
  });
  it('rotation is fixed for the day and never above Legendary; AURA needs a year and 10 Embers', () => {
    expect(rotation('2026-12-11')).toEqual(rotation('2026-12-11')); expect(rotation('2026-12-11').every((i) => i.tier <= 4)).toBe(true);
    expect(rotation('2026-12-11').length).toBe(4);
    expect(auraReady(364, 50)).toBe(false); expect(auraReady(365, 9)).toBe(false); expect(auraReady(365, 10)).toBe(true);
  });
});
