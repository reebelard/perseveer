import { describe, it, expect } from 'vitest';
import { DIET, DIET_TOTALS, DIET_TARGETS } from './diet';
import foods from './foods.json';

describe('the fixed diet', () => {
  it('meets the lean-bulk targets', () => {
    expect(DIET_TOTALS.kcal).toBeGreaterThan(2800); expect(DIET_TOTALS.kcal).toBeLessThan(3000);
    expect(DIET_TOTALS.p).toBeGreaterThanOrEqual(140);
    expect((DIET_TOTALS.f * 9) / DIET_TOTALS.kcal).toBeGreaterThanOrEqual(0.2); // never too low in fat
    expect(DIET_TARGETS.kcal % 10).toBe(0);
  });
  it('keeps to two whole eggs', () => {
    const eggs = DIET.flatMap((m) => m.items).filter((i) => /egg/i.test(i.name)).reduce((a, i) => a + i.grams, 0);
    expect(eggs).toBeLessThanOrEqual(100);
  });
  it('uses values from Aura\'s own tables', () => {
    const ids = new Set((foods as { id: string }[]).map((f) => 'indb:' + f.id));
    for (const i of DIET.flatMap((m) => m.items)) if (!i.foodId.startsWith('diet:')) expect(ids.has(i.foodId), i.foodId).toBe(true);
  });
});
