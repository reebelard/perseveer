import { describe, it, expect } from 'vitest';
import foods from './foods.json';
import { index, resolveMeal, type Food } from './search';
import { CASES, HOLDOUT, HOLDOUT2, FINAL } from './coverage';

// the report goes to a file when FOOD_REPORT is set (node's fs and env, reached without node's type definitions)
const env = (globalThis as unknown as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const nodeFs = 'node:fs';
const run = async (list: [string, RegExp][], report?: string) => {
    const ix = index(foods as Food[]), CASES = list;
    const fails: string[] = []; let matched = 0, estimates = 0, good = 0;
    const t0 = performance.now();
    for (const [q, re] of CASES) {
      const m = resolveMeal(ix, q)[0];
      if (m.food.est) estimates++; else matched++;
      if (!m.food.est && re.test(m.food.n)) good++;
      else fails.push(`${q} → ${m.food.est ? 'ESTIMATE' : m.food.n} [${m.confidence}]`);
    }
    const ms = (performance.now() - t0) / CASES.length;
    const pct = (100 * good) / CASES.length;
    if (env.FOOD_REPORT) (await import(/* @vite-ignore */ nodeFs)).writeFileSync(env.FOOD_REPORT + (report ?? ''), `${good}/${CASES.length} right (${pct.toFixed(1)}%), matched ${matched}, estimates ${estimates}, ${ms.toFixed(2)} ms each\n` + fails.join('\n'));
    return pct;
};
describe('food coverage', () => {
  it('finds the right food for at least 90% of 300+ real phrases', async () => expect(await run(CASES)).toBeGreaterThanOrEqual(90), 60_000);
  it('and for at least 90% of phrases it was never tuned on', async () => expect(await run(HOLDOUT, '-holdout')).toBeGreaterThanOrEqual(90), 60_000);
  it('and for a second held-out list', async () => expect(await run(HOLDOUT2, '-holdout2')).toBeGreaterThanOrEqual(90), 60_000);
  it('and for the final held-out list (reported as scored, never tuned)', async () => expect(await run(FINAL, '-final')).toBeGreaterThanOrEqual(80), 60_000);
});
