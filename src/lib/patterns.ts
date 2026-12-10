/**
 * Patterns from your own days, said plainly and only when there's enough to say it: energy, water and weekdays
 * against days won. Never a guess: each line needs at least a few days on both sides.
 */
import type { DayRecord } from './state.svelte';

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const rate = (xs: DayRecord[]) => ({ won: xs.filter((d) => d.status === 'won').length, n: xs.length });
const wd = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };

export function patterns(days: DayRecord[], waterTarget: number, min = 3): string[] {
  // only days that were planned and are over
  const past = days.filter((d) => d.status !== 'today' && d.status !== 'empty');
  const out: string[] = [];
  const hi = rate(past.filter((d) => (d.energy ?? 0) >= 4)), lo = rate(past.filter((d) => d.energy != null && d.energy <= 2));
  if (hi.n >= min && lo.n >= min) out.push(`On high-energy days (4–5) you won ${hi.won} of ${hi.n}. On low ones (1–2), ${lo.won} of ${lo.n}.`);
  const wet = past.filter((d) => d.water != null), hit = rate(wet.filter((d) => d.water! >= waterTarget)), miss = rate(wet.filter((d) => d.water! < waterTarget));
  if (hit.n >= min && miss.n >= min) out.push(`When you drank your water, you won ${hit.won} of ${hit.n} days. When you didn't, ${miss.won} of ${miss.n}.`);
  if (past.length >= 21) {
    const by = NAMES.map((_, i) => rate(past.filter((d) => wd(d.date) === i))).map((r, i) => ({ ...r, i, p: r.n ? r.won / r.n : 0 })).filter((r) => r.n >= min);
    if (by.length >= 3) {
      const best = by.reduce((a, b) => (b.p > a.p ? b : a)), worst = by.reduce((a, b) => (b.p < a.p ? b : a));
      if (best.p - worst.p >= 0.25) out.push(`Your strongest day is ${NAMES[best.i]} (${best.won} of ${best.n}). ${NAMES[worst.i]}s are the hardest (${worst.won} of ${worst.n}).`);
    }
  }
  return out;
}
