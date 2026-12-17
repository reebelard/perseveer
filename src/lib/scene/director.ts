/**
 * The director (Phase 6, variety): what each day looks like, so no two days in a row are the same.
 *
 * Pure and deterministic: the same date always gives the same look on every device. The season comes from Bengaluru's
 * real calendar; the weather and the home framing come from shuffle bags (nothing repeats until its bag is used up,
 * and never two days running, across a bag's end too); `set` re-dresses the small things (clouds, kites, which windows
 * are lit). So today differs from yesterday in at least three visible layers. Weather is scenery only, never a reward;
 * the rare looks (dawn) come from real data, never from chance.
 */
export type Season = 'summer' | 'monsoon' | 'festive' | 'winter';
export type Weather = 'clear' | 'haze' | 'drizzle' | 'rain' | 'fog' | 'wind';
export type Framing = 'wide' | 'close' | 'left' | 'right';
export interface DayLook { season: Season; weather: Weather; framing: Framing; set: number }

/** Bengaluru: summer heat haze Mar–May, the monsoon Jun–Sep, festive Oct–Nov (diyas on the ledges), winter fog Dec–Feb */
export function seasonOf(date: string): Season {
  const m = Number(date.slice(5, 7));
  return m >= 3 && m <= 5 ? 'summer' : m >= 6 && m <= 9 ? 'monsoon' : m >= 10 && m <= 11 ? 'festive' : 'winter';
}
/** each season's weather bag: repeats are its weights (the monsoon rains more than it fogs) */
export const WEATHER: Record<Season, Weather[]> = {
  summer: ['clear', 'haze', 'haze', 'wind', 'clear', 'drizzle'],
  monsoon: ['rain', 'drizzle', 'rain', 'fog', 'clear', 'drizzle', 'wind'],
  festive: ['clear', 'haze', 'drizzle', 'clear', 'wind'],
  winter: ['fog', 'clear', 'haze', 'wind', 'clear', 'haze']
};
export const FRAMINGS: Framing[] = ['wide', 'close', 'left', 'right'];

const DAY = 864e5, EPOCH = Date.UTC(2026, 0, 1);
export const dayIndex = (date: string) => Math.round((Date.parse(date + 'T00:00:00Z') - EPOCH) / DAY);

/**
 * A seeded shuffle with no two equal neighbours: take the next item in shuffle order that differs from the last one
 * placed, unless one item is so common it has to go now. `after` is the previous bag's last item, so the rule also holds
 * across the join between bags.
 */
function shuffled<T>(items: readonly T[], seed: number, after?: T): T[] {
  const a: T[] = [...items]; let s = (seed % 2147483646) + 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const out: T[] = [], left = (v: T) => a.filter((x) => x === v).length;
  while (a.length) {
    const prev = out.length ? out[out.length - 1] : after, n = a.length;
    let k = a.findIndex((v) => v !== prev && 2 * left(v) > n);                    // must go now, or it can't be spaced out
    if (k < 0) k = a.findIndex((v) => v !== prev);
    out.push(...a.splice(k < 0 ? 0 : k, 1));
  }
  return out;
}
const memo = new Map<string, unknown[]>();
function bagFor<T>(items: readonly T[], run: number, salt: number): T[] {
  const key = `${salt}:${items.join()}:${run}`, hit = memo.get(key); if (hit) return hit as T[];
  const a = shuffled(items, run * 7919 + salt, run > 0 ? bagFor(items, run - 1, salt).at(-1) : undefined);
  if (memo.size > 4000) memo.clear(); memo.set(key, a); return a;
}
/** a bag's pick for a day index; within a season, so a season's first day starts a fresh run */
function pick<T>(items: readonly T[], n: number, salt: number): T { const run = Math.floor(n / items.length); return bagFor(items, run, salt)[n - run * items.length]; }

const shift = (date: string, d: number) => new Date(Date.parse(date + 'T00:00:00Z') + d * DAY).toISOString().slice(0, 10);
const rawWeather = (date: string) => pick(WEATHER[seasonOf(date)], dayIndex(date), 101);
/** the bag's pick, unless it would repeat yesterday (only ever at a season's change): then one that differs from both neighbours */
function weatherOn(date: string, depth = 0): Weather {
  const raw = rawWeather(date); if (depth > 4) return raw;
  const yw = weatherOn(shift(date, -1), depth + 1); if (raw !== yw) return raw;
  const tw = rawWeather(shift(date, 1)); return WEATHER[seasonOf(date)].find((w) => w !== yw && w !== tw) ?? WEATHER[seasonOf(date)].find((w) => w !== yw) ?? raw;
}

export function dayLook(date: string): DayLook {
  const n = dayIndex(date);
  return { season: seasonOf(date), weather: weatherOn(date), framing: pick(FRAMINGS, n, 211), set: n };
}
